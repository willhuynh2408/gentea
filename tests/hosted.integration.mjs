import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

// The owner-private Sites access token is accepted through hidden stdin only.
// It is never written to source, argv, logs, or a different origin.
export async function verifyHosted({baseURL,siteToken,qaAccount}){
 assert.equal(new URL(baseURL).protocol,'https:');assert.equal(typeof siteToken,'string');assert.ok(siteToken.length>10);
 return verifyProduction({baseURL,siteToken,qaAccount});
}

export async function verifyProduction({baseURL,siteToken,qaAccount}){
 const base=new URL(baseURL);assert.ok(['https:','http:'].includes(base.protocol));assert.equal(base.username,'');assert.equal(base.password,'');
 assert.ok(typeof qaAccount?.email==='string'&&typeof qaAccount?.password==='string','Pass a provisioned empty QA organization account in qaAccount.');
 if(base.protocol==='http:'){assert.ok(['127.0.0.1','localhost','[::1]'].includes(base.hostname));assert.equal(siteToken,undefined);}let cookie='',checks=0;
 async function call(path,method='GET',payload,status=200){
  const target=new URL(path,base);assert.equal(target.origin,base.origin);
  const isForm=payload instanceof FormData;
  const response=await fetch(target,{method,redirect:'manual',headers:{...(siteToken?{'OAI-Sites-Authorization':'Bearer '+siteToken}:{}),Origin:base.origin,...(cookie?{Cookie:cookie}:{}),...(payload===undefined||isForm?{}:{'Content-Type':'application/json'})},body:payload===undefined?undefined:isForm?payload:JSON.stringify(payload),signal:AbortSignal.timeout(30000)});
  assert.equal(response.status,status,`${method} ${path}: status ${response.status}`);checks++;
  // Sites may set its own gateway cookies on any response. Retain the app
  // session by name, as a browser cookie jar does, instead of replacing it.
  for(const header of response.headers.getSetCookie()){
   const session=header.match(/(?:^|,\s*)giu_session=([^;,\s]*)/);if(session)cookie='giu_session='+session[1];
  }
  return {response,text:await response.text()};
 }
 for(const path of ['/','/about','/solution','/login']){
  const {text}=await call(path);assert.match(text,/<html[^>]+lang="vi"/);assert.doesNotMatch(text,/href="\/demo"|minh h\u1ecda|MINH H\u1eccA|Tr\u1ea3i nghi\u1ec7m demo/);
 }
 const redirect=await call('/demo','GET',undefined,307);assert.equal(new URL(redirect.response.headers.get('location'),base).pathname,'/login');
 await call('/api/state','GET',undefined,401);await call('/api/session','POST',{role:'ADMIN'},404);
 const suffix=crypto.randomUUID().slice(0,8),{email,password}=qaAccount;
 await call('/api/auth/register','POST',{name:'Production QA',organization:'Production verification '+suffix},404);
 const session=await call('/api/auth/login','POST',{email,password});
 const sessionHeader=session.response.headers.get('set-cookie')??'';assert.ok(/HttpOnly/i.test(sessionHeader),'Session cookie must be HttpOnly');assert.ok(/SameSite=Strict/i.test(sessionHeader),'Session cookie must use strict same-site policy');if(base.protocol==='https:')assert.ok(/Secure/i.test(sessionHeader),'HTTPS session cookie must be Secure');
 let state=JSON.parse((await call('/api/state')).text);assert.equal(state.user.is_demo,0);assert.equal(state.user.role,'ADMIN');assert.equal(state.lots.length,0);assert.equal(state.batches.length,0);
 await call('/api/session','POST',{role:'QC'},404);
 const ids=[],codes=[];
 for(let i=0;i<2;i++){
  const code='QA-'+suffix.toUpperCase()+'-'+i;codes.push(code);
  const input={code,tea_type:'QA green tea',supplier:'QA verification supplier',origin:'QA verification origin',received_at:'2026-11-06',weight:10};
  const id=JSON.parse((await call('/api/lots','POST',input,201)).text).id;ids.push(id);
  await call('/api/lots/'+id+'/start-control','POST',{},201);
  const started=JSON.parse((await call('/api/state')).text),lot=started.lots.find(l=>l.id===id);
  assert.equal(lot.qc_status,'PENDING');assert.equal(lot.release_status,'NOT_READY');assert.equal(lot.available_grams,10000);assert.ok(started.audit.some(a=>a.entity_id===id&&a.action==='START_CONTROL'));
  await call('/api/lots/'+id+'/start-control','POST',{},409);
  await call('/api/lots/'+id+'/decision','POST',{decision:'RELEASED',reason:'Verify required document gate'},409);
  const form=new FormData();form.set('document_type','SOURCE');form.set('file',new Blob(['%PDF-1.4\n% QA deployment verification only\n%%EOF'],{type:'application/pdf'}),'qa-verification.pdf');
  const documentId=JSON.parse((await call('/api/lots/'+id+'/documents','POST',form,201)).text).id;
  assert.match((await call('/api/documents/'+documentId)).text,/^%PDF/);
  await call('/api/documents/'+documentId+'/verify','POST',{});
  await call('/api/lots/'+id+'/qc','POST',{moisture:5,sensory:true,contaminants:true,note:'Deployment verification only'},201);
  await call('/api/lots/'+id+'/decision','POST',{decision:'RELEASED',reason:'Deployment verification only'},201);
 }
 const batch=JSON.parse((await call('/api/blends','POST',{code:'QA-BLEND-'+suffix.toUpperCase(),name:'QA verification batch',produced_on:'2026-11-06',inputs:[{lot_id:ids[0],weight:2},{lot_id:ids[1],weight:3}]},201)).text);
 state=JSON.parse((await call('/api/state')).text);assert.equal(state.lots.length,2);assert.equal(state.lots.find(l=>l.id===ids[0]).available_grams,8000);assert.equal(state.lots.find(l=>l.id===ids[1]).available_grams,7000);assert.equal(state.inputs.filter(i=>i.batch_id===batch.id).length,2);
 const share=JSON.parse((await call('/api/trace-shares','POST',{entity_type:'batch',entity_id:batch.id})).text);
 const shareURL=new URL(share.url,base);assert.equal(shareURL.origin,base.origin);const token=shareURL.pathname.split('/').at(-1);
 const trace=JSON.parse((await call('/api/public-trace/'+encodeURIComponent(token))).text);assert.equal(trace.code,'QA-BLEND-'+suffix.toUpperCase());assert.deepEqual(trace.inputs.map(l=>l.code).sort(),codes.sort());assert.ok(!trace.is_demo);
 const qrURL=new URL(share.qr_url,base);assert.equal(qrURL.origin,base.origin);const qr=await call(qrURL.pathname);assert.match(qr.response.headers.get('content-type'),/image\/svg\+xml/);assert.match(qr.text,/<svg/);
 await call('/api/trace-shares/'+share.id,'DELETE');await call('/api/public-trace/'+encodeURIComponent(token),'GET',undefined,404);
 await call('/api/session','DELETE');await call('/api/state','GET',undefined,401);
 await call('/api/auth/login','POST',{email,password});assert.equal(JSON.parse((await call('/api/state')).text).user.is_demo,0);
 await call('/api/session','DELETE');await call('/api/state','GET',undefined,401);
 return {checks,origin:base.origin,result:'passed',scope:'closed registration, provisioned account sign-in, empty QA organization, public SSR, disabled demo session, two-lot control/upload/QC/release, inventory, blend, public trace/QR/revocation'};
}

async function hiddenInput(){
 const terminal=!!process.stdin.isTTY;if(terminal)process.stdin.setRawMode(true);process.stdin.setEncoding('utf8');process.stdin.resume();
 process.stdout.write('Ready for hosted verification JSON on stdin (input is hidden).\n');
 return new Promise((resolve,reject)=>{let input='';function finish(error){process.stdin.off('data',receive);process.stdin.off('end',ended);if(terminal)process.stdin.setRawMode(false);process.stdin.pause();if(error)reject(error);else{try{resolve(JSON.parse(input.trim()));}catch{reject(new Error('Invalid verification configuration.'));}}}function receive(chunk){input+=chunk;if(input.includes('\u0003'))finish(new Error('Verification cancelled.'));else if(input.length>16384)finish(new Error('Verification input too large.'));else if(/[\r\n]/.test(input))finish();}function ended(){finish(new Error('Missing verification configuration.'));}process.stdin.on('data',receive);process.stdin.once('end',ended);});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{console.log(JSON.stringify(await verifyHosted(await hiddenInput())));}catch(error){console.error(error instanceof Error?error.message:'Hosted verification failed.');process.exitCode=1;}}
