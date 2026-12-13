import {test} from 'node:test';
import assert from 'node:assert/strict';
import {provisionQA} from './helpers/provision-qa.mjs';

const production=process.env.PRODUCTION_TEST_BASE_URL??'http://127.0.0.1:8788';
const testMode=process.env.TEST_MODE_BASE_URL??'http://127.0.0.1:8789';
let checks=0;
async function call(base,path,{method='GET',body,cookie,token,headers={}}={},expected=200){
 const response=await fetch(base+'/api'+path,{method,headers:{Origin:base,...(cookie?{Cookie:cookie}:{}),...(token?{Authorization:'Bearer '+token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
 // Consume every body, including rejected writes and SVG responses.
 const text=await response.text();assert.equal(response.status,expected,`${method} ${path.split('/').slice(0,2).join('/')}: unexpected HTTP ${response.status}`);checks++;
 let json;try{json=JSON.parse(text);}catch{}
 return {json,text,cookie:response.headers.get('Set-Cookie')?.split(';')[0],type:response.headers.get('Content-Type')};
}
const lotInput=code=>({code,tea_type:'Tea',supplier:'Supplier',origin:'Region',received_at:'2026-11-06',weight:1});

test('production Worker isolates synthetic data stored by explicit test Worker',async t=>{
 const suffix=crypto.randomUUID().slice(0,8).toUpperCase();
 const seeded=await call(testMode,'/session',{method:'POST',body:{role:'ADMIN'}});
 const cookie=seeded.cookie;assert.ok(cookie);
 const initial=await call(testMode,'/state',{cookie});assert.equal(initial.json.user.is_demo,1);assert.ok(initial.json.lots.length>0);
 const organizationId=initial.json.user.organization_id;

 await t.test('synthetic session works only in explicit test Worker',async()=>{
  const session=await call(production,'/session',{cookie});assert.equal(session.json.user,null);
  await call(production,'/state',{cookie},401);
  await call(production,'/lots',{method:'POST',cookie,body:lotInput('BLOCKED-'+suffix)},401);
  await call(production,'/session',{method:'POST',cookie,body:{role:'QC'}},404);
  const after=await call(testMode,'/state',{cookie});assert.equal(after.json.user.organization_id,organizationId);assert.equal(after.json.lots.length,initial.json.lots.length);assert.equal(after.json.user.role,'ADMIN');
 });

 await t.test('headers, query and body cannot enable production seeding',async()=>{
  await call(production,'/session?environment=test&allowTestData=true',{method:'POST',body:{role:'ADMIN',environment:'test',allowTestData:true},headers:{'X-Giu-Environment':'test','X-Test-Mode':'true','GIU_ENVIRONMENT':'test'}},404);
  const anonymous=await call(production,'/session');assert.equal(anonymous.json.user,null);
 });

 const supplier=await call(testMode,'/suppliers',{method:'POST',cookie,body:{name:'Isolation '+suffix,region:'Region',contact_information:''}},201);
 const portal=await call(testMode,`/suppliers/${supplier.json.id}/portal`,{method:'POST',cookie,body:{}});
 const portalToken=new URL(portal.json.url).pathname.split('/').at(-1);
 const share=await call(testMode,'/trace-shares',{method:'POST',cookie,body:{entity_type:'lot',entity_id:initial.json.lots[0].id}});
 const traceToken=new URL(share.json.url).pathname.split('/').at(-1);

 await t.test('historical synthetic trace and QR are denied in production and available in test mode',async()=>{
  for(const path of ['/public-trace/'+traceToken,'/public-trace/'+traceToken+'/qr']){
   await call(production,path,{},404);
   const allowed=await call(testMode,path);
   if(path.endsWith('/qr')){assert.match(allowed.type,/image\/svg\+xml/);assert.match(allowed.text,/<svg/);}
   else assert.equal(allowed.json.code,initial.json.lots[0].code);
  }
 });

 await t.test('historical supplier portal cannot read or submit synthetic intake in production',async()=>{
  const path='/portal/'+portalToken;await call(production,path,{},404);
  await call(production,path,{method:'POST',body:lotInput('REJECTED-'+suffix)},404);
  const before=await call(testMode,path);assert.equal(before.json.requests.length,0);
  await call(testMode,path,{method:'POST',body:lotInput('ACCEPTED-'+suffix)},201);
  const after=await call(testMode,path);assert.equal(after.json.requests.length,1);assert.equal(after.json.requests[0].code,'ACCEPTED-'+suffix);
 });

 await t.test('historical synthetic bearer key exports only in explicit test mode',async()=>{
  const key=await call(testMode,'/integrations/keys',{method:'POST',cookie,body:{name:'Isolation '+suffix,scope:'READ'}},201);
  assert.ok(key.json.secret);
  await call(production,'/integration/v1/export',{token:key.json.secret},401);
  const allowed=await call(testMode,'/integration/v1/export',{token:key.json.secret});assert.equal(allowed.json.organization.id,organizationId);assert.equal(allowed.json.lots.length,initial.json.lots.length);
 });

 // Prove rejection of synthetic records did not disable real account API access.
 await t.test('real organization remains usable in production',async()=>{
  const owner={name:'Isolation owner',organization:'Isolation '+suffix,email:`isolation-${suffix.toLowerCase()}@example.test`,password:crypto.randomUUID()+'!aA1'};
  await call(production,'/auth/register',{method:'POST',body:owner},404);
  await call(testMode,'/auth/register',{method:'POST',body:owner},404);
  await provisionQA(owner);
  const session=await call(production,'/auth/login',{method:'POST',body:{email:owner.email,password:owner.password}});
  const realCookie=session.cookie;assert.ok(realCookie);
  const state=await call(production,'/state',{cookie:realCookie});assert.equal(state.json.user.is_demo,0);assert.equal(state.json.lots.length,0);
  await call(production,'/lots',{method:'POST',cookie:realCookie,body:lotInput('REAL-'+suffix)},201);
  const after=await call(production,'/state',{cookie:realCookie});assert.equal(after.json.lots.length,1);assert.equal(after.json.lots[0].code,'REAL-'+suffix);
 });
 console.log(`PASS: ${checks} HTTP status checks across production/test Worker isolation; all response bodies consumed.`);
});
