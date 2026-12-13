'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ClipboardCheck, Factory, GitBranch, Inbox, Layers3, PackageCheck, ScanLine, Settings2, ShoppingBag } from 'lucide-react';
import type { BusinessActor, Permission } from '../lib/assurance-access';
import type { Allocation } from '../lib/assurance-allocation';
import type { IntakeLot } from '../lib/assurance-intake';
import type { listPassports } from '../lib/assurance-passport';
import type { listProduction } from '../lib/assurance-production';
import { hasRole } from '../lib/types';
import { Brand, dateLabel } from './ui';
import { ActionForm, Alert, Loading, lotQC, RecordLink, Section, Status, Table, Title, useBusiness } from './business-ui';
import { BusinessLot, LotsIndex, NewBusinessLot } from './business-intake';
import { AllocationRecord, AllocationsIndex, NewOrder, OrderRecord, OrdersIndex } from './business-orders';
import { GenealogyRecord, ProductionIndex, ProductionRecord, productionState } from './business-production';
import { NewPassport, PassportRecord, PassportsIndex } from './business-passports';

const groups = [
  { items: [{ path: '', label: 'Công việc cần xử lý', icon: Inbox }] },
  { label: 'Nguyên liệu', items: [{ path: 'lots', label: 'Lô nguyên liệu', icon: Layers3 }, { path: 'qc', label: 'Kiểm định QC', icon: ClipboardCheck }] },
  { label: 'Đơn hàng', items: [{ path: 'orders', label: 'Đơn hàng và đối chiếu', icon: ShoppingBag }, { path: 'allocations', label: 'Cấp phát', icon: PackageCheck }] },
  { label: 'Sản xuất', items: [{ path: 'production', label: 'Lệnh sản xuất', icon: Factory }, { path: 'genealogy', label: 'Truy xuất lô', icon: GitBranch }] },
  { label: 'Công bố', items: [{ path: 'passports', label: 'Tea Passport', icon: ScanLine }] },
  { label: 'Quản trị', items: [{ path: 'access', label: 'Phân quyền Business', icon: Settings2 }] },
];

function Navigation({ actor, active }: { actor: BusinessActor; active: string }) {
  return <nav aria-label="Điều hướng Business">{groups.map(group => {
    const items = group.items.filter(item => item.path !== 'access' || hasRole(actor, ['ADMIN']));
    if (!items.length) return null;
    return <div className="g2-navigation-group" key={group.label ?? 'queue'}>{group.label && <p>{group.label}</p>}
      {items.map(({ path, label, icon: Icon }) => <Link key={label} href={'/business' + (path ? '/' + path : '')} aria-current={path === active ? 'page' : undefined}><Icon size={16} aria-hidden="true" />{label}</Link>)}
    </div>;
  })}<div className="g2-navigation-group"><Link href="/dashboard">Không gian 1.0</Link><Link href="/account">Tài khoản</Link></div></nav>;
}

type QueueData = { lots: IntakeLot[]; allocations: Allocation[]; production: Awaited<ReturnType<typeof listProduction>>; passports: Awaited<ReturnType<typeof listPassports>>['passports'] };

function WorkQueue({ actor }: { actor: BusinessActor }) {
  const { data, error, refresh } = useBusiness<QueueData>('/queue');
  const [filter, setFilter] = useState('');
  const rows = data ? [
    ...data.lots.map(lot => ({ type: 'QC', path: '/qc/' + lot.id, code: lot.code, action: lot.evidence_pending || !lot.evidence_complete ? 'Bổ sung hồ sơ' : 'Kiểm tra quyết định QC', role: 'QC', date: lot.updated_at, status: lotQC(lot) })),
    ...data.allocations.map(row => ({ type: 'Cấp phát', path: '/allocations/' + row.id, code: row.code, action: row.status === 'PROPOSED' ? 'Rà soát đề nghị' : 'Kiểm tra trước khi xuất', role: row.status === 'PROPOSED' ? 'Phê duyệt cấp phát' : 'Kho', date: row.acted_at ?? row.created_at, status: row.status })),
    ...data.production.map(row => ({ type: 'Sản xuất', path: '/production/' + row.id, code: row.run?.finished_code ?? row.code, action: row.run?.impact ? 'Đánh giá ảnh hưởng HOLD' : row.run?.pending ? 'Rà soát số liệu thực tế' : 'Ghi nhận sử dụng thực tế', role: row.run?.impact ? 'QC' : row.run?.pending ? 'Phê duyệt cấp phát' : 'Nhà máy', date: row.acted_at ?? row.created_at, status: productionState(row.run) })),
    ...data.passports.map(row => ({ type: 'Tea Passport', path: '/passports/' + row.id, code: row.finished_code, action: 'Xử lý phiên bản nội dung', role: 'Thương hiệu', date: row.published_at ?? row.revoked_at, status: row.latest?.status ?? 'DRAFT' })),
  ].filter(row => !filter || row.type === filter) : [];
  return <><Title action={hasRole(actor, ['OPERATOR']) && <Link className="g2-button" href="/business/lots/new">Tạo lô</Link>}>Công việc cần xử lý</Title>
    {!data ? <Loading error={error} retry={refresh} /> : <>
      <p className="g2-muted">{data.lots.length} hồ sơ QC · {data.allocations.length} hồ sơ cấp phát · {data.production.length} lệnh sản xuất · {data.passports.length} Tea Passport</p>
      <div className="g2-toolbar"><label>Nhóm công việc<select value={filter} onChange={event => setFilter(event.target.value)}>
        {['', 'QC', 'Cấp phát', 'Sản xuất', 'Tea Passport'].map(value => <option key={value} value={value}>{value || 'Tất cả'}</option>)}
      </select></label></div>
      <Table label="Công việc cần xử lý" headers={['Hồ sơ', 'Việc cần làm', 'Vai trò', 'Ngày', 'Trạng thái']}
        empty={filter ? 'Nhóm này chưa có công việc cần xử lý.' : 'Chưa có công việc cần xử lý trong tổ chức.'}
        rows={rows.map(row => [<RecordLink key="record-link-1" path={row.path}>{row.code}</RecordLink>, row.action, row.role, row.date ? dateLabel(row.date) : '—', <Status key="status-5" value={row.status} />])} />
    </>}
  </>;
}

const permissions: Record<Permission, string> = { BRAND: 'Thương hiệu', ALLOCATION_APPROVER: 'Phê duyệt cấp phát' };

function Access({ actor }: { actor: BusinessActor }) {
  const { data, error, refresh } = useBusiness<{ staff: { id: string; name: string; role: string; permissions: Permission[] }[] }>('/access');
  return <><Title description="Chỉ định nhân sự trong tổ chức để duyệt cấp phát hoặc nội dung Tea Passport." action={<Link className="g2-secondary" href="/users">Quản lý người dùng</Link>}>Phân quyền Business</Title>
    {!data ? <Loading error={error} retry={refresh} /> : <Table label="Quyền Business" headers={['Nhân sự', 'Quyền hiện có', 'Cập nhật']}
      rows={data.staff.map(user => [user.name, user.permissions.map(value => permissions[value]).join(', ') || '—', user.id === actor.id ? 'Tài khoản hiện tại'
        : <ActionForm key="action-form-3" endpoint={'/access/' + user.id} build={form => ({ permission: form.get('permission'), enabled: form.get('enabled') === 'true' })} label="Lưu quyền" onSaved={refresh} variant="secondary">
            <label>Quyền của {user.name}<select name="permission"><option value="BRAND">Thương hiệu</option><option value="ALLOCATION_APPROVER">Phê duyệt cấp phát</option></select></label>
            <label>Thao tác<select name="enabled"><option value="true">Cấp quyền</option><option value="false">Thu hồi quyền</option></select></label>
          </ActionForm>])} />}
    <Section title="Cấu hình hiện hành"><div className="g2-actions"><Link className="g2-link" href="/settings">Chính sách QC</Link><Link className="g2-link" href="/suppliers">Nhà cung cấp</Link></div></Section>
  </>;
}

function GenealogyIndex() {
  const { data, error, refresh } = useBusiness<{ production: Awaited<ReturnType<typeof listProduction>> }>('/production');
  return <><Title>Truy xuất lô</Title><p>Chọn lô thành phẩm để xem nguyên liệu thực tế. Để truy xuất đầu ra của lô nguyên liệu, mở chi tiết lô.</p>
    {!data ? <Loading error={error} retry={refresh} /> : <Table label="Hồ sơ truy xuất" headers={['Lô thành phẩm', 'Đơn hàng', 'Trạng thái']}
      empty="Chưa có lô thành phẩm được xác nhận."
      rows={data.production.filter(row => row.run?.current_version).map(row => [<RecordLink key="record-link-1" path={'/genealogy/' + row.id}>{row.run?.finished_code}</RecordLink>, row.code, <Status key="status-3" value={productionState(row.run)} />])} />}
  </>;
}

function Screen({ actor, segments }: { actor: BusinessActor; segments: string[] }) {
  const [section, id, action, ...extra] = segments;
  if (!extra.length && (!action || section === 'passports')) {
    if (!section) return <WorkQueue actor={actor} />;
    if (section === 'lots' && id === 'new') return <NewBusinessLot actor={actor} />;
    if (section === 'lots' || section === 'qc') return id ? <BusinessLot actor={actor} id={id} qc={section === 'qc'} /> : <LotsIndex actor={actor} qc={section === 'qc'} />;
    if (section === 'orders' && id === 'new') return <NewOrder actor={actor} />;
    if (section === 'orders') return id ? <OrderRecord actor={actor} id={id} /> : <OrdersIndex actor={actor} />;
    if (section === 'allocations') return id ? <AllocationRecord actor={actor} id={id} /> : <AllocationsIndex />;
    if (section === 'production') return id ? <ProductionRecord actor={actor} id={id} /> : <ProductionIndex />;
    if (section === 'genealogy') return id ? <GenealogyRecord actor={actor} id={id} /> : <GenealogyIndex />;
    if (section === 'passports' && id === 'new' && action) return <NewPassport actor={actor} runId={action} />;
    if (section === 'passports' && (!action || action === 'preview')) return id ? <PassportRecord actor={actor} id={id} preview={action === 'preview'} /> : <PassportsIndex actor={actor} />;
    if (section === 'access' && !id) return <Access actor={actor} />;
  }
  return <><Title>Không tìm thấy trang</Title><RecordLink path="">Về danh sách công việc</RecordLink></>;
}

export function BusinessShell({ segments }: { segments: string[] }) {
  const router = useRouter();
  const { data, error, refresh } = useBusiness<{ actor: BusinessActor }>('');
  const [signOutError, setSignOutError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const path = '/business' + (segments.length ? '/' + segments.map(encodeURIComponent).join('/') : '');
  useEffect(() => {
    if (error?.status === 401) router.replace('/login?next=' + encodeURIComponent(path));
  }, [error, path, router]);
  async function signOut() {
    setSigningOut(true);
    setSignOutError('');
    try {
      const response = await fetch('/api/session', { method: 'DELETE' });
      if (!response.ok) throw new Error();
      try { localStorage.removeItem('giu-lo:offline-scope'); } catch { /* Offline drafts still require a fresh authenticated scope. */ }
      router.replace('/login');
      router.refresh();
    } catch {
      setSignOutError('Không thể đăng xuất. Hãy thử lại.');
      setSigningOut(false);
    }
  }
  if (!data) return <div className="g2"><main className="g2-standalone"><Link href="/" aria-label="GIỮ LÔ, trang chủ"><Brand /></Link>
    <Title>GIỮ LÔ Business</Title>{error?.status === 401 ? <Link className="g2-button" href={'/login?next=' + encodeURIComponent(path)}>Đăng nhập Business</Link> : <Loading error={error} retry={refresh} />}</main></div>;
  const { actor } = data;
  return <div className="g2 g2-business">
    <a className="skip-link" href="#main">Đến nội dung chính</a>
    <aside className="g2-sidebar"><Link href="/business" aria-label="GIỮ LÔ Business"><Brand /></Link><Navigation actor={actor} active={segments[0] ?? ''} /></aside>
    <div className="g2-workspace"><header className="g2-business-header">
      <div><strong>GIỮ LÔ Business</strong><br /><span className="g2-muted">{actor.organization_name} · {actor.name}</span></div>
      <button className="g2-secondary" onClick={() => void signOut()} disabled={signingOut}>{signingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}</button>
    </header>
    <details className="g2-mobile-nav" key={path}><summary>Điều hướng Business</summary><Navigation actor={actor} active={segments[0] ?? ''} /></details>
    <main className="g2-main" id="main" tabIndex={-1}>
      {signOutError && <Alert>{signOutError}</Alert>}
      {actor.is_demo ? <p className="g2-notice">Demo / dữ liệu minh họa</p> : null}
      <Screen key={path} actor={actor} segments={segments} />
    </main></div>
  </div>;
}
