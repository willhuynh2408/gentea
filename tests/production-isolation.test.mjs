import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {componentLoader} from './helpers/public-offline-harness.mjs';
import {sqliteD1} from './helpers/sqlite-d1.mjs';

const loader=componentLoader({globals:{TextEncoder,TextDecoder,btoa,atob,setTimeout,clearTimeout}});
const {currentUser,requireUser,openDemo,newSession}=loader.load('lib/server.ts');
const {handlePublicSharing,handleSharing}=loader.load('lib/sharing.ts');
const {handleIntegrationPublic,handleIntegrations}=loader.load('lib/integrations.ts');
function fixture(t){
 const sqlite=new DatabaseSync(':memory:');t.after(()=>sqlite.close());sqlite.exec('PRAGMA foreign_keys=ON');
 for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sqlite.exec(readFileSync('drizzle/'+file,'utf8'));
 if(!sqlite.prepare("SELECT 1 FROM sqlite_master WHERE name='operation_current_inputs'").get())sqlite.exec(readFileSync('db/operations-guards.sql','utf8'));
 sqlite.exec(`INSERT INTO organizations(id,name,is_demo) VALUES ('real','Real organization',0),('synthetic','Synthetic organization',1);
 INSERT INTO users(id,organization_id,name,role) VALUES ('real-admin','real','Real owner','ADMIN'),('synthetic-admin','synthetic','Synthetic owner','ADMIN');
 INSERT INTO suppliers(id,organization_id,name,region) VALUES ('real-supplier','real','Supplier','Region'),('synthetic-supplier','synthetic','Supplier','Region');
 INSERT INTO lots(id,organization_id,code,tea_type,supplier,origin,received_at,initial_grams,available_grams,created_by) VALUES ('real-lot','real','REAL-1','Tea','Supplier','Region','2026-11-06',1000,1000,'real-admin'),('synthetic-lot','synthetic','SYNTHETIC-1','Tea','Supplier','Region','2026-11-06',1000,1000,'synthetic-admin');`);
 return {sqlite,db:sqliteD1(sqlite)};
}
const actor=org=>({id:org+'-admin',organization_id:org,name:'Owner',role:'ADMIN',roles:['ADMIN'],active:1,is_demo:org==='synthetic'?1:0,organization_name:org});
function request(path,{method='GET',body,cookie,token,headers={}}={}){return new Request('https://giu-lo.test/api/'+path,{method,headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(cookie?{Cookie:cookie}:{}),...(token?{Authorization:'Bearer '+token}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});}
async function cookieFor(db,id){const response=await newSession(db,request('auth/login'),id);return response.headers.get('Set-Cookie').split(';')[0];}
const count=(sqlite,table)=>sqlite.prepare(`SELECT count(*) n FROM ${table}`).get().n;

test('existing synthetic sessions fail closed while real sessions retain identity and role checks',async t=>{
 const {db}=fixture(t),real=await cookieFor(db,'real-admin'),synthetic=await cookieFor(db,'synthetic-admin');
 assert.equal((await currentUser(db,request('state',{cookie:real}))).organization_id,'real');
 assert.equal(await currentUser(db,request('state',{cookie:synthetic})),null);
 assert.equal(await currentUser(db,request('state',{cookie:synthetic}),false),null);
 assert.equal((await currentUser(db,request('state',{cookie:synthetic}),true)).is_demo,1);
 await assert.rejects(requireUser(db,request('state',{cookie:synthetic})),{status:401});
 assert.equal((await requireUser(db,request('state',{cookie:synthetic}),['ADMIN'],true)).id,'synthetic-admin');
 assert.equal((await requireUser(db,request('state',{cookie:real}),['ADMIN'])).id,'real-admin');
 await assert.rejects(requireUser(db,request('state',{cookie:real}),['QC']),{status:403});
});

test('default demo entry is 404 before parsing or seeding and client flags cannot enable it',async t=>{
 const {db,sqlite}=fixture(t);const before=['organizations','users','lots','sessions'].map(table=>count(sqlite,table));
 for(const headers of [{},{'X-Giu-Environment':'test','X-Test-Mode':'true'}]){
  await assert.rejects(openDemo(db,request('session',{method:'POST',body:{role:'ADMIN',environment:'test',allowTestData:true},headers})),{status:404});
 }
 await assert.rejects(openDemo(db,new Request('https://giu-lo.test/api/session',{method:'POST',body:'invalid json'})),{status:404});
 assert.deepEqual(['organizations','users','lots','sessions'].map(table=>count(sqlite,table)),before);
});

test('explicit test mode seeds synthetic organization and switches roles in that same organization',async t=>{
 const {db,sqlite}=fixture(t);const before=count(sqlite,'organizations');
 const first=await openDemo(db,request('session',{method:'POST',body:{role:'ADMIN'}}),true);
 const cookie=first.headers.get('Set-Cookie').split(';')[0],admin=await currentUser(db,request('state',{cookie}),true);
 assert.equal(first.status,200);assert.equal(admin.is_demo,1);assert.equal(admin.role,'ADMIN');assert.equal(count(sqlite,'organizations'),before+1);
 assert.ok(sqlite.prepare('SELECT count(*) n FROM lots WHERE organization_id=?').get(admin.organization_id).n>0);
 const second=await openDemo(db,request('session',{method:'POST',cookie,body:{role:'QC'}}),true);
 const switched=await currentUser(db,request('state',{cookie:second.headers.get('Set-Cookie').split(';')[0]}),true);
 assert.equal(switched.organization_id,admin.organization_id);assert.equal(switched.role,'QC');assert.equal(count(sqlite,'organizations'),before+1);
 assert.equal(await currentUser(db,request('state',{cookie:second.headers.get('Set-Cookie').split(';')[0]})),null);
 const realCookie=await cookieFor(db,'real-admin');await assert.rejects(openDemo(db,request('session',{method:'POST',cookie:realCookie,body:{role:'QC'}}),true),{status:403});
});

async function publicLinks(db,org){
 const u=actor(org);
 const portal=await (await handleSharing(db,u,request(`suppliers/${org}-supplier/portal`,{method:'POST',body:{}}),['suppliers',org+'-supplier','portal'])).json();
 const trace=await (await handleSharing(db,u,request('trace-shares',{method:'POST',body:{entity_type:'lot',entity_id:org+'-lot'}}),['trace-shares'])).json();
 return {portal:new URL(portal.url).pathname.split('/').at(-1),trace:new URL(trace.url).pathname.split('/').at(-1)};
}
test('historical synthetic portal, trace and QR links are denied by default; real public links work',async t=>{
 const {db}=fixture(t);
 for(const org of ['real','synthetic']){
  const links=await publicLinks(db,org);
  for(const parts of [['portal',links.portal],['public-trace',links.trace],['public-trace',links.trace,'qr']]){
   const invoke=allow=>handlePublicSharing(db,request(parts.join('/')),parts,allow);
   if(org==='synthetic')await assert.rejects(invoke(undefined),{status:404});
   else assert.equal((await invoke(undefined)).status,200);
   const response=await invoke(true);assert.equal(response.status,200);
   if(parts[2]==='qr')assert.match(response.headers.get('Content-Type'),/image\/svg\+xml/);
   else if(parts[0]==='public-trace')assert.equal((await response.json()).code,org==='real'?'REAL-1':'SYNTHETIC-1');
  }
 }
});

test('synthetic portal writes are blocked before creating intake while explicit test mode and real portals work',async t=>{
 const {db,sqlite}=fixture(t);const payload={code:'INTAKE-1',tea_type:'Tea',origin:'Region',received_at:'2026-11-06',weight:1};
 for(const org of ['real','synthetic']){
  const {portal}=await publicLinks(db,org),parts=['portal',portal];
  const invoke=allow=>handlePublicSharing(db,request(parts.join('/'),{method:'POST',body:payload}),parts,allow);
  if(org==='synthetic'){const before=count(sqlite,'supplier_intakes');await assert.rejects(invoke(undefined),{status:404});assert.equal(count(sqlite,'supplier_intakes'),before);}
  assert.equal((await invoke(org==='synthetic'?true:undefined)).status,201);
 }
});

test('existing synthetic bearer API keys fail closed while real keys retain scoped export',async t=>{
 const {db}=fixture(t);
 for(const org of ['real','synthetic']){
  const key=await (await handleIntegrations(db,actor(org),request('integrations/keys',{method:'POST',body:{name:'Existing integration',scope:'READ'}}),['integrations','keys'])).json();
  const invoke=allow=>handleIntegrationPublic(db,request('integration/v1/export',{token:key.secret}),['integration','v1','export'],allow);
  if(org==='synthetic')await assert.rejects(invoke(undefined),{status:401});
  else assert.equal((await invoke(undefined)).status,200);
  const exported=await (await invoke(true)).json();assert.equal(exported.organization.id,org);assert.equal(exported.lots.length,1);
 }
});
