'use client';

import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Brand } from './ui';

export function PublicHeader({ landing = false }: { landing?: boolean }) {
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);

  return <header className="g2-public-header assurance-public-header" onKeyDown={event => {
    if (event.key === 'Escape' && open) {
      close();
      menuButton.current?.focus();
    }
  }}>
    <Link href={landing ? '/' : '/passport'} aria-label={landing ? 'GIỮ LÔ, trang chủ' : 'GIỮ LÔ Passport, tra cứu hộ chiếu'} className="assurance-public-brand" onClick={close}>
      <Brand />{!landing && <span className="assurance-brand-label">Passport</span>}
    </Link>
    <button ref={menuButton} type="button" className="g2-secondary assurance-menu" aria-expanded={open} aria-controls="assurance-public-nav" onClick={() => setOpen(!open)}>
      {open ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />} Điều hướng
    </button>
    <nav id="assurance-public-nav" aria-label="Điều hướng công khai" data-open={open}>
      {landing && <>
        <a href="#giai-phap" onClick={close}>Giải pháp</a>
        <a href="#quy-trinh" onClick={close}>Quy trình</a>
        <a href="#gia-tri" onClick={close}>Giá trị</a>
      </>}
      <Link href="/passport" onClick={close}>Tra cứu hộ chiếu</Link>
      {landing ? <Link href="/login" className="g2-button" onClick={close}>Đăng nhập Business</Link> : <Link href="/" onClick={close}>Về GIỮ LÔ</Link>}
    </nav>
  </header>;
}
