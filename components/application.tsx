'use client';
import {useState,useEffect,useCallback,useRef} from 'react';
import {usePathname,useRouter,useSearchParams} from 'next/navigation';
import Link from 'next/link';
import {LayoutDashboard,Layers3,ClipboardCheck,ShieldCheck,GitMerge,ScanLine,History,ChevronRight,Menu,X,RefreshCw,LogOut,Info,CheckCircle2,AlertCircle,Building2,BarChart3,Settings2,Bell,Factory,CloudOff,PlugZap} from 'lucide-react';
import {AppContext} from './context';
import {actionLabel} from '../lib/action-label';
import {hasRole,type AppData} from '../lib/types';
import {Brand,roles,Skeleton,Button,Empty,SearchBox,PageHeader} from './ui';
import {Marketing,Login} from './marketing';
import {Dashboard} from './dashboard';
import {Lots,NewLot,LotDetail,HistoryList} from './lots';
import {QualityControl,ReleaseGate} from './quality';
import {Blending,NewBlend,BatchDetail} from './blending';
import {Traceability} from './traceability';
import {AuthPortal,Account} from './accounts';
import {Suppliers,Reports,Settings,UserManagement,Notifications} from './management';
import {Production} from './production';
import {AboutPage,SolutionPage,PublicTrace,SupplierPortal} from './public-pages';
import {OfflineDrafts,OfflineStatus} from './offline';
import {Integrations} from './integrations';
import './management.css';

const nav=[
 {href:'/dashboard',label:'Tổng quan',Icon:LayoutDashboard,group:'TỔNG QUAN'},
 {href:'/lots',label:'Quản lý lô trà',Icon:Layers3,group:'VẬN HÀNH'},
 {href:'/quality-control',label:'Kiểm tra chất lượng',Icon:ClipboardCheck},
 {href:'/release-gate',label:'Release Gate',Icon:ShieldCheck},
 {href:'/blending',label:'Phối trộn',Icon:GitMerge},
 {href:'/production',label:'Sản xuất & thành phẩm',Icon:Factory},
 {href:'/traceability',label:'Truy xuất nguồn gốc',Icon:ScanLine,group:'THÔNG TIN & KIỂM SOÁT'},
 {href:'/reports',label:'Báo cáo & phân tích',Icon:BarChart3},
 {href:'/notifications',label:'Thông báo',Icon:Bell},
 {href:'/history',label:'Lịch sử thao tác',Icon:History},
 {href:'/suppliers',label:'Nhà cung cấp',Icon:Building2,group:'HỆ THỐNG'},
 {href:'/settings',label:'Cài đặt & tiêu chí QC',Icon:Settings2},
 {href:'/users',label:'Người dùng',Icon:Building2},
 {href:'/integrations',label:'Kết nối ERP/API',Icon:PlugZap},
 {href:'/offline',label:'Bản nháp ngoại tuyến',Icon:CloudOff},
 {href:'/account',label:'Tài khoản',Icon:ShieldCheck},
];
const publicPaths=['/','/about','/solution','/demo','/login'];
export function Application(){
 const pathname=usePathname(),router=useRouter(),params=useSearchParams();
 const sidebarRef=useRef<HTMLElement>(null);const [mobile,setMobile]=useState(false),[data,setData]=useState<AppData|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[drawer,setDrawer]=useState(false),[notice,setNotice]=useState<{message:string;error:boolean}|null>(null),[unread,setUnread]=useState(0);
 const isPublic=publicPaths.includes(pathname)||pathname.startsWith('/trace/')||pathname.startsWith('/supplier-portal/');const page=nav.find(n=>pathname.startsWith(n.href))??nav[0];
 const toast=useCallback((message:string,error=false)=>setNotice({message,error}),[]);
 const refresh=useCallback(async()=>{
  try{const r=await fetch('/api/state',{cache:'no-store'});const b=await r.json() as AppData&{error?:string};if(r.status===401){router.replace('/login');return;}if(!r.ok)throw new Error(b.error);setData(b);setError('');try{localStorage.setItem('giu-lo:offline-scope',JSON.stringify({organizationId:b.user.organization_id,userId:b.user.id}));}catch{}
   fetch('/api/management',{cache:'no-store'}).then(async r=>r.ok?await r.json() as {notifications:{read:number|boolean}[]}:null).then(m=>{if(m)setUnread(m.notifications.filter(n=>!n.read).length);}).catch(()=>{});
  }catch(e){setError(e instanceof Error?e.message:'Không thể tải dữ liệu.');}
 },[router]);
 useEffect(()=>{const m=window.matchMedia('(max-width:860px)');const update=()=>setMobile(m.matches);update();m.addEventListener('change',update);return()=>m.removeEventListener('change',update);},[]);
 useEffect(()=>{if(!mobile||!drawer)return;const previous=document.activeElement as HTMLElement|null;const node=sidebarRef.current;const elements=()=>Array.from(node?.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),select')??[]).filter(e=>e.offsetParent!==null);elements()[0]?.focus();const trap=(e:KeyboardEvent)=>{if(e.key==='Escape'){setDrawer(false);return;}if(e.key!=='Tab')return;const list=elements();if(e.shiftKey&&document.activeElement===list[0]){e.preventDefault();list.at(-1)?.focus();}else if(!e.shiftKey&&document.activeElement===list.at(-1)){e.preventDefault();list[0]?.focus();}};node?.addEventListener('keydown',trap);return()=>{node?.removeEventListener('keydown',trap);previous?.focus();};},[mobile,drawer]);
 useEffect(()=>{let active=true;void (async()=>{if(!isPublic)await refresh();if(active)setDrawer(false);})();document.title=`${isPublic?'Giữ rõ nguồn gốc':page.label} · GIỮ LÔ`;return()=>{active=false;};},[pathname,isPublic,refresh,page.label]);
 useEffect(()=>{if(notice){const timer=setTimeout(()=>setNotice(null),6500);return()=>clearTimeout(timer);}},[notice]);
 useEffect(()=>{document.body.style.overflow=drawer?'hidden':'';return()=>{document.body.style.overflow='';};},[drawer]);
 async function perform<T=Record<string,unknown>>(path:string,payload?:unknown,message='Đã lưu thay đổi.',method='POST'):Promise<T|null>{
  if(busy)return null;setBusy(true);try{const isForm=payload instanceof FormData;const r=await fetch('/api'+path,{method,headers:isForm?{}:{'Content-Type':'application/json'},body:payload===undefined?undefined:isForm?payload:JSON.stringify(payload)});const b=await r.json() as {error?:string;[key:string]:unknown};if(!r.ok){if(r.status===401)router.replace('/login');if(r.status===409)await refresh();throw new Error(b.error??'Không thể lưu thay đổi.');}await refresh();toast(message);return b as T;}catch(e){toast(e instanceof Error?e.message:'Không thể lưu thay đổi. Vui lòng thử lại.',true);return null;}finally{setBusy(false);}
 }
 async function switchRole(role:string){setBusy(true);try{const r=await fetch('/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({role})});const b=await r.json() as {error?:string;[key:string]:unknown};if(!r.ok)throw new Error(b.error);await refresh();toast('Đã chuyển vai trò demo. Dữ liệu được giữ nguyên.');}catch(e){toast(e instanceof Error?e.message:'Không thể đổi vai trò.',true);}finally{setBusy(false);}}
 async function signOut(){const r=await fetch('/api/session',{method:'DELETE'});if(!r.ok){toast('Không thể đăng xuất. Vui lòng thử lại.',true);return;}try{localStorage.removeItem('giu-lo:offline-scope');}catch{}setData(null);router.push('/login');}
 if(isPublic){
  if(pathname==='/login')return <AuthPortal/>;if(pathname==='/demo')return <Login/>;if(pathname==='/about')return <AboutPage/>;if(pathname==='/solution')return <SolutionPage/>;
  if(pathname.startsWith('/trace/'))return <PublicTrace token={decodeURIComponent(pathname.slice(7))}/>;
  if(pathname.startsWith('/supplier-portal/'))return <SupplierPortal token={decodeURIComponent(pathname.slice(17))}/>;
  return <Marketing/>;
 }
 let content;
 if(pathname==='/dashboard')content=<Dashboard/>;
 else if(pathname==='/lots')content=<Lots/>;
 else if(pathname==='/lots/new')content=<NewLot/>;
 else if(pathname.startsWith('/lots/'))content=<LotDetail key={pathname} id={decodeURIComponent(pathname.slice(6))}/>;
 else if(pathname==='/quality-control')content=<QualityControl/>;
 else if(pathname==='/release-gate')content=<ReleaseGate/>;
 else if(pathname==='/blending')content=<Blending/>;
 else if(pathname==='/blending/new')content=<NewBlend/>;
 else if(pathname.startsWith('/blending/'))content=<BatchDetail id={decodeURIComponent(pathname.slice(10))}/>;
 else if(pathname==='/production')content=<Production/>;
 else if(pathname==='/traceability')content=<Traceability/>;
 else if(pathname==='/suppliers')content=<Suppliers/>;
 else if(pathname==='/reports')content=<Reports/>;
 else if(pathname==='/settings')content=<Settings/>;
 else if(pathname==='/users')content=<UserManagement/>;
 else if(pathname==='/notifications')content=<Notifications/>;
 else if(pathname==='/integrations')content=<Integrations/>;
 else if(pathname==='/offline'&&data)content=<OfflineDrafts organizationId={data.user.organization_id} userId={data.user.id} onSynced={refresh}/>;
 else if(pathname==='/account')content=<Account/>;
 else if(pathname==='/history'&&data)content=<HistoryPage data={data}/>;
 else content=<Empty title="Trang không tồn tại" description="Chọn một mục trong thanh điều hướng."/>;
 const visible=nav.filter(n=>{if(!data)return false;if(n.href==='/users')return !data.user.is_demo&&hasRole(data.user,['ADMIN']);if(n.href==='/account')return !data.user.is_demo;return true;});
 return <div className="app-shell"><a className="skip-link" href="#main">Đến nội dung chính</a>{drawer&&<div className="sidebar-backdrop" onClick={()=>setDrawer(false)}/>}
  <aside ref={sidebarRef} inert={mobile&&!drawer?true:undefined} aria-label="Điều hướng ứng dụng" className={'sidebar '+(drawer?'open':'')}>
   <Link className="sidebar-brand" href="/dashboard"><Brand light/></Link><button className="icon-button sidebar-close" aria-label="Đóng menu" onClick={()=>setDrawer(false)}><X size={20}/></button>
   <div className="workspace-switch"><span><Building2 size={19}/></span><div><strong>{data?.user.organization_name??'GIỮ LÔ'}</strong><small>{data?.user.is_demo?'Không gian minh họa':'Không gian tổ chức'}</small></div></div>
   <nav aria-label="Điều hướng chính">{visible.map(n=><div key={n.href}>{n.group&&<span className="nav-group">{n.group}</span>}<Link href={n.href} className={pathname.startsWith(n.href)?'active':''} aria-current={pathname.startsWith(n.href)?'page':undefined}><n.Icon size={19}/><span>{n.label}</span>{n.href==='/notifications'&&unread>0&&<span className="nav-count">{unread}</span>}</Link></div>)}</nav>
   <div className="sidebar-profile"><span className="avatar gold">{data?.user.name.split(' ').map(s=>s[0]).join('')??'GL'}</span><div><strong>{data?.user.name??'Đang tải…'}</strong><small>{data?(data.user.roles??[data.user.role]).map(r=>roles[r]).join(' · '):'GIỮ LÔ'}</small></div><button aria-label="Đăng xuất" onClick={signOut}><LogOut size={17}/></button></div>
  </aside>
  <div className="app-body" inert={mobile&&drawer?true:undefined}><header className="topbar"><div><button className="icon-button mobile-menu" aria-label="Mở menu điều hướng" aria-expanded={drawer} onClick={()=>setDrawer(true)}><Menu size={21}/></button><div className="breadcrumb"><span>Không gian làm việc</span><ChevronRight size={13}/><strong>{page.label}</strong></div></div><div className="topbar-right"><Link className="icon-button" href="/notifications" aria-label={`${unread} thông báo chưa đọc`}><Bell size={18}/>{unread>0&&<span className="notification-counter">{unread}</span>}</Link><button className="icon-button refresh-button" disabled={busy} onClick={()=>void refresh()} aria-label="Làm mới dữ liệu"><RefreshCw size={17} className={busy?'spin':''}/></button>{data?.user.is_demo?<label className="role-select"><span>Vai trò demo</span><select aria-label="Đổi vai trò demo" disabled={busy} value={data.user.role} onChange={e=>void switchRole(e.target.value)}><option value="ADMIN">Quản trị viên</option><option value="QC">Nhân viên QC</option><option value="OPERATOR">Nhân viên vận hành</option></select></label>:data?<span className="secure-pill">{roles[data.user.role]}</span>:null}<span className="avatar">{data?.user.name.split(' ').map(s=>s[0]).join('')??'GL'}</span></div></header>
   <div className="demo-banner"><span><Info size={14}/><strong>{data?.user.is_demo?'DỮ LIỆU MINH HỌA':'DỮ LIỆU TỔ CHỨC'}</strong><span>{data?.user.is_demo?'Không gian trải nghiệm riêng · Thao tác lưu tại server':'Dữ liệu nội bộ · Truy cập theo phân quyền'}</span></span><Link href="/offline" className="demo-indicator"><CloudOff size={13}/>Nhập liệu ngoại tuyến</Link></div>
   <main id="main" className="main-content">{error&&!data?<div className="card"><Empty title="Chưa tải được dữ liệu" description={error}><Button onClick={()=>void refresh()}>Thử lại</Button></Empty></div>:data?<AppContext.Provider key={pathname+params.toString()} value={{data,busy,refresh,perform,toast}}>{error&&<p className="notice warning" role="status">{error} · Đang giữ dữ liệu đã tải; các thao tác cần kết nối server.</p>}{content}</AppContext.Provider>:<Skeleton/>}</main>
   <OfflineStatus/>
  </div>
  {notice&&<div className={'toast '+(notice.error?'error':'')} role={notice.error?'alert':'status'}>{notice.error?<AlertCircle size={21}/>:<CheckCircle2 size={21}/>}<p>{notice.message}</p><button onClick={()=>setNotice(null)} aria-label="Đóng thông báo"><X size={16}/></button></div>}
 </div>;
}
function HistoryPage({data}:{data:AppData}){const [search,setSearch]=useState(''),[actor,setActor]=useState('');const filtered=data.audit.filter(a=>(!actor||a.actor_id===actor)&&`${actionLabel(a.action)} ${a.action} ${a.actor_name} ${data.lots.find(l=>l.id===a.entity_id)?.code??data.batches.find(b=>b.id===a.entity_id)?.code??''}`.toLowerCase().includes(search.toLowerCase()));return <><PageHeader eyebrow="MINH BẠCH / AUDIT TRAIL" title="Lịch sử thao tác" description="Theo dõi ai đã làm gì, vào thời điểm nào và trên dữ liệu nào."/><section className="card"><div className="filter-toolbar"><SearchBox value={search} onChange={setSearch} placeholder="Tìm thao tác, mã lô hoặc người thực hiện…"/><select aria-label="Lọc người thực hiện" value={actor} onChange={e=>setActor(e.target.value)}><option value="">Tất cả người thực hiện</option>{data.users.map(u=><option value={u.id} key={u.id}>{u.name}</option>)}</select><span className="muted">{filtered.length} thao tác</span></div><HistoryList entries={filtered}/></section><p className="muted footnote">300 thao tác gần nhất của tổ chức. Lịch sử đầy đủ của từng lô nằm trong hồ sơ lô và được phân trang.</p></>}
