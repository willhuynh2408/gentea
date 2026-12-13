'use client';

import Link from 'next/link';
import { isValidElement, useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';

export class BusinessError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function businessRequest<T>(path: string, payload?: Record<string, unknown> | FormData): Promise<T> {
  const multipart = payload instanceof FormData;
  const endpoint = path.startsWith('/api/') ? path : '/api/business' + path;
  const response = await fetch(endpoint, {
    cache: 'no-store', method: payload ? 'POST' : 'GET',
    headers: payload && !multipart ? { 'Content-Type': 'application/json' } : undefined,
    body: payload ? multipart ? payload : JSON.stringify(payload) : undefined,
  });
  const data = await response.json();
  if (!response.ok) throw new BusinessError(response.status, data.error ?? 'Không thể tải hồ sơ.');
  return data as T;
}

export function useBusiness<T>(path: string) {
  const [response, setResponse] = useState<{ path: string; data?: T; error?: BusinessError }>();
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    let active = true;
    businessRequest<T>(path).then(data => { if (active) setResponse({ path, data }); }, error => {
      if (active) setResponse({ path, error: error instanceof BusinessError ? error : new BusinessError(503, 'Không kết nối được. Hãy tải lại hồ sơ.') });
    });
    return () => { active = false; };
  }, [path, revision]);
  return { data: response?.path === path ? response.data : undefined, error: response?.path === path ? response.error : undefined, refresh };
}

export function Alert({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => { ref.current?.focus(); }, [children]);
  return <p ref={ref} tabIndex={-1} className="g2-error" role="alert">{children}</p>;
}

export function Loading({ error, retry }: { error?: BusinessError; retry: () => void }) {
  if (!error) return <p role="status">Đang tải hồ sơ…</p>;
  return <><Alert>{error.message}</Alert><button className="g2-secondary" onClick={retry}>Tải lại</button></>;
}

export function Title({ children, description, action }: { children: ReactNode; description?: string; action?: ReactNode }) {
  return <header className="g2-page-head"><div><h1>{children}</h1>{description && <p>{description}</p>}</div>{action}</header>;
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="g2-section"><h2>{title}</h2>{children}</section>;
}

export function Summary({ rows }: { rows: [string, ReactNode][] }) {
  return <dl className="g2-summary">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

export function Table({ label, headers, rows, empty = 'Chưa có hồ sơ.', numeric = [] }: { label: string; headers: string[]; rows: ReactNode[][]; empty?: string; numeric?: number[] }) {
  if (!rows.length) return <p className="g2-empty">{empty}</p>;
  return <div className="g2-scroll-table" role="region" aria-label={label} tabIndex={0}><table className="g2-table">
    <caption className="sr-only">{label}</caption>
    <thead><tr>{headers.map((header, index) => <th key={header} scope="col" className={numeric.includes(index) ? 'numeric' : undefined}>{header}</th>)}</tr></thead>
    <tbody>{rows.map((row, index) => {
      const first = row[0];
      const key = isValidElement<{ path?: string; href?: string }>(first) ? first.props.path ?? first.props.href ?? index : index;
      return <tr key={key}>{row.map((value, column) => <td key={column} className={numeric.includes(column) ? 'numeric' : undefined}>{value}</td>)}</tr>;
    })}</tbody>
  </table></div>;
}

const statuses: Record<string, string> = {
  RELEASED:'RELEASE – Đạt QC', BLOCKED:'HOLD – Tạm giữ', NOT_READY:'Chờ QC', READY_FOR_REVIEW:'Chờ quyết định QC',
  PENDING:'Chờ kiểm tra', NOT_STARTED:'Chờ QC', PASSED:'Đạt', FAILED:'Không đạt', MATCH:'Phù hợp đơn hàng', MISMATCH:'Không phù hợp',
  UNKNOWN:'Thiếu dữ liệu', STALE:'Cần đánh giá lại', NOT_EVALUATED:'Chưa đối chiếu', PROPOSED:'Chờ phê duyệt', APPROVED:'Đã phê duyệt',
  ISSUED:'Đã xuất', CANCELLED:'Đã hủy', CONFIRMED:'Đã xác nhận', REJECTED:'Đã từ chối', DRAFT:'Bản nháp', IN_REVIEW:'Chờ duyệt nội dung',
  PUBLISHED:'Đã công bố', REVOKED:'Đã thu hồi', INCOMPLETE:'Thiếu hồ sơ', COMPLETE:'Đủ hồ sơ', IMPACT:'Cần đánh giá ảnh hưởng',
  WAITING_ACTUAL:'Chờ sử dụng thực tế', WAITING_APPROVAL:'Chờ phê duyệt', ARCHIVED:'Đã lưu trữ', REVIEW:'Chờ kiểm tra lại',
  QC_FAILED:'QC không đạt · Chờ quyết định',
};

export function lotQC(lot: { archived?: number | boolean; release_status: string; hold_reason: string; qc_status: string }) {
  if (lot.archived) return 'ARCHIVED';
  if (lot.hold_reason) return 'BLOCKED';
  if (lot.qc_status === 'FAILED') return 'QC_FAILED';
  return lot.release_status === 'BLOCKED' ? 'NOT_READY' : lot.release_status;
}

export function Status({ value }: { value: string }) {
  const tone = ['RELEASED','PASSED','MATCH','APPROVED','ISSUED','CONFIRMED','PUBLISHED','COMPLETE'].includes(value) ? 'good'
    : ['BLOCKED','FAILED','QC_FAILED','MISMATCH','REVOKED','IMPACT'].includes(value) ? 'bad'
    : ['PENDING','UNKNOWN','STALE','PROPOSED','IN_REVIEW','INCOMPLETE','WAITING_APPROVAL'].includes(value) ? 'wait' : '';
  return <span className={'g2-status ' + tone}>{statuses[value] ?? value}</span>;
}

export function RecordLink({ path, children }: { path: string; children: ReactNode }) {
  return <Link href={'/business' + path}>{children}</Link>;
}

export function ActionForm({ endpoint, build, children, label, onSaved, variant = 'primary', reset = false }: {
  endpoint: string; build: (data: FormData) => Record<string, unknown> | FormData;
  children?: ReactNode; label: string; onSaved: (result: { id?: string }) => void; variant?: 'primary' | 'secondary' | 'danger'; reset?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const submitting = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    const form = event.currentTarget;
    setBusy(true);
    setError('');
    setStatus('');
    try {
      const result = await businessRequest<{ id?: string }>(endpoint, build(new FormData(form)));
      setStatus('Đã lưu thay đổi.');
      if (reset) form.reset();
      onSaved(result);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Không thể lưu. Hãy thử lại.');
    } finally {
      setBusy(false);
      submitting.current = false;
    }
  }
  return <form className="g2-form" onSubmit={submit}>
    {error && <Alert>{error}</Alert>}
    {children}
    <button className={variant === 'primary' ? 'g2-button' : 'g2-' + variant} disabled={busy} type="submit">{busy ? 'Đang lưu…' : label}</button>
    {status && <p className="g2-notice" role="status">{status}</p>}
  </form>;
}

export function TextField({ name, label, initial, type = 'text', maxLength = 200, required = true }: { name: string; label: string; initial?: string | number; type?: string; maxLength?: number; required?: boolean }) {
  return <label>{label}<input name={name} type={type} defaultValue={initial} required={required} maxLength={type === 'text' ? maxLength : undefined} min={type === 'number' ? '0.001' : undefined} step={type === 'number' ? '0.001' : undefined} /></label>;
}

export function Reason({ label = 'Lý do' }: { label?: string }) {
  return <label>{label}<textarea name="reason" maxLength={2000} rows={3} required /></label>;
}
