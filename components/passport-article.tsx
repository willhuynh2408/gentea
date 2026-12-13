import Link from 'next/link';
import Image from 'next/image';
import { Brand } from './ui';
import type { PublicPassport } from '../lib/passport-public';

const day = (value: string) => new Intl.DateTimeFormat('vi-VN', { dateStyle: 'long', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(value.length === 10 ? value + 'T00:00:00+07:00' : value));

export function PublicHeader({ landing = false }: { landing?: boolean }) {
  return <header className="g2-public-header">
    <Link href="/" aria-label="GIỮ LÔ, trang chủ"><Brand /></Link>
    <nav aria-label="Điều hướng công khai">
      {landing && <><a href="#giai-phap">Giải pháp</a><a href="#quy-trinh">Quy trình</a></>}
      <Link href="/passport">Tea Passport</Link>
      {landing && <Link href="/business">Đăng nhập Business</Link>}
    </nav>
  </header>;
}

export function PassportArticle({ passport }: { passport: PublicPassport }) {
  return <article className="g2-passport-article">
    <header>
      <p className="g2-kicker">Digital Tea Passport</p>
      {passport.demo && <p className="g2-notice">Demo / dữ liệu minh họa</p>}
      <h1>{passport.title}</h1>
      <p className="g2-passport-id">Lô thành phẩm <strong>{passport.finishedLot}</strong></p>
      {passport.origins.length > 0 && <p className="g2-origin-lead">{passport.origins.map(origin => origin.region).join(' · ')}</p>}
    </header>
    {passport.image && <figure className="g2-passport-image">
      <Image src={passport.image.src} alt={passport.image.alt} width={passport.image.width} height={passport.image.height} unoptimized />
      <figcaption>{passport.image.caption} · {passport.image.credit}</figcaption>
    </figure>}
    {passport.origins.length > 0 && <section><h2>Nguồn gốc</h2><dl className="g2-summary">
      {passport.origins.map(({ region }) => <div key={region}><dt>Vùng nguyên liệu</dt><dd>{region}</dd></div>)}
    </dl></section>}
    {passport.journey.length > 0 && <section><h2>Hành trình của trà</h2><ol className="g2-journey">
      {passport.journey.map(({ date, event, region }) => <li key={[date, event, region].join('-')}>
        <time dateTime={date}>{day(date)}</time>
        <p><strong>{event === 'RECEIVED' ? 'Tiếp nhận nguyên liệu' : 'Xác nhận lô thành phẩm'}</strong>{region && <span> · {region}</span>}</p>
      </li>)}
    </ol></section>}
    {passport.story && <section><h2>Người làm trà</h2><p className="g2-editorial-text">{passport.story}</p></section>}
    {passport.culture && <section><h2>Văn hóa vùng trà</h2><p className="g2-editorial-text">{passport.culture}</p></section>}
    {passport.publishedAt && <footer>Ngày công bố <time dateTime={passport.publishedAt}>{day(passport.publishedAt)}</time></footer>}
  </article>;
}

export function PassportUnavailable() {
  return <main id="main" className="g2-public-main g2-lookup">
    <p className="g2-kicker">Digital Tea Passport</p>
    <h1>Hồ sơ hiện không khả dụng</h1>
    <p>Kiểm tra mã trên bao bì rồi thử tra cứu lại.</p>
    <Link className="g2-button" href="/passport">Tra cứu Tea Passport</Link>
  </main>;
}
