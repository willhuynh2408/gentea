import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

// The owner-private Sites access token is accepted through hidden stdin only.
// It is never written to source, argv, logs, or a different origin.
export async function verifyHosted({baseURL,siteToken}){
 const base=new URL(baseURL);assert.equal(base.protocol,'https:');assert.equal(base.username,'');assert.equal(base.password,'');
 assert.equal(typeof siteToken,'string');assert.ok(siteToken.length>10);let cookie='',checks=0;
 async function call(path,method='GET',payload,status=200){
  const target=new URL(path,base);assert.equal(target.origin,base.origin);
  const isForm=payload instanceof FormData;
  const response=await fetch(target,{method,redirect:'manual',headers:{'OAI-Sites-Authorization':'Bearer '+siteToken,Origin:base.origin,...(cookie?{Cookie:cookie}:{}),...(payload===undefined||isForm?{}:{'Content-Type':'application/json'})},body:payload===undefined?undefined:isForm?payload:JSON.stringify(payload),signal:AbortSignal.timeout(30000)});
  assert.equal(response.status,status,`${method} ${path}: status ${response.status}`);checks++;
  // Sites may set its own gateway cookies on any response. Retain the app
  // session by name, as a browser cookie jar does, instead of replacing it.
  for(const header of response.headers.getSetCookie()){
   const session=header.match(/(?:^|,\s*)giu_session=([^;,\s]*)/);if(session)cookie='giu_session='+session[1];
  }
  return {response,text:await response.text()};
 }
 for(const path of ['/','/about','/solution','/demo','/dashboard']){const {text}=await call(path);assert.match(text,/<html[^>]+lang="vi"/);}
 await call('/api/state','GET',undefined,401);
 const session=await call('/api/session','POST',{role:'ADMIN'});assert.match(session.response.headers.get('set-cookie')??'',/HttpOnly/i);assert.match(session.response.headers.get('set-cookie')??'',/SameSite=Strict/i);assert.match(session.response.headers.get('set-cookie')??'',/Secure/i);
 let state=JSON.parse((await call('/api/state')).text);assert.equal(state.user.is_demo,1);assert.equal(state.lots.length,8);
 const input={code:'QA-HOSTED-'+crypto.randomUUID().slice(0,8).toUpperCase(),tea_type:'Trà QA minh họa',supplier:'Nguồn QA minh họa',origin:'Dữ liệu kiểm thử triển khai',received_at:'2026-11-06',weight:10};
 const id=JSON.parse((await call('/api/lots','POST',input,201)).text).id;
 await call(`/api/lots/${encodeURIComponent(id)}/start-control`,'POST',{},201);
 const startedState=JSON.parse((await call('/api/state')).text);const startedLot=startedState.lots.find(l=>l.id===id);
 assert.equal(startedLot.qc_status,'PENDING');assert.equal(startedLot.release_status,'NOT_READY');assert.equal(startedLot.available_grams,10000);assert.ok(startedState.audit.some(a=>a.entity_id===id&&a.action==='START_CONTROL'));
 await call(`/api/lots/${encodeURIComponent(id)}/start-control`,'POST',{},409);
 await call(`/api/lots/${encodeURIComponent(id)}/decision`,'POST',{decision:'RELEASED',reason:'Kiểm thử chặn trước khi đủ hồ sơ'},409);
 const form=new FormData();form.set('document_type','SOURCE');form.set('file',new Blob(['%PDF-1.4\n% QA deployment illustrative document\n%%EOF'],{type:'application/pdf'}),'qa-minh-hoa.pdf');
 const documentId=JSON.parse((await call(`/api/lots/${encodeURIComponent(id)}/documents`,'POST',form,201)).text).id;
 const download=await call(`/api/documents/${encodeURIComponent(documentId)}`);assert.match(download.text,/^%PDF/);
 await call(`/api/documents/${encodeURIComponent(documentId)}/verify`,'POST',{});
 await call(`/api/lots/${encodeURIComponent(id)}/qc`,'POST',{moisture:5,sensory:true,contaminants:true,note:'Kết quả kiểm thử minh họa, không phải chứng nhận.'},201);
 await call(`/api/lots/${encodeURIComponent(id)}/decision`,'POST',{decision:'RELEASED',reason:'Phê duyệt dữ liệu kiểm thử minh họa.'},201);
 const seeded=state.lots.find(l=>l.code==='LOT-001');
 const batchId=JSON.parse((await call('/api/blends','POST',{code:'QA-BLEND-'+crypto.randomUUID().slice(0,8).toUpperCase(),name:'Mẻ QA minh họa triển khai',produced_on:'2026-11-06',note:'Kiểm thử triển khai',inputs:[{lot_id:id,weight:2},{lot_id:seeded.id,weight:3}]},201)).text).id;
 state=JSON.parse((await call('/api/state')).text);assert.equal(state.lots.find(l=>l.id===id).available_grams,8000);assert.equal(state.inputs.filter(i=>i.batch_id===batchId).length,2);assert.ok(state.audit.some(a=>a.entity_id===id));
 await call('/api/session','DELETE');await call('/api/state','GET',undefined,401);
 return {checks,origin:base.origin,result:'passed',scope:'owner-private HTTPS, SSR, session, single-lot control start/audit/duplicate guard, D1/R2, gate, multi-input blend, stock and trace evidence; isolated illustrative demo data'};
}

async function hiddenInput(){
 const terminal=!!process.stdin.isTTY;if(terminal)process.stdin.setRawMode(true);process.stdin.setEncoding('utf8');process.stdin.resume();
 process.stdout.write('Ready for hosted verification JSON on stdin (input is hidden).\n');
 return new Promise((resolve,reject)=>{let input='';function finish(error){process.stdin.off('data',receive);process.stdin.off('end',ended);if(terminal)process.stdin.setRawMode(false);process.stdin.pause();if(error)reject(error);else{try{resolve(JSON.parse(input.trim()));}catch{reject(new Error('Invalid verification configuration.'));}}}function receive(chunk){input+=chunk;if(input.includes('\u0003'))finish(new Error('Verification cancelled.'));else if(input.length>16384)finish(new Error('Verification input too large.'));else if(/[\r\n]/.test(input))finish();}function ended(){finish(new Error('Missing verification configuration.'));}process.stdin.on('data',receive);process.stdin.once('end',ended);});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{console.log(JSON.stringify(await verifyHosted(await hiddenInput())));}catch(error){console.error(error instanceof Error?error.message:'Hosted verification failed.');process.exitCode=1;}}
