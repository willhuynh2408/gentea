import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync, existsSync } from 'node:fs';

function fixture() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys=ON');
  assert.ok(existsSync('drizzle'), 'persistent schema migration must exist');
  for (const f of readdirSync('drizzle').filter(f => f.endsWith('.sql')).sort()) db.exec(readFileSync(`drizzle/${f}`, 'utf8'));
  db.exec(`INSERT INTO organizations(id,name) VALUES ('org','Demo'),('other','Other');
  INSERT INTO users(id,organization_id,name,role) VALUES ('admin','org','Admin','ADMIN'),('qc','org','QC','QC'),('op','org','Operator','OPERATOR'),('other-user','other','Other','ADMIN');`);
  return db;
}
function lot(db,id='L1',grams=100000) {
  db.prepare(`INSERT INTO lots(id,organization_id,code,tea_type,supplier,origin,received_at,initial_grams,available_grams,created_by) VALUES (?,'org',?,'Trà xanh','HTX','Thái Nguyên','2026-11-05',?,?,'op')`).run(id,id,grams,grams);
}
function evidence(db,id='L1') {
  db.prepare(`INSERT INTO documents(id,lot_id,organization_id,name,mime,size,storage_key,uploaded_by) VALUES (?,?,'org','Nguồn gốc.pdf','application/pdf',100,'demo','op')`).run('doc'+id,id);
  db.prepare(`UPDATE documents SET verified=1,verified_by='qc' WHERE lot_id=?`).run(id);
  qc(db,id);
}
function qc(db,id='L1',result='PASSED',actor='qc') {
  db.prepare(`INSERT INTO qc_checks(id,lot_id,organization_id,moisture,sensory,contaminants,result,note,checked_by) VALUES (?,?,'org',5,1,1,?,'Minh họa',?)`).run(crypto.randomUUID(),id,result,actor);
}
function approve(db,id='L1',actor='qc') {
  db.prepare(`INSERT INTO release_decisions(id,lot_id,organization_id,decision,reason,decided_by) VALUES (?,?,'org','RELEASED','Đã kiểm tra',?)`).run('release'+id,id,actor);
}
function batch(db,inputs,actor='op',code=crypto.randomUUID()) {
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`INSERT INTO blend_batches(id,organization_id,code,name,produced_on,total_grams,created_by) VALUES (?,'org',?,'Trà phối','2026-11-05',?,?)`).run(code,code,inputs.reduce((s,i)=>s+i[1],0),actor);
    for (const [id,weight] of inputs) db.prepare(`INSERT INTO blend_inputs(id,batch_id,lot_id,organization_id,grams,release_id) VALUES (?,?,?,'org',?,?)`).run(crypto.randomUUID(),code,id,weight,'release'+id);
    db.exec('COMMIT');
  } catch(e) { db.exec('ROLLBACK');throw e; }
  return code;
}
test('release rejects missing evidence even if requested directly',()=>{const d=fixture();lot(d);assert.throws(()=>approve(d),/GATE/);assert.equal(d.prepare('SELECT release_status FROM lots').get().release_status,'NOT_READY');});
test('operator cannot approve or record QC; QC cannot create blends',()=>{const d=fixture();lot(d);evidence(d);assert.throws(()=>approve(d,'L1','op'),/ROLE/);assert.throws(()=>qc(d,'L1','PASSED','op'),/ROLE/);approve(d);assert.throws(()=>batch(d,[['L1',10]],'qc'),/ROLE/);});
test('valid multi-input blend deducts exact integer stock and preserves approval',()=>{const d=fixture();for(const id of ['L1','L2']){lot(d,id);evidence(d,id);approve(d,id);}batch(d,[['L1',60123],['L2',39877]]);assert.deepEqual(d.prepare('SELECT available_grams FROM lots ORDER BY id').all().map(x=>x.available_grams),[39877,60123]);assert.equal(d.prepare('SELECT count(*) AS n FROM blend_inputs WHERE release_id IS NOT NULL').get().n,2);});
test('unapproved second input rolls back entire blend and first stock deduction',()=>{const d=fixture();lot(d);evidence(d);approve(d);lot(d,'L2');assert.throws(()=>batch(d,[['L1',10000],['L2',10000]]),/GATE/);assert.equal(d.prepare('SELECT available_grams FROM lots WHERE id=?').get('L1').available_grams,100000);assert.equal(d.prepare('SELECT count(*) AS n FROM blend_batches').get().n,0);});
test('overdraw and successive competing requests cannot produce negative inventory',()=>{const d=fixture();lot(d);evidence(d);approve(d);batch(d,[['L1',80000]]);assert.throws(()=>batch(d,[['L1',30000]]),/STOCK/);assert.equal(d.prepare('SELECT available_grams FROM lots').get().available_grams,20000);});
test('new failed QC revokes release and retains prior batch history',()=>{const d=fixture();lot(d);evidence(d);approve(d);batch(d,[['L1',10000]]);qc(d,'L1','FAILED');assert.equal(d.prepare('SELECT release_status FROM lots').get().release_status,'BLOCKED');assert.throws(()=>batch(d,[['L1',1000]]),/GATE/);assert.equal(d.prepare('SELECT count(*) AS n FROM blend_inputs').get().n,1);assert.equal(d.prepare('SELECT decision FROM release_decisions').get().decision,'RELEASED');});
test('new source document invalidates existing approval',()=>{const d=fixture();lot(d);evidence(d);approve(d);d.exec(`INSERT INTO documents(id,lot_id,organization_id,name,mime,size,storage_key,uploaded_by) VALUES ('replacement','L1','org','new.pdf','application/pdf',1,'demo','op')`);assert.equal(d.prepare('SELECT release_status FROM lots').get().release_status,'NOT_READY');assert.throws(()=>batch(d,[['L1',1000]]),/GATE/);});
test('cross-organization actor and duplicate inputs are rejected by database',()=>{const d=fixture();lot(d);evidence(d);assert.throws(()=>approve(d,'L1','other-user'),/ROLE/);approve(d);assert.throws(()=>batch(d,[['L1',1000],['L1',1000]]),/UNIQUE/);assert.equal(d.prepare('SELECT available_grams FROM lots').get().available_grams,100000);});
test('zero and negative input weights are rejected',()=>{const d=fixture();lot(d);evidence(d);approve(d);for(const w of [0,-100])assert.throws(()=>batch(d,[['L1',w]]));});
test('fully consumed lots no longer claim current release eligibility',()=>{const d=fixture();lot(d);evidence(d);approve(d);batch(d,[['L1',100000]]);const l=d.prepare('SELECT available_grams,release_status FROM lots').get();assert.equal(l.available_grams,0);assert.equal(l.release_status,'NOT_READY');assert.equal(d.prepare('SELECT decision FROM release_decisions').get().decision,'RELEASED');});
