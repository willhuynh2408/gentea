import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@libsql/client';
import {readFileSync,readdirSync} from 'node:fs';
import {componentLoader} from './helpers/public-offline-harness.mjs';
import {provisionOrganization} from '../scripts/provision-organization.mjs';

const env={TURSO_DATABASE_URL:'libsql://database.turso.io',TURSO_AUTH_TOKEN:'test-database-token',BLOB_READ_WRITE_TOKEN:'test-private-token'};
function fixture(t){
 const client=createClient({url:'file::memory:',intMode:'number'});t.after(()=>client.close());return client;
}
async function schema(client){for(const file of readdirSync('drizzle').filter(name=>name.endsWith('.sql')).sort())await client.executeMultiple(readFileSync('drizzle/'+file,'utf8'));}
function modules(settings={},client,extra={}){
 const files=new Map(),calls=[];
 const sdk={
  async put(key,bytes,options){calls.push({method:'put',key,options});if(files.has(key))throw new Error('Already exists');files.set(key,new Uint8Array(await bytes.arrayBuffer()));return {pathname:key};},
  async get(key,options){calls.push({method:'get',key,options});return files.has(key)?{statusCode:200,stream:new Response(files.get(key)).body}:null;},
  async del(key,options){calls.push({method:'del',key,options});files.delete(key);},
 };
 const loader=componentLoader({globals:{process:{env:settings},Headers,AbortSignal,Uint8Array,ArrayBuffer,TextEncoder,TextDecoder,setTimeout,clearTimeout,File,Blob},stubs:{'@libsql/client/http':{createClient:()=>client},'@vercel/blob':{...sdk,...extra}}});
 return {loader,files,calls,sdk:{...sdk,...extra}};
}
test('runtime has no storage by default; trusted bindings remain isolated across requests',async()=>{
 const {loader}=modules(),runtime=loader.load('lib/runtime.ts');assert.equal(runtime.getRuntimeBindings().DB,undefined);
 const result=await Promise.all(['first','second'].map(identity=>runtime.runWithRuntimeBindings({DB:{identity}},async()=>{await new Promise(resolve=>setTimeout(resolve,4));return runtime.getRuntimeBindings().DB.identity;})));
 assert.deepEqual(result,['first','second']);assert.equal(runtime.getRuntimeBindings().DB,undefined);
});
test('runtime accepts Turso and Blob settings and rejects partial or insecure database configuration',async t=>{
 const client=fixture(t);await schema(client);const {loader}=modules(env,client);assert.ok(loader.load('lib/runtime.ts').getRuntimeBindings().DB);
 for(const settings of [{TURSO_AUTH_TOKEN:'only-one'},{...env,TURSO_DATABASE_URL:'http://database.turso.io'},{...env,TURSO_DATABASE_URL:'file:/tmp/ephemeral.db'},{...env,TURSO_DATABASE_URL:'https://user:password@database.turso.io'}]){
  assert.throws(()=>modules(settings,client).loader.load('lib/runtime.ts').getRuntimeBindings(),error=>error.status===503);
 }
});
test('private document adapter never creates public URLs, retains path keys and streams authenticated reads',async()=>{
 const context=modules(),{createPrivateBlobBucket}=context.loader.load('lib/vercel-blob.ts'),bucket=createPrivateBlobBucket('secret',context.sdk);
 await bucket.put('org/lot/file',new Uint8Array([37,80,68,70]),{httpMetadata:{contentType:'application/pdf'}});
 assert.equal(context.calls[0].options.access,'private');assert.equal(context.calls[0].options.addRandomSuffix,false);assert.equal(context.calls[0].options.allowOverwrite,false);
 assert.equal(context.calls[0].options.token,'secret');assert.equal(context.calls[0].options.contentType,'application/pdf');
 const object=await bucket.get('org/lot/file');assert.deepEqual([...new Uint8Array(await new Response(object.body).arrayBuffer())],[37,80,68,70]);assert.equal(context.calls[1].options.useCache,false);
 await bucket.delete('org/lot/file');assert.equal(await bucket.get('org/lot/file'),null);
});
test('private document errors redact credentials and invalid paths never reach the provider',async()=>{
 let calls=0;const context=modules({},undefined,{put:async()=>{calls++;throw new Error('secret-token');}}),{createPrivateBlobBucket}=context.loader.load('lib/vercel-blob.ts'),bucket=createPrivateBlobBucket('secret-token',context.sdk);
 await assert.rejects(bucket.put('org/lot/file',new Uint8Array([1])),error=>error.status===503&&!error.message.includes('secret-token'));
 for(const key of ['../file','https://attacker.test/file','org//file','org/../file'])await assert.rejects(bucket.get(key),error=>error.status===503);
 assert.equal(calls,1);
});
test('API route imports without a provider runtime and absent storage gives safe 503',async()=>{
 const {GET}=modules().loader.load('app/api/[...path]/route.ts');const response=await GET(new Request('http://localhost/api/state'));assert.equal(response.status,503);assert.match((await response.json()).error,/cấu hình/i);
});
test('an indeterminate database commit never deletes a referenced private document',async t=>{
 const client=fixture(t);await schema(client);const context=modules(env,client),server=context.loader.load('lib/server.ts'),{createLibsqlDatabase}=context.loader.load('lib/libsql-database.ts');
 const db=createLibsqlDatabase(client);await client.executeMultiple("INSERT INTO organizations(id,name,is_demo) VALUES ('o','Org',0);INSERT INTO users(id,organization_id,name,role) VALUES ('u','o','Owner','ADMIN');");
 const actor={id:'u',organization_id:'o',role:'ADMIN',name:'Owner',is_demo:0},lot=await server.createLot(db,actor,{code:'UPLOAD-1',tea_type:'Tea',supplier:'Supplier',origin:'Region',received_at:'2026-11-06',weight:10});
 const form=new FormData();form.set('file',new Blob(['%PDF-1.4\n%%EOF'],{type:'application/pdf'}),'evidence.pdf');
 const uncertain={prepare:sql=>db.prepare(sql),async batch(items){await db.batch(items);throw new server.ApiError(503,'Response lost after commit');}};
 let deletes=0;const files=new Set(),bucket={async put(key){files.add(key);},async delete(key){deletes++;files.delete(key);}};
 await assert.rejects(server.uploadDocument(uncertain,bucket,actor,lot.id,new Request('https://app.test/api/upload',{method:'POST',body:form})),error=>error.status===503);
 assert.equal((await client.execute('SELECT count(*) n FROM documents')).rows[0].n,1);assert.equal(deletes,0);assert.equal(files.size,1);
});
test('a confirmed transaction constraint failure still cleans up the unused uploaded file',async t=>{
 const client=fixture(t);await schema(client);const context=modules(env,client),server=context.loader.load('lib/server.ts'),{createLibsqlDatabase}=context.loader.load('lib/libsql-database.ts');
 const db=createLibsqlDatabase(client);await client.executeMultiple("INSERT INTO organizations(id,name,is_demo) VALUES ('o','Org',0);INSERT INTO users(id,organization_id,name,role) VALUES ('u','o','Owner','ADMIN'),('backup','o','Backup','ADMIN');");
 const actor={id:'u',organization_id:'o',role:'ADMIN',name:'Owner',is_demo:0},lot=await server.createLot(db,actor,{code:'UPLOAD-2',tea_type:'Tea',supplier:'Supplier',origin:'Region',received_at:'2026-11-06',weight:10});
 const form=new FormData();form.set('file',new Blob(['%PDF-1.4\n%%EOF'],{type:'application/pdf'}),'evidence.pdf');let deletes=0;
 const bucket={async put(){await client.execute("UPDATE users SET active=0 WHERE id='u'");},async delete(){deletes++;}};
 await assert.rejects(server.uploadDocument(db,bucket,actor,lot.id,new Request('https://app.test/api/upload',{method:'POST',body:form})));
 assert.equal((await client.execute('SELECT count(*) n FROM documents')).rows[0].n,0);assert.equal(deletes,1);
});
test('public registration stays closed in production and test mode without changing tenant data',async t=>{
 const client=fixture(t);await schema(client);
 for(const mode of ['production','test']){
  const api=modules({...env,GIU_ENVIRONMENT:mode},client).loader.load('app/api/[...path]/route.ts');
  const response=await api.POST(new Request('https://app.test/api/auth/register?environment=test',{
   method:'POST',headers:{Origin:'https://app.test','Content-Type':'application/json','X-Test-Mode':'true'},
   body:JSON.stringify({name:'Owner',organization:'Database QA',email:'owner@example.test',password:'Long-test-password-123',environment:'test'}),
  }));
  assert.equal(response.status,404);
  assert.equal(response.headers.get('set-cookie'),null);
 }
 for(const table of ['organizations','users','audit_logs','sessions']){
  assert.equal((await client.execute(`SELECT count(*) n FROM ${table}`)).rows[0].n,0);
 }
});
test('provisioned owners can sign in and real libSQL supports documents, QC, release, multi-input blending and trace',async t=>{
 const client=fixture(t);await schema(client);const context=modules(env,client),api=context.loader.load('app/api/[...path]/route.ts');let cookie='';
 async function call(path,method='GET',body,status=200){
  const form=body instanceof FormData,request=new Request('https://app.test/api'+path,{method,headers:{Origin:'https://app.test',...(cookie?{Cookie:cookie}:{}),...(body===undefined||form?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:form?body:JSON.stringify(body)});
  const response=await api[method](request),text=await response.text();assert.equal(response.status,status,method+' '+path+': '+text);
  const next=response.headers.get('set-cookie');if(next)cookie=next.split(';')[0];return JSON.parse(text);
 }
 const owner={name:'Owner',organization:'Database QA',email:'owner@example.test',password:'Long-test-password-123'};
 const {ownerId}=await provisionOrganization(client,owner,'test');
 await assert.rejects(provisionOrganization(client,owner,'test'),/already in use/);
 assert.equal((await client.execute('SELECT count(*) n FROM organizations')).rows[0].n,1);
 assert.equal((await client.execute('SELECT count(*) n FROM sessions')).rows[0].n,0);
 const audit=await client.execute("SELECT actor_id,new_value FROM audit_logs WHERE action='ORGANIZATION_PROVISIONED'");
 assert.equal(audit.rows[0].actor_id,ownerId);
 assert.deepEqual(JSON.parse(audit.rows[0].new_value),{name:owner.organization,provisioned_by:'test'});
 const wrong=await call('/auth/login','POST',{email:owner.email,password:'wrong-password'},401);
 const unknown=await call('/auth/login','POST',{email:'unknown@example.test',password:'wrong-password'},401);
 assert.deepEqual(unknown,wrong);
 await call('/auth/login','POST',{email:owner.email,password:owner.password});
 assert.equal((await call('/state')).lots.length,0);const lots=[];
 for(let i=0;i<2;i++){
  const lot=await call('/lots','POST',{code:'LOT-'+i,tea_type:'Green',supplier:'Supplier',origin:'Region',received_at:'2026-11-06',weight:10},201);lots.push(lot.id);
  await call('/lots/'+lot.id+'/start-control','POST',{},201);await call('/lots/'+lot.id+'/decision','POST',{decision:'RELEASED',reason:'Missing documents'},409);
  const form=new FormData();form.set('document_type','SOURCE');form.set('file',new Blob(['%PDF-1.4\n%%EOF'],{type:'application/pdf'}),'evidence.pdf');
  const document=await call('/lots/'+lot.id+'/documents','POST',form,201);await call('/documents/'+document.id+'/verify','POST',{});
  await call('/lots/'+lot.id+'/qc','POST',{moisture:5,sensory:true,contaminants:true,note:'Checked'},201);
  await call('/lots/'+lot.id+'/decision','POST',{decision:'RELEASED',reason:'Evidence checked'},201);
 }
 const blend=await call('/blends','POST',{code:'BATCH-1',name:'Batch',produced_on:'2026-11-06',inputs:[{lot_id:lots[0],weight:2},{lot_id:lots[1],weight:3}]},201);
 const state=await call('/state');assert.equal(state.lots.find(l=>l.id===lots[0]).available_grams,8000);assert.equal(state.lots.find(l=>l.id===lots[1]).available_grams,7000);assert.equal(state.inputs.filter(i=>i.batch_id===blend.id).length,2);
 const share=await call('/trace-shares','POST',{entity_type:'batch',entity_id:blend.id}),token=new URL(share.url).pathname.split('/').at(-1);
 assert.equal((await call('/public-trace/'+token)).inputs.length,2);
 await call('/lots/'+lots[1]+'/qc','POST',{moisture:12,sensory:true,contaminants:true,note:'Recheck fails'},201);
 await call('/blends','POST',{code:'DENIED',name:'Denied',produced_on:'2026-11-06',inputs:[{lot_id:lots[0],weight:1},{lot_id:lots[1],weight:1}]},409);
 const final=await call('/state');assert.equal(final.lots.find(l=>l.id===lots[0]).available_grams,8000);assert.equal(final.batches.length,1);assert.equal(context.files.size,2);
});
