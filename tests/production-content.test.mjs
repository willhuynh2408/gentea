import {test} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {componentLoader} from './helpers/public-offline-harness.mjs';

// This is a real-account context with deliberately ordinary record values.
// Audit authored UI copy, not private identifiers, CSS hooks or fixture names.
const user={id:'staff',name:'Account owner',email:'owner@organization.invalid',role:'ADMIN',active:1,is_demo:0,organization_id:'organization',organization_name:'Organization'};
const lot={id:'lot',code:'RECEIPT-1',tea_type:'Tea',supplier:'Supplier',origin:'Region',received_at:'2026-11-06',initial_grams:1000,available_grams:1000,qc_status:'NOT_STARTED',release_status:'PENDING',archived:0,hold_reason:'',created_by:user.id,created_at:'2026-11-06'};
const batch={id:'batch',code:'BATCH-1',name:'Product',produced_on:'2026-11-06',total_grams:100,created_by:user.id,revision:0,note:''};
const data={user,users:[user],lots:[lot],batches:[batch],documents:[],checks:[],decisions:[],inputs:[],audit:[],finished:[],stages:[],revisions:[],original_inputs:[],original_batches:[],policy:{moisture_max:7,required_document_types:['SOURCE'],criteria:[],version:1}};
const context={data,busy:false,perform:async()=>null,refresh:async()=>{},toast(){}};
const loader=componentLoader({stubs:{'./context':{useApp:()=>context}}});
const render=(file,name,props={})=>renderToStaticMarkup(React.createElement(loader.load(`components/${file}.tsx`)[name],props));
function authored(html){
 const attributes=[...html.matchAll(/\s(?:aria-label|title|alt|placeholder)="([^"]*)"/g)].map(m=>m[1]);
 return [...attributes,html.replace(/<[^>]*>/g,' ')].join(' ').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n)).replace(/&#x([\da-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16))).replace(/&[^;]+;/g,' ').normalize('NFC');
}
const devCopy=/\bdemo\b|minh họa|mockup|prototype|under development|đang phát triển|trình diễn MVP|chỉ (?:để|dùng để) (?:thử nghiệm|kiểm thử)/iu;
const surfaces=[
 ['marketing','Marketing'],['public-pages','AboutPage'],['public-pages','SolutionPage'],['public-pages','ProductPreview'],['accounts','AuthPortal'],
 ['public-pages','PublicTrace',{token:'token'}],['public-pages','SupplierPortal',{token:'token'}],
 ['dashboard','Dashboard'],['lots','Lots'],['lots','NewLot'],['lots','LotDetail',{id:'lot'}],['lot-history','LotHistory',{id:'lot'}],
 ['quality','QualityControl'],['quality','ReleaseGate'],['blending','Blending'],['blending','NewBlend'],['blending','BatchDetail',{id:'batch'}],
 ['production','Production'],['traceability','Traceability'],['integrations','Integrations'],
 ['management','Suppliers'],['management','Settings'],['management','UserManagement'],['management','Notifications'],['management','Reports'],
 ['accounts','Users'],['accounts','Account'],['offline','OfflineStatus'],['offline','OfflineDrafts',{scope:{organizationId:user.organization_id,userId:user.id}}],
];
for(const [file,name,props] of surfaces)test(`${name}: actual real-account UI has no authored development copy`,()=>{
 const html=render(file,name,props);assert.doesNotMatch(authored(html),devCopy);assert.ok(html.length>30);
});
test('public navigation and real account credentials remain available',()=>{
 for(const [file,name] of [['marketing','Marketing'],['public-pages','AboutPage'],['public-pages','SolutionPage']]){
  const html=render(file,name);for(const path of ['/about','/solution','/login'])assert.ok(html.includes(`href="${path}"`));assert.ok(!html.includes('href="/demo"'));
 }
 const auth=render('accounts','AuthPortal');assert.match(auth,/type="email"/);assert.match(auth,/type="password"/);assert.doesNotMatch(auth,/type="radio"|value="(?:ADMIN|QC|OPERATOR)"/);
});
test('product preview has three accessible figures and no fabricated metrics or lot codes',()=>{
 const html=render('public-pages','ProductPreview');assert.equal((html.match(/<figure/g)||[]).length,3);assert.equal((html.match(/role="img" aria-label=/g)||[]).length,3);
 assert.doesNotMatch(authored(html),/\b(?:128|86|24|98\.5)\b|LOT-\d|GL-\d|NL-\d|MT-\d/);
});
test('operational primary actions, data tables and form labels survive cleanup',()=>{
 const lots=render('lots','Lots');assert.match(lots,/<table>/);assert.match(lots,/href="\/lots\/new"/);assert.match(lots,/RECEIPT-1/);
 const blend=render('blending','Blending');assert.match(blend,/<table>/);assert.match(blend,/href="\/blending\/new"/);
 const qc=render('quality','QualityControl');assert.match(qc,/<form/);assert.match(qc,/<label/);assert.match(authored(qc),/Lưu kết quả QC/);
 assert.match(render('accounts','Account'),/autoComplete="current-password"/i);
});
test('authenticated production shell retains navigation without test controls',()=>{
 let seeded=false;
 const shell=componentLoader({stubs:{react:{...React,useState(initial){const state=React.useState(initial);if(initial===null&&!seeded){seeded=true;return [data,state[1]];}return state;}},'next/navigation':{usePathname:()=>'/dashboard',useRouter:()=>({push(){},replace(){}}),useSearchParams:()=>new URLSearchParams()}}});
 const html=renderToStaticMarkup(React.createElement(shell.load('components/application.tsx').Application));
 assert.doesNotMatch(authored(html),devCopy);assert.doesNotMatch(authored(html),/chuyển vai trò|đổi vai trò|test mode|thử lỗi|tạo dữ liệu mẫu/iu);
 for(const path of ['/lots','/quality-control','/blending','/account'])assert.ok(html.includes(`href="${path}"`),path);
});
