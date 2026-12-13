import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import ts from 'typescript';
import {createClient} from '@libsql/client';

const compile=source=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64');
const api=compile('export class ApiError extends Error {constructor(status,message){super(message);this.status=status;}}');
const {ApiError}=await import(api);
const adapterPath='lib/libsql-database.ts';
const {createLibsqlDatabase}=existsSync(adapterPath)?await import(compile(readFileSync(adapterPath,'utf8').replace(/from ['"]\.\/server['"]/g,`from '${api}'`))):{};

async function fixture(t,{migrate=true}={}){
 assert.equal(typeof createLibsqlDatabase,'function','database factory must exist');
 const client=createClient({url:'file::memory:',intMode:'bigint'});
 t.after(()=>client.close());
 await client.execute('PRAGMA foreign_keys=ON');
 if(migrate){
  const migrations=readdirSync('drizzle').filter(file=>/^000[0-5]_.*\.sql$/.test(file)).sort();
  assert.equal(migrations.length,6,'use the six original production migrations');
  for(const file of migrations)await client.executeMultiple(readFileSync('drizzle/'+file,'utf8'));
  await client.executeMultiple(`INSERT INTO organizations(id,name) VALUES ('org','Factory'),('other','Other');
   INSERT INTO users(id,organization_id,name,role) VALUES ('admin','org','Admin','ADMIN'),('qc','org','QC','QC'),('op','org','Operator','OPERATOR'),('other-user','other','Other','ADMIN');`);
 }
 return {client,db:createLibsqlDatabase(client)};
}
const query=(db,sql,...values)=>db.prepare(sql).bind(...values);
const lot=(db,id='L1',grams=100000)=>query(db,`INSERT INTO lots(id,organization_id,code,tea_type,supplier,origin,received_at,initial_grams,available_grams,created_by) VALUES (?,'org',?,'Tea','Supplier','Origin','2026-11-05',?,?,'op')`,id,id,grams,grams).run();
const qc=(db,id='L1',actor='qc',result='PASSED')=>query(db,`INSERT INTO qc_checks(id,lot_id,organization_id,moisture,sensory,contaminants,result,note,checked_by) VALUES (?,?,'org',5,1,1,?,'Checked',?)`,crypto.randomUUID(),id,result,actor).run();
const approve=(db,id='L1',actor='qc')=>query(db,`INSERT INTO release_decisions(id,lot_id,organization_id,decision,reason,decided_by) VALUES (?,?,'org','RELEASED','Checked',?)`,'release'+id,id,actor).run();
async function ready(db,id='L1'){
 await lot(db,id);
 await query(db,`INSERT INTO documents(id,lot_id,organization_id,name,mime,size,storage_key,uploaded_by) VALUES (?,?,'org','source.pdf','application/pdf',100,'key','op')`,'doc'+id,id).run();
 await query(db,`UPDATE documents SET verified=1,verified_by='qc' WHERE lot_id=?`,id).run();
 await qc(db,id);await approve(db,id);
}
function blendStatements(db,inputs,code=crypto.randomUUID(),actor='op'){
 return [query(db,`INSERT INTO blend_batches(id,organization_id,code,name,produced_on,total_grams,created_by) VALUES (?,'org',?,'Blend','2026-11-05',?,?)`,code,code,inputs.reduce((sum,[,grams])=>sum+grams,0),actor),
  ...inputs.map(([id,grams])=>query(db,`INSERT INTO blend_inputs(id,batch_id,lot_id,organization_id,grams,release_id) VALUES (?,?,?,'org',?,?)`,crypto.randomUUID(),code,id,grams,'release'+id))];
}

test('binding is immutable and returns named rows, safe rowids, scalar columns and changes',async t=>{
 const {db}=await fixture(t,{migrate:false});
 await db.prepare('CREATE TABLE records (value TEXT)').run();
 const insert=db.prepare('INSERT INTO records(value) VALUES (?)');
 const first=insert.bind("one'); DROP TABLE records; --"),second=insert.bind('two');
 assert.equal((await first.run()).meta.changes,1);
 assert.equal((await second.run()).success,true);
 assert.deepEqual((await db.prepare('SELECT rowid,value FROM records ORDER BY rowid').all()).results,[{rowid:1,value:"one'); DROP TABLE records; --"},{rowid:2,value:'two'}]);
 assert.deepEqual(await query(db,'SELECT value FROM records WHERE rowid=?',2).first(),{value:'two'});
 assert.equal(await query(db,'SELECT value FROM records WHERE rowid=?',2).first('value'),'two');
 assert.equal(await db.prepare('SELECT value FROM records WHERE 0').first(),null);
 await assert.rejects(db.prepare('SELECT value FROM records').first('missing'),/column/i);
 assert.equal((await db.prepare('SELECT value FROM records').all()).meta.changes,0);
});

test('blob bindings copy only the selected bytes and result blobs remain byte values',async t=>{
 const {db}=await fixture(t,{migrate:false});
 const bytes=new Uint8Array([9,1,2,8]);
 const statement=query(db,'SELECT ? AS bytes, ? AS nullable, ? AS flag',bytes.subarray(1,3),null,true);
 bytes.fill(0);
 const row=await statement.first();
 assert.deepEqual(new Uint8Array(row.bytes),new Uint8Array([1,2]));
 assert.equal(row.nullable,null);assert.equal(row.flag,1);
 assert.deepEqual(new Uint8Array((await query(db,'SELECT ? AS bytes',new Uint8Array([3,4]).buffer).first()).bytes),new Uint8Array([3,4]));
});

test('unsafe integer output is rejected instead of losing precision',async t=>{
 const {db}=await fixture(t,{migrate:false});
 await assert.rejects(db.prepare('SELECT 9007199254740993 AS rowid').first(),error=>error instanceof ApiError&&error.status===503);
});

test('empty batches and foreign statements cannot execute another client writes',async t=>{
 const {db}=await fixture(t,{migrate:false}),{db:other}=await fixture(t,{migrate:false});
 assert.deepEqual(await db.batch([]),[]);
 await assert.rejects(db.batch([other.prepare('CREATE TABLE forbidden(id)')]),/same database/i);
 assert.equal(await db.prepare("SELECT name FROM sqlite_master WHERE name='forbidden'").first(),null);
});

test('batch submits all statements once through the same client in write mode',async t=>{
 const {client}=await fixture(t,{migrate:false});
 let batchCalls=0;
 const boundary={
  execute(){assert.fail('batch must not execute statements individually');},
  batch(statements,mode){
   batchCalls++;assert.equal(mode,'write');assert.equal(statements.length,3);
   return client.batch(statements,mode);
  },
 };
 const db=createLibsqlDatabase(boundary);
 const result=await db.batch([db.prepare('CREATE TABLE atomic(value INTEGER)'),query(db,'INSERT INTO atomic VALUES (?)',12),db.prepare('SELECT value FROM atomic')]);
 assert.equal(batchCalls,1);assert.deepEqual(result[2].results,[{value:12}]);
 assert.deepEqual((await client.execute('SELECT value FROM atomic')).rows.map(row=>Number(row.value)),[12]);
});

test('all six original migrations enforce Release Gate, role and organization guards',async t=>{
 const {db}=await fixture(t);await lot(db);
 await assert.rejects(approve(db),/GATE_/);
 assert.equal(await db.prepare('SELECT release_status FROM lots').first('release_status'),'NOT_READY');
 await assert.rejects(qc(db,'L1','op'),/ROLE_QC/);
 await ready(db,'L2');
 await assert.rejects(approve(db,'L2','op'),/ROLE_RELEASE/);
 await assert.rejects(approve(db,'L2','other-user'),/ROLE_RELEASE/);
 await assert.rejects(db.batch(blendStatements(db,[['L2',10]],'bad-role','qc')),/ROLE_BLEND/);
 assert.equal(await db.prepare('SELECT count(*) n FROM blend_batches').first('n'),0);
});

test('multi-input blend commits exact stock deductions and preserves release evidence',async t=>{
 const {db}=await fixture(t);await ready(db);await ready(db,'L2');
 const result=await db.batch(blendStatements(db,[['L1',60123],['L2',39877]],'valid'));
 assert.deepEqual(result.map(row=>row.meta.changes),[1,1,1]);
 assert.deepEqual((await db.prepare('SELECT available_grams FROM lots ORDER BY id').all()).results,[{available_grams:39877},{available_grams:60123}]);
 assert.equal(await db.prepare('SELECT count(*) n FROM blend_inputs WHERE release_id IS NOT NULL').first('n'),2);
});

test('failed second input rolls back first deduction, batch and audit insert',async t=>{
 const {db}=await fixture(t);await ready(db);await lot(db,'L2');
 const statements=blendStatements(db,[['L1',10000],['L2',10000]],'rollback');
 statements.splice(1,0,query(db,`INSERT INTO audit_logs(id,organization_id,entity_type,entity_id,action,actor_id) VALUES ('audit','org','batch','rollback','Create','op')`));
 await assert.rejects(db.batch(statements),/GATE_/);
 assert.equal(await db.prepare("SELECT available_grams FROM lots WHERE id='L1'").first('available_grams'),100000);
 assert.equal(await db.prepare('SELECT count(*) n FROM blend_batches').first('n'),0);
 assert.equal(await db.prepare('SELECT count(*) n FROM blend_inputs').first('n'),0);
 assert.equal(await db.prepare("SELECT count(*) n FROM audit_logs WHERE id='audit'").first('n'),0);
});

test('competing batches cannot overdraw stock or commit partial history',async t=>{
 const {db}=await fixture(t);await ready(db);
 const results=await Promise.allSettled([db.batch(blendStatements(db,[['L1',80000]],'competing-a')),db.batch(blendStatements(db,[['L1',80000]],'competing-b'))]);
 assert.equal(results.filter(result=>result.status==='fulfilled').length,1);
 assert.match(results.find(result=>result.status==='rejected').reason.message,/STOCK_EXCEEDED/);
 assert.equal(await db.prepare('SELECT available_grams FROM lots').first('available_grams'),20000);
 assert.equal(await db.prepare('SELECT count(*) n FROM blend_batches').first('n'),1);
 assert.equal(await db.prepare('SELECT count(*) n FROM blend_inputs').first('n'),1);
});

test('new failed QC revokes release and immutable audit and approval history survive',async t=>{
 const {db}=await fixture(t);await ready(db);
 await db.batch(blendStatements(db,[['L1',10000]],'existing'));
 await qc(db,'L1','qc','FAILED');
 assert.equal(await db.prepare('SELECT release_status FROM lots').first('release_status'),'BLOCKED');
 await assert.rejects(db.batch(blendStatements(db,[['L1',1000]],'blocked')),/GATE_/);
 await query(db,`INSERT INTO audit_logs(id,organization_id,entity_type,entity_id,action,actor_id) VALUES ('history','org','lot','L1','Checked','qc')`).run();
 await assert.rejects(db.prepare("UPDATE audit_logs SET action='changed' WHERE id='history'").run(),/HISTORY_IMMUTABLE/);
 await assert.rejects(db.prepare("DELETE FROM audit_logs WHERE id='history'").run(),/HISTORY_IMMUTABLE/);
 await assert.rejects(db.prepare('DELETE FROM release_decisions').run(),/HISTORY_IMMUTABLE/);
 assert.equal(await db.prepare('SELECT count(*) n FROM blend_inputs').first('n'),1);
 assert.equal(await db.prepare('SELECT decision FROM release_decisions').first('decision'),'RELEASED');
});

test('control-start migration rechecks role and creates immutable evidence while revoking release',async t=>{
 const {db}=await fixture(t);await ready(db);
 const start=actor=>query(db,`INSERT INTO qc_start_events(id,organization_id,lot_id,actor_id) VALUES (?,'org','L1',?)`,crypto.randomUUID(),actor).run();
 await assert.rejects(start('op'),/ROLE_CONTROL/);
 await start('qc');
 assert.deepEqual(await db.prepare('SELECT qc_status,release_status FROM lots').first(),{qc_status:'PENDING',release_status:'NOT_READY'});
 await assert.rejects(start('qc'),/CONTROL_PENDING/);
 assert.equal(await db.prepare("SELECT count(*) n FROM audit_logs WHERE action='START_CONTROL'").first('n'),1);
 await assert.rejects(db.prepare('DELETE FROM qc_start_events').run(),/HISTORY_IMMUTABLE/);
 assert.equal(await db.prepare('SELECT count(*) n FROM qc_start_events').first('n'),1);
});

test('constraint identifiers remain actionable without provider details',async t=>{
 const {db}=await fixture(t);await lot(db);
 await assert.rejects(lot(db),error=>error.message==='UNIQUE constraint failed: lots.organization_id, lots.code');
 await assert.rejects(db.prepare('UPDATE lots SET available_grams=-1').run(),error=>/CHECK constraint failed: stock_nonnegative/.test(error.message)&&!error.message.includes('SQLITE_'));
});

test('provider failures return a sanitized 503 and are never retried',async()=>{
 assert.equal(typeof createLibsqlDatabase,'function');
 let calls=0;
 const fail=async()=>{calls++;throw new Error('fetch failed https://private.example?authToken=secret ROLE_FAKE');};
 const db=createLibsqlDatabase({execute:fail,batch:fail});
 for(const operation of [()=>db.prepare('SELECT 1').first(),()=>db.prepare('SELECT 1').all(),()=>db.prepare('INSERT INTO hidden VALUES (?)').bind('secret').run(),()=>db.batch([db.prepare('SELECT 1')])]){
  await assert.rejects(operation(),error=>error instanceof ApiError&&error.status===503&&!/private|secret|ROLE_FAKE|hidden/.test(error.message));
 }
 assert.equal(calls,4);
});
