'use client';
import {useRef,useState,type FormEvent} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import Link from 'next/link';
import {ArrowLeft,ArrowRight,LockKeyhole,Plus,UsersRound,KeyRound,ShieldCheck} from 'lucide-react';
import {Brand,Button,Field,PageHeader,SectionTitle,Modal,roles,Empty} from './ui';
import {useApp} from './context';
import {TeaSprig} from './tea-specimen';

function businessReturnPath(next: string | null) {
  if (!next?.startsWith('/business')) return '/business';
  const base = 'https://business.invalid';
  const target = new URL(next, base);
  return target.origin === base && /^\/business(?:\/[A-Za-z0-9_-]+)*\/?$/.test(target.pathname)
    ? target.pathname + target.search + target.hash
    : '/business';
}

export function AuthPortal() {
  const router = useRouter();
  const params = useSearchParams();
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const form = new FormData(event.currentTarget);
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.get('email'), password: form.get('password') }),
      });
      if (response.status === 429) {
        setError('Quá nhiều lần đăng nhập. Vui lòng thử lại sau 15 phút.');
        return;
      }
      if (!response.ok) throw new Error();
      router.replace(businessReturnPath(params.get('next')));
    } catch {
      setError('Không thể đăng nhập. Vui lòng kiểm tra thông tin và thử lại.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return <div className="login-page">
    <aside className="login-story">
      <Link href="/" aria-label="GIỮ LÔ, trang chủ"><Brand light /></Link>
      <svg className="sp-art login-sprig" viewBox="24 56 560 564" aria-hidden="true"><TeaSprig /></svg>
      <span className="login-story-bottom"><ShieldCheck size={22} aria-hidden="true" />Dữ liệu riêng theo tổ chức.</span>
    </aside>
    <main className="login-main">
      <Link href="/" className="back-link"><ArrowLeft size={15} aria-hidden="true" />Quay về trang chủ</Link>
      <div className="login-card">
        <h1 className="text-3xl font-semibold">Đăng nhập GIỮ LÔ Business</h1>
        <p>Truy cập không gian làm việc để quản lý lô trà, chất lượng, đơn hàng và truy xuất sản phẩm.</p>
        {params.get('reason') === 'expired' && <p role="status">Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.</p>}
        <form className="auth-form" onSubmit={submit}>
          <Field label="Email công việc"><input name="email" required type="email" autoComplete="username" maxLength={254} placeholder="name@company.vn" /></Field>
          <Field label="Mật khẩu"><input name="password" required type="password" autoComplete="current-password" maxLength={128} placeholder="Nhập mật khẩu" /></Field>
          {error && <p className="inline-error" role="alert">{error}</p>}
          <Button busy={busy} type="submit" className="full-width">{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}<ArrowRight size={17} aria-hidden="true" /></Button>
        </form>
        <p><LockKeyhole size={13} aria-hidden="true" /> Liên hệ quản trị viên của tổ chức để được cấp quyền truy cập.</p>
      </div>
      <footer className="auth-alternatives"><Link href="/passport">Tra cứu hộ chiếu trà</Link></footer>
    </main>
  </div>;
}
export function Users(){
 const {data}=useApp();const [open,setOpen]=useState(false);
 if(data.user.role!=='ADMIN'||data.user.is_demo)return <Empty title="Không có quyền quản lý nhân sự" description="Chức năng dành cho quản trị viên của tổ chức."/>;
 return <><PageHeader eyebrow="HỆ THỐNG / NHÂN SỰ" title="Người dùng" description="Cấp tài khoản và vai trò trong tổ chức của bạn."><Button onClick={()=>setOpen(true)}><Plus size={16}/>Thêm nhân sự</Button></PageHeader><section className="card"><SectionTitle title={`${data.users.length} thành viên`} description={data.user.organization_name}/><div className="member-list">{data.users.map(u=><div key={u.id}><span className="tea-icon"><UsersRound size={20}/></span><span><strong>{u.name}</strong><small>{roles[u.role]}</small></span><span className="badge neutral">{u.id===data.user.id?'Bạn':roles[u.role]}</span></div>)}</div><p className="footnote muted">Admin: toàn quyền · QC: hồ sơ, QC, phê duyệt · Operator: tiếp nhận lô, phối trộn. Vai trò được kiểm tra tại server và cơ sở dữ liệu.</p></section>{open&&<Modal title="Thêm tài khoản nhân sự" description="Tài khoản được gắn vào tổ chức hiện tại." onClose={()=>setOpen(false)}><NewUser onDone={()=>setOpen(false)}/></Modal>}</>;
}
function NewUser({onDone}:{onDone:()=>void}){
 const {perform,busy}=useApp();const [v,setV]=useState({name:'',email:'',role:'OPERATOR',password:''});
 async function submit(e:FormEvent){e.preventDefault();if(await perform('/users',v,'Đã tạo tài khoản nhân sự.')){setV({name:'',email:'',role:'OPERATOR',password:''});onDone();}}
 return <form onSubmit={submit}><div className="form-grid"><Field label="Họ tên *"><input required maxLength={100} value={v.name} onChange={e=>setV({...v,name:e.target.value})}/></Field><Field label="Email *"><input required type="email" maxLength={254} autoComplete="off" value={v.email} onChange={e=>setV({...v,email:e.target.value})}/></Field><Field label="Vai trò *"><select value={v.role} onChange={e=>setV({...v,role:e.target.value})}><option value="OPERATOR">Nhân viên vận hành</option><option value="QC">Nhân viên QC</option><option value="ADMIN">Quản trị viên</option></select></Field><Field label="Mật khẩu ban đầu *" hint="Tối thiểu 12 ký tự; nhân sự có thể tự đổi sau đăng nhập."><input required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={v.password} onChange={e=>setV({...v,password:e.target.value})}/></Field></div><div className="form-actions"><Button type="button" variant="secondary" onClick={onDone}>Hủy</Button><Button busy={busy} type="submit">Tạo tài khoản</Button></div></form>;
}
export function Account(){
 const {data}=useApp();const router=useRouter();const [v,setV]=useState({current_password:'',new_password:'',confirm:''}),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function submit(e:FormEvent){e.preventDefault();if(v.new_password!==v.confirm){setError('Mật khẩu xác nhận chưa khớp.');return;}setBusy(true);try{const r=await fetch('/api/auth/password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(v)});const b=await r.json() as {error?:string};if(!r.ok)throw new Error(b.error);router.push('/login');}catch(e){setError(e instanceof Error?e.message:'Không đổi được mật khẩu.');}finally{setBusy(false);}}
 return <><PageHeader eyebrow="HỆ THỐNG / TÀI KHOẢN" title="Tài khoản của bạn" description={`${data.user.name} · ${roles[data.user.role]}`}/><section className="card account-card"><SectionTitle title="Đổi mật khẩu" description="Sau khi đổi, mọi phiên đăng nhập của tài khoản sẽ kết thúc."/><form className="auth-form" onSubmit={submit}><Field label="Mật khẩu hiện tại *"><input required type="password" maxLength={128} autoComplete="current-password" value={v.current_password} onChange={e=>setV({...v,current_password:e.target.value})}/></Field><Field label="Mật khẩu mới *" hint="Từ 12 đến 128 ký tự."><input required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={v.new_password} onChange={e=>setV({...v,new_password:e.target.value})}/></Field><Field label="Xác nhận mật khẩu mới *"><input required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={v.confirm} onChange={e=>setV({...v,confirm:e.target.value})}/></Field>{error&&<p className="inline-error" role="alert">{error}</p>}<Button busy={busy} type="submit"><KeyRound size={16}/>Đổi mật khẩu</Button></form></section></>;
}
