import {test} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {draftHarness,componentLoader,serviceWorkerHarness,editorDocument} from './helpers/public-offline-harness.mjs';

const scope={organizationId:'org-a',userId:'user-a'};
const other={organizationId:'org-b',userId:'user-b'};
const input={code:' lot-1 ',tea_type:'Green tea',supplier:'Supplier A',origin:'Thái Nguyên',received_at:'2026-11-05',weight:'12.345'};
const normalize=value=>JSON.parse(JSON.stringify(value));
function select(h,current=scope){h.values.set('giu-lo:offline-scope',JSON.stringify(current));}
function session(current=scope){return {ok:true,json:async()=>({user:{id:current.userId,organization_id:current.organizationId}})};}

test('main and static offline editor share IDB v1, keyPath id, and interoperable draft records',async()=>{
 const h=draftHarness();select(h);
 const first=await h.editor.saveLocalDraft(input,scope);
 const mainRows=await h.main.listOfflineLotDrafts(scope);
 assert.equal(mainRows[0].id,first.id);
 assert.deepEqual(normalize(mainRows[0].payload),normalize(h.editor.validateOfflineInput(input)));
 const second=await h.main.saveOfflineLotDraft({...input,code:'LOT-2'},scope);
 assert.equal((await h.editor.listLocalDrafts(scope)).length,2);
 await h.editor.saveLocalDraft({...input,code:'LOT-EDITED'},scope,first.id);
 assert.equal((await h.main.listOfflineLotDrafts(scope)).find(d=>d.id===first.id).payload.code,'LOT-EDITED');
 await h.main.updateOfflineLotDraft(second.id,{...input,code:'LOT-MAIN-EDITED'},scope);
 assert.equal((await h.editor.listLocalDrafts(scope)).find(d=>d.id===second.id).payload.code,'LOT-MAIN-EDITED');
 await h.editor.deleteLocalDraft(first.id,scope);
 await h.main.deleteOfflineLotDraft(second.id,scope);
 assert.equal((await h.editor.listLocalDrafts(scope)).length,0);
 assert.deepEqual(h.idb.created,[{name:'giu-lo-local-drafts',table:'lot-drafts',keyPath:'id'}]);
 assert.ok(h.idb.opened.every(open=>open.name==='giu-lo-local-drafts'&&open.version===1));
 assert.ok(h.idb.transactions.every(tx=>tx.table==='lot-drafts'));
});

test('both draft implementations validate dates, codes and positive kg precision consistently',()=>{
 const h=draftHarness();
 assert.deepEqual(normalize(h.main.validateOfflineLot(input)),normalize(h.editor.validateOfflineInput(input)));
 for(const patch of [{weight:'0'},{weight:'-1'},{weight:'1.0001'},{weight:'10000001'},{received_at:'2026-02-30'},{code:'HAS SPACE'},{supplier:''}]){
  assert.throws(()=>h.main.validateOfflineLot({...input,...patch}));
  assert.throws(()=>h.editor.validateOfflineInput({...input,...patch}));
 }
 for(const code of ['A','VALID_01-X'])assert.equal(h.editor.validateOfflineInput({...input,code}).code,code);
});

test('static editor requires last authenticated scope; logout and account changes deny scoped access',async()=>{
 const h=draftHarness();
 assert.equal(h.editor.readOfflineScope(),null);
 await assert.rejects(h.editor.saveLocalDraft(input,scope));
 select(h);const first=await h.editor.saveLocalDraft(input,scope);
 await h.main.saveOfflineLotDraft({...input,code:'FOREIGN'},other);
 assert.equal((await h.editor.listLocalDrafts(scope)).length,1);
 await assert.rejects(h.main.deleteOfflineLotDraft(first.id,other));
 select(h,other);
 assert.equal((await h.editor.listLocalDrafts(other))[0].payload.code,'FOREIGN');
 await assert.rejects(h.editor.deleteLocalDraft(first.id,other));
 await assert.rejects(h.editor.saveLocalDraft(input,scope));
 h.values.delete('giu-lo:offline-scope');
 assert.equal(h.editor.readOfflineScope(),null);
 await assert.rejects(h.editor.listLocalDrafts(other));
 h.values.set('giu-lo:offline-scope','not-json');
 assert.equal(h.editor.readOfflineScope(),null);
 assert.equal(h.editor.readOfflineScope({getItem(){throw new Error('Storage unavailable');}}),null);
});

test('duplicate local codes do not overwrite drafts; persistent conflicts require changed code',async()=>{
 const h=draftHarness();select(h);
 const draft=await h.main.saveOfflineLotDraft(input,scope);
 await assert.rejects(h.editor.saveLocalDraft(input,scope));
 await assert.rejects(h.main.saveOfflineLotDraft(input,scope));
 const records=h.idb.records();records.set(draft.id,{...records.get(draft.id),status:'conflict',error:'Duplicate server code'});
 await assert.rejects(h.editor.saveLocalDraft(input,scope,draft.id));
 await assert.rejects(h.main.updateOfflineLotDraft(draft.id,input,scope));
 assert.equal(records.get(draft.id).status,'conflict');
 await h.editor.saveLocalDraft({...input,code:'LOT-RESOLVED'},scope,draft.id);
 assert.equal((await h.main.listOfflineLotDrafts(scope))[0].status,'pending');
 assert.equal((await h.main.listOfflineLotDrafts(scope))[0].payload.code,'LOT-RESOLVED');
 assert.equal(records.size,1);
});

test('explicit replay validates live scope and posts only lot payload, deleting only successful local draft',async()=>{
 const h=draftHarness();select(h);
 const draft=await h.editor.saveLocalDraft(input,scope);
 const keep=await h.main.saveOfflineLotDraft({...input,code:'KEEP'},scope);
 const calls=[];
 h.network.fetch=async(url,options)=>{calls.push({url,options});return url==='/api/state'?session():{ok:true};};
 await h.main.syncOfflineLotDraft(draft.id,scope);
 assert.deepEqual(calls.map(call=>call.url),['/api/state','/api/lots']);
 assert.equal(calls[0].options.cache,'no-store');
 assert.equal(calls[1].options.method,'POST');
 assert.equal(calls[1].options.credentials,'same-origin');
 assert.equal(calls[1].options.headers['X-Giu-Lo-Organization'],scope.organizationId);
 assert.equal(calls[1].options.headers['X-Giu-Lo-User'],scope.userId);
 assert.deepEqual(JSON.parse(calls[1].options.body),normalize(h.main.validateOfflineLot(input)));
 assert.deepEqual((await h.main.listOfflineLotDrafts(scope)).map(d=>d.id),[keep.id]);
});

test('409 replay persists conflict across both editors and does not issue blind retries',async()=>{
 const h=draftHarness();select(h);const draft=await h.editor.saveLocalDraft(input,scope);let calls=0;
 h.network.fetch=async url=>{calls++;return url==='/api/state'?session():{ok:false,status:409,json:async()=>({error:'duplicate'})};};
 await assert.rejects(h.main.syncOfflineLotDraft(draft.id,scope));
 assert.equal((await h.editor.listLocalDrafts(scope))[0].status,'conflict');
 const before=calls;
 await assert.rejects(h.main.syncOfflineLotDraft(draft.id,scope));
 assert.equal(calls,before);
 await assert.rejects(h.editor.saveLocalDraft(input,scope,draft.id));
 await h.editor.saveLocalDraft({...input,code:'NEW-CODE'},scope,draft.id);
 assert.equal((await h.main.listOfflineLotDrafts(scope))[0].status,'pending');
});

test('offline, expired session, foreign session and interrupted replay retain drafts',async()=>{
 const h=draftHarness();const draft=await h.main.saveOfflineLotDraft(input,scope);let posts=0;
 h.navigator.onLine=false;
 await assert.rejects(h.main.syncOfflineLotDraft(draft.id,scope));
 h.navigator.onLine=true;
 h.network.fetch=async()=>({ok:false,status:401});
 await assert.rejects(h.main.syncOfflineLotDraft(draft.id,scope));
 h.network.fetch=async url=>{if(url==='/api/state')return session(other);posts++;return {ok:true};};
 await assert.rejects(h.main.syncOfflineLotDraft(draft.id,scope));
 assert.equal(posts,0);
 h.network.fetch=async url=>{if(url==='/api/state')return session();throw new Error('Interrupted request');};
 await assert.rejects(h.main.syncOfflineLotDraft(draft.id,scope));
 const retained=(await h.main.listOfflineLotDrafts(scope))[0];
 assert.equal(retained.id,draft.id);assert.equal(retained.status,'error');assert.ok(retained.error);
});

test('simultaneous replay calls for one draft send only once',async()=>{
 const h=draftHarness();const draft=await h.main.saveOfflineLotDraft(input,scope);let release,posts=0;
 h.network.fetch=async url=>{if(url==='/api/state')return new Promise(resolve=>{release=()=>resolve(session());});posts++;return {ok:true};};
 const first=h.main.syncOfflineLotDraft(draft.id,scope);
 await assert.rejects(h.main.syncOfflineLotDraft(draft.id,scope));
 await new Promise(resolve=>setImmediate(resolve));
 release();await first;
 assert.equal(posts,1);assert.equal((await h.main.listOfflineLotDrafts(scope)).length,0);
});

test('cold editor executes form save before disabling controls and clears visible drafts on logout',async()=>{
 const dom=editorDocument();const h=draftHarness(dom.globals);
 await dom.settled();
 assert.equal(dom.ids.workspace.hidden,true);assert.equal(dom.ids['no-scope'].hidden,false);
 select(h);dom.windowEvent('storage',{key:'giu-lo:offline-scope'});await dom.settled();
 assert.equal(dom.ids.workspace.hidden,false);assert.equal(dom.ids['form-fields'].disabled,false);
 for(const [key,value] of Object.entries(input))dom.inputs[key].value=value;
 dom.form.dispatch('submit',{preventDefault(){}});await dom.settled();
 assert.equal((await h.main.listOfflineLotDrafts(scope)).length,1);
 assert.equal(dom.ids.success.hidden,false);assert.equal(dom.ids.drafts.children.length,1);
 const first=(await h.main.listOfflineLotDrafts(scope))[0];
 await h.main.updateOfflineLotDraft(first.id,{...input,supplier:'<img src=x onerror=alert(1)>'},scope);
 dom.windowEvent('storage',{key:'giu-lo:offline-scope'});await dom.settled();
 assert.equal(dom.ids.drafts.querySelectorAll('img').length,0);
 h.values.delete('giu-lo:offline-scope');dom.windowEvent('storage',{key:'giu-lo:offline-scope'});await dom.settled();
 assert.equal(dom.ids.workspace.hidden,true);assert.equal(dom.ids.drafts.children.length,0);assert.equal(dom.inputs.supplier.value,'');
});

test('service worker precaches only generic editor assets without credentials and removes only own old caches',async()=>{
 const h=serviceWorkerHarness();await h.dispatch('install');
 assert.deepEqual([...h.entries.keys()],['/offline-editor.html','/offline-editor.js']);
 assert.ok(h.calls.every(request=>request.credentials==='omit'&&request.redirect==='error'));
 await h.dispatch('activate');assert.deepEqual(h.deleted,['giu-lo-static-v1']);
});

test('service worker bypasses APIs, documents, uploads, foreign origins and non-GET requests',()=>{
 const h=serviceWorkerHarness();
 for(const path of ['/api/state','/api/lots','/api/session','/api/public-trace/token','/api/portal/token','/api/documents/id','/documents/id','/uploads/id'])assert.equal(h.request({path}),undefined);
 assert.equal(h.request({path:'/assets/a.js',origin:'https://external.test'}),undefined);
 assert.equal(h.request({path:'/api/lots',method:'POST'}),undefined);
 assert.equal(h.entries.size,0);
});

test('protected navigation is never cached and cold offline navigation serves cached editor with cached JS',async()=>{
 const h=serviceWorkerHarness();await h.dispatch('install');
 h.context.fetch=async()=>new Response('<html>Private organization</html>',{headers:{'Content-Type':'text/html','Cache-Control':'private, no-store'}});
 assert.match(await (await h.request({path:'/dashboard',mode:'navigate'})).text(),/Private organization/);
 assert.equal(h.entries.size,2);
 h.context.fetch=async()=>{throw new Error('Offline');};
 const fallback=await h.request({path:'/offline',mode:'navigate'});
 const html=await fallback.text();assert.match(html,/GIU_LO_OFFLINE_EDITOR/);assert.match(html,/src="\/offline-editor.js"/);
 const script=await h.request({path:'/offline-editor.js'});assert.match(await script.text(),/export async function saveLocalDraft/);
 assert.equal(h.entries.size,2);
});

test('service worker refuses private SSR masquerading as editor and refuses private asset responses',async()=>{
 for(const response of [()=>new Response('<html>Private SSR</html>',{headers:{'Content-Type':'text/html'}}),()=>new Response('GIU_LO_OFFLINE_EDITOR',{headers:{'Content-Type':'text/html','Set-Cookie':'session=secret'}})]){
  const h=serviceWorkerHarness();h.context.fetch=async()=>response();await assert.rejects(h.dispatch('install'));assert.equal(h.entries.size,0);
 }
 const h=serviceWorkerHarness();await h.dispatch('install');
 for(const headers of [{'Content-Type':'text/html'},{'Content-Type':'text/javascript','Cache-Control':'private, no-store'},{'Content-Type':'application/json'},{'Content-Type':'text/javascript','Set-Cookie':'session=secret'}]){
  h.context.fetch=async()=>{const response=new Response('Private data',{headers});Object.defineProperty(response,'type',{value:'basic'});return response;};
  await h.request({path:'/assets/private.js'});assert.equal(h.entries.size,2);
 }
});

test('production public pages render three meaningful workflow panels and real account CTAs',()=>{
 const loader=componentLoader();const pages=loader.load('components/public-pages.tsx');const marketing=loader.load('components/marketing.tsx');
 const render=Component=>renderToStaticMarkup(React.createElement(Component));
 const about=render(pages.AboutPage),solution=render(pages.SolutionPage),home=render(marketing.Marketing);
 assert.notEqual(about,solution);assert.match(about,/aria-current="page" href="\/about"/);assert.match(solution,/aria-current="page" href="\/solution"/);
 for(const html of [home,solution]){
  assert.match(html,/href="\/about"/);assert.match(html,/href="\/solution"/);assert.match(html,/id="product-preview"/);
  assert.equal((html.match(/<figure/g)||[]).length,3);assert.equal((html.match(/role="img" aria-label="[^"]*quy trình quản lý lô trà/g)||[]).length,3);
  for(const label of ['Tổng quan vận hành','Release Gate','Truy xuất nguồn gốc','Theo dõi lô','Kiểm tra QC','Phê duyệt','Nguồn cung','Phối trộn'])assert.ok(html.includes(label));
 }
 for(const html of [home,about,solution]){
  assert.match(html,/href="\/login"/);
  assert.doesNotMatch(html,/href="\/demo"|minh họa|MINH HỌA|LOT-001|LOT-002|BATCH-01|>24<|>18</);
 }
 assert.equal(marketing.Login,undefined);
});

test('real public QR component renders returned image/download URLs and token pages start with loading status',()=>{
 const pages=componentLoader().load('components/public-pages.tsx');
 const qr='/api/public-trace/token/qr',url='https://giu-lo.test/trace/token';
 const html=renderToStaticMarkup(React.createElement(pages.TraceShareCard,{url,qr_url:qr}));
 assert.match(html,new RegExp(`href="${url}"`));assert.match(html,new RegExp(`src="${qr}"`));assert.match(html,new RegExp(`href="${qr}" download="giu-lo-truy-xuat.svg"`));
 for(const Component of [pages.PublicTrace,pages.SupplierPortal]){
  const page=renderToStaticMarkup(React.createElement(Component,{token:'example-token'}));
  assert.match(page,/role="status"/);assert.match(page,/Đang tải thông tin/);assert.match(page,/id="public-main"/);
  assert.match(page,/href="\/login"/);assert.doesNotMatch(page,/href="\/demo"|minh họa/);
 }
});
