import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import ts from 'typescript';
const compile=source=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64');
const types=compile(readFileSync('lib/types.ts','utf8'));
const source=readFileSync('lib/server.ts','utf8').replace(/from ['"]\.\/types['"]/g,`from '${types}'`);
const {newSession}=await import(compile(source));
function fixture(){const sqlite=new DatabaseSync(':memory:');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sqlite.exec(readFileSync('drizzle/'+f,'utf8'));sqlite.exec(`INSERT INTO organizations(id,name,is_demo) VALUES ('org','QA',0); INSERT INTO users(id,organization_id,name,role,email,password_hash) VALUES ('u','org','QA','ADMIN','qa@example.test','NEW-HASH');`);
 return {sqlite,db:{prepare(sql){return {bind(...args){return {sql,args};}}},async batch(statements){sqlite.exec('BEGIN');try{const results=statements.map(s=>{const r=sqlite.prepare(s.sql).run(...s.args);return {meta:{changes:r.changes},results:[]};});sqlite.exec('COMMIT');return results;}catch(e){sqlite.exec('ROLLBACK');throw e;}}}};
}
test('session insertion refuses a password changed since login verification',async()=>{const {sqlite,db}=fixture();await assert.rejects(newSession(db,new Request('https://giu-lo.test/api/auth/login'),'u','OLD-HASH'),/mật khẩu|thay đổi|đăng nhập/i);assert.equal(sqlite.prepare('SELECT count(*) n FROM sessions').get().n,0);sqlite.close();});
test('unchanged verified credentials can establish a session with protected cookie',async()=>{const {sqlite,db}=fixture();const r=await newSession(db,new Request('https://giu-lo.test/api/auth/login'),'u','NEW-HASH');assert.equal(sqlite.prepare('SELECT count(*) n FROM sessions').get().n,1);assert.match(r.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);assert.match(r.headers.get('set-cookie'),/Secure/);sqlite.close();});
