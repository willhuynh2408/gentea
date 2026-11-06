import {readFileSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {webcrypto} from 'node:crypto';
import React from 'react';
import ts from 'typescript';

const require=createRequire(import.meta.url);

// A deliberately small instrumented IDB model, not a browser or an IDB polyfill.
// Both production stores run unchanged against it. Schema calls and records are
// observable so different database names, versions or key paths fail the tests.
export function instrumentedIndexedDB(){
 const databases=new Map();
 const opened=[];
 const transactions=[];
 const created=[];
 const indexedDB={open(name,version){
  opened.push({name,version});
  const request={};
  queueMicrotask(()=>{
   let database=databases.get(name);
   const upgrade=!database;
   if(!database){database={version,stores:new Map()};databases.set(name,database);}
   const connection={
    objectStoreNames:{contains:table=>database.stores.has(table)},
    createObjectStore(table,options){
     created.push({name,table,...options});
     database.stores.set(table,{keyPath:options.keyPath,records:new Map()});
    },
    close(){},
    transaction(table,mode){
     transactions.push({name,table,mode});
     const state=database.stores.get(table);
     if(!state)throw new Error(`Missing object store: ${table}`);
     const tx={objectStore(){
      const operation=callback=>{
       const result={};
       queueMicrotask(()=>{
        try{result.result=callback();result.onsuccess?.();queueMicrotask(()=>tx.oncomplete?.());}
        catch(error){result.error=error;result.onerror?.();tx.onerror?.();tx.onabort?.();}
       });
       return result;
      };
      return {
       get:id=>operation(()=>structuredClone(state.records.get(id))),
       getAll:()=>operation(()=>structuredClone([...state.records.values()])),
       put:value=>operation(()=>{
        if(mode!=='readwrite')throw new Error('Readonly transaction');
        const key=value[state.keyPath];
        if(!key)throw new Error('Missing record key');
        state.records.set(key,structuredClone(value));
        return key;
       }),
       delete:id=>operation(()=>{if(mode!=='readwrite')throw new Error('Readonly transaction');return state.records.delete(id);}),
      };
     }};
     return tx;
    },
   };
   request.result=connection;
   if(upgrade)request.onupgradeneeded?.();
   request.onsuccess?.();
  });
  return request;
 }};
 return {indexedDB,opened,transactions,created,records(name='giu-lo-local-drafts',table='lot-drafts'){return databases.get(name)?.stores.get(table)?.records;}};
}

// Compile and execute actual TS/TSX modules. Only framework routing/image
// boundaries are stubbed; React, shared UI and the feature components are real.
export function componentLoader({globals={},stubs={}}={}){
 const cache=new Map();
 const framework={
  'next/link':({children,...props})=>React.createElement('a',props,children),
  'next/image':({unoptimized,...props})=>{void unoptimized;return React.createElement('img',props);},
  'next/navigation':{useRouter:()=>({push(){},replace(){}}),useSearchParams:()=>new URLSearchParams()},
  ...stubs,
 };
 function load(file){
  file=resolve(file);
  if(cache.has(file))return cache.get(file);
  const exports={};cache.set(file,exports);
  function localRequire(name){
   if(Object.hasOwn(framework,name))return framework[name];
   if(name.endsWith('.css'))return {};
   if(name.startsWith('.')){
    const base=resolve(dirname(file),name);
    const target=[base,base+'.tsx',base+'.ts',base+'.js',resolve(base,'index.tsx'),resolve(base,'index.ts'),resolve(base,'index.js')].find(candidate=>{try{return statSync(candidate).isFile();}catch{return false;}});
    if(!target)throw new Error(`Cannot resolve ${name} from ${file}`);
    return load(target);
   }
   return require(name);
  }
  const source=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  runInNewContext(source,{
   exports,require:localRequire,console,Date,Promise,Set,Error,String,Number,JSON,Object,Map,
   URL,URLSearchParams,Request,Response,AbortController,structuredClone,queueMicrotask,
   crypto:webcrypto,
   fetch:()=>{throw new Error('Unexpected network request in isolated test');},
   ...globals,
  },{filename:file});
  return exports;
 }
 return {load};
}

export function draftHarness(extraGlobals={}){
 const idb=instrumentedIndexedDB();
 const values=new Map();
 const network={fetch:async()=>{throw new Error('Unexpected network request');}};
 const navigator={onLine:true};
 const globals={
  indexedDB:idb.indexedDB,
  localStorage:{getItem:key=>values.get(key)??null},
  navigator,
  fetch:(...args)=>network.fetch(...args),
  ...extraGlobals,
 };
 const {load}=componentLoader({globals});
 return {idb,values,network,navigator,main:load('lib/offline-store.ts'),editor:load('public/offline-editor.js')};
}

export function serviceWorkerHarness(){
 const events=new Map(),entries=new Map(),calls=[],deleted=[];
 const cache={
  put:async(key,response)=>entries.set(key.url||key,response.clone()),
  match:async key=>entries.get(key.url||key)?.clone(),
 };
 const context={
  self:{location:{origin:'https://giu-lo.test'},addEventListener:(name,callback)=>events.set(name,callback),skipWaiting:async()=>{},clients:{claim:async()=>{}}},
  caches:{open:async()=>cache,keys:async()=>['giu-lo-static-v1','giu-lo-static-v2','other-application'],delete:async key=>{deleted.push(key);return true;}},
  Request,Response,URL,
  fetch:async request=>{
   calls.push(request);
   const path=new URL(request.url).pathname;
   return new Response(readFileSync('public'+path),{headers:{'Content-Type':path.endsWith('.html')?'text/html':'text/javascript'}});
  },
 };
 runInNewContext(readFileSync('public/service-worker.js','utf8'),context,{filename:'public/service-worker.js'});
 return {
  entries,calls,deleted,context,
  async dispatch(name){let pending;events.get(name)({waitUntil:promise=>{pending=promise;}});await pending;},
  request({path='/offline',method='GET',mode='cors',origin='https://giu-lo.test'}){
   let response;
   events.get('fetch')({request:{url:origin+path,method,mode},respondWith:promise=>{response=promise;}});
   return response;
  },
 };
}

// Minimal DOM event model for the static editor's form lifecycle. This does not
// emulate layout, accessibility trees or browser IndexedDB/service-worker APIs.
export function editorDocument(){
 class Element {
  constructor(tag='div'){this.tag=tag;this.children=[];this.listeners=new Map();this.hidden=false;this.disabled=false;this.textContent='';this.value='';this.className='';}
  append(...children){for(const child of children){child.parent=this;this.children.push(child);}}
  replaceChildren(...children){this.children=[];this.append(...children);}
  addEventListener(name,callback){this.listeners.set(name,callback);}
  dispatch(name,event={}){return this.listeners.get(name)?.(event);}
  querySelectorAll(selector){const match=element=>selector==='button'?element.tag==='button':selector.startsWith('.')?element.className.split(' ').includes(selector.slice(1)):false;return this.children.flatMap(child=>[...(match(child)?[child]:[]),...child.querySelectorAll(selector)]);}
  querySelector(selector){return this.querySelectorAll(selector)[0]??null;}
  remove(){this.parent.children=this.parent.children.filter(child=>child!==this);}
  focus(){}
  scrollIntoView(){}
 }
 const ids=Object.fromEntries(['draft-form','cancel-edit','form-heading','form-section','form-fields','drafts','empty','drafts-heading','error','success','workspace','no-scope','network-status'].map(id=>[id,new Element(id==='draft-form'?'form':'div')]));
 const inputs=Object.fromEntries(['code','tea_type','supplier','origin','received_at','weight'].map(key=>[key,new Element('input')]));
 const form=ids['draft-form'];form.elements={namedItem:key=>inputs[key]};form.reset=()=>Object.values(inputs).forEach(input=>{input.value='';});
 class FormDataModel {
  constructor(){this.values=ids['form-fields'].disabled?[]:Object.entries(inputs).map(([key,input])=>[key,input.value]);}
  entries(){return this.values[Symbol.iterator]();}
 }
 const windowEvents=new Map();
 return {
  ids,inputs,form,
  globals:{document:{getElementById:id=>ids[id],createElement:tag=>new Element(tag)},window:{addEventListener:(name,callback)=>windowEvents.set(name,callback)},FormData:FormDataModel},
  windowEvent(name,event={}){windowEvents.get(name)?.(event);},
  async settled(){await new Promise(resolve=>setImmediate(resolve));},
 };
}
