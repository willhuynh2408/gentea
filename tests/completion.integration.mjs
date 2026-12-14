import assert from 'node:assert/strict';
import {test} from 'node:test';
import {provisionQA} from './helpers/provision-qa.mjs';
const base=process.env.TEST_BASE_URL??'http://127.0.0.1:5173';
let checks=0;
function client(bearer){let cookie='';return async(path,method='GET',body,expected=200)=>{
 const form=body instanceof FormData;
 const response=await fetch(base+'/api'+path,{method,headers:{Origin:base,...(cookie?{Cookie:cookie}:{}),...(bearer?{Authorization:'Bearer '+bearer}:{}),...(!form&&body!==undefined?{'Content-Type':'application/json'}:{})},body:body===undefined?undefined:form?body:JSON.stringify(body)});
 const next=response.headers.get('set-cookie');if(next)cookie=next.split(';')[0];
 const text=await response.text();let data;try{data=JSON.parse(text);}catch{data=text;}
 assert.ok([expected].flat().includes(response.status),`${method} ${path}: expected ${expected}; got ${response.status}: ${text.slice(0,500)}`);checks++;
 return data;
};}
const lot=(code,weight=20)=>({code,tea_type:'Green tea',supplier:'Integration supplier',origin:'Test origin',received_at:'2026-11-05',weight});
const password='Completion-test-2026!';
async function signInNewOwner(c,label){
 const email=`completion-${label}-${crypto.randomUUID()}@example.test`;
 await provisionQA({name:label,organization:'Completion '+label,email,password});
 await c('/auth/login','POST',{email,password});
 return email;
}

test('configured document/QC gates, compensating revisions, production and public sharing',async()=>{
 const a=client(),foreign=client(),publicClient=client();await signInNewOwner(a,'production');await signInNewOwner(foreign,'foreign');
 const policy={name:'Completion production',moisture_max:6,required_document_types:['SOURCE','CERTIFICATE'],criteria:[{id:'residue',label:'Residue',kind:'number',max:2,required:true}]};
 await a('/settings','PATCH',policy);
 const {id}=await a('/lots','POST',lot('COMP-LOT'),201);
 await a(`/lots/${id}/qc`,'POST',{moisture:5,sensory:true,contaminants:true,note:'Missing custom criterion'},400);
 let qc=await a(`/lots/${id}/qc`,'POST',{moisture:5,sensory:true,contaminants:true,extra_results:{residue:3},note:'Fails criterion'},201);assert.equal(qc.result,'FAILED');
 qc=await a(`/lots/${id}/qc`,'POST',{moisture:5,sensory:true,contaminants:true,extra_results:{residue:1},note:'Pass criterion'},201);assert.equal(qc.result,'PASSED');
 await a(`/lots/${id}/decision`,'POST',{decision:'RELEASED',reason:'Missing documents'},409);
 for(const type of policy.required_document_types){const form=new FormData();form.append('file',new File(['%PDF-1.4\n% completion fixture\n%%EOF'],`${type}.pdf`,{type:'application/pdf'}));form.append('document_type',type);const doc=await a(`/lots/${id}/documents`,'POST',form,201);await a(`/documents/${doc.id}/verify`,'POST',{});if(type==='SOURCE')await a(`/lots/${id}/decision`,'POST',{decision:'RELEASED',reason:'Still missing certificate'},409);}
 await a(`/lots/${id}/decision`,'POST',{decision:'RELEASED',reason:'All configured requirements satisfied'},201);
 const batch=await a('/blends','POST',{code:'COMP-BATCH',name:'Completion batch',produced_on:'2026-11-05',inputs:[{lot_id:id,weight:10}]},201);
 await a(`/blends/${batch.id}/adjust`,'POST',{reason:'Reduce input',expected_revision:0,inputs:[{lot_id:id,weight:8}]});
 await a(`/blends/${batch.id}/adjust`,'POST',{reason:'Stale revision',expected_revision:0,inputs:[{lot_id:id,weight:9}]},409);
 let state=await a('/state');assert.equal(state.lots.find(l=>l.id===id).available_grams,12000);assert.equal(state.batches.find(b=>b.id===batch.id).total_grams,8000);assert.equal(state.original_inputs.find(i=>i.batch_id===batch.id).grams,10000);
 await a(`/blends/${batch.id}/stages`,'POST',{stage:'PACKING',note:'Out of order'},409);
 await a(`/blends/${batch.id}/finished`,'POST',{code:'EARLY',name:'Early',weight:1},409);
 for(const stage of ['RECEIPT','BLENDING','DRYING','PACKING'])await a(`/blends/${batch.id}/stages`,'POST',{stage,note:'Recorded real stage'});
 await a(`/blends/${batch.id}/adjust`,'POST',{reason:'Production started',expected_revision:1,inputs:[{lot_id:id,weight:7}]},409);
 const first=await a(`/blends/${batch.id}/finished`,'POST',{code:'COMP-F1',name:'Shared product',weight:3,notes:'Private manufacturing note'});
 await a(`/blends/${batch.id}/finished`,'POST',{code:'COMP-F2',name:'Sibling private product',weight:4});
 await a(`/blends/${batch.id}/finished`,'POST',{code:'COMP-OVER',name:'Overdraw output',weight:2},409);
 const share=await a('/trace-shares','POST',{entity_type:'finished',entity_id:first.id});
 const token=new URL(share.url).pathname.split('/').at(-1),trace=await publicClient('/public-trace/'+token);
 assert.equal(trace.code,'COMP-F1');assert.deepEqual(trace.finished.map(f=>f.code),['COMP-F1']);assert.equal(trace.inputs[0].code,'COMP-LOT');
 const serialized=JSON.stringify(trace);for(const secret of ['Private manufacturing note','Sibling private product','password_hash','uploaded_by','verified_by','storage_key','email','SOURCE.pdf','CERTIFICATE.pdf'])assert.ok(!serialized.includes(secret),`Public trace leaked ${secret}`);
 const qr=await fetch(share.qr_url);assert.equal(qr.status,200);assert.match(qr.headers.get('content-type'),/image\/svg\+xml/);assert.match(await qr.text(),/<svg/);
 await foreign('/trace-shares','POST',{entity_type:'finished',entity_id:first.id},404);await foreign('/trace-shares/'+share.id,'DELETE',undefined,404);
 await a('/trace-shares/'+share.id,'DELETE');await publicClient('/public-trace/'+token,'GET',undefined,404);assert.equal((await fetch(share.qr_url)).status,404);
 await a('/settings','PATCH',{...policy,moisture_max:5.9});state=await a('/state');assert.notEqual(state.lots.find(l=>l.id===id).release_status,'RELEASED');
});

test('supplier portal rotation, organization guards, accept/reject races leave no orphan lots',async()=>{
 const a=client(),b=client(),p=client();await signInNewOwner(a,'portal');await signInNewOwner(b,'portalforeign');
 const supplier=await a('/suppliers','POST',{name:'Portal supplier',region:'Test region',contact_information:'private@example.test'},201);
 const old=await a(`/suppliers/${supplier.id}/portal`,'POST',{});const link=await a(`/suppliers/${supplier.id}/portal`,'POST',{});
 const token=url=>new URL(url).pathname.split('/').at(-1);
 await p('/portal/'+token(old.url),'GET',undefined,404);
 const publicData=await p('/portal/'+token(link.url));assert.deepEqual(Object.keys(publicData.supplier).sort(),['name','region']);
 for(let i=0;i<5;i++){
  const code='PORTAL-RACE-'+i;const intake=await p('/portal/'+token(link.url),'POST',{...lot(code,2),note:'Review'},201);
  await b(`/intakes/${intake.id}/accept`,'POST',{reason:'Cross organization'},404);
  const results=await Promise.allSettled(['accept','reject'].map(action=>a(`/intakes/${intake.id}/${action}`,'POST',{reason:'Concurrent '+action})));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1,'Exactly one decision must commit');
  const rejected=results.find(r=>r.status==='rejected');assert.match(rejected.reason.message,/got 409/);
  const management=await a('/management'),state=await a('/state'),row=management.intakes.find(r=>r.id===intake.id),lots=state.lots.filter(l=>l.code===code);
  assert.equal(lots.length,row.status==='ACCEPTED'?1:0,'Rejected intake must not leave orphan lot');if(row.status==='ACCEPTED')assert.equal(row.lot_id,lots[0].id);
 }
 await a(`/suppliers/${supplier.id}/portal`,'DELETE');await p('/portal/'+token(link.url),'GET',undefined,404);
});

test('real multi-role users, session invalidation, lock and bearer ERP scope/revocation',async()=>{
 const admin=client(),member=client(),other=client();await signInNewOwner(admin,'users');await signInNewOwner(other,'erpforeign');
 const email=`member-${crypto.randomUUID()}@example.test`;const user=await admin('/users','POST',{name:'Combined QC Operator',email,password,roles:['QC','OPERATOR']},201);
 await member('/auth/login','POST',{email,password});let state=await member('/state');assert.deepEqual([...state.user.roles].sort(),['OPERATOR','QC']);
 const created=await member('/lots','POST',lot('MULTI-LOT'),201);await member(`/lots/${created.id}/qc`,'POST',{moisture:5,sensory:true,contaminants:true,note:'Uses QC role'},201);
 await member('/settings','PATCH',{name:'Unauthorized'},403);await member('/integrations','GET',undefined,403);
 await admin(`/users/${user.id}`,'PATCH',{name:'Locked combined user',roles:['QC','OPERATOR'],active:false});await member('/state','GET',undefined,401);await member('/auth/login','POST',{email,password},401);
 state=await admin('/state');await admin(`/users/${state.user.id}`,'PATCH',{name:state.user.name,roles:['ADMIN'],active:false},409);
 const read=await admin('/integrations/keys','POST',{name:'Read test',scope:'READ'},201),write=await admin('/integrations/keys','POST',{name:'Import test',scope:'IMPORT'},201);
 const readAPI=client(read.secret),writeAPI=client(write.secret);let exported=await readAPI('/integration/v1/export');assert.equal(exported.organization.id,state.user.organization_id);
 await readAPI('/integration/v1/lots','POST',{lots:[lot('ERP-READ')]},403);
 await writeAPI('/integration/v1/lots','POST',{lots:[{...lot('ERP-FORGED'),release_status:'RELEASED'}]},400);
 await writeAPI('/integration/v1/lots','POST',{dry_run:true,lots:[lot('ERP-IMPORT')]});assert.ok(!(await admin('/state')).lots.some(l=>l.code==='ERP-IMPORT'));
 await writeAPI('/integration/v1/lots','POST',{lots:[lot('ERP-IMPORT')]},201);await writeAPI('/integration/v1/lots','POST',{lots:[lot('ERP-NEW'),lot('ERP-IMPORT')]},409);
 exported=await readAPI('/integration/v1/export');assert.ok(exported.lots.some(l=>l.code==='ERP-IMPORT'));assert.ok(!exported.lots.some(l=>l.code==='ERP-NEW'));assert.ok(!(await other('/state')).lots.some(l=>l.code==='ERP-IMPORT'));
 await other('/integrations/keys/'+write.id,'DELETE',undefined,404);await admin('/integrations/keys/'+write.id,'DELETE');await writeAPI('/integration/v1/export','GET',undefined,401);
 const queued=await admin('/integrations/export-queue','POST',{},201);assert.equal(queued.status,'PENDING');await admin(`/integrations/outbox/${queued.id}/deliver`,'POST',{},409);
 const safe=await admin('/integrations');assert.ok(!JSON.stringify(safe).includes(read.secret));assert.equal(safe.outbox.find(o=>o.id===queued.id).attempts,0);
 console.log(`Completion integration: ${checks} HTTP assertions; no external delivery configured.`);
});

