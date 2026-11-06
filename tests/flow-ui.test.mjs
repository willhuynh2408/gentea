import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {componentLoader} from './helpers/public-offline-harness.mjs';

test('QC badges use clear result labels and blocked uses an alert',()=>{
 const {Badge}=componentLoader().load('components/ui.tsx');
 for(const [status,label] of [['PASSED','Đạt'],['FAILED','Không đạt'],['PENDING','Cần kiểm tra'],['NOT_STARTED','Cần kiểm tra']]){
  const html=renderToStaticMarkup(React.createElement(Badge,{status}));
  assert.ok(html.includes('>'+label+'</span>'),html);
 }
 assert.match(renderToStaticMarkup(React.createElement(Badge,{status:'BLOCKED'})),/lucide-circle-alert/);
});

const lot=(id,extra={})=>({id,code:'LOT-'+id,tea_type:'Trà xanh',supplier:'HTX',origin:'Thái Nguyên',received_at:'2026-11-06',initial_grams:1000,available_grams:1000,qc_status:'NOT_STARTED',release_status:'NOT_READY',...extra});
const data=(lots=[],user={role:'ADMIN'})=>({lots,user,documents:[],checks:[],inputs:[],users:[],audit:[],batches:[]});
function setup(value,extras={}){
 return componentLoader({stubs:{'./context':{useApp:()=>({data:value,busy:false,perform:async()=>null,toast(){},...extras})}}});
}
test('tea leaves normalize Vietnamese names and keep the requested palettes',()=>{
 const loader=componentLoader();const {TeaIcon}=loader.load('components/tea-icon.tsx');
 for(const [teaType,color,bg] of [['Ô LONG','#8A6A37','#F8EED9'],['oolong','#8A6A37','#F8EED9'],['Trà SHAN TUYẾT','#698278','#F0F3F0'],['TRÀ ĐEN','#8E4635','#F9E9E2'],['Trà xanh','#3D8451','#E8F4E8']]){
  const html=renderToStaticMarkup(React.createElement(TeaIcon,{teaType}));
  assert.ok(html.includes(color)&&html.includes(bg),html);assert.match(html,/lucide-leaf/);
 }
 assert.match(renderToStaticMarkup(React.createElement(TeaIcon,{teaType:'Trà trắng'})),/var\(--primary\)/);
});
test('dashboard has no KPI icons, five static workflow steps, and permission feedback',()=>{
 for(const [user,reason] of [[{role:'OPERATOR'},'Chỉ Admin'],[{role:'ADMIN'},'Không có lô khả dụng']]){
  const {Dashboard}=setup(data([],user)).load('components/dashboard.tsx');const html=renderToStaticMarkup(React.createElement(Dashboard));
  const kpis=html.match(/class="kpi-card"[\s\S]*?<\/a>/g);assert.equal(kpis.length,4);assert.ok(kpis.every(card=>!card.includes('<svg')));
  const workflow=html.split('class="workflow"')[1].split('class="soft-note"')[0];assert.equal((workflow.match(/class="workflow-step"/g)||[]).length,5);assert.ok(!workflow.includes('<a '));
  assert.ok(html.includes(reason));assert.match(html,/disabled="">Bắt đầu kiểm soát/);
 }
});
test('lots default to ten rows and expose sizes and filtered totals',()=>{
 const {Lots}=setup(data(Array.from({length:23},(_,i)=>lot(String(i))))).load('components/lots.tsx');const html=renderToStaticMarkup(React.createElement(Lots));
 assert.equal((html.match(/class="clickable-row"/g)||[]).length,10);assert.ok(html.includes('1–10 trong 23 lô khớp bộ lọc · Tổng 23 lô'));
 for(const size of [10,20,50,100])assert.match(html,new RegExp(`<option value="${size}"`));
 assert.ok(html.includes('#3D8451'));
});
function descendants(node){if(!node||typeof node!=='object')return [];return [node,...React.Children.toArray(node.props?.children).flatMap(descendants)];}
test('single-lot confirmation excludes pending and archived, warns on recheck, and prevents double submit',async()=>{
 const calls=[],pushes=[];let finish;let state=0;
 const lots=[lot('chosen',{qc_status:'PASSED'}),lot('pending',{qc_status:'PENDING'}),lot('archived',{archived:1})];
 const loader=componentLoader({stubs:{react:{...React,useState:()=>[[true,'chosen',false][state++],()=>{}],useRef:()=>({current:false})},'./context':{useApp:()=>({data:data(lots),busy:false,perform:(...args)=>{calls.push(args);return new Promise(resolve=>{finish=resolve;});}})},'next/navigation':{useRouter:()=>({push:value=>pushes.push(value)})}}});
 const {Dashboard}=loader.load('components/dashboard.tsx');const nodes=descendants(Dashboard());
 const modal=nodes.find(node=>node.props?.description==='Bạn có chắc chắn muốn bắt đầu kiểm soát không?');assert.ok(modal);
 const options=descendants(modal).filter(node=>node.type==='option');assert.deepEqual(options.map(node=>node.props.value),['chosen']);
 assert.ok(descendants(modal).some(node=>node.type==='p'&&String(node.props.children).includes('thu hồi phê duyệt')));
 const confirm=descendants(modal).find(node=>node.props?.children==='Xác nhận');
 const first=confirm.props.onClick();await confirm.props.onClick();assert.equal(calls.length,1);assert.equal(calls[0][0],'/lots/chosen/start-control');
 finish({id:'event',lot_id:'chosen',qc_status:'PENDING'});await first;assert.deepEqual(pushes,['/quality-control?lot=chosen']);
});
