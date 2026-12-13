'use client';

import { useState } from 'react';
import type { BusinessActor } from '../lib/assurance-access';
import type { IntakeLot } from '../lib/assurance-intake';
import type { genealogy, listProduction, productionDetail } from '../lib/assurance-production';
import { hasRole } from '../lib/types';
import { dateLabel, fmt } from './ui';
import { ActionForm, Loading, Reason, RecordLink, Section, Status, Summary, Table, TextField, Title, useBusiness } from './business-ui';

type Production = Awaited<ReturnType<typeof productionDetail>>;
type ProductionIndex = Awaited<ReturnType<typeof listProduction>>;

export function productionState(run: ProductionIndex[number]['run']) {
  return run?.impact ? 'IMPACT' : run?.pending ? 'WAITING_APPROVAL' : run?.current_version ? 'CONFIRMED' : 'WAITING_ACTUAL';
}

export function ProductionIndex() {
  const { data, error, refresh } = useBusiness<{ production: ProductionIndex }>('/production');
  return <><Title>Lệnh sản xuất</Title>{!data ? <Loading error={error} retry={refresh} /> :
    <Table label="Lệnh sản xuất" headers={['Đơn hàng', 'Lô thành phẩm', 'Sử dụng thực tế']} empty="Chưa có lệnh sản xuất. Lệnh xuất hiện sau khi kho xác nhận xuất nguyên liệu."
      rows={data.production.map(row => [<RecordLink key="record-link-1" path={'/production/' + row.id}>{row.code}</RecordLink>, row.run?.finished_code ?? '—', <Status key="status-3" value={productionState(row.run)} />])} />}</>;
}

function ActualEntry({ id, record, refresh }: { id: string; record: Production; refresh: () => void }) {
  const { data, error, refresh: reload } = useBusiness<{ lots: IntakeLot[] }>('/lots');
  const [rows, setRows] = useState(() => [...new Set([...record.lines, ...record.actual].map(line => line.lot_id))]);
  const [selected, setSelected] = useState('');
  const current = record.history.find(version => version.version === record.run?.current_version);
  const eligible = (data?.lots ?? []).filter(lot => lot.managed && !lot.archived && lot.release_status === 'RELEASED' && !rows.includes(lot.id));
  if (!data) return <Loading error={error} retry={reload} />;
  return <ActionForm endpoint={'/production/' + id} label={current ? 'Gửi đề nghị điều chỉnh' : 'Ghi nhận sử dụng nguyên liệu'} onSaved={refresh}
    build={form => ({ code: record.run?.finished_code ?? form.get('code'), name: form.get('name'), date: form.get('date'), weight: form.get('weight'),
      reason: form.get('reason'), expected_version: record.history[0]?.version ?? 0, returns_confirmed: form.has('returns_confirmed'),
      inputs: rows.filter(lotId => Number(form.get(lotId)) > 0).map(lot_id => ({ lot_id, weight: form.get(lot_id) })) })}>
    <div className="g2-form-grid">
      {record.run ? <p>Mã lô thành phẩm <strong>{record.run.finished_code}</strong></p> : <TextField name="code" label="Mã lô thành phẩm" maxLength={40} />}
      <TextField name="name" label="Tên thành phẩm" maxLength={150} initial={current?.product_name} />
      <TextField name="date" label="Ngày sản xuất" type="date" initial={current?.produced_on} />
      <TextField name="weight" label="Khối lượng thành phẩm (kg)" type="number" initial={current ? current.finished_grams / 1000 : undefined} />
    </div>
    <p>Nhập lượng thực tế từng lô. Dùng 0 kg cho lô đã xuất nhưng không sử dụng.</p>
    <Table label="Khai báo nguyên liệu thực tế" headers={['Lô nguyên liệu', 'Đã xuất (kg)', 'Thực tế (kg)']} numeric={[1]} rows={rows.map(lotId => {
      const issued = record.lines.find(line => line.lot_id === lotId);
      const code = issued?.code ?? data.lots.find(lot => lot.id === lotId)?.code ?? lotId;
      return [code, fmt(issued?.grams ?? 0), <input key="input-3" type="number" min="0" step="0.001" name={lotId} aria-label={'Khối lượng thực tế của ' + code} required />];
    })} />
    {eligible.length > 0 && <div className="g2-actions">
      <label>Lô cần bổ sung <select value={selected} onChange={event => setSelected(event.target.value)}><option value="">Chọn lô</option>{eligible.map(lot => <option key={lot.id} value={lot.id}>{lot.code}</option>)}</select></label>
      <button className="g2-secondary" type="button" onClick={() => { if (selected) setRows(current => [...current, selected]); setSelected(''); }}>Thêm lô</button>
    </div>}
    <label className="g2-check"><input type="checkbox" name="returns_confirmed" />Xác nhận phần chênh lệch giảm đã được hoàn kho</label>
    <Reason label="Lý do và ghi chú sử dụng" />
    <small>Thay đổi nguyên liệu hoặc khối lượng cần người có quyền phê duyệt cấp phát xác nhận và đối chiếu tồn kho.</small>
  </ActionForm>;
}

export function ProductionRecord({ id, actor }: { id: string; actor: BusinessActor }) {
  const { data, error, refresh } = useBusiness<Production>('/production/' + id);
  if (!data) return <Loading error={error} retry={refresh} />;
  const current = data.history.find(row => row.version === data.run?.current_version);
  const { pending, pendingInputs } = data;
  const displayed = pending ? pendingInputs : data.actual;
  const lotIds = [...new Set([...data.lines, ...displayed].map(line => line.lot_id))];
  const approver = actor.permissions.includes('ALLOCATION_APPROVER') && pending?.created_by !== actor.id;
  return <><Title description={'Đơn hàng ' + data.allocation.code} action={<Status value={pending ? 'WAITING_APPROVAL' : current ? 'CONFIRMED' : 'WAITING_ACTUAL'} />}>{data.run?.finished_code ?? 'Xác nhận sử dụng thực tế'}</Title>
    <Summary rows={ [['Đơn hàng', <RecordLink key="record-link-2" path={'/orders/' + data.allocation.order_id}>{data.allocation.code}</RecordLink>], ['Cấp phát', <RecordLink key="record-link-2" path={'/allocations/' + id}>Xem hồ sơ xuất</RecordLink>], ['Thành phẩm', current ? current.product_name + ' · ' + fmt(current.finished_grams) + ' kg' : 'Chưa xác nhận']] } />
    {data.impacts.some(impact => !impact.reviewed_at) && <p className="g2-error" role="status">Có lô nguyên liệu HOLD sau sử dụng. <RecordLink path={'/genealogy/' + id}>Xem cảnh báo ảnh hưởng</RecordLink></p>}
    <Section title={pending ? 'Rà soát số liệu thực tế được đề nghị' : 'Đã xuất và sử dụng thực tế'}>
      <Table label="So sánh dự kiến và thực tế" headers={['Lô', 'Đã xuất (kg)', pending ? 'Đề nghị (kg)' : 'Thực tế (kg)', 'Chênh lệch (kg)']} numeric={[1, 2, 3]}
        rows={lotIds.map(lotId => {
          const planned = data.lines.find(line => line.lot_id === lotId);
          const real = displayed.find(line => line.lot_id === lotId);
          return [<RecordLink key="record-link-1" path={'/lots/' + lotId}>{planned?.code ?? real?.code ?? lotId}</RecordLink>, fmt(planned?.grams ?? 0), pending || current ? fmt(real?.grams ?? 0) : '—', pending || current ? fmt((real?.grams ?? 0) - (planned?.grams ?? 0)) : '—'];
        })} />
      {pending && <>
        <Summary rows={ [['Lô thành phẩm', data.run?.finished_code], ['Khối lượng thành phẩm', fmt(pending.finished_grams) + ' kg'], ['Lý do', pending.reason]] } />
        {approver ? <>
          <ActionForm endpoint={'/production/' + id + '/approve'} build={() => ({ version: pending.version })} label="Phê duyệt sử dụng thực tế" onSaved={refresh} />
          <details className="g2-details"><summary>Từ chối số liệu đề nghị</summary>
            <ActionForm endpoint={'/production/' + id + '/reject'} build={form => ({ version: pending.version, reason: form.get('reason') })} label="Từ chối điều chỉnh" onSaved={refresh} variant="danger"><Reason /></ActionForm>
          </details>
        </> : <p className="g2-muted">Đang chờ người khác có quyền phê duyệt cấp phát xác nhận.</p>}
      </>}
      {current && <RecordLink path={'/genealogy/' + id}>Mở hồ sơ truy xuất</RecordLink>}
    </Section>
    {!pending && hasRole(actor, ['OPERATOR']) && <Section title={current ? 'Đề nghị điều chỉnh' : 'Nhập số liệu thực tế'}><ActualEntry key={data.history[0]?.version ?? 0} id={id} record={data} refresh={refresh} /></Section>}
    {data.history.length > 0 && <Section title="Lịch sử xác nhận"><Table label="Phiên bản sử dụng" headers={['Phiên bản', 'Trạng thái', 'Ngày ghi nhận', 'Lý do']}
      rows={data.history.map(row => [row.version, <Status key="status-2" value={row.status} />, dateLabel(row.created_at), row.reason])} /></Section>}
  </>;
}

export function GenealogyRecord({ id, actor }: { id: string; actor: BusinessActor }) {
  const { data, error, refresh } = useBusiness<Awaited<ReturnType<typeof genealogy>>>('/genealogy/' + id);
  if (!data) return <Loading error={error} retry={refresh} />;
  if (data.lot) return <><Title description="Truy xuất từ nguyên liệu đến thành phẩm">{data.lot.code}</Title>
    <Table label="Thành phẩm từ lô nguyên liệu" headers={['Thành phẩm', 'Tên sản phẩm', 'Ngày sản xuất', 'Đã dùng (kg)']} numeric={[3]}
      empty="Chưa có lô thành phẩm xác nhận sử dụng lô nguyên liệu này."
      rows={data.outputs.map(row => [<RecordLink key="record-link-1" path={'/genealogy/' + row.id}>{row.finished_code}</RecordLink>, row.product_name, dateLabel(row.produced_on), fmt(row.grams)])} /></>;
  return <><Title description="Truy từ thành phẩm về các lô đã sử dụng">{data.run.finished_code}</Title>
    <div className="g2-actions"><RecordLink path={'/production/' + id}>Mở lệnh sản xuất</RecordLink><RecordLink path="/passports">Hồ sơ Tea Passport</RecordLink></div>
    <Section title={'Nguyên liệu thực tế · Phiên bản ' + data.run.current_version}>
      <Table label="Nguyên liệu truy xuất" headers={['Lô nguyên liệu', 'Vùng nguyên liệu', 'Đã dùng (kg)']} numeric={[2]}
        rows={data.inputs.map(line => [<RecordLink key="record-link-1" path={'/lots/' + line.lot_id}>{line.code}</RecordLink>, line.origin, fmt(line.grams)])} />
    </Section>
    <Section title="Đánh giá ảnh hưởng">
      <Table label="Cảnh báo ảnh hưởng HOLD" headers={['Lô', 'Ngày HOLD', 'Lý do', 'Xử lý']} empty="Chưa ghi nhận cảnh báo ảnh hưởng."
        rows={data.impacts.map(impact => [<RecordLink key="record-link-1" path={'/lots/' + impact.lot_id}>{impact.code}</RecordLink>, dateLabel(impact.created_at), impact.reason, impact.reviewed_at ? impact.review_reason
          : hasRole(actor, ['QC']) ? <ActionForm key="action-form-4" endpoint={'/genealogy/' + id + '/review'} build={form => ({ decision_id: impact.decision_id, reason: form.get('reason') })} label="Lưu kết luận" onSaved={refresh} variant="secondary"><Reason label="Kết luận ảnh hưởng" /></ActionForm> : <Status key="status-4" value="IMPACT" />])} />
    </Section>
  </>;
}
