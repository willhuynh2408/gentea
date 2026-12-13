'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import type { BusinessActor } from '../lib/assurance-access';
import type { IntakeLot, lotDetail } from '../lib/assurance-intake';
import { hasRole } from '../lib/types';
import { dateLabel, fmt } from './ui';
import { ActionForm, Loading, lotQC, Reason, RecordLink, Section, Status, Summary, Table, TextField, Title, useBusiness } from './business-ui';

export function LotsIndex({ actor, qc = false }: { actor: BusinessActor; qc?: boolean }) {
  const { data, error, refresh } = useBusiness<{ lots: IntakeLot[] }>(qc ? '/qc' : '/lots');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(qc ? 'OPEN' : '');
  const [sort, setSort] = useState('recent');
  const search = query.trim().toLocaleLowerCase('vi');
  const lots = (data?.lots ?? []).filter(lot => [lot.code, lot.origin, lot.supplier, lot.tea_type].some(value => value.toLocaleLowerCase('vi').includes(search))
    && (!filter || (filter === 'OPEN' ? !lot.archived && lot.release_status !== 'RELEASED' : filter === 'EVIDENCE' ? !lot.evidence_complete : lotQC(lot) === filter)));
  if (sort === 'code') lots.sort((a, b) => a.code.localeCompare(b.code, 'vi'));
  return <>
    <Title action={!qc && hasRole(actor, ['OPERATOR']) && <Link className="g2-button" href="/business/lots/new">Tạo lô</Link>}>{qc ? 'Kiểm định QC' : 'Lô nguyên liệu'}</Title>
    {!data ? <Loading error={error} retry={refresh} /> : <>
      <div className="g2-toolbar">
        <label>Tìm hồ sơ<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Mã lô, vùng, nhà cung cấp" /></label>
        <label>Trạng thái<select value={filter} onChange={event => setFilter(event.target.value)}><option value="">Tất cả</option><option value="OPEN">Chờ quyết định</option><option value="BLOCKED">HOLD</option><option value="RELEASED">RELEASE</option><option value="EVIDENCE">Thiếu hồ sơ</option></select></label>
        <label>Sắp xếp<select value={sort} onChange={event => setSort(event.target.value)}><option value="recent">Mới nhất</option><option value="code">Mã lô</option></select></label>
        {(query || filter) && <button className="g2-secondary" onClick={() => { setQuery(''); setFilter(''); }}>Xóa bộ lọc</button>}
      </div>
      <p className="g2-muted" role="status">{lots.length} lô</p>
      <Table label="Danh sách lô nguyên liệu" headers={['Mã lô', 'Nguồn / HTX', 'Loại trà', 'Nhập (kg)', 'Khả dụng (kg)', 'QC', 'Hồ sơ', 'Cập nhật']} numeric={[3, 4]}
        empty={data.lots.length ? 'Không có lô phù hợp bộ lọc.' : 'Chưa có lô nguyên liệu. Nhân viên vận hành có thể tạo lô mới.'}
        rows={lots.map(lot => [
          <RecordLink key="record-link-1" path={(qc ? '/qc/' : '/lots/') + lot.id}>{lot.code}</RecordLink>, <>{lot.supplier}<br /><span className="g2-muted">{lot.origin}</span></>,
          lot.tea_type, fmt(lot.initial_grams), fmt(lot.available_grams - lot.reserved_grams), <Status key="status-6" value={lotQC(lot)} />,
          <Status key="status-7" value={lot.evidence_complete ? 'COMPLETE' : 'INCOMPLETE'} />, dateLabel(lot.updated_at),
        ])} />
    </>}
  </>;
}

export function NewBusinessLot({ actor }: { actor: BusinessActor }) {
  const router = useRouter();
  if (!hasRole(actor, ['OPERATOR'])) return <><Title>Tạo lô nguyên liệu</Title><p className="g2-error">Chỉ nhân viên vận hành được tạo lô.</p></>;
  return <><Title>Tạo lô nguyên liệu</Title>
    <ActionForm endpoint="/lots" build={data => Object.fromEntries(data)} label="Lưu lô nguyên liệu" onSaved={result => router.push('/business/lots/' + result.id)}>
      <div className="g2-form-grid"><TextField name="code" label="Mã lô" maxLength={40} /><TextField name="tea_type" label="Loại trà" maxLength={60} />
      <TextField name="supplier" label="Nhà cung cấp / HTX" /><TextField name="origin" label="Vùng nguyên liệu" />
      <TextField name="received_at" label="Ngày tiếp nhận" type="date" /><TextField name="weight" label="Khối lượng tiếp nhận (kg)" type="number" /></div>
      <small>Sau khi lưu, tải hồ sơ nguồn gốc lên để QC kiểm tra.</small>
    </ActionForm>
  </>;
}

type Detail = Awaited<ReturnType<typeof lotDetail>>;
const choose = <><option value="">Chọn kết quả</option><option value="true">Đạt</option><option value="false">Không đạt</option></>;

export function BusinessLot({ actor, id, qc = false }: { actor: BusinessActor; id: string; qc?: boolean }) {
  const { data, error, refresh } = useBusiness<Detail>('/lots/' + id);
  if (!data) return <Loading error={error} retry={refresh} />;
  const { lot, configured, policy, checks, documents, decisions, requests, history } = data;
  const reviewer = hasRole(actor, ['QC']);
  const operator = hasRole(actor, ['OPERATOR']);
  const base = '/lots/' + id;
  const docs = [...new Set([...policy.required_document_types, ...requests.map(item => item.kind)])];
  const checksByLatest = checks[0];
  const additional = checksByLatest?.extra_results ? JSON.parse(checksByLatest.extra_results) as Record<string, string | number | boolean> : {};
  const results: ReactNode[][] = [
    ['Độ ẩm', checksByLatest ? checksByLatest.moisture + '%' : 'Chưa ghi nhận', configured ? '≤ ' + policy.moisture_max + '%' : 'Chưa cấu hình', checksByLatest ? <Status key="status-4" value={checksByLatest.moisture <= policy.moisture_max ? 'PASSED' : 'FAILED'} /> : '—'],
    ['Cảm quan', checksByLatest ? <Status key="status-2" value={checksByLatest.sensory ? 'PASSED' : 'FAILED'} /> : 'Chưa ghi nhận', 'Đạt', '—'],
    ['Tạp chất', checksByLatest ? <Status key="status-2" value={checksByLatest.contaminants ? 'PASSED' : 'FAILED'} /> : 'Chưa ghi nhận', 'Đạt', '—'],
    ...policy.criteria.map(item => [item.label, additional[item.id] === undefined ? 'Chưa ghi nhận' : String(additional[item.id]), item.max === undefined ? 'Đạt' : '≤ ' + item.max, item.required ? 'Bắt buộc' : 'Bổ sung']),
  ];
  return <>
    <Title description={lot.tea_type + ' · ' + lot.origin} action={<Status value={lotQC(lot)} />}>{lot.code}</Title>
    <div className="g2-actions"><RecordLink path={qc ? '/lots/' + id : '/qc/' + id}>{qc ? 'Hồ sơ lô' : 'Mở kiểm định QC'}</RecordLink><RecordLink path={'/genealogy/' + id}>Truy xuất đầu ra</RecordLink></div>
    {!lot.managed && <p className="g2-notice">Lô từ quy trình trước. QC ghi kiểm tra mới để đưa lô vào quy trình Business.</p>}
    <Section title="Nguồn gốc và tồn kho"><Summary rows={[
      ['Nhà cung cấp / HTX', lot.supplier], ['Vùng nguyên liệu', lot.origin], ['Ngày tiếp nhận', dateLabel(lot.received_at)],
      ['Khối lượng nhập', fmt(lot.initial_grams) + ' kg'], ['Tồn kho', fmt(lot.available_grams) + ' kg'],
      ['Đang đặt giữ', fmt(lot.reserved_grams) + ' kg'], ['Khả dụng', fmt(lot.available_grams - lot.reserved_grams) + ' kg'],
    ]} /></Section>
    <Section title="Hồ sơ nguồn gốc">
      <p>Hồ sơ bắt buộc theo chính sách {configured ? 'v' + policy.version : 'chưa được lưu'}{configured ? ' · ' + policy.required_document_types.join(', ') : ''}.</p>
      <Table label="Tệp hồ sơ" headers={['Tệp', 'Loại', 'Xác minh', 'Thao tác']} rows={documents.map(document => [
        <a key="a-1" href={'/api/documents/' + document.id}>{document.name}</a>, document.document_type, document.verified ? 'Đã xác minh' : 'Chờ xác minh',
        reviewer && !document.verified && <ActionForm key="action-form-4" endpoint={'/api/documents/' + document.id + '/verify'} build={() => ({})} label="Xác minh" onSaved={refresh} variant="secondary" />,
      ])} />
      {(operator || reviewer) && !lot.archived ? <details className="g2-details"><summary>Tải hồ sơ lên</summary>
        <ActionForm endpoint={'/api/lots/' + id + '/documents'} build={form => form} label="Tải tệp hồ sơ" onSaved={refresh} reset>
          <label>Loại hồ sơ<select name="document_type">{docs.map(kind => <option key={kind}>{kind}</option>)}<option value="OTHER">OTHER</option></select></label>
          <label>Tệp PDF, PNG hoặc JPEG<input name="file" type="file" accept=".pdf,.png,.jpg,.jpeg" required /></label>
        </ActionForm>
      </details> : null}
      <Table label="Yêu cầu bổ sung" headers={['Loại', 'Nội dung', 'Ngày yêu cầu', 'Trạng thái']} empty="Chưa có yêu cầu bổ sung."
        rows={requests.map(request => [request.kind, request.reason, dateLabel(request.created_at), request.resolved_at ? 'Đã xử lý' : reviewer
          ? <ActionForm key="action-form-4" endpoint={'/evidence/' + request.id + '/resolve'} build={form => ({ document_id: form.get('document_id') })} label="Hoàn tất yêu cầu" onSaved={refresh} variant="secondary">
              <label>Hồ sơ bổ sung<select name="document_id" required><option value="">Chọn hồ sơ</option>{documents.filter(doc => doc.verified && doc.document_type === request.kind && doc.created_at >= request.created_at).map(doc => <option key={doc.id} value={doc.id}>{doc.name}</option>)}</select></label>
            </ActionForm> : 'Chờ bổ sung'])} />
      {reviewer && !lot.archived && <details className="g2-details"><summary>Yêu cầu bổ sung hồ sơ</summary><ActionForm endpoint={base + '/evidence'} build={form => Object.fromEntries(form)} label="Gửi yêu cầu bổ sung" onSaved={refresh} reset>
        <TextField name="kind" label="Mã loại hồ sơ" initial={docs[0]} maxLength={40} /><Reason label="Hồ sơ cần bổ sung" />
      </ActionForm></details>}
    </Section>
    <Section title="Kiểm định chất lượng">
      <Table label="Kết quả kiểm định gần nhất" headers={['Tiêu chí', 'Kết quả thực tế', 'Yêu cầu', 'Đánh giá']} rows={results} />
      {checksByLatest && <p>{checksByLatest.actor} · {dateLabel(checksByLatest.created_at)} · Chính sách v{checksByLatest.policy_version} · {checksByLatest.note}</p>}
      {reviewer && !configured && <p className="g2-notice">Quản trị viên cần <Link className="g2-link" href="/settings">lưu chính sách QC</Link> trước khi ghi kết quả.</p>}
      {reviewer && configured && !lot.archived && <details className="g2-details" open={qc && !checksByLatest}><summary>Ghi kết quả QC</summary>
        <ActionForm endpoint={base + '/qc'} build={form => ({
          moisture: form.get('moisture'), sensory: form.get('sensory') === 'true', contaminants: form.get('contaminants') === 'true', note: form.get('note'),
          extra_results: Object.fromEntries(policy.criteria.flatMap(item => { const value = form.get(item.id); return value === '' || value === null ? [] : [[item.id, item.kind === 'boolean' ? value === 'true' : value]]; })),
        })} label="Lưu kết quả QC" onSaved={refresh} reset>
          <label>Độ ẩm (%)<input type="number" min={0} max={100} step="any" name="moisture" required /></label>
          <div className="g2-form-grid"><label>Cảm quan<select name="sensory" required>{choose}</select></label><label>Tạp chất<select name="contaminants" required>{choose}</select></label></div>
          {policy.criteria.map(item => <label key={item.id}>{item.label}{item.kind === 'boolean' ? <select name={item.id} required={item.required}>{choose}</select> : <input name={item.id} type="number" step="any" required={item.required} />}</label>)}
          <label>Ghi chú kiểm tra<textarea name="note" required maxLength={2000} rows={2} /></label>
        </ActionForm></details>}
      {checks.length > 1 && <details className="g2-details"><summary>Lịch sử kiểm tra QC</summary><Table label="Lịch sử QC" headers={['Ngày', 'Nhân sự', 'Chính sách', 'Kết quả', 'Ghi chú']}
        rows={checks.map(check => [dateLabel(check.created_at), check.actor, check.policy_version, <Status key="status-4" value={check.result} />, check.note])} /></details>}
    </Section>
    <Section title="Quyết định QC">
      <Table label="Lịch sử quyết định QC" headers={['Quyết định', 'Lý do', 'Người thực hiện', 'Ngày']}
        rows={decisions.map(decision => [<Status key="status-1" value={decision.decision} />, decision.reason, decision.actor, dateLabel(decision.created_at)])} />
      {reviewer && !lot.archived && <details className="g2-details"><summary>Xem điều kiện và ghi quyết định</summary>
        <ul className="g2-list">{data.readiness.filter(item => !item.ok).map(item => <li key={item.label}>{item.reason}</li>)}
          {requests.some(item => !item.resolved_at) && <li>Còn yêu cầu bổ sung chưa đóng.</li>}</ul>
        <ActionForm endpoint={base + '/decision'} build={form => Object.fromEntries(form)} label="Xác nhận quyết định QC" onSaved={refresh} reset>
          <label>Quyết định cho {lot.code}<select name="decision" required><option value="">Chọn quyết định</option><option value="BLOCKED">HOLD – Tạm giữ</option>
            {lot.hold_reason && <option value="REVIEW">Gỡ giữ và kiểm tra lại</option>}<option value="RELEASED">RELEASE – Đạt QC</option></select></label>
          <Reason />
        </ActionForm>
      </details>}
      {!reviewer && <p className="g2-muted">Nhân viên có vai trò QC ghi nhận quyết định.</p>}
    </Section>
    <Section title="Lịch sử lô"><Table label="Lịch sử lô" headers={['Ngày', 'Thao tác', 'Người thực hiện']} rows={history.map(entry => [dateLabel(entry.created_at), entry.action, entry.actor])} /></Section>
  </>;
}
