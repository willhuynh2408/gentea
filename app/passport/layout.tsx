import type { ReactNode } from 'react';
import { PublicHeader } from '../../components/public-navigation';
import { SiteFooter } from '../../components/site-footer';
import '../../components/assurance-public.css';
import '../../components/passport.css';

export default function PassportLayout({ children }: { children: ReactNode }) {
  return <div className="g2 g2-public assurance-passport">
    <a className="skip-link" href="#main">Đến nội dung chính</a>
    <PublicHeader />
    {children}
    <SiteFooter lookup={false} />
  </div>;
}
