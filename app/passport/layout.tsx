import type { ReactNode } from 'react';
import { PublicHeader } from '../../components/passport-article';

export default function PassportLayout({ children }: { children: ReactNode }) {
  return <div className="g2 g2-public"><a className="skip-link" href="#main">Đến nội dung chính</a><PublicHeader />{children}<footer className="g2-public-footer">GIỮ LÔ · Digital Tea Passport</footer></div>;
}
