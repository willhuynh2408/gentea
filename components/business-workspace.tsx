'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import type { BusinessActor } from '../lib/assurance-access';
import type { activityFilters, getActivity, listActivity, workspaceOverview, workspaceSettings } from '../lib/assurance-workspace';
import { hasRole } from '../lib/types';
import { ActionForm, Loading, Pagination, RecordLink, Section, Summary, Table, TextField, Title, useBusiness } from './business-ui';
import { dateLabel, fmt, timeLabel } from './ui';

type Overview = Awaited<ReturnType<typeof workspaceOverview>>;
type Activity = Awaited<ReturnType<typeof listActivity>>;

const metrics: { key: keyof Overview['counts']; label: string; path: string }[] = [
  { key: 'pendingQC', label: 'Lô chờ kiểm tra', path: '/lots?release=PENDING' },
  { key: 'held', label: 'Lô đang tạm giữ', path: '/lots?release=BLOCKED' },
  { key: 'matching', label: 'Đơn cần đối chiếu', path: '/orders?work=matching' },
  { key: 'shortage', label: 'Đơn thiếu nguyên liệu', path: '/orders?work=shortage' },
  { key: 'approvals', label: 'Cấp phát chờ duyệt', path: '/allocations?status=PROPOSED' },
  { key: 'production', label: 'Mẻ chờ xác nhận', path: '/production?status=WAITING_ACTUAL' },
  { key: 'passports', label: 'Hộ chiếu chờ duyệt', path: '/passports?status=IN_REVIEW' },
];

export function WorkOverview({ actor }: { actor: BusinessActor }) {
  const { data, error, refresh } = useBusiness<Overview>('/overview');
  return <>
    <Title description="Theo dõi các lô, đơn hàng và công việc cần xử lý trên cùng một không gian."
      action={hasRole(actor, ['OPERATOR']) && <Link className="g2-button" href="/business/lots/new">Tiếp nhận lô mới</Link>}>
      Tổng quan vận hành
    </Title>
    {!data ? <Loading error={error} retry={refresh} /> : <>
      <div className="g2-overview-meta"><p className="g2-muted">Cập nhật <time dateTime={data.updatedAt}>{timeLabel(data.updatedAt)}</time></p>
        <button type="button" className="g2-link" onClick={refresh}>Làm mới số liệu</button></div>
      <ul className="g2-operations-counts" aria-label="Chỉ số vận hành">
        {metrics.map(({ key, label, path }) => <li key={key} data-zero={!data.counts[key] || undefined}>
          <Link href={'/business' + path}><strong>{data.counts[key]}</strong><span>{label}</span></Link>
        </li>)}
      </ul>
      <Section title="Công việc cần xử lý">
        <Table label="Công việc cần xử lý" headers={['Đối tượng', 'Vấn đề', 'Cập nhật', 'Hành động']} empty="Chưa có công việc cần xử lý."
          rows={data.work.map(row => [row.code, row.issue, row.when ? dateLabel(row.when) : '—',
            <RecordLink key={row.path} path={row.path}>Xem chi tiết<span className="sr-only"> {row.code}</span></RecordLink>,
          ])} />
        {data.workTotal > data.work.length && <p className="g2-muted">Hiển thị {data.work.length} trên {data.workTotal} công việc. Mở danh sách theo chỉ số để xem thêm.</p>}
        {!data.hasRecords && <p className="g2-muted">Chưa có dữ liệu vận hành. Tiếp nhận lô trà đầu tiên để bắt đầu theo dõi.</p>}
      </Section>
      <Section title="Hoạt động gần đây">
        <Table label="Hoạt động gần đây" headers={['Thời gian', 'Người thực hiện', 'Hành động', 'Đối tượng']}
          empty="Chưa có hoạt động phù hợp."
          rows={data.recent.map(row => [timeLabel(row.created_at), row.actor_name, row.actionLabel, row.objectLabel])} />
        <Link className="g2-link" href="/business/activity">Mở nhật ký hoạt động</Link>
      </Section>
    </>}
  </>;
}

const activityValues: Record<string, string> = {
  name: 'Họ và tên', code: 'Mã hồ sơ', status: 'Trạng thái', state: 'Trạng thái', release_status: 'Trạng thái QC',
  version: 'Phiên bản', decision: 'Quyết định', reason: 'Lý do', outcome: 'Kết quả', permission: 'Quyền', enabled: 'Đã cấp quyền',
  required_grams: 'Khối lượng yêu cầu', received_grams: 'Khối lượng tiếp nhận', finished_grams: 'Khối lượng thành phẩm', grams: 'Khối lượng',
};
const activityStates: Record<string, string> = {
  RELEASED: 'Đã giải phóng', HOLD: 'Tạm giữ', BLOCKED: 'Tạm giữ', APPROVED: 'Đã duyệt',
  ISSUED: 'Đã xuất kho', CANCELLED: 'Đã hủy', MATCH: 'Phù hợp', MISMATCH: 'Không phù hợp',
  UNKNOWN: 'Chưa đủ dữ liệu', DRAFT: 'Bản nháp', PUBLISHED: 'Đã công bố', REVOKED: 'Đã thu hồi',
};

function changeRows(values: Record<string, string | number | boolean>): [string, ReactNode][] {
  return Object.entries(values).map(([key, value]) => [
    activityValues[key] ?? 'Thông tin',
    typeof value === 'number' && key.endsWith('grams') ? fmt(value) + ' kg'
      : typeof value === 'boolean' ? value ? 'Có' : 'Không'
        : typeof value === 'string' ? activityStates[value] ?? value : value,
  ]);
}

function ActivityDetail({ id }: { id: string }) {
  const { data, error, refresh } = useBusiness<Awaited<ReturnType<typeof getActivity>>>('/activity/' + encodeURIComponent(id));
  const relate: Record<string, string> = { lot: '/lots/', order: '/orders/', allocation: '/allocations/', production: '/production/', passport: '/passports/' };
  return <Section title="Thông tin thay đổi">
    {!data ? <Loading error={error} retry={refresh} /> : <>
      <p>{data.entry.actor_name} · {data.entry.actionLabel} · {dateLabel(data.entry.created_at)} {timeLabel(data.entry.created_at)}</p>
      <div className="g2-form-grid g2-activity-changes">
        {[['Trước', data.before], ['Sau', data.after]].map(([label, values]) => {
          const rows = changeRows(values as Record<string, string | number | boolean>);
          return <div key={String(label)}><h3>{String(label)}</h3>{rows.length ? <Summary rows={rows} /> : <p className="g2-muted">Chưa có thông tin.</p>}</div>;
        })}
      </div>
      {relate[data.entry.entity_type] && <RecordLink path={relate[data.entry.entity_type] + encodeURIComponent(data.entry.entity_id)}>Mở hồ sơ liên quan</RecordLink>}
    </>}
  </Section>;
}

export function ActivityIndex() {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const { data, error, refresh } = useBusiness<Activity>('/activity?' + query);
  const { data: filters } = useBusiness<Awaited<ReturnType<typeof activityFilters>>>('/activity/filters');
  return <>
    <Title description="Theo dõi các quyết định và thay đổi nghiệp vụ trong phạm vi quyền truy cập.">Nhật ký hoạt động</Title>
    <form className="g2-toolbar" onSubmit={event => {
      event.preventDefault();
      const params = new URLSearchParams();
      for (const [name, value] of new FormData(event.currentTarget)) if (typeof value === 'string' && value) params.set(name, value);
      setSelected('');
      setQuery(params.toString());
    }}>
      <label>Người thực hiện<select name="actor"><option value="">Tất cả</option>
        {filters?.actors.map(actor => <option key={actor.id} value={actor.id}>{actor.name}</option>)}
      </select></label>
      <label>Hành động<select name="action"><option value="">Tất cả</option>
        {filters?.actions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select></label>
      <label>Đối tượng<select name="object"><option value="">Tất cả</option>
        {filters?.objects.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select></label>
      <TextField name="from" label="Từ ngày" type="date" required={false} />
      <TextField name="to" label="Đến ngày" type="date" required={false} />
      <button className="g2-button" type="submit">Áp dụng bộ lọc</button>
      <button className="g2-secondary" type="reset" onClick={() => { setSelected(''); setQuery(''); }}>Xóa bộ lọc</button>
    </form>
    {!data ? <Loading error={error} retry={refresh} /> : <>
      <Table label="Nhật ký hoạt động" headers={['Thời gian', 'Người thực hiện', 'Hành động', 'Đối tượng', 'Chi tiết']}
        empty="Chưa có hoạt động phù hợp." rows={data.entries.map(row => [
          dateLabel(row.created_at) + ' · ' + timeLabel(row.created_at), row.actor_name, row.actionLabel, row.objectLabel,
          <button key={row.id} type="button" className="g2-link" aria-expanded={selected === row.id} onClick={() => setSelected(selected === row.id ? '' : row.id)}>
            {selected === row.id ? 'Đóng chi tiết' : 'Xem chi tiết'}<span className="sr-only"> {row.actionLabel}</span>
          </button>,
        ])} />
      <Pagination {...data} onPage={page => {
        const params = new URLSearchParams(query);
        params.set('page', String(page));
        setSelected('');
        setQuery(params.toString());
      }} />
    </>}
    {selected && <ActivityDetail id={selected} />}
  </>;
}

export function SettingsWorkspace({ access, onProfileSaved }: { access?: ReactNode; onProfileSaved: () => void }) {
  const { data, error, refresh } = useBusiness<ReturnType<typeof workspaceSettings>>('/settings');
  return <>
    <Title description="Quản lý thông tin cá nhân, tổ chức và quyền truy cập.">Cài đặt</Title>
    {!data ? <Loading error={error} retry={refresh} /> : <>
      <div className="g2-actions"><a className="g2-link" href="#ho-so">Hồ sơ cá nhân</a><a className="g2-link" href="#to-chuc">Tổ chức</a>
        {data.canManage && <a className="g2-link" href="#thanh-vien">Thành viên & quyền</a>}</div>
      <div id="ho-so"><Section title="Hồ sơ cá nhân">
        <Summary rows={ [['Email công việc', data.profile.email ?? '—'], ['Múi giờ', 'Giờ Việt Nam (UTC+7)']] } />
        <ActionForm endpoint="/settings/profile" label="Lưu thay đổi" onSaved={() => { refresh(); onProfileSaved(); }} build={form => ({ name: form.get('name') })}>
          <TextField label="Họ và tên" name="name" initial={data.profile.name} maxLength={100} />
        </ActionForm>
        <Link href="/account" className="g2-link">Đổi mật khẩu</Link>
      </Section></div>
      <div id="to-chuc"><Section title="Tổ chức"><Summary rows={ [['Tên tổ chức', data.organization.name]] } />
        {data.canManage && <div className="g2-actions">
          <Link href="/settings" className="g2-link">Thông tin tổ chức và chính sách chất lượng</Link>
          <Link href="/suppliers" className="g2-link">Quản lý nguồn cung</Link>
        </div>}
      </Section></div>
      {data.canManage && <div id="thanh-vien"><Section title="Thành viên & quyền">
        <Link href="/users" className="g2-link">Quản lý và thêm thành viên</Link>
        {access}
      </Section></div>}
    </>}
  </>;
}
