'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ClipboardCheck, Factory, GitBranch, History, Inbox, Layers3, Menu, PackageCheck, ScanLine, Settings2, ShoppingBag } from 'lucide-react';
import type { BusinessActor, Permission } from '../lib/assurance-access';
import type { listProduction } from '../lib/assurance-production';
import { hasRole } from '../lib/types';
import { Brand } from './ui';
import { ActionForm, Alert, Loading, RecordLink, Status, Table, Title, useBusiness } from './business-ui';
import { BusinessLot, LotsIndex, NewBusinessLot } from './business-intake';
import { AllocationRecord, AllocationsIndex, NewOrder, OrderRecord, OrdersIndex } from './business-orders';
import { GenealogyRecord, ProductionIndex, ProductionRecord, productionState } from './business-production';
import { NewPassport, PassportRecord, PassportsIndex } from './business-passports';
import { ActivityIndex, SettingsWorkspace, WorkOverview } from './business-workspace';
import './business.css';

const groups = [
  { items: [{ path: '', label: 'Tổng quan', icon: Inbox }] },
  { label: 'Nguyên liệu', items: [{ path: 'lots', label: 'Lô nguyên liệu', icon: Layers3 }, { path: 'qc', label: 'Kiểm định QC', icon: ClipboardCheck }] },
  { label: 'Đơn hàng', items: [{ path: 'orders', label: 'Đơn hàng và đối chiếu', icon: ShoppingBag }, { path: 'allocations', label: 'Cấp phát', icon: PackageCheck }] },
  { label: 'Sản xuất', items: [{ path: 'production', label: 'Lệnh sản xuất', icon: Factory }, { path: 'genealogy', label: 'Truy xuất lô', icon: GitBranch }] },
  { label: 'Công bố', items: [{ path: 'passports', label: 'Hộ chiếu trà', icon: ScanLine }] },
  { label: 'Không gian làm việc', items: [{ path: 'activity', label: 'Nhật ký hoạt động', icon: History }, { path: 'settings', label: 'Cài đặt', icon: Settings2 }] },
];

function Navigation({ actor, active, onNavigate }: { actor: BusinessActor; active: string; onNavigate?: () => void }) {
  return <nav aria-label="Điều hướng Business">{groups.map(group => {
    const items = group.items.filter(item => item.path !== 'qc' || hasRole(actor, ['QC']));
    if (!items.length) return null;
    return <div className="g2-navigation-group" key={group.label ?? 'overview'}>{group.label && <p>{group.label}</p>}
      {items.map(({ path, label, icon: Icon }) => <Link key={path} onClick={onNavigate} href={'/business' + (path ? '/' + path : '')} aria-current={path === active ? 'page' : undefined}><Icon size={16} aria-hidden="true" />{label}</Link>)}
    </div>;
  })}<div className="g2-navigation-group"><Link href="/passport" onClick={onNavigate}>GIỮ LÔ Passport</Link><Link href="/dashboard" onClick={onNavigate}>Không gian 1.0</Link></div></nav>;
}
const permissions: Record<Permission, string> = { BRAND: 'Thương hiệu', ALLOCATION_APPROVER: 'Phê duyệt cấp phát' };

function Access({ actor }: { actor: BusinessActor }) {
  const { data, error, refresh } = useBusiness<{ staff: { id: string; name: string; role: string; permissions: Permission[] }[] }>('/access');
  return <>{!data ? <Loading error={error} retry={refresh} /> : <Table label="Quyền Business" headers={['Nhân sự', 'Quyền hiện có', 'Cập nhật']}
      rows={data.staff.map(user => [user.name, user.permissions.map(value => permissions[value]).join(', ') || '—', user.id === actor.id ? 'Tài khoản hiện tại'
        : <ActionForm key="action-form-3" endpoint={'/access/' + user.id} build={form => ({ permission: form.get('permission'), enabled: form.get('enabled') === 'true' })} label="Lưu quyền" onSaved={refresh} variant="secondary" confirm={{ title: 'Cập nhật quyền truy cập', description: 'Xác nhận thay đổi quyền Business của ' + user.name + '.' }}>
            <label>Quyền của {user.name}<select name="permission"><option value="BRAND">Thương hiệu</option><option value="ALLOCATION_APPROVER">Phê duyệt cấp phát</option></select></label>
            <label>Thao tác<select name="enabled"><option value="true">Cấp quyền</option><option value="false">Thu hồi quyền</option></select></label>
          </ActionForm>])} />}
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

function Screen({ actor, segments, refreshActor }: { actor: BusinessActor; segments: string[]; refreshActor: () => void }) {
  const [section, id, action, ...extra] = segments;
  if (!extra.length && (!action || section === 'passports')) {
    if (!section) return <WorkOverview actor={actor} />;
    if (section === 'qc' && !hasRole(actor, ['QC'])) return <><Title>Kiểm định QC</Title><Alert>Bạn chưa có quyền truy cập khu vực kiểm định.</Alert></>;
    if (section === 'lots' && id === 'new') return <NewBusinessLot actor={actor} />;
    if (section === 'lots' || section === 'qc') return id ? <BusinessLot actor={actor} id={id} qc={section === 'qc'} /> : <LotsIndex actor={actor} qc={section === 'qc'} />;
    if (section === 'orders' && id === 'new') return <NewOrder actor={actor} />;
    if (section === 'orders') return id ? <OrderRecord actor={actor} id={id} /> : <OrdersIndex actor={actor} />;
    if (section === 'allocations') return id ? <AllocationRecord actor={actor} id={id} /> : <AllocationsIndex />;
    if (section === 'production') return id ? <ProductionRecord actor={actor} id={id} /> : <ProductionIndex />;
    if (section === 'genealogy') return id ? <GenealogyRecord actor={actor} id={id} /> : <GenealogyIndex />;
    if (section === 'passports' && id === 'new' && action) return <NewPassport actor={actor} runId={action} />;
    if (section === 'passports' && (!action || action === 'preview')) return id ? <PassportRecord actor={actor} id={id} preview={action === 'preview'} /> : <PassportsIndex actor={actor} />;
    if (section === 'activity' && !id) return <ActivityIndex />;
    if ((section === 'access' || section === 'settings') && !id) {
      if (section === 'access' && !hasRole(actor, ['ADMIN'])) return <><Title>Phân quyền Business</Title><Alert>Bạn chưa có quyền quản lý thành viên.</Alert></>;
      return <SettingsWorkspace onProfileSaved={refreshActor} access={hasRole(actor, ['ADMIN']) && <Access actor={actor} />} />;
    }
  }
  return <><Title>Không tìm thấy trang</Title><RecordLink path="">Về danh sách công việc</RecordLink></>;
}

export function BusinessShell({ segments }: { segments: string[] }) {
  const router = useRouter();
  const mobileNavigation = useRef<HTMLDialogElement>(null);
  const { data, error, refresh } = useBusiness<{ actor: BusinessActor }>('');
  const [signOutError, setSignOutError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const path = '/business' + (segments.length ? '/' + segments.map(encodeURIComponent).join('/') : '');
  useEffect(() => {
    if (error?.status === 401) router.replace('/login?next=' + encodeURIComponent(path + window.location.search));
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
  const active = segments[0] === 'access' ? 'settings' : segments[0] ?? '';
  const sectionLabel = groups.flatMap(group => group.items).find(item => item.path === active)?.label;
  const closeNavigation = () => mobileNavigation.current?.close();
  return <div className="g2 g2-business">
    <a className="skip-link" href="#main">Đến nội dung chính</a>
    <aside className="g2-sidebar"><Link href="/business" aria-label="GIỮ LÔ Business"><Brand /></Link><Navigation actor={actor} active={active} /></aside>
    <div className="g2-workspace">
      <header className="g2-business-header">
        <button className="g2-secondary g2-mobile-trigger" type="button" aria-label="Mở điều hướng Business" aria-haspopup="dialog" aria-controls="business-nav" onClick={() => mobileNavigation.current?.showModal()}><Menu size={20} aria-hidden="true" /></button>
        <div className="g2-breadcrumb">
          <nav aria-label="Đường dẫn"><Link href="/business">Business</Link>{sectionLabel && <><span aria-hidden="true">/</span><span aria-current="page">{sectionLabel}</span></>}</nav>
          <span className="g2-muted">{actor.organization_name}</span>
        </div>
        <div className="g2-header-actions">
          <Link className="g2-link" href="/business/settings#ho-so">{actor.name}</Link>
          <button className="g2-secondary" onClick={() => void signOut()} disabled={signingOut}>{signingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}</button>
        </div>
      </header>
      <dialog ref={mobileNavigation} className="g2-mobile-drawer" id="business-nav" aria-labelledby="business-nav-title">
        <div className="g2-drawer-head"><strong id="business-nav-title">GIỮ LÔ Business</strong><button className="g2-secondary" type="button" onClick={closeNavigation}>Đóng</button></div>
        <Navigation actor={actor} active={active} onNavigate={closeNavigation} />
      </dialog>
      <main className="g2-main" id="main" tabIndex={-1}>
        {signOutError && <Alert>{signOutError}</Alert>}
        {actor.is_demo && <p className="g2-notice"><strong>Dữ liệu minh họa.</strong> Các hồ sơ tại đây chỉ dùng để thử quy trình.</p>}
        <Screen key={path} actor={actor} segments={segments} refreshActor={refresh} />
      </main>
    </div>
  </div>;
}
