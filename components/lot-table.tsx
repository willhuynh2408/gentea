'use client';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {ArrowUpRight} from 'lucide-react';
import {TeaIcon} from './tea-icon';
import type {Lot} from '../lib/types';
import {Badge,fmt,dateLabel,Empty} from './ui';
export function LotTable({lots}:{lots:Lot[]}){const router=useRouter();if(!lots.length)return <Empty title="Chưa có lô trà phù hợp" description="Thay đổi bộ lọc hoặc tạo lô trà đầu tiên."/>;return <div className="table-scroll"><table><thead><tr><th>Mã lô / Loại trà</th><th>Nguồn cung</th><th>Ngày nhập</th><th className="numeric">Khả dụng</th><th>Kiểm tra QC</th><th>Trạng thái sử dụng</th><th><span className="sr-only">Chi tiết</span></th></tr></thead><tbody>{lots.map(l=><tr className="clickable-row" key={l.id} onClick={e=>{if(!(e.target as Element).closest('a,button')&&!e.ctrlKey&&!e.metaKey)router.push('/lots/'+encodeURIComponent(l.id));}}><td><Link className="lot-cell" href={'/lots/'+encodeURIComponent(l.id)}><TeaIcon teaType={l.tea_type}/><span><strong>{l.code}</strong><small>{l.tea_type}{l.archived?' · Đã lưu trữ':''}</small></span></Link></td><td><span>{l.supplier}</span><small>{l.origin}</small></td><td className="nowrap">{dateLabel(l.received_at)}</td><td className="numeric"><strong>{fmt(l.available_grams)}</strong><span className="muted"> kg</span></td><td><Badge status={l.qc_status}/></td><td><Badge status={l.release_status}/></td><td><Link className="icon-button" href={'/lots/'+encodeURIComponent(l.id)} aria-label={'Chi tiết '+l.code}><ArrowUpRight size={17}/></Link></td></tr>)}</tbody></table></div>}
