'use client';
import {useEffect,useState} from 'react';
import type {Audit} from '../lib/types';
import {Button,Empty} from './ui';
import {HistoryList} from './lots';
type HistoryResponse={error?:string;entries:Audit[];next_cursor:number|null};
async function fetchHistory(id:string,next?:number,signal?:AbortSignal){const r=await fetch(`/api/lots/${encodeURIComponent(id)}/history${next?'?cursor='+next:''}`,{signal});const b=await r.json() as HistoryResponse;if(!r.ok)throw new Error(b.error);return b;}
export function LotHistory({id}:{id:string}){
 const [entries,setEntries]=useState<Audit[]>([]),[cursor,setCursor]=useState<number|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState('');
 async function load(next?:number){setBusy(true);try{const b=await fetchHistory(id,next);setEntries(previous=>next?[...previous,...b.entries]:b.entries);setCursor(b.next_cursor);setError('');}catch(e){setError(e instanceof Error?e.message:'Không tải được lịch sử.');}finally{setBusy(false);}}
 useEffect(()=>{const controller=new AbortController();void fetchHistory(id,undefined,controller.signal).then(b=>{if(!controller.signal.aborted){setEntries(b.entries);setCursor(b.next_cursor);setError('');}}).catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Không tải được lịch sử.');}).finally(()=>{if(!controller.signal.aborted)setBusy(false);});return()=>controller.abort();},[id]);
 if(error)return <Empty title="Không tải được lịch sử" description={error}><Button onClick={()=>void load()}>Thử lại</Button></Empty>;
 return <>{busy&&!entries.length?<p className="muted" role="status">Đang tải lịch sử của lô…</p>:<HistoryList entries={entries}/>}<div className="history-pagination">{cursor&&<Button variant="secondary" busy={busy} onClick={()=>void load(cursor)}>Tải thêm lịch sử</Button>}<small>Đã tải {entries.length} thao tác · Lấy trực tiếp lịch sử của lô</small></div></>;
}
