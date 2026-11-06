/* Only generic public offline editor + static assets enter this cache.
 * Private SSR, APIs, documents, public trace/portal data never enter it. */
const CACHE='giu-lo-static-v2';
const FALLBACK='/offline-editor.html';
const EDITOR_SCRIPT='/offline-editor.js';
const EDITOR_MARKER='GIU_LO_OFFLINE_EDITOR';
const emergencyHTML='<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GIỮ LÔ · Ngoại tuyến</title><main><h1>Chưa mở được trình soạn bản nháp.</h1><p>Bản nháp vẫn nằm trên thiết bị. Kết nối mạng và mở lại ứng dụng để tiếp tục.</p><a href="/offline">Mở lại bản nháp</a></main></html>';

self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  // Marker/type validation prevents an auth redirect or a private server fallback
  // from ever becoming the cached public offline editor.
  for(const path of [FALLBACK,EDITOR_SCRIPT]){
   const response=await fetch(new Request(new URL(path,self.location.origin),{cache:'reload',credentials:'omit',redirect:'error'}));
   const type=response.headers.get('Content-Type')||'';
   if(!response.ok||response.headers.has('Set-Cookie')||!((path===FALLBACK&&/text\/html/i.test(type))||(path===EDITOR_SCRIPT&&/(?:javascript|ecmascript)/i.test(type)))||!(await response.clone().text()).includes(EDITOR_MARKER))throw new Error('Offline editor asset unavailable.');
   await cache.put(path,response);
  }
  await self.skipWaiting();
 })());
});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('giu-lo-static-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',event=>{
 const request=event.request;const url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin)return;
 if(url.pathname.startsWith('/api/')||url.pathname.startsWith('/documents/')||url.pathname.startsWith('/uploads/'))return;
 if(request.mode==='navigate'){
  event.respondWith(fetch(request).catch(async()=>{const cache=await caches.open(CACHE);return await cache.match(FALLBACK)||new Response(emergencyHTML,{headers:{'Content-Type':'text/html; charset=utf-8'}});}));
  return;
 }
 if(url.pathname===EDITOR_SCRIPT&&!url.search){event.respondWith(caches.open(CACHE).then(async cache=>await cache.match(EDITOR_SCRIPT)||fetch(request)));return;}
 const staticPath=url.pathname.startsWith('/_next/static/')||url.pathname.startsWith('/assets/')||url.pathname==='/favicon.svg'||url.pathname==='/manifest.webmanifest';
 if(!staticPath)return;
 event.respondWith(caches.open(CACHE).then(async cache=>{const found=await cache.match(request);if(found)return found;const response=await fetch(request);const type=response.headers.get('Content-Type')||'';if(response.ok&&response.type==='basic'&&!/private|no-store/i.test(response.headers.get('Cache-Control')||'')&&!/text\/html|application\/json/i.test(type)&&!response.headers.has('Set-Cookie'))await cache.put(request,response.clone());return response;}));
});
