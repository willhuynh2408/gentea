'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import type { BusinessActor } from '../lib/assurance-access';
import type { lotDetail, queryLots } from '../lib/assurance-intake';
import { hasRole } from '../lib/types';
import { dateLabel, fmt } from './ui';
import { ActionForm, Loading, lotQC, Pagination, Reason, RecordLink, Section, Status, Summary, Table, TextField, Title, useBusiness } from './business-ui';

export function LotsIndex({ actor, qc = false }: { actor: BusinessActor; qc?: boolean }) {
  const params = useSearchParams();
  const [filters, setFilters] = useState(() => ({ q: params.get('q') ?? '', release: params.get('release') ?? (qc ? 'OPEN' : ''), origin: params.get('origin') ?? '', from: params.get('from') ?? '', to: params.get('to') ?? '', sort: params.get('sort') ?? 'recent' }));
  const [page, setPage] = useState(1);
  const query = new URLSearchParams({ ...filters, page: String(page) });
  const { data, error, refresh } = useBusiness<Awaited<ReturnType<typeof queryLots>>>((qc ? '/qc?' : '/lots?') + query);
  const setFilter = (key: keyof typeof filters, value: string) => { setFilters(current => ({ ...current, [key]: value })); setPage(1); };
  const filtered = filters.q || filters.release || filters.origin || filters.from || filters.to;
  return <>
    <Title description={qc ? 'Ghi nhận kết quả kiểm tra, bằng chứng và quyết định tạm giữ hoặc giải phóng lô theo quy trình nội bộ.' : 'Quản lý hồ sơ nguồn gốc, tồn kho và tình trạng kiểm tra của từng lô nguyên liệu.'} action={!qc && hasRole(actor, ['OPERATOR']) && <Link className="g2-button" href="/business/lots/new">Tiếp nhận lô mới</Link>}>{qc ? 'Kiểm tra chất lượng' : 'Lô trà'}</Title>
    <div className="g2-toolbar">
      <label>Tìm theo mã lô, loại trà hoặc nguồn cung<input type="search" value={filters.q} onChange={event => setFilter('q', event.target.value)} maxLength={200} /></label>
      <label>Trạng thái QC<select value={filters.release} onChange={event => setFilter('release', event.target.value)}><option value="">Tất cả</option><option value="OPEN">Chưa giải phóng</option><option value="PENDING">Chờ kiểm tra</option><option value="BLOCKED">Đang tạm giữ</option><option value="QC_FAILED">Kiểm tra không đạt</option><option value="RELEASED">Đã giải phóng</option><option value="EVIDENCE">Thiếu hồ sơ</option><option value="ARCHIVED">Đã lưu trữ</option></select></label>
      <label>Nguồn cung<input type="search" value={filters.origin} onChange={event => setFilter('origin', event.target.value)} maxLength={200} /></label>
      <label>Tiếp nhận từ ngày<input type="date" value={filters.from} onChange={event => setFilter('from', event.target.value)} /></label>
      <label>Tiếp nhận đến ngày<input type="date" value={filters.to} onChange={event => setFilter('to', event.target.value)} /></label>
      <label>Sắp xếp<select value={filters.sort} onChange={event => setFilter('sort', event.target.value)}><option value="recent">Mới nhất</option><option value="code">Mã lô</option></select></label>
      {filtered && <button className="g2-secondary" onClick={() => { setFilters({ q: '', release: '', origin: '', from: '', to: '', sort: 'recent' }); setPage(1); }}>Xóa bộ lọc</button>}
    </div>
    {!data ? <Loading error={error} retry={refresh} /> : <>
      <p className="g2-muted" role="status">{data.total} lô</p>
      {qc ? <Table label="Hàng đợi kiểm tra chất lượng" headers={['Mã lô', 'Loại trà', 'Hồ sơ cần bổ sung', 'Lần kiểm tra gần nhất', 'QC']} empty="Không có lô trong nhóm này."
        rows={data.lots.map(lot => [<RecordLink key="lot" path={'/qc/' + lot.id}>{lot.code}</RecordLink>, lot.tea_type,
          lot.evidence_pending || <Status key="evidence" value={lot.evidence_complete ? 'COMPLETE' : 'INCOMPLETE'} />, lot.checked_at ? dateLabel(lot.checked_at) : 'Chưa kiểm tra', <Status key="qc" value={lotQC(lot)} />])} />
        : <Table label="Danh sách lô trà" headers={['Mã lô', 'Loại trà', 'Nguồn cung', 'Ngày tiếp nhận', 'Tồn thực tế (kg)', 'Đã giữ (kg)', 'Khả dụng (kg)', 'QC']} numeric={[4, 5, 6]}
          empty={filtered ? 'Không tìm thấy lô phù hợp. Thử thay đổi từ khóa hoặc bộ lọc.' : 'Chưa có lô trà nào. Tiếp nhận lô đầu tiên để chuyển sang kiểm tra chất lượng.'}
          rows={data.lots.map(lot => [<RecordLink key="lot" path={'/lots/' + lot.id}>{lot.code}</RecordLink>, lot.tea_type, <>{lot.supplier}<br /><span className="g2-muted">{lot.origin}</span></>,
            dateLabel(lot.received_at), fmt(lot.available_grams), fmt(lot.reserved_grams), fmt(lot.available_grams - lot.reserved_grams), <Status key="qc" value={lotQC(lot)} />])} />}
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
    </>}
  </>;
}

export function NewBusinessLot({ actor }: { actor: BusinessActor }) {
  const router = useRouter();
  if (!hasRole(actor, ['OPERATOR'])) return <><Title>Tiếp nhận lô mới</Title><p className="g2-error">Tài khoản cần vai trò vận hành để tiếp nhận lô.</p></>;
  return <><Title description="Lô sẽ được chuyển sang kiểm tra chất lượng trước khi có thể cấp phát.">Tiếp nhận lô mới</Title>
    <ActionForm endpoint="/lots" build={data => Object.fromEntries(data)} label="Lưu & chuyển kiểm tra" onSaved={result => router.push('/business/lots/' + result.id)}>
      <div className="g2-form-grid"><TextField name="code" label="Mã lô" maxLength={40} /><TextField name="tea_type" label="Loại trà" maxLength={60} />
      <TextField name="supplier" label="Nhà cung cấp / Hợp tác xã" /><TextField name="origin" label="Vùng trồng" />
      <TextField name="received_at" label="Ngày tiếp nhận" type="date" /><TextField name="harvested_on" label="Ngày thu hoạch (nếu đã xác nhận)" type="date" required={false} />
      <TextField name="weight" label="Khối lượng tiếp nhận (kg)" type="number" /></div>
      <label>Ghi chú<textarea name="intake_note" maxLength={2000} rows={3} /></label>
      <small>Sau khi lưu, tải chứng từ nguồn gốc lên hồ sơ lô.</small>
      <RecordLink path="/lots">Hủy</RecordLink>
    </ActionForm>
  </>;
}

type Detail = Awaited<ReturnType<typeof lotDetail>>;
const choose = <><option value="">Chọn kết quả</option><option value="true">Đạt</option><option value="false">Không đạt</option></>;

export function BusinessLot({ actor, id, qc = false }: { actor: BusinessActor; id: string; qc?: boolean }) {
  const { data, error, refresh } = useBusiness<Detail>((qc ? '/qc/' : '/lots/') + id);
  const [decision, setDecision] = useState('');
  if (!data) return <Loading error={error} retry={refresh} />;
  const { lot, configured, policy, checks, documents, decisions, requests, history } = data;
  const reviewer = hasRole(actor, ['QC']);
  const operator = hasRole(actor, ['OPERATOR']);
  const base = '/lots/' + id;
  const docs = [...new Set([...policy.required_document_types, ...requests.map(item => item.kind)])];
  const checksByLatest = checks[0];
  const canRelease = lot.managed && configured && lot.release_status !== 'RELEASED' && !requests.some(item => !item.resolved_at) && data.readiness.every(item => item.ok);
  const additional = checksByLatest?.extra_results ? JSON.parse(checksByLatest.extra_results) as Record<string, string | number | boolean> : {};
  const results: ReactNode[][] = [
    ['Độ ẩm', checksByLatest ? checksByLatest.moisture + '%' : 'Chưa ghi nhận', configured ? '≤ ' + policy.moisture_max + '%' : 'Chưa cấu hình', checksByLatest ? <Status key="status-4" value={checksByLatest.moisture <= policy.moisture_max ? 'PASSED' : 'FAILED'} /> : '—'],
    ['Cảm quan', checksByLatest ? <Status key="status-2" value={checksByLatest.sensory ? 'PASSED' : 'FAILED'} /> : 'Chưa ghi nhận', 'Đạt', '—'],
    ['Tạp chất', checksByLatest ? <Status key="status-2" value={checksByLatest.contaminants ? 'PASSED' : 'FAILED'} /> : 'Chưa ghi nhận', 'Đạt', '—'],
    ...policy.criteria.map(item => [item.label, additional[item.id] === undefined ? 'Chưa ghi nhận' : String(additional[item.id]), item.max === undefined ? 'Đạt' : '≤ ' + item.max, item.required ? 'Bắt buộc' : 'Bổ sung']),
  ];
  return <>
    <Title description={`${lot.tea_type} · ${lot.origin} · Tiếp nhận ${dateLabel(lot.received_at)}`} action={<Status value={lotQC(lot)} />}>{qc ? 'Kiểm tra lô ' + lot.code : 'Lô ' + lot.code}</Title>
    <div className="g2-actions">{(qc || reviewer) && <RecordLink path={qc ? '/lots/' + id : '/qc/' + id}>{qc ? 'Hồ sơ lô' : 'Xem hồ sơ QC'}</RecordLink>}<RecordLink path={'/genealogy/' + id}>Truy xuất đầu ra</RecordLink></div>
    {lot.hold_reason && <p className="g2-error" role="status">Lô đang tạm giữ và không đủ điều kiện cấp phát. {lot.hold_reason}</p>}
    {!lot.managed && <p className="g2-notice">Lô từ quy trình trước. QC ghi kiểm tra mới để đưa lô vào quy trình Business.</p>}
    <Section title="Nguồn gốc và tồn kho"><Summary rows={[
      ['Nhà cung cấp / Hợp tác xã', lot.supplier], ['Vùng trồng', lot.origin], ['Ngày tiếp nhận', dateLabel(lot.received_at)],
      ['Ngày thu hoạch', lot.harvested_on ? dateLabel(lot.harvested_on) : 'Chưa ghi nhận'], ['Ghi chú tiếp nhận', lot.intake_note || '—'],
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
    <Section title="Kiểm tra chất lượng">
      <Table label="Kết quả kiểm tra gần nhất" headers={['Tiêu chí', 'Kết quả thực tế', 'Yêu cầu', 'Đánh giá']} rows={results} />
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
        <ActionForm endpoint={base + '/decision'} build={form => ({ ...Object.fromEntries(form), expected_check_id: checksByLatest?.id ?? null, expected_decision_id: decisions[0]?.id ?? null })} label="Ghi quyết định QC" onSaved={() => { setDecision(''); refresh(); }} disabled={!decision || decision === 'RELEASED' && !canRelease}
          confirm={decision === 'BLOCKED' ? { title: `Tạm giữ lô ${lot.code}?`, description: 'Lô sẽ không được cấp phát hoặc sử dụng khi chưa có quyết định xử lý phù hợp.', label: 'Xác nhận tạm giữ' }
            : decision === 'RELEASED' ? { title: `Giải phóng lô ${lot.code}?`, description: 'Lô đủ điều kiện QC nội bộ để tiếp tục đối chiếu đơn hàng.', label: 'Xác nhận giải phóng' } : undefined} reset>
          <label>Quyết định cho {lot.code}<select name="decision" required value={decision} onChange={event => setDecision(event.target.value)}><option value="">Chọn quyết định</option><option value="BLOCKED">HOLD – Tạm giữ</option>
            {lot.hold_reason && <option value="REVIEW">Gỡ giữ và kiểm tra lại</option>}<option value="RELEASED" disabled={!canRelease}>RELEASE – Đạt QC</option></select></label>
          <Reason />
        </ActionForm>
      </details>}
      {!reviewer && <p className="g2-muted">Nhân viên có vai trò QC ghi nhận quyết định.</p>}
    </Section>
    <Section title="Lịch sử lô"><Table label="Lịch sử lô" headers={['Ngày', 'Thao tác', 'Người thực hiện']} rows={history.map(entry => [dateLabel(entry.created_at), entry.action, entry.actor])} /></Section>
  </>;
}
