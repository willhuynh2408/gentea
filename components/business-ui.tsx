'use client';

import Link from 'next/link';
import { isValidElement, useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';

export class BusinessError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function businessRequest<T>(path: string, payload?: Record<string, unknown> | FormData, signal?: AbortSignal): Promise<T> {
  const multipart = payload instanceof FormData;
  const endpoint = path.startsWith('/api/') ? path : '/api/business' + path;
  const response = await fetch(endpoint, {
    cache: 'no-store', method: payload ? 'POST' : 'GET', signal,
    headers: payload && !multipart ? { 'Content-Type': 'application/json' } : undefined,
    body: payload ? multipart ? payload : JSON.stringify(payload) : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) throw new BusinessError(response.status, data?.error ?? 'Không thể tải dữ liệu. Vui lòng thử lại.');
  return data as T;
}

export function useBusiness<T>(path: string) {
  const [response, setResponse] = useState<{ path: string; data?: T; error?: BusinessError }>();
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    businessRequest<T>(path, undefined, controller.signal).then(data => {
      if (!controller.signal.aborted) setResponse({ path, data });
    }, error => {
      if (!controller.signal.aborted) setResponse({ path, error: error instanceof BusinessError ? error : new BusinessError(503, 'Mất kết nối mạng. Kiểm tra kết nối và thử lại.') });
    });
    return () => controller.abort();
  }, [path, revision]);
  return { data: response?.path === path ? response.data : undefined, error: response?.path === path ? response.error : undefined, refresh };
}

export function Alert({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => { ref.current?.focus(); }, [children]);
  return <p ref={ref} tabIndex={-1} className="g2-error" role="alert">{children}</p>;
}

export function Loading({ error, retry }: { error?: BusinessError; retry: () => void }) {
  if (!error) return <p role="status">Đang tải…</p>;
  return <><Alert>{error.message}</Alert>{error.status === 401
    ? <Link href="/login?reason=expired" className="g2-button">Đăng nhập lại</Link>
    : error.status !== 403 && error.status !== 404 && <button className="g2-secondary" onClick={retry}>Thử lại</button>}</>;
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
  RELEASED:'Đã giải phóng', BLOCKED:'Tạm giữ', NOT_READY:'Chờ kiểm tra', READY_FOR_REVIEW:'Chờ quyết định QC',
  PENDING:'Chờ kiểm tra', NOT_STARTED:'Chờ kiểm tra', PASSED:'Đạt', FAILED:'Không đạt', MATCH:'Phù hợp', MISMATCH:'Không phù hợp',
  UNKNOWN:'Chưa đủ dữ liệu', STALE:'Cần đối chiếu lại', NOT_EVALUATED:'Chưa đối chiếu', PROPOSED:'Chờ duyệt', APPROVED:'Đã duyệt',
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
    : ['FAILED','QC_FAILED','MISMATCH','IMPACT'].includes(value) ? 'bad'
    : ['BLOCKED','STALE','PROPOSED','INCOMPLETE','WAITING_APPROVAL'].includes(value) ? 'wait'
    : value === 'IN_REVIEW' ? 'info' : '';
  return <span className={'g2-status ' + tone}>{statuses[value] ?? value}</span>;
}

export function RecordLink({ path, children }: { path: string; children: ReactNode }) {
  return <Link href={'/business' + path}>{children}</Link>;
}

export function ActionForm({ endpoint, build, children, label, onSaved, variant = 'primary', reset = false, disabled = false, confirm }: {
  endpoint: string; build: (data: FormData) => Record<string, unknown> | FormData;
  children?: ReactNode; label: string; onSaved: (result: { id?: string }) => void; variant?: 'primary' | 'secondary' | 'danger'; reset?: boolean;
  disabled?: boolean; confirm?: { title: string; description: string; label?: string };
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const submitting = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const buttonStyle = variant === 'primary' ? 'g2-button' : 'g2-' + variant;
  async function save(form: HTMLFormElement) {
    if (disabled || submitting.current) return;
    submitting.current = true;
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
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || submitting.current) return;
    if (confirm) dialog.current?.showModal();
    else void save(event.currentTarget);
  }
  return <>
    <form ref={formRef} className="g2-form" onSubmit={submit}>
      {error && <Alert>{error}</Alert>}
      {children}
      <button className={buttonStyle} disabled={busy || disabled} type="submit">{busy ? 'Đang xử lý…' : label}</button>
      {status && <p className="g2-notice" role="status">{status}</p>}
    </form>
    {confirm && <dialog ref={dialog} className="g2-dialog" aria-labelledby={titleId} aria-describedby={descriptionId}>
      <h2 id={titleId}>{confirm.title}</h2><p id={descriptionId}>{confirm.description}</p>
      <div className="g2-actions">
        <button type="button" className="g2-secondary" onClick={() => dialog.current?.close()}>Quay lại</button>
        <button type="button" className={buttonStyle} onClick={() => {
          dialog.current?.close();
          if (formRef.current) void save(formRef.current);
        }}>{confirm.label ?? 'Xác nhận'}</button>
      </div>
    </dialog>}
  </>;
}

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (page: number) => void }) {
  if (total === 0) return null;
  return <nav className="g2-pagination" aria-label="Phân trang">
    <p>Hiển thị {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} trong {total} kết quả</p>
    {total > pageSize && <div className="g2-actions">
      <button className="g2-secondary" type="button" disabled={page === 1} onClick={() => onPage(page - 1)}>Trang trước</button>
      <button className="g2-secondary" type="button" disabled={page * pageSize >= total} onClick={() => onPage(page + 1)}>Trang sau</button>
    </div>}
  </nav>;
}

export function TextField({ name, label, initial, type = 'text', maxLength = 200, required = true }: { name: string; label: string; initial?: string | number; type?: string; maxLength?: number; required?: boolean }) {
  return <label>{label}<input name={name} type={type} defaultValue={initial} required={required} maxLength={type === 'text' ? maxLength : undefined} min={type === 'number' ? '0.001' : undefined} step={type === 'number' ? '0.001' : undefined} /></label>;
}

export function Reason({ label = 'Lý do' }: { label?: string }) {
  return <label>{label}<textarea name="reason" maxLength={2000} rows={3} required /></label>;
}
