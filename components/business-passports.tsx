'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import type { BusinessActor } from '../lib/assurance-access';
import type { listPassports, passportDetail } from '../lib/assurance-passport';
import { hasRole } from '../lib/types';
import { PassportArticle } from './passport-article';
import { dateLabel } from './ui';
import { ActionForm, Alert, Loading, Pagination, Reason, RecordLink, Section, Status, Summary, Table, TextField, Title, useBusiness } from './business-ui';
import './assurance-public.css';

type PassportDetail = Awaited<ReturnType<typeof passportDetail>>;
type PassportVersion = PassportDetail['versions'][number];
const canDraft = (actor: BusinessActor) => hasRole(actor, ['OPERATOR']) || actor.permissions.includes('BRAND');
const passportFilters = [
  ['', 'Tất cả'],
  ['DRAFT', 'Bản nháp'],
  ['IN_REVIEW', 'Chờ duyệt'],
  ['APPROVED', 'Đã duyệt'],
  ['PUBLISHED', 'Đã công bố'],
  ['REVOKED', 'Đã thu hồi'],
] as const;

export function PassportsIndex({ actor }: { actor: BusinessActor }) {
  const { data, error, refresh } = useBusiness<Awaited<ReturnType<typeof listPassports>>>('/passports');
  const query = useSearchParams();
  const requestedStatus = query.get('status');
  const status = passportFilters.find(([value]) => value === requestedStatus)?.[0] ?? '';
  return <><Title description="Chuẩn bị, duyệt và công bố thông tin truy xuất cho người tiêu dùng."
    action={canDraft(actor) ? <a className="g2-button" href="#tao-ho-chieu">Tạo hộ chiếu</a> : undefined}>Hộ chiếu trà</Title>
    {!data ? <Loading error={error} retry={refresh} /> : <>
      <nav className="g2-actions" aria-label="Lọc hộ chiếu theo trạng thái">
        {passportFilters.map(([value, label]) => <Link key={value} className={value === status ? 'g2-button' : 'g2-link'}
          aria-current={value === status ? 'page' : undefined} href={value ? '?status=' + value : '/business/passports'}>{label}</Link>)}
      </nav>
      <PassportRows key={status} status={status} data={data.passports} />
      <div id="tao-ho-chieu" tabIndex={-1}>
      <Section title="Lô thành phẩm chưa có Passport">
        <Table label="Lô thành phẩm đã xác nhận" headers={['Lô thành phẩm', 'Tên sản phẩm', 'Thao tác']} empty="Chưa có lô thành phẩm mới đủ điều kiện soạn hồ sơ."
          rows={data.finished.map(row => [<RecordLink key="record-link-1" path={'/genealogy/' + row.id}>{row.finished_code}</RecordLink>, row.product_name,
            canDraft(actor) ? <RecordLink key="record-link-3" path={'/passports/new/' + row.id}>Soạn hộ chiếu</RecordLink> : 'Chờ người soạn'])} />
      </Section>
      </div>
    </>}
  </>;
}

function PassportRows({ status, data }: { status: typeof passportFilters[number][0]; data: Awaited<ReturnType<typeof listPassports>>['passports'] }) {
  const [requestedPage, setPage] = useState(1);
  const rows = data.filter(row => {
    if (!status) return true;
    if (status === 'PUBLISHED') return !!row.published_version;
    if (status === 'REVOKED') return !row.published_version && !!row.revoked_at;
    return (row.latest?.status ?? 'DRAFT') === status;
  });
  const pageSize = 20;
  const page = Math.min(requestedPage, Math.max(1, Math.ceil(rows.length / pageSize)));
  return <>
    <Table label="Danh sách hộ chiếu trà" headers={['Lô thành phẩm', 'Phiên bản mới nhất', 'Duyệt nội dung', 'Công bố', 'Ngày công bố']}
      empty={status ? 'Không có hộ chiếu ở trạng thái này.' : 'Chưa có hộ chiếu. Chọn lô thành phẩm đã xác nhận để tạo bản nháp.'}
      rows={rows.slice((page - 1) * pageSize, page * pageSize).map(row => [
        <RecordLink key="record-link-1" path={'/passports/' + row.id}>{row.finished_code}</RecordLink>, row.latest?.version,
        <Status key="status-3" value={row.latest?.status ?? 'DRAFT'} />, <Status key="status-4" value={row.published_version ? 'PUBLISHED' : row.revoked_at ? 'REVOKED' : 'DRAFT'} />,
        row.published_version && row.published_at ? dateLabel(row.published_at) : '—',
      ])} />
    <Pagination page={page} total={rows.length} pageSize={pageSize} onPage={setPage} />
  </>;
}

function PassportForm({ id, runId, previous, assets, onSaved }: { id?: string; runId?: string; previous?: PassportVersion; assets?: PassportDetail['assets']; onSaved: (result: { id?: string }) => void }) {
  return <ActionForm endpoint={'/passports' + (id ? '/' + id : '')} label={id ? 'Lưu phiên bản mới' : 'Lưu bản nháp'} onSaved={onSaved}
    build={form => ({
      run_id: runId, expected_version: previous?.version, include_regions: form.has('regions'),
      include_journey: form.has('journey'), include_finished_lot: form.has('finished_lot'),
      tea_type: String(form.get('tea_type') ?? '').trim(), story_title: String(form.get('story_title') ?? '').trim(),
      story: String(form.get('story') ?? '').trim(), culture: String(form.get('culture') ?? '').trim(),
      brand_name: String(form.get('brand_name') ?? '').trim(), brand_description: String(form.get('brand_description') ?? '').trim(),
      brand_website: String(form.get('brand_website') ?? '').trim(),
      consent_ref: form.get('consent_ref'), asset_id: form.get('asset_id'),
    })}>
    <fieldset><legend>Thông tin từ hồ sơ truy xuất</legend>
      <p>Tên sản phẩm lấy từ hồ sơ đã xác nhận. Chọn thêm các trường muốn đề xuất công bố.</p>
      <label className="g2-check"><input type="checkbox" name="finished_lot" defaultChecked={!!previous?.projection.finishedLot} />Mã lô thành phẩm</label>
      <label className="g2-check"><input type="checkbox" name="regions" defaultChecked={!!previous?.projection.origins.length} />Vùng nguyên liệu đã xác nhận</label>
      <label className="g2-check"><input type="checkbox" name="journey" defaultChecked={!!previous?.projection.journey.length} />Ngày tiếp nhận và sản xuất</label>
    </fieldset>
    <TextField label="Loại trà công khai" name="tea_type" initial={previous?.projection.teaType} maxLength={100} required={false} />
    {assets?.length ? <label>Ảnh công khai<select name="asset_id" defaultValue={previous?.asset_id ?? ''}>
      <option value="">Không chọn ảnh</option>{assets.map(asset => <option key={asset.id} value={asset.id}>{asset.caption} · {asset.credit}</option>)}
    </select></label> : null}
    <TextField label="Tiêu đề câu chuyện công khai" name="story_title" initial={previous?.projection.storyTitle} maxLength={150} required={false} />
    <label>Câu chuyện công khai <textarea name="story" maxLength={2400} rows={4} defaultValue={previous?.projection.story} /></label>
    <label>Văn hóa vùng trà <textarea name="culture" maxLength={2400} rows={4} defaultValue={previous?.projection.culture} /></label>
    <TextField label="Tham chiếu đồng thuận (nếu có câu chuyện)" name="consent_ref" initial={previous?.consent_ref ?? undefined} required={false} />
    <small>Xác nhận quyền công bố câu chuyện trước khi nhập. Tham chiếu đồng thuận lưu trong hồ sơ nội bộ.</small>
    <TextField label="Tên thương hiệu công khai" name="brand_name" initial={previous?.projection.brand?.name} maxLength={150} required={false} />
    <label>Giới thiệu thương hiệu <textarea name="brand_description" maxLength={1200} rows={3} defaultValue={previous?.projection.brand?.description} /></label>
    <label>Website chính thức <input type="url" name="brand_website" maxLength={500} defaultValue={previous?.projection.brand?.website} placeholder="https://" /></label>
  </ActionForm>;
}

export function NewPassport({ runId, actor }: { runId: string; actor: BusinessActor }) {
  const router = useRouter();
  return <><Title>Soạn hộ chiếu trà</Title><RecordLink path={'/genealogy/' + runId}>Xem hồ sơ truy xuất nguồn</RecordLink>
    {canDraft(actor) ? <PassportForm runId={runId} onSaved={result => router.push('/business/passports/' + result.id)} /> : <p className="g2-error">Tài khoản chưa được cấp quyền soạn hồ sơ.</p>}</>;
}

export function PassportRecord({ id, actor, preview = false }: { id: string; actor: BusinessActor; preview?: boolean }) {
  const { data, error, refresh } = useBusiness<PassportDetail>('/passports/' + id);
  const [copy, setCopy] = useState('');
  const [copyError, setCopyError] = useState(false);
  if (!data || !data.versions.length) return <Loading error={error} retry={refresh} />;
  const { passport, publicUrl, versions, source, impacts, assets } = data;
  const latest = versions[0];
  const brand = actor.permissions.includes('BRAND');
  const currentSource = latest.run_version === source?.current_version && !impacts.some(impact => !impact.reviewed_at || impact.created_at > latest.created_at);
  const publicPath = '/passport/' + passport.public_id;
  const alreadyRevoked = !!passport.revoked_at && passport.revoked_at >= (latest.approved_at ?? '');
  if (preview) return <><Title>Bản xem trước nội bộ</Title>
    <p className="g2-notice">BẢN XEM TRƯỚC — Chưa công bố công khai · Phiên bản {latest.version}</p>
    <RecordLink path={'/passports/' + id}>Quay lại hồ sơ duyệt</RecordLink>
    <PassportArticle passport={{ ...latest.projection, ...(actor.is_demo ? { demo: true } : {}) }} publicId={passport.public_id} preview />
  </>;
  return <><Title description={'Lô thành phẩm ' + passport.finished_code} action={<Status value={passport.published_version ? 'PUBLISHED' : passport.revoked_at ? 'REVOKED' : latest.status} />}>Hộ chiếu {passport.public_id}</Title>
    <Summary rows={ [['Phiên bản nội dung', latest.version], ['Duyệt nội dung', <Status key="status-2" value={latest.status} />],
      ['Phiên bản công bố', passport.published_version ?? '—'], ['Hồ sơ nguồn', <RecordLink key="record-link-2" path={'/genealogy/' + passport.run_id}>{passport.finished_code}</RecordLink>],
      ['Mã Passport', passport.public_id], ['Đồng thuận nội bộ', latest.consent_ref ?? '—']] } />
    <Section title="Rà soát nội dung công khai">
      <p>Chỉ trường được chọn và phê duyệt xuất hiện trên hộ chiếu. Hồ sơ nghiệp vụ và tham chiếu đồng thuận được lưu nội bộ.</p>
      {latest.returned_reason && <Alert>Yêu cầu chỉnh sửa: {latest.returned_reason}. Lưu phiên bản mới để gửi duyệt lại.</Alert>}
      <Summary rows={ [['Tên thành phẩm', latest.projection.title], ['Mã lô thành phẩm', latest.projection.finishedLot ?? 'Không công khai'],
        ['Loại trà', latest.projection.teaType ?? 'Không công khai'], ['Vùng nguyên liệu', latest.projection.origins.map(item => item.region).join(' · ') || 'Không chọn'],
        ['Hành trình', latest.projection.journey.length ? latest.projection.journey.length + ' mốc' : 'Không chọn'],
        ['Người làm trà', latest.projection.story ?? '—'], ['Văn hóa', latest.projection.culture ?? '—'],
        ['Thương hiệu', latest.projection.brand?.name ?? 'Không công khai'], ['Website thương hiệu', latest.projection.brand?.website ?? 'Không công khai'],
        ['Ảnh', latest.projection.image?.caption ?? '—'], ['Đồng thuận ảnh', assets.find(row => row.id === latest.asset_id)?.consent_ref ?? '—']] } />
      <Link className="g2-link" href={'/business/passports/' + id + '/preview'}>Mở bản xem trước</Link>
      {!currentSource ? <p className="g2-notice">Nguồn truy xuất đã thay đổi hoặc còn cảnh báo. Cần xử lý trước khi duyệt nội dung mới.</p> : <>
        {canDraft(actor) && latest.status === 'DRAFT' && !latest.returned_reason && <ActionForm endpoint={'/passports/' + id + '/submit'} build={() => ({ version: latest.version })} label="Gửi duyệt" onSaved={refresh} />}
        {latest.status === 'IN_REVIEW' && (brand ? <ActionForm endpoint={'/passports/' + id + '/approve'} build={() => ({ version: latest.version })} label={'Duyệt phiên bản ' + latest.version} onSaved={refresh} />
          : <p className="g2-muted">Đang chờ người được cấp quyền Thương hiệu duyệt nội dung.</p>)}
        {brand && latest.status === 'APPROVED' && passport.published_version !== latest.version && !alreadyRevoked &&
          <ActionForm endpoint={'/passports/' + id + '/publish'} build={() => ({ version: latest.version })} label={'Công bố phiên bản ' + latest.version} onSaved={refresh}
            confirm={{ title: 'Công bố hộ chiếu ' + passport.public_id + '?', description: 'Chỉ phiên bản đã duyệt sẽ hiển thị qua mã QR.', label: 'Xác nhận công bố' }} />}
      </>}
      {brand && latest.status === 'IN_REVIEW' && <details className="g2-details"><summary>Yêu cầu chỉnh sửa</summary>
        <ActionForm endpoint={'/passports/' + id + '/return'} build={form => ({ version: latest.version, reason: form.get('reason') })}
          label="Gửi yêu cầu chỉnh sửa" onSaved={refresh} variant="secondary"><Reason label="Lý do yêu cầu chỉnh sửa" /></ActionForm>
      </details>}
    </Section>
    {passport.published_version && <Section title="Địa chỉ công khai">
      <div className="g2-actions">
        <Link className="g2-link" href={publicUrl} prefetch={false}>Xem hộ chiếu công khai</Link>
        <button className="g2-secondary" onClick={async () => {
          const address = new URL(publicUrl, window.location.origin).href;
          try { await navigator.clipboard.writeText(address); setCopy('Đã sao chép liên kết.'); setCopyError(false); }
          catch { setCopy(address); setCopyError(true); }
        }}>Sao chép liên kết</button>
        <a className="g2-secondary" href={'/api' + publicPath + '/qr'} download={passport.finished_code + '-QR.svg'}>Tải mã QR</a>
      </div>
      {copy && (copyError ? <label>Liên kết hộ chiếu để sao chép <input readOnly value={copy} onFocus={event => event.currentTarget.select()} /></label> : <p role="status">{copy}</p>)}
      {brand && <details className="g2-details"><summary>Thu hồi hộ chiếu</summary>
        <ActionForm endpoint={'/passports/' + id + '/revoke'} build={form => ({ version: passport.published_version, reason: form.get('reason') })}
          label="Thu hồi hộ chiếu" onSaved={refresh} variant="danger"
          confirm={{ title: 'Thu hồi hộ chiếu?', description: 'Người tiêu dùng sẽ không còn xem được nội dung đang công bố từ liên kết này.', label: 'Xác nhận thu hồi' }}><Reason /></ActionForm>
      </details>}
    </Section>}
    {canDraft(actor) && <Section title="Chỉnh sửa nội dung">
      <details className="g2-details"><summary>Tải ảnh có đồng thuận</summary>
        <ActionForm endpoint={'/passports/' + id + '/assets'} build={form => form} label="Lưu ảnh vào hồ sơ nội bộ" onSaved={refresh} reset>
          <label>Ảnh PNG (tối đa 2 MB)<input type="file" name="file" accept="image/png" required /></label>
          <TextField name="alt" label="Mô tả ảnh cho trình đọc màn hình" />
          <TextField name="caption" label="Chú thích" maxLength={300} />
          <TextField name="credit" label="Nguồn ảnh" maxLength={150} />
          <TextField name="consent_ref" label="Tham chiếu đồng thuận ảnh" />
          <small>Chọn ảnh này trong phiên bản tiếp theo để gửi thương hiệu duyệt.</small>
        </ActionForm>
      </details>
      <details className="g2-details"><summary>Soạn phiên bản tiếp theo</summary>
        <PassportForm id={id} key={latest.version} previous={latest} assets={assets} onSaved={refresh} />
      </details>
    </Section>}
    <Section title="Lịch sử phiên bản"><Table label="Phiên bản hộ chiếu" headers={['Phiên bản', 'Nguồn truy xuất', 'Duyệt nội dung', 'Ngày tạo']}
      rows={versions.map(version => [version.version, version.run_version, version.returned_reason ? 'Yêu cầu chỉnh sửa' : <Status key="status-3" value={version.status} />, dateLabel(version.created_at)])} /></Section>
  </>;
}
