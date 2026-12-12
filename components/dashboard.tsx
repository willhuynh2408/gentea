'use client';
import Link from 'next/link';
import {useState,useRef} from 'react';
import {useRouter} from 'next/navigation';
import {Plus,ShieldCheck,ArrowUpRight,ArrowRight,Leaf} from 'lucide-react';
import {useApp} from './context';
import {actionLabel} from '../lib/action-label';
import {ActionLink,Button,Modal,Field,fmt,timeLabel,dateLabel} from './ui';
import './dashboard.css';
import {gate,hasRole} from '../lib/types';

export function Dashboard(){
 const {data,perform,busy}=useApp();const router=useRouter();const [controlOpen,setControlOpen]=useState(false),[selectedLot,setSelectedLot]=useState(''),[starting,setStarting]=useState(false);const inFlight=useRef(false);const canStart=hasRole(data.user,['ADMIN','QC'])&&data.user.active!==0;const eligible=data.lots.filter(l=>!l.archived&&l.qc_status!=='PENDING');const chosen=eligible.find(l=>l.id===selectedLot);
 async function startControl(){if(inFlight.current||busy||!canStart||!chosen)return;inFlight.current=true;setStarting(true);try{const result=await perform<{id:string;lot_id:string;qc_status:'PENDING'}>(`/lots/${encodeURIComponent(chosen.id)}/start-control`,{},'Đã bắt đầu kiểm soát.');if(result){setControlOpen(false);router.push('/quality-control?lot='+encodeURIComponent(result.lot_id));}}finally{inFlight.current=false;setStarting(false);}}
const {documents,audit,batches}=data;const lots=data.lots.filter(l=>!l.archived);
 const released=lots.filter(l=>l.release_status==='RELEASED'&&gate(l,documents,data.policy).every(g=>g.ok));const blocked=lots.filter(l=>l.release_status==='BLOCKED');const waiting=lots.filter(l=>l.release_status!=='RELEASED'&&l.release_status!=='BLOCKED');
 const total=lots.reduce((s,l)=>s+l.available_grams,0);const stats=[{label:'Tổng số lô trà',value:lots.length,note:`${fmt(total)} kg nguyên liệu khả dụng`,tone:'neutral'},{label:'Được phép sử dụng',value:released.length,note:'Đã qua kiểm soát Release Gate',tone:'success'},{label:'Đang chờ xử lý',value:waiting.length,note:'Cần bổ sung hồ sơ hoặc kiểm tra',tone:'warning'},{label:'Lô bị chặn',value:blocked.length,note:'Tạm dừng sử dụng trong sản xuất',tone:'danger'}];
 const queue=[...blocked,...waiting];const firstName=data.user.name?.trim().split(/\s+/).at(-1)??'bạn';
 const tasks=queue.map(l=>({id:l.id,code:l.code,supplier:l.supplier,date:dateLabel(l.received_at),blocked:l.release_status==='BLOCKED',issue:gate(l,documents,data.policy).find(g=>!g.ok)?.reason??'Chờ quyết định phê duyệt sử dụng.'}));
 const river=lots.filter(l=>l.available_grams>0).map(l=>({id:l.id,code:l.code,tea:l.tea_type,grams:l.available_grams,state:l.release_status==='BLOCKED'?'blocked':released.includes(l)?'released':'waiting'}));
 return <div className="db">
 <div className="db-stage"><header className="db-head"><div><p className="db-hello">Chào {firstName}, đây là kho trà hôm nay.</p><h1>{queue.length?<><em>{waiting.length} lô</em> đang chờ xử lý{blocked.length>0&&<>, <em className="db-red">{blocked.length} lô</em> bị chặn</>}.</>:<>Mọi lô đều đã sẵn sàng.</>}</h1><div className="db-head-links">{queue.length>0&&<Link href="/release-gate" className="db-link">Xử lý lô chờ duyệt<ArrowRight size={16}/></Link>}<Link href="/history" className="db-link quiet">Xem lịch sử</Link></div></div><ActionLink href="/lots/new"><Plus size={17}/>Tạo lô mới</ActionLink></header>
 <section className="db-river" aria-labelledby="river-title"><div className="db-title"><h2 id="river-title">Dòng tồn kho</h2><p><strong>{fmt(total)} kg</strong> khả dụng. Mỗi đoạn là một lô, độ dài theo khối lượng.</p></div><River lots={river}/>
  <div className="db-figures">{stats.map(s=><Link href={s.tone==='neutral'?'/lots':`/lots?status=${s.tone==='success'?'RELEASED':s.tone==='danger'?'BLOCKED':'PENDING'}`} className="kpi-card" key={s.label}><span className={'db-key '+s.tone}>{s.label}</span><strong>{s.value}</strong><p>{s.note}</p></Link>)}</div></section></div>
 <div className="db-columns"><Tasks tasks={tasks}/>
 <section className="db-activity"><div className="db-title"><h2>Vừa diễn ra</h2><Link href="/history" className="text-link">Tất cả <ArrowUpRight size={14}/></Link></div><ol>{audit.slice(0,5).map(a=><li key={a.id}><Link href={a.entity_type==='batch'?'/traceability?query='+encodeURIComponent(batches.find(b=>b.id===a.entity_id)?.code??''):'/lots/'+encodeURIComponent(a.entity_id)}>{actionLabel(a.action)}</Link><small>{a.actor_name} · {timeLabel(a.created_at)}</small></li>)}</ol></section></div>
 <section className="db-flow"><div className="db-title"><h2>Đường đi của một lô</h2><p>Năm chặng, một chuỗi dữ liệu xuyên suốt.</p></div><div className="workflow">{[{name:'Tiếp nhận lô',value:lots.length},{name:'Kiểm tra QC',value:lots.filter(l=>l.qc_status==='PASSED').length},{name:'Phê duyệt',value:released.length},{name:'Phối trộn',value:batches.length},{name:'Truy xuất',value:batches.length}].map((s,i)=><div className="workflow-step" key={s.name}><strong>{s.name}</strong><span>{s.value} {i<3?'lô':'mẻ'}</span></div>)}</div><div className="soft-note"><ShieldCheck size={16}/>Lô chỉ được phối trộn sau khi có quyết định phê duyệt hợp lệ.</div><div className="db-start"><Button disabled={!canStart||!eligible.length||busy} onClick={()=>{setSelectedLot(eligible[0]?.id??'');setControlOpen(true);}}>Bắt đầu kiểm soát<ArrowRight size={18}/></Button>{!canStart?<p>Chỉ Admin và QC đang hoạt động có quyền bắt đầu kiểm soát.</p>:!eligible.length?<p>Không có lô khả dụng. Các lô đã lưu trữ hoặc đang kiểm soát không thể chọn.</p>:null}</div></section>
 {controlOpen&&<Modal title="Bắt đầu kiểm soát" description="Bạn có chắc chắn muốn bắt đầu kiểm soát không?" onClose={()=>{if(!starting)setControlOpen(false);}}><Field label="Chọn lô trà"><select value={selectedLot} disabled={starting||busy} onChange={e=>setSelectedLot(e.target.value)}>{eligible.map(l=><option key={l.id} value={l.id}>{l.code} · {l.tea_type} · {l.supplier}</option>)}</select></Field>{chosen?.qc_status==='PASSED'&&<p className="notice warning">Kiểm tra lại sẽ thu hồi phê duyệt sử dụng hiện tại. Lô cần được phê duyệt lại sau QC.</p>}<div className="form-actions"><Button variant="secondary" disabled={starting} onClick={()=>setControlOpen(false)}>Hủy</Button><Button busy={starting||busy} disabled={!canStart||!chosen} onClick={startControl}>Xác nhận</Button></div></Modal>}<div className="page-end"><Leaf size={15}/>GIỮ LÔ · Giữ rõ nguồn gốc. Kiểm soát từng lô trà.<span>{data.user.organization_name}</span></div></div>;
}
type RiverLot={id:string;code:string;tea:string;grams:number;state:string};
const riverStates:Record<string,string>={released:'Được phép sử dụng',waiting:'Đang chờ xử lý',blocked:'Bị chặn'};
function River({lots}:{lots:RiverLot[]}){
 const [active,setActive]=useState<RiverLot|null>(null);
 if(!lots.length)return <p className="db-empty">Chưa có nguyên liệu trong kho. Tạo lô đầu tiên để thấy dòng tồn kho.</p>;
 const order=['released','waiting','blocked'];const sorted=[...lots].sort((a,b)=>order.indexOf(a.state)-order.indexOf(b.state)||b.grams-a.grams);
 return <><div className="db-bar" onMouseLeave={()=>setActive(null)}>{sorted.map(l=><Link key={l.id} href={'/lots/'+encodeURIComponent(l.id)} className={l.state} style={{flexGrow:l.grams}} aria-label={`${l.code}, ${fmt(l.grams)} kg, ${riverStates[l.state]}`} onMouseEnter={()=>setActive(l)} onFocus={()=>setActive(l)} onBlur={()=>setActive(null)}><span>{l.code}</span></Link>)}</div>
 <p className="db-readout" aria-hidden="true">{active?<><b>{active.code}</b> {active.tea} · {fmt(active.grams)} kg · {riverStates[active.state]}</>:'Rê chuột vào một đoạn để xem, bấm để mở hồ sơ lô.'}</p></>;
}
type Task={id:string;code:string;supplier:string;date:string;blocked:boolean;issue:string};
function Tasks({tasks}:{tasks:Task[]}){
 const [filter,setFilter]=useState('all');const shown=tasks.filter(t=>filter==='all'||(filter==='blocked')===t.blocked).slice(0,6);
 return <section className="db-tasks"><div className="db-title"><h2>Việc cần làm</h2><div className="db-filter" role="group" aria-label="Lọc việc cần làm">{[['all','Tất cả',tasks.length],['blocked','Bị chặn',tasks.filter(t=>t.blocked).length],['waiting','Chờ xử lý',tasks.filter(t=>!t.blocked).length]].map(([key,label,n])=><button type="button" key={key} aria-pressed={filter===key} onClick={()=>setFilter(String(key))}>{label} {n}</button>)}</div></div>
 {!shown.length?<p className="db-empty">Không có lô nào trong nhóm này.</p>:<ul>{shown.map(t=><li key={t.id} className={t.blocked?'blocked':''}><Link href={'/release-gate?lot='+encodeURIComponent(t.id)}><span className="db-code"><strong>{t.code}</strong><small>{t.supplier}</small></span><span className="db-issue">{t.issue}<small>{t.blocked?'Bị chặn':'Chờ xử lý'} · nhập {t.date}</small></span><ArrowRight size={18} aria-label={'Xử lý '+t.code}/></Link></li>)}</ul>}
 <Link href="/lots" className="db-link">Xem tất cả lô trà<ArrowRight size={16}/></Link></section>;
}
