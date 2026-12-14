'use client';

import { useId, useRef, useState } from 'react';
import { Copy, Share2 } from 'lucide-react';

export function PassportShare({ path, title }: { path: string; title: string }) {
  const fieldId = useId();
  const field = useRef<HTMLInputElement>(null);
  const [manualUrl, setManualUrl] = useState('');
  const [message, setMessage] = useState('');
  const address = () => new URL(path, window.location.origin).href;

  function offerManualCopy() {
    setManualUrl(address());
    setMessage('Chọn và sao chép liên kết bên dưới.');
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(address());
      setMessage('Đã sao chép liên kết.');
    } catch {
      offerManualCopy();
    }
  }

  async function share() {
    if (typeof navigator.share !== 'function') {
      await copy();
      return;
    }
    try {
      await navigator.share({ title, url: address() });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) await copy();
    }
  }

  return <div className="assurance-share">
    <div className="g2-actions">
      <button type="button" className="g2-secondary" onClick={() => void share()}><Share2 size={16} aria-hidden="true" />Chia sẻ hộ chiếu</button>
      <button type="button" className="g2-link" onClick={() => void copy()}><Copy size={16} aria-hidden="true" />Sao chép liên kết</button>
    </div>
    <p role="status" className="assurance-lookup-help">{message}</p>
    {manualUrl && <div className="assurance-share-options">
      <label htmlFor={fieldId}>Liên kết hộ chiếu</label>
      <input ref={field} id={fieldId} value={manualUrl} readOnly onFocus={event => event.currentTarget.select()} />
      <button type="button" className="g2-secondary" onClick={() => { field.current?.focus(); field.current?.select(); }}>Chọn liên kết</button>
    </div>}
  </div>;
}
