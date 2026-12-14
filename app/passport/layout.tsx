import type { ReactNode } from 'react';
import Link from 'next/link';
import { PublicHeader } from '../../components/public-navigation';
import '../../components/assurance-public.css';
import '../../components/passport.css';

export default function PassportLayout({ children }: { children: ReactNode }) {
  return <div className="g2 g2-public assurance-passport">
    <a className="skip-link" href="#main">Đến nội dung chính</a>
    <PublicHeader />
    {children}
    <footer className="g2-public-footer assurance-footer">
      <div><strong>GIỮ LÔ Passport</strong><p>Tìm hiểu hành trình sản phẩm từ thông tin truy xuất được công bố.</p></div>
      <nav aria-label="Liên kết cuối trang"><Link href="/">Về GIỮ LÔ</Link><Link href="/business">GIỮ LÔ Business</Link></nav>
    </footer>
  </div>;
}
