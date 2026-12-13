'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { BusinessActor } from '../lib/assurance-access';
import type { allocationDetail, listAllocations } from '../lib/assurance-allocation';
import type { listOrders, orderDetail, Spec } from '../lib/assurance-orders';
import { criterionLabels, type CriterionField } from '../lib/assurance-matching';
import { hasRole } from '../lib/types';
import { dateLabel, fmt } from './ui';
import { ActionForm, Loading, lotQC, Reason, RecordLink, Section, Status, Summary, Table, TextField, Title, useBusiness } from './business-ui';

type OrderDetail = Awaited<ReturnType<typeof orderDetail>>;
const fields = Object.keys(criterionLabels) as CriterionField[];
const labelValue = (value: string | number | boolean | null) => value === null ? 'Chưa có dữ liệu' : typeof value === 'boolean' ? value ? 'Đạt' : 'Không đạt' : value;

export function OrdersIndex({ actor }: { actor: BusinessActor }) {
  const { data, error, refresh } = useBusiness<{ orders: Awaited<ReturnType<typeof listOrders>> }>('/orders');
  const [search, setSearch] = useState('');
  const rows = data?.orders.filter(order => (order.code + ' ' + order.brand).toLocaleLowerCase('vi').includes(search.trim().toLocaleLowerCase('vi'))) ?? [];
  return <><Title action={actor.permissions.includes('BRAND') && <Link className="g2-button" href="/business/orders/new">Tạo đơn hàng</Link>}>Đơn hàng và đối chiếu</Title>
    {!data ? <Loading error={error} retry={refresh} /> : <>
      <div className="g2-toolbar"><label>Tìm đơn hàng <input type="search" value={search} onChange={event => setSearch(event.target.value)} /></label></div>
      <Table label="Đơn hàng" headers={['Mã đơn', 'Thương hiệu', 'Yêu cầu (kg)', 'Phiên bản', 'Ngày tạo']} numeric={[2]}
        empty={search ? 'Không tìm thấy đơn hàng theo từ khóa.' : 'Chưa có đơn hàng. Người được cấp quyền Thương hiệu có thể tạo đơn.'}
        rows={rows.map(row => [<RecordLink key="record-link-1" path={'/orders/' + row.id}>{row.code}</RecordLink>, row.brand, fmt(row.required_grams), row.version, dateLabel(row.created_at)])} />
    </>}
  </>;
}

function SpecForm({ id, spec, finished }: { id?: string; spec?: Spec; finished: (result: { id?: string }) => void }) {
  const [included, setIncluded] = useState<CriterionField[]>(spec?.criteria.map(item => item.field) ?? []);
  return <ActionForm endpoint={'/orders' + (id ? '/' + id : '')} label={id ? 'Lưu phiên bản mới' : 'Lưu đơn hàng'} onSaved={finished}
    build={form => ({ code: form.get('code'), brand: form.get('brand'), weight: form.get('weight'), expected_version: spec?.version,
      criteria: included.map(field => ({ field, expected: field === 'sensory' || field === 'contaminants' ? true : form.get(field) })) })}>
    {!id && <div className="g2-form-grid"><TextField name="code" label="Mã đơn hàng" maxLength={40} /><TextField name="brand" label="Thương hiệu" maxLength={150} /></div>}
    <TextField name="weight" label="Khối lượng nguyên liệu yêu cầu (kg)" type="number" initial={spec ? spec.required_grams / 1000 : undefined} />
    <fieldset><legend>Tiêu chí bắt buộc</legend>{fields.map(field => <div key={field}>
      <label className="g2-check"><input type="checkbox" checked={included.includes(field)} onChange={event => setIncluded(current => event.target.checked ? [...current, field] : current.filter(item => item !== field))} />{criterionLabels[field]}</label>
      {included.includes(field) && (field === 'tea_type' || field === 'origin' ? <TextField name={field} label={'Giá trị yêu cầu · ' + criterionLabels[field]} initial={String(spec?.criteria.find(item => item.field === field)?.expected ?? '')} />
      : field === 'moisture' ? <label>Ngưỡng độ ẩm (%)<input type="number" min={0} max={100} step="any" name={field} defaultValue={String(spec?.criteria.find(item => item.field === field)?.expected ?? '')} required /></label> : null)}
    </div>)}</fieldset>
    {id && <p className="g2-notice">Lưu phiên bản mới sẽ yêu cầu đối chiếu lại và chặn xuất theo phiên bản cũ.</p>}
  </ActionForm>;
}

export function NewOrder({ actor }: { actor: BusinessActor }) {
  const router = useRouter();
  return <><Title>Tạo đơn hàng</Title>{actor.permissions.includes('BRAND') ? <SpecForm finished={result => router.push('/business/orders/' + result.id)} /> : <p className="g2-error">Tài khoản cần quyền Thương hiệu.</p>}</>;
}

function AllocationPlan({ detail }: { detail: OrderDetail }) {
  const router = useRouter();
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [requestKey, setRequestKey] = useState<string>();
  const eligible = detail.candidates.filter(candidate => candidate.eligible);
  if (!eligible.length) return <p className="g2-empty">Cần ít nhất một lô đã RELEASE và được đối chiếu phù hợp với phiên bản hiện tại.</p>;
  const canSuggest = eligible.reduce((sum, lot) => sum + lot.available_grams - lot.reserved_grams, 0) >= detail.spec.required_grams;
  function suggest() {
    let remaining = detail.spec.required_grams;
    const proposal: Record<string, string> = {};
    for (const candidate of eligible) {
      const grams = Math.min(remaining, candidate.available_grams - candidate.reserved_grams);
      if (grams > 0) proposal[candidate.id] = String(grams / 1000);
      remaining -= grams;
    }
    setAmounts(proposal);
    setRequestKey(undefined);
  }
  const total = Object.values(amounts).reduce((sum, amount) => sum + Math.round((Number(amount) || 0) * 1000), 0);
  return <>
    {canSuggest ? <><p>Gợi ý lấy theo thứ tự mã lô, trong giới hạn khả dụng của mỗi lô.</p>
      <button className="g2-secondary" type="button" onClick={suggest}>Điền lượng gợi ý</button></>
      : <p className="g2-notice">Tổng tồn khả dụng của các lô phù hợp chưa đủ cho đơn hàng.</p>}
    <ActionForm endpoint="/allocations" label="Gửi đề nghị cấp phát" onSaved={result => router.push('/business/allocations/' + result.id)}
      build={() => {
        const key = requestKey ?? crypto.randomUUID();
        setRequestKey(key);
        return { request_key: key, order_id: detail.order.id, expected_version: detail.spec.version, inputs: eligible.filter(row => Number(amounts[row.id]) > 0).map(row => ({ lot_id: row.id, weight: amounts[row.id] })) };
      }}>
      <Table label="Lập đề nghị cấp phát" headers={['Mã lô', 'Tồn kho (kg)', 'Đặt giữ (kg)', 'Khả dụng (kg)', 'Đề nghị (kg)']} numeric={[1, 2, 3]}
        rows={eligible.map(lot => [lot.code, fmt(lot.available_grams), fmt(lot.reserved_grams), fmt(lot.available_grams - lot.reserved_grams),
          <input key="input-5" aria-label={'Đề nghị kg cho ' + lot.code} type="number" min="0" max={(lot.available_grams - lot.reserved_grams) / 1000} step="0.001" value={amounts[lot.id] ?? ''} onChange={event => { const value = event.target.value; setAmounts(current => ({ ...current, [lot.id]: value })); setRequestKey(undefined); }} />])} />
      <p role="status">Đề nghị <strong>{fmt(total)} / {fmt(detail.spec.required_grams)} kg</strong></p>
    </ActionForm>
  </>;
}

export function OrderRecord({ actor, id }: { actor: BusinessActor; id: string }) {
  const { data, error, refresh } = useBusiness<OrderDetail>('/orders/' + id);
  if (!data) return <Loading error={error} retry={refresh} />;
  const { order, spec, versions, candidates, allocation } = data;
  return <><Title description={order.brand + ' · Yêu cầu phiên bản ' + spec.version}>{order.code}</Title>
    <Summary rows={ [['Khối lượng nguyên liệu yêu cầu', fmt(spec.required_grams) + ' kg'], ['Phiên bản hiện hành', spec.version]] } />
    <Section title="Tiêu chí đơn hàng"><Table label="Tiêu chí bắt buộc" headers={['Tiêu chí', 'Yêu cầu']}
      rows={spec.criteria.map(item => [criterionLabels[item.field], labelValue(item.expected)])} />
      {versions.length > 1 && <details className="g2-details"><summary>Lịch sử phiên bản</summary>
        {versions.slice(1).map(version => <div key={version.version}><h3>Phiên bản {version.version} · {fmt(version.required_grams)} kg</h3>
          <Table label={'Yêu cầu phiên bản ' + version.version} headers={['Tiêu chí', 'Yêu cầu']} rows={version.criteria.map(item => [criterionLabels[item.field], labelValue(item.expected)])} /></div>)}
      </details>}
      {actor.permissions.includes('BRAND') && <details className="g2-details"><summary>Tạo phiên bản yêu cầu mới</summary><SpecForm key={spec.version} id={id} spec={spec} finished={refresh} /></details>}
    </Section>
    <Section title="Đối chiếu lô nguyên liệu">
      <Table label="Kết quả đối chiếu" headers={['Mã lô', 'Khả dụng (kg)', 'Quyết định QC', 'Đối chiếu', 'Tiêu chí và bằng chứng']} numeric={[1]}
        empty="Chưa có lô nguyên liệu để đối chiếu."
        rows={candidates.map(lot => [<RecordLink key="record-link-1" path={'/lots/' + lot.id}>{lot.code}</RecordLink>, fmt(lot.available_grams - lot.reserved_grams), <Status key="status-3" value={lotQC(lot)} />, <Status key="status-4" value={lot.state} />,
          <details key="details-5"><summary>Xem tiêu chí {lot.code}</summary>
            <dl>{lot.evaluation.results.map(row => <div key={row.field}><dt>{criterionLabels[row.field]}</dt><dd>{labelValue(row.observed)} / {labelValue(row.expected)} · {row.status === 'PASS' ? 'Đạt' : row.status === 'FAIL' ? 'Không đạt' : 'Thiếu dữ liệu'}</dd>
              <dd>{row.evidence && <RecordLink path={'/lots/' + lot.id}>Hồ sơ nguồn</RecordLink>}</dd></div>)}</dl>
            <ActionForm endpoint={'/orders/' + id + '/evaluate'} label="Lưu kết quả đối chiếu" onSaved={refresh} build={() => ({ lot_id: lot.id })} variant="secondary" />
          </details>])} />
    </Section>
    <Section title="Cấp phát">
      {allocation ? <div className="g2-actions"><Status value={allocation.status} /><RecordLink path={'/allocations/' + allocation.id}>Mở hồ sơ cấp phát</RecordLink></div>
        : hasRole(actor, ['OPERATOR']) ? <AllocationPlan detail={data} /> : <p className="g2-muted">Nhân viên vận hành lập đề nghị cấp phát.</p>}
    </Section>
  </>;
}

export function AllocationsIndex() {
  const { data, error, refresh } = useBusiness<{ allocations: Awaited<ReturnType<typeof listAllocations>> }>('/allocations');
  return <><Title>Cấp phát</Title>{!data ? <Loading error={error} retry={refresh} /> :
    <Table label="Cấp phát theo đơn" headers={['Đơn hàng', 'Phiên bản', 'Trạng thái', 'Ngày đề nghị']} empty="Chưa có đề nghị. Mở đơn hàng đã đối chiếu để lập cấp phát."
      rows={data.allocations.map(row => [<RecordLink key="record-link-1" path={'/allocations/' + row.id}>{row.code}</RecordLink>, row.spec_version, <Status key="status-3" value={row.status} />, dateLabel(row.created_at)])} />}</>;
}

export function AllocationRecord({ id, actor }: { id: string; actor: BusinessActor }) {
  const { data, error, refresh } = useBusiness<Awaited<ReturnType<typeof allocationDetail>>>('/allocations/' + id);
  if (!data) return <Loading error={error} retry={refresh} />;
  const { allocation, lines, spec, reasons } = data;
  const operator = hasRole(actor, ['OPERATOR']);
  const approver = actor.permissions.includes('ALLOCATION_APPROVER');
  const main = allocation.status === 'PROPOSED' && approver && allocation.created_by !== actor.id ? ['approve', 'Phê duyệt và đặt giữ']
    : allocation.status === 'APPROVED' && operator ? ['issue', 'Xác nhận xuất kho'] : null;
  const cancel = allocation.status === 'PROPOSED' && (approver || operator && actor.id === allocation.created_by) || allocation.status === 'APPROVED' && approver;
  return <><Title description={'Đơn hàng ' + allocation.code} action={<Status value={allocation.status} />}>Hồ sơ cấp phát</Title>
    <Summary rows={ [['Đơn hàng', <RecordLink key="record-link-2" path={'/orders/' + allocation.order_id}>{allocation.code}</RecordLink>], ['Phiên bản yêu cầu', spec.version], ['Khối lượng yêu cầu', fmt(spec.required_grams) + ' kg'], ['Lý do gần nhất', allocation.reason ?? '—']] } />
    <Section title="Rà soát lô và khối lượng">
      <Table label="Chi tiết cấp phát" headers={['Lô nguyên liệu', 'Đề nghị (kg)', 'Tồn kho (kg)', 'Đang giữ (kg)', 'QC']} numeric={[1, 2, 3]}
        rows={lines.map(line => [<RecordLink key="record-link-1" path={'/lots/' + line.lot_id}>{line.code}</RecordLink>, fmt(line.grams), fmt(line.available_grams), fmt(line.reserved_grams), <Status key="status-5" value={lotQC(line)} />])} />
      {reasons.length > 0 && <div className="g2-error" role="status"><ul className="g2-list">{reasons.map(reason => <li key={reason}>{reason}</li>)}</ul><button className="g2-secondary" onClick={refresh}>Tải lại tồn kho và kết quả QC</button></div>}
      {main && reasons.length === 0 && <ActionForm endpoint={'/allocations/' + id + '/' + main[0]} build={form => ({ reason: form.get('reason') })} label={main[1]} onSaved={refresh}><Reason /></ActionForm>}
      {!main && ['PROPOSED','APPROVED'].includes(allocation.status) && <p className="g2-muted">{allocation.status === 'PROPOSED' ? 'Đề nghị cần người khác có quyền phê duyệt cấp phát.' : 'Nhân viên vận hành xác nhận xuất kho.'}</p>}
      {cancel && <details className="g2-details"><summary>Hủy đề nghị hoặc đặt giữ</summary><ActionForm endpoint={'/allocations/' + id + '/cancel'} build={form => ({ reason: form.get('reason') })} label="Hủy cấp phát" onSaved={refresh} variant="danger"><Reason /></ActionForm></details>}
      {allocation.status === 'ISSUED' && <RecordLink path={'/production/' + id}>Ghi nhận sử dụng thực tế</RecordLink>}
    </Section>
  </>;
}
