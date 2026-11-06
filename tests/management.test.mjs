import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {sqliteD1} from './helpers/sqlite-d1.mjs';
import {loadTS} from './helpers/load-ts.mjs';
const {handleManagement}=await loadTS('lib/management.ts');
const {reports}=await loadTS('lib/management.ts');
function fixture(){
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
 for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sql.exec(readFileSync('drizzle/'+f,'utf8'));
 sql.exec(`INSERT INTO organizations(id,name,is_demo) VALUES ('org','QA',0); INSERT INTO users(id,organization_id,name,role,roles_json) VALUES ('a','org','Admin A','ADMIN','["ADMIN"]'),('b','org','Admin B','ADMIN','["ADMIN"]');`);
 const actor={id:'a',organization_id:'org',name:'Admin A',role:'ADMIN',roles:['ADMIN'],is_demo:0,organization_name:'QA'};
 return {sql,db:sqliteD1(sql),actor};
}
test('stale Admin cannot regrant their own privileges after concurrent demotion',async()=>{const {sql,db,actor}=fixture();sql.exec(`UPDATE users SET role='OPERATOR',roles_json='["OPERATOR"]' WHERE id='a'`);const request=new Request('https://giu-lo.test/api/users/a',{method:'PATCH',body:JSON.stringify({name:'Admin A',roles:['ADMIN'],active:true})});await assert.rejects(handleManagement(db,actor,request,['users','a']),/ROLE|quyền/);assert.equal(sql.prepare('SELECT role FROM users WHERE id=?').get('a').role,'OPERATOR');sql.close();});
test('stale Admin cannot change QC settings after concurrent demotion',async()=>{const {sql,db,actor}=fixture();sql.exec(`UPDATE users SET role='OPERATOR',roles_json='["OPERATOR"]' WHERE id='a'`);const r=new Request('https://giu-lo.test/api/settings',{method:'PATCH',body:JSON.stringify({name:'Changed',moisture_max:5,required_document_types:['SOURCE'],criteria:[]})});await assert.rejects(handleManagement(db,actor,r,['settings']),/ROLE|quyền/);assert.equal(sql.prepare('SELECT name FROM organizations').get().name,'QA');sql.close();});
test('date reports include older audit events beyond state cap and use Vietnamese calendar dates',async()=>{
 const {sql,db,actor}=fixture();const insert=sql.prepare('INSERT INTO audit_logs(id,organization_id,entity_type,entity_id,action,actor_id,created_at) VALUES (?,\'org\',\'organization\',\'org\',\'QA event\',\'a\',?)');
 insert.run('old','2026-11-04T18:00:00.000Z');for(let i=0;i<305;i++)insert.run('new'+i,'2026-11-06T08:00:00.000Z');
 const report=await reports(db,actor,new URL('https://giu-lo.test/api/reports?from=2026-11-05&to=2026-11-05'));
 assert.equal(report.activities.length,1);assert.equal(report.activities[0].id,'old');assert.equal(report.summary.active_users,1);sql.close();
});
