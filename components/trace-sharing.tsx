'use client';
import {useState,useEffect,useCallback} from 'react';
import {QrCode,Link2,Trash2} from 'lucide-react';
import {useApp} from './context';
import {Button,Modal,timeLabel} from './ui';
import {TraceShareCard} from './public-pages';
type TraceShare={id:string;entity_id:string;entity_type:'lot'|'batch'|'finished';revoked:number|boolean;created_at:string};
export function SharingControl({type,id}:{type:'lot'|'batch'|'finished';id:string}){
 const {perform,busy}=useApp();const [open,setOpen]=useState(false),[issued,setIssued]=useState<{url:string;qr_url:string}|null>(null),[shares,setShares]=useState<TraceShare[]>([]),[error,setError]=useState('');
 const load=useCallback(async()=>{try{const r=await fetch('/api/trace-shares');const b=await r.json() as {shares:TraceShare[];error?:string};if(!r.ok)throw new Error(b.error);setShares(b.shares.filter(s=>s.entity_id===id&&s.entity_type===type));setError('');}catch(e){setError(e instanceof Error?e.message:'Không tải được liên kết.');}},[id,type]);
 useEffect(()=>{if(!open)return;void (async()=>{await load();})();},[open,load]);
 async function create(){const value=await perform<{url:string;qr_url:string}>('/trace-shares',{entity_type:type,entity_id:id},'Đã tạo QR và liên kết truy xuất.');if(value){setIssued(value);await load();}}
 async function revoke(sid:string){if(await perform('/trace-shares/'+encodeURIComponent(sid),undefined,'Đã thu hồi liên kết truy xuất.','DELETE')){setIssued(null);await load();}}
 return <><Button variant="secondary" onClick={()=>setOpen(true)}><QrCode size={16}/>QR & chia sẻ</Button>{open&&<Modal title="Chia sẻ truy xuất nguồn gốc" description="Liên kết cho phép người có đường dẫn xem dữ liệu truy xuất đã chọn." onClose={()=>setOpen(false)}><p className="muted">Chỉ chia sẻ mã, loại trà, vùng nguyên liệu, nguồn cung, khối lượng và công đoạn liên quan. Hồ sơ QC, tài khoản và thông tin liên hệ nội bộ được giữ riêng.</p>{error&&<p className="inline-error" role="alert">{error}</p>}<div className="form-actions"><Button busy={busy} onClick={create}><Link2 size={16}/>Tạo liên kết và QR mới</Button></div>{issued&&<TraceShareCard url={issued.url} qr_url={issued.qr_url}/>}<div className="share-history"><h3>Liên kết đã cấp</h3>{shares.length?shares.map(s=><div className="flex-between" key={s.id}><span><strong>{s.revoked?'Đã thu hồi':'Đang hiệu lực'}</strong><small>{timeLabel(s.created_at)}</small></span>{!s.revoked&&<Button variant="danger-outline" disabled={busy} onClick={()=>void revoke(s.id)}><Trash2 size={14}/>Thu hồi</Button>}</div>):<p className="muted">Chưa có liên kết chia sẻ.</p>}</div></Modal>}</>;
}
