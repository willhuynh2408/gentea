'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { BusinessActor } from '../lib/assurance-access';
import type { listPassports, passportDetail } from '../lib/assurance-passport';
import { hasRole } from '../lib/types';
import { PassportArticle } from './passport-article';
import { dateLabel } from './ui';
import { ActionForm, Alert, Loading, Reason, RecordLink, Section, Status, Summary, Table, TextField, Title, useBusiness } from './business-ui';

type PassportDetail = Awaited<ReturnType<typeof passportDetail>>;
type PassportVersion = PassportDetail['versions'][number];
const canDraft = (actor: BusinessActor) => hasRole(actor, ['OPERATOR']) || actor.permissions.includes('BRAND');

export function PassportsIndex({ actor }: { actor: BusinessActor }) {
  const { data, error, refresh } = useBusiness<Awaited<ReturnType<typeof listPassports>>>('/passports');
  return <><Title>Hồ sơ Tea Passport</Title>
    {!data ? <Loading error={error} retry={refresh} /> : <>
      <Table label="Danh sách Tea Passport" headers={['Lô thành phẩm', 'Phiên bản mới nhất', 'Phê duyệt', 'Công bố', 'Ngày công bố']}
        empty="Chưa có hồ sơ Tea Passport."
        rows={data.passports.map(row => [<RecordLink key="record-link-1" path={'/passports/' + row.id}>{row.finished_code}</RecordLink>, row.latest?.version,
          <Status key="status-3" value={row.latest?.status ?? 'DRAFT'} />, <Status key="status-4" value={row.published_version ? 'PUBLISHED' : row.revoked_at ? 'REVOKED' : 'DRAFT'} />,
          row.published_version && row.published_at ? dateLabel(row.published_at) : '—'])} />
      <Section title="Lô thành phẩm chưa có Passport">
        <Table label="Lô thành phẩm đã xác nhận" headers={['Lô thành phẩm', 'Tên sản phẩm', 'Thao tác']} empty="Chưa có lô thành phẩm mới đủ điều kiện soạn hồ sơ."
          rows={data.finished.map(row => [<RecordLink key="record-link-1" path={'/genealogy/' + row.id}>{row.finished_code}</RecordLink>, row.product_name,
            canDraft(actor) ? <RecordLink key="record-link-3" path={'/passports/new/' + row.id}>Soạn hồ sơ</RecordLink> : 'Chờ người soạn'])} />
      </Section>
    </>}
  </>;
}

function PassportForm({ id, runId, previous, assets, onSaved }: { id?: string; runId?: string; previous?: PassportVersion; assets?: PassportDetail['assets']; onSaved: (result: { id?: string }) => void }) {
  return <ActionForm endpoint={'/passports' + (id ? '/' + id : '')} label={id ? 'Lưu phiên bản mới' : 'Lưu bản nháp'} onSaved={onSaved}
    build={form => ({ run_id: runId, expected_version: previous?.version, include_regions: form.has('regions'), include_journey: form.has('journey'),
      story: String(form.get('story') ?? '').trim(), culture: String(form.get('culture') ?? '').trim(), consent_ref: form.get('consent_ref'), asset_id: form.get('asset_id') })}>
    <fieldset><legend>Thông tin từ hồ sơ truy xuất</legend>
      <p>Mã lô thành phẩm và tên sản phẩm sẽ xuất hiện sau khi công bố.</p>
      <label className="g2-check"><input type="checkbox" name="regions" defaultChecked={!!previous?.projection.origins.length || !previous} />Vùng nguyên liệu đã xác nhận</label>
      <label className="g2-check"><input type="checkbox" name="journey" defaultChecked={!!previous?.projection.journey.length || !previous} />Ngày tiếp nhận và sản xuất</label>
    </fieldset>
    {assets?.length ? <label>Ảnh công khai<select name="asset_id" defaultValue={previous?.asset_id ?? ''}>
      <option value="">Không chọn ảnh</option>{assets.map(asset => <option key={asset.id} value={asset.id}>{asset.caption} · {asset.credit}</option>)}
    </select></label> : null}
    <label>Người làm trà <textarea name="story" maxLength={2400} rows={4} defaultValue={previous?.projection.story} /></label>
    <label>Văn hóa vùng trà <textarea name="culture" maxLength={2400} rows={4} defaultValue={previous?.projection.culture} /></label>
    <TextField label="Tham chiếu đồng thuận (nếu có câu chuyện)" name="consent_ref" initial={previous?.consent_ref ?? undefined} required={false} />
    <small>Xác nhận quyền công bố câu chuyện trước khi nhập. Tham chiếu đồng thuận lưu trong hồ sơ nội bộ.</small>
  </ActionForm>;
}

export function NewPassport({ runId, actor }: { runId: string; actor: BusinessActor }) {
  const router = useRouter();
  return <><Title>Soạn Tea Passport</Title><RecordLink path={'/genealogy/' + runId}>Xem hồ sơ truy xuất nguồn</RecordLink>
    {canDraft(actor) ? <PassportForm runId={runId} onSaved={result => router.push('/business/passports/' + result.id)} /> : <p className="g2-error">Tài khoản chưa được cấp quyền soạn hồ sơ.</p>}</>;
}

export function PassportRecord({ id, actor, preview = false }: { id: string; actor: BusinessActor; preview?: boolean }) {
  const { data, error, refresh } = useBusiness<PassportDetail>('/passports/' + id);
  const [copy, setCopy] = useState('');
  const [copyError, setCopyError] = useState(false);
  if (!data || !data.versions.length) return <Loading error={error} retry={refresh} />;
  const { passport, versions, source, impacts, assets } = data;
  const latest = versions[0];
  const brand = actor.permissions.includes('BRAND');
  const currentSource = latest.run_version === source?.current_version && !impacts.some(impact => !impact.reviewed_at || impact.created_at > latest.created_at);
  const publicPath = '/passport/' + passport.public_id;
  const alreadyRevoked = !!passport.revoked_at && passport.revoked_at >= (latest.approved_at ?? '');
  if (preview) return <><Title>Bản xem trước nội bộ</Title>
    <p className="g2-notice">Phiên bản {latest.version} · Chỉ người có phiên Business trong tổ chức mới xem được.</p>
    <RecordLink path={'/passports/' + id}>Quay lại hồ sơ duyệt</RecordLink>
    <PassportArticle passport={{ ...latest.projection, ...(actor.is_demo ? { demo: true } : {}) }} />
  </>;
  return <><Title description={'Lô thành phẩm ' + passport.finished_code} action={<Status value={passport.published_version ? 'PUBLISHED' : passport.revoked_at ? 'REVOKED' : latest.status} />}>Tea Passport</Title>
    <Summary rows={ [['Phiên bản nội dung', latest.version], ['Duyệt nội dung', <Status key="status-2" value={latest.status} />],
      ['Phiên bản công bố', passport.published_version ?? '—'], ['Hồ sơ nguồn', <RecordLink key="record-link-2" path={'/genealogy/' + passport.run_id}>{passport.finished_code}</RecordLink>],
      ['Mã Passport', passport.public_id], ['Đồng thuận nội bộ', latest.consent_ref ?? '—']] } />
    <Section title="Rà soát nội dung công khai">
      <Summary rows={ [['Tên thành phẩm', latest.projection.title], ['Vùng nguyên liệu', latest.projection.origins.map(item => item.region).join(' · ') || 'Không chọn'],
        ['Hành trình', latest.projection.journey.length ? latest.projection.journey.length + ' mốc' : 'Không chọn'],
        ['Người làm trà', latest.projection.story ?? '—'], ['Văn hóa', latest.projection.culture ?? '—'],
        ['Ảnh', latest.projection.image?.caption ?? '—'], ['Đồng thuận ảnh', assets.find(row => row.id === latest.asset_id)?.consent_ref ?? '—']] } />
      <Link className="g2-link" href={'/business/passports/' + id + '/preview'}>Mở bản xem trước</Link>
      {!currentSource ? <p className="g2-notice">Nguồn truy xuất đã thay đổi hoặc còn cảnh báo. Cần xử lý trước khi duyệt nội dung mới.</p> : <>
        {canDraft(actor) && latest.status === 'DRAFT' && <ActionForm endpoint={'/passports/' + id + '/submit'} build={() => ({ version: latest.version })} label="Gửi phiên bản để duyệt" onSaved={refresh} />}
        {latest.status === 'IN_REVIEW' && (brand ? <ActionForm endpoint={'/passports/' + id + '/approve'} build={() => ({ version: latest.version })} label={'Duyệt phiên bản ' + latest.version} onSaved={refresh} />
          : <p className="g2-muted">Đang chờ người được cấp quyền Thương hiệu duyệt nội dung.</p>)}
        {brand && latest.status === 'APPROVED' && passport.published_version !== latest.version && !alreadyRevoked &&
          <ActionForm endpoint={'/passports/' + id + '/publish'} build={() => ({ version: latest.version })} label={'Công bố phiên bản ' + latest.version} onSaved={refresh} />}
      </>}
    </Section>
    {passport.published_version && <Section title="Địa chỉ công khai">
      <div className="g2-actions">
        <a className="g2-link" href={publicPath}>Mở Passport đã công bố</a>
        <button className="g2-secondary" onClick={async () => {
          try { await navigator.clipboard.writeText(new URL(publicPath, window.location.origin).href); setCopy('Đã sao chép liên kết.'); setCopyError(false); }
          catch { setCopy('Không thể sao chép tự động. Hãy mở liên kết công khai để sao chép.'); setCopyError(true); }
        }}>Sao chép liên kết</button>
        <a className="g2-secondary" href={'/api' + publicPath + '/qr'} download={passport.finished_code + '-QR.svg'}>Tải mã QR</a>
      </div>
      {copy && (copyError ? <Alert>{copy}</Alert> : <p role="status">{copy}</p>)}
      {brand && <details className="g2-details"><summary>Thu hồi công bố</summary><ActionForm endpoint={'/passports/' + id + '/revoke'} build={form => ({ version: passport.published_version, reason: form.get('reason') })} label="Thu hồi Passport" onSaved={refresh} variant="danger"><Reason /></ActionForm></details>}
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
    <Section title="Lịch sử phiên bản"><Table label="Phiên bản Passport" headers={['Phiên bản', 'Nguồn truy xuất', 'Duyệt nội dung', 'Ngày tạo']}
      rows={versions.map(version => [version.version, version.run_version, <Status key="status-3" value={version.status} />, dateLabel(version.created_at)])} /></Section>
  </>;
}
