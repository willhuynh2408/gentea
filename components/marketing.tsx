'use client';
import {useEffect,useRef,useState,type PointerEvent} from 'react';
import Link from 'next/link';
import {ArrowDown,ArrowRight,ArrowUpRight,Menu,X} from 'lucide-react';
import {Brand,ActionLink} from './ui';
import {ProductPreview} from './public-pages';
import './marketing.css';

const stages=[
 {name:'Ghi nhận lô',lead:'Lô trà có tên, có nguồn ngay từ cửa kho.',keep:['Mã lô và loại trà','Nhà cung cấp, vùng nguyên liệu','Ngày tiếp nhận, khối lượng'],stop:'Thiếu nguồn cung hoặc vùng nguyên liệu thì lô chưa đủ điều kiện xét duyệt.'},
 {name:'Kiểm tra QC',lead:'Hồ sơ được xác minh, chất lượng được ghi thành kết quả.',keep:['Tài liệu đính kèm theo lô','Độ ẩm, cảm quan, tạp chất','Người kiểm tra và thời điểm'],stop:'Kết quả không đạt hoặc hồ sơ chưa xác minh sẽ giữ lô lại.'},
 {name:'Phê duyệt',lead:'QC đạt chưa phải là được dùng. Cần một quyết định.',keep:['Đối chiếu năm điều kiện sử dụng','Người phê duyệt và lý do','Lịch sử giữ lô, xét duyệt lại'],stop:'Chưa có phê duyệt hợp lệ thì server từ chối đưa lô vào mẻ.'},
 {name:'Phối trộn',lead:'Mỗi mẻ nhớ rõ đã lấy gì, từ đâu, bao nhiêu.',keep:['Lô đầu vào và khối lượng','Phiên bản công thức khi điều chỉnh','Công đoạn sấy, đóng gói'],stop:'Lấy quá khối lượng khả dụng thì toàn bộ giao dịch bị hủy.'},
 {name:'Truy xuất',lead:'Từ thành phẩm lần ngược về đúng nguồn trà.',keep:['Quan hệ lô, mẻ, thành phẩm','Liên kết và mã QR chia sẻ','Phạm vi thông tin được công bố'],stop:'Liên kết đã thu hồi thì không còn xem được.'},
];
const shifts=[
 {from:'Thông tin phân tán',why:'Hồ sơ nguồn gốc và kết quả kiểm tra nằm ở nhiều nơi.',to:'Mỗi lô một hồ sơ',how:'Nguyên liệu, tài liệu và lịch sử tập trung theo mã lô.'},
 {from:'Chưa rõ lô nào sẵn sàng',why:'Một kết quả QC đạt chưa đủ để đưa vào sản xuất.',to:'Phê duyệt trước phối trộn',how:'Release Gate kiểm tra điều kiện và chặn lô chưa được phép.'},
 {from:'Đứt đoạn sau phối trộn',why:'Các lô trộn chung khiến việc tìm lại nguồn trở nên khó.',to:'Truy xuất từ liên kết đã lưu',how:'Mỗi mẻ giữ quan hệ với lô đầu vào và khối lượng đã dùng.'},
];

const vine='M100 20C190 60 190 120 100 160C10 200 10 260 100 300C190 340 190 400 100 440C10 480 10 540 100 580';
function Journey(){
 const ref=useRef<HTMLElement>(null);const [progress,setProgress]=useState(0);
 const active=Math.min(stages.length-1,Math.round(progress*(stages.length-1)));const stage=stages[active];
 useEffect(()=>{let frame=0;const read=()=>{frame=0;const el=ref.current;if(!el)return;const box=el.getBoundingClientRect(),room=box.height-window.innerHeight;setProgress(room>0?Math.min(1,Math.max(0,-box.top/room)):0);};const queue=()=>{if(!frame)frame=requestAnimationFrame(read);};read();window.addEventListener('scroll',queue,{passive:true});window.addEventListener('resize',queue);return()=>{window.removeEventListener('scroll',queue);window.removeEventListener('resize',queue);cancelAnimationFrame(frame);};},[]);
 function go(i:number){const el=ref.current;if(!el)return;const top=el.getBoundingClientRect().top+window.scrollY;window.scrollTo({top:top+i/(stages.length-1)*(el.offsetHeight-window.innerHeight),behavior:'smooth'});}
 return <section className="hm-journey" id="how-it-works" aria-labelledby="journey-title" ref={ref}><div className="hm-pin"><div className="hm-wrap">
  <header><h2 id="journey-title">Đi theo một lô trà,<br/>từ cửa kho đến mã QR.</h2><p>Cuộn xuống để chiếc lá đi hết thân trà, hoặc chọn một chặng.</p></header>
  <div className="hm-journey-body">
   <div className="hm-vine"><svg viewBox="0 0 200 600" aria-hidden="true"><path d={vine} className="track"/><path d={vine} className="grown" pathLength={1} strokeDasharray="1" strokeDashoffset={1-progress}/>{stages.map((s,i)=><circle key={s.name} cx="100" cy={20+i*140} r={i===active?11:6} className={i<=active?'on':''}/>)}<g className="hm-leaf" style={{offsetDistance:progress*100+'%'}}><path d="M-26 0C-12-24 12-24 26 0C12 24-12 24-26 0Z"/><path d="M-22 0H22" className="rib"/></g></svg></div>
   <ol className="hm-stem">{stages.map((s,i)=><li key={s.name}><button type="button" aria-pressed={i===active} onClick={()=>go(i)}>{s.name}</button></li>)}</ol>
   <div className="hm-detail" key={active}><p className="hm-lead">{stage.lead}</p><ul>{stage.keep.map(k=><li key={k}>{k}</li>)}</ul><p className="hm-stop"><strong>Điểm dừng</strong>{stage.stop}</p></div>
  </div>
 </div></div></section>;
}

const conditions=['Nguồn gốc đầy đủ','Hồ sơ đã xác minh','Kết quả QC đạt','Không bị giữ lô','Còn khối lượng'];
function Gatekeeper(){
 const [on,setOn]=useState([true,true,false,true,true]);const count=on.filter(Boolean).length,open=count===conditions.length;
 return <section className={'hm-gate hm-wrap'+(open?' open':'')} aria-labelledby="gate-title">
  <div className="hm-gate-copy"><h2 id="gate-title">Thử làm người gác cổng.</h2><p>Bật tắt từng điều kiện. Chỉ khi đủ cả năm, lô trà mới được xét duyệt vào mẻ.</p>
   <ul>{conditions.map((c,i)=><li key={c}><button type="button" role="switch" aria-checked={on[i]} onClick={()=>setOn(on.map((v,n)=>n===i?!v:v))}><span>{c}</span><i aria-hidden="true"/></button></li>)}</ul></div>
  <div className="hm-gate-stage"><svg viewBox="-200 -200 400 400" aria-hidden="true">
   {on.map((v,i)=><g key={i} transform={`rotate(${i*72})`}><path className={v?'petal on':'petal'} d="M0-186C30-160 30-126 0-104C-30-126-30-160 0-186Z"/></g>)}
   <circle r="92" className="hm-ring"/>
   <path className="door left" d="M0-78A78 78 0 0 0 0 78Z"/><path className="door right" d="M0-78A78 78 0 0 1 0 78Z"/>
   <path className="passed" d="M-34 0C-16-30 16-30 34 0C16 30-16 30-34 0ZM-28 0H28"/>
  </svg><p className="hm-verdict" role="status"><strong>{open?'Cổng mở':'Cổng đóng'}</strong><span>{open?'Đủ điều kiện, chờ người có quyền phê duyệt.':`Còn thiếu ${conditions.length-count} điều kiện.`}</span></p></div>
 </section>;
}

function Hero(){
 const move=(e:PointerEvent<HTMLElement>)=>{if(e.pointerType!=='mouse')return;const box=e.currentTarget.getBoundingClientRect();e.currentTarget.style.setProperty('--mx',String((e.clientX-box.left)/box.width-.5));e.currentTarget.style.setProperty('--my',String((e.clientY-box.top)/box.height-.5));};
 return <section className="hm-hero" onPointerMove={move}>
  <svg className="hm-contours" viewBox="0 0 1000 1000" aria-hidden="true">{Array.from({length:13},(_,i)=><g key={i} style={{translate:`calc(var(--mx,0) * ${(16-i)*4}px) calc(var(--my,0) * ${(16-i)*4}px)`}}><path style={{animationDelay:`${-i*.7}s`}} d={`M500 ${60+i*27}C${740-i*14} ${40+i*30},${980-i*30} ${280+i*10},${900-i*25} ${520-i*3}S${640-i*6} ${960-i*29},${430+i*4} ${900-i*25}S${40+i*29} ${700-i*12},${90+i*26} ${450+i*3}S${270+i*15} ${80+i*25},500 ${60+i*27}Z`}/></g>)}</svg>
  <div className="hm-wrap">
   <h1><span><span>Giữ rõ nguồn gốc.</span></span><br/><span><span>Kiểm soát <em>từng lô trà.</em></span></span></h1>
   <div className="hm-hero-row"><p>Mỗi lô trà đều có một câu chuyện. GIỮ LÔ giúp bạn giữ trọn hành trình ấy, từ vùng nguyên liệu đến từng mẻ phối trộn.</p><div className="hm-actions"><ActionLink href="/login">Đăng nhập GIỮ LÔ<ArrowRight size={18}/></ActionLink><a className="hm-link" href="#how-it-works">Xem hành trình một lô<ArrowDown size={16}/></a></div></div>
   <p className="hm-for">Dành cho <b>hợp tác xã</b>, <b>cơ sở chế biến</b> và <b>doanh nghiệp trà</b> Việt.</p>
  </div>
 </section>;
}
function Band(){const words=['Nguồn gốc','Chất lượng','Phê duyệt','Phối trộn','Truy xuất'];return <div className="hm-band" aria-hidden="true"><div>{[0,1].map(n=><span key={n}>{words.map(w=><b key={w}>{w}<i/></b>)}</span>)}</div></div>;}

export function Marketing(){const [menu,setMenu]=useState(false);const close=()=>setMenu(false);return <div className="hm">
 <header className="hm-nav hm-wrap"><Link href="/" aria-label="GIỮ LÔ trang chủ"><Brand/></Link><nav className={menu?'open':''} aria-label="Điều hướng website"><Link href="/about" onClick={close}>Về GIỮ LÔ</Link><Link href="/solution" onClick={close}>Giải pháp</Link><a href="#how-it-works" onClick={close}>Cách hoạt động</a><a href="#product-preview" onClick={close}>Giao diện</a><Link href="/login">Đăng nhập</Link></nav><ActionLink href="/login">Bắt đầu sử dụng<ArrowUpRight size={16}/></ActionLink><button type="button" className="icon-button hm-menu" aria-label="Menu" aria-expanded={menu} onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button></header>
 <main>
  <Hero/>
  <Band/>
  <Journey/>
  <section className="hm-shift hm-wrap" id="problem" aria-labelledby="shift-title"><h2 id="shift-title"><span className="lit">Nhiều lô nguyên liệu. Cần một nguồn thông tin rõ ràng.</span></h2><ul id="solution">{shifts.map(s=><li key={s.to}><div className="hm-from"><h3>{s.from}</h3><p>{s.why}</p></div><ArrowRight aria-hidden="true" size={28}/><div className="hm-to"><h3>{s.to}</h3><p>{s.how}</p></div></li>)}</ul></section>
  <Gatekeeper/>
  <div className="hm-wrap"><ProductPreview/></div>
  <section className="hm-end"><div className="hm-wrap"><h2><span>Giữ thông tin rõ ràng.</span><span>Giữ chất lượng trong tầm kiểm soát.</span></h2><Link className="hm-big-link" href="/login">Trải nghiệm GIỮ LÔ<ArrowRight size={34}/></Link></div></section>
 </main>
 <footer className="hm-footer hm-wrap"><Brand/><p>Nền tảng kiểm soát lô trà · GenTea</p><Link href="/login">Đăng nhập GIỮ LÔ<ArrowUpRight size={14}/></Link><small>GIỮ LÔ hỗ trợ kiểm soát các quy trình thực hiện qua hệ thống; không tự xác minh chất lượng vật lý của nguyên liệu.</small><span className="hm-wordmark" aria-hidden="true">GIỮ LÔ</span></footer>
</div>}
