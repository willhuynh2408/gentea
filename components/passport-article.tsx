import Link from 'next/link';
import Image from 'next/image';
import type { PublicPassport } from '../lib/passport-public';
import { PassportShare } from './passport-share';

const day = (value: string) => new Intl.DateTimeFormat('vi-VN', { dateStyle: 'long', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(value.length === 10 ? value + 'T00:00:00+07:00' : value));

export function PassportArticle({ passport, publicId, publicUrl, preview = false }: {
  passport: PublicPassport;
  publicId?: string;
  publicUrl?: string;
  preview?: boolean;
}) {
  return <article className="g2-passport-article assurance-article">
    <header className={'assurance-identity-header' + (passport.image ? ' has-image' : '')}>
      <div>
        <p className="g2-kicker">Hộ chiếu trà số</p>
        {passport.demo && <p className="g2-notice">DỮ LIỆU MINH HỌA — Nội dung dùng để minh họa quy trình.</p>}
        <h1>{passport.title}</h1>
        {(passport.teaType || passport.brand?.name) && <p>{[passport.teaType, passport.brand?.name].filter(Boolean).join(' · ')}</p>}
        <dl className="assurance-identity">
          {publicId && <><dt>Mã hộ chiếu</dt><dd>{publicId}</dd></>}
          {passport.finishedLot && <><dt>Mã lô thành phẩm</dt><dd>{passport.finishedLot}</dd></>}
          {passport.publishedAt && <><dt>Cập nhật</dt><dd><time dateTime={passport.publishedAt}>{day(passport.publishedAt)}</time></dd></>}
        </dl>
        {passport.origins.length > 0 && <p className="g2-origin-lead">{passport.origins.map(origin => origin.region).join(' · ')}</p>}
        {!preview && passport.publishedAt && <p className="assurance-publication">Thông tin đã được duyệt công bố</p>}
        {publicUrl && !preview && <PassportShare path={publicUrl} title={passport.title} />}
      </div>
      {passport.image && <figure className="g2-passport-image">
        <Image src={passport.image.src} alt={passport.image.alt} width={passport.image.width} height={passport.image.height} unoptimized />
        <figcaption>{passport.image.caption} · {passport.image.credit}</figcaption>
      </figure>}
    </header>
    <div className="assurance-article-body">
      {passport.origins.length > 0 && <section><h2>Trà đến từ đâu?</h2>
        <dl className="g2-summary">
          <div><dt>Vùng nguyên liệu</dt><dd>{passport.origins.map(({ region }) => region).join(' · ')}</dd></div>
        </dl>
      </section>}
      {passport.journey.length > 0 && <section><h2>Hành trình của sản phẩm</h2>
        <p>Các mốc dưới đây được tổng hợp từ hồ sơ truy xuất được phép công bố.</p>
        <ol className="g2-journey">
          {passport.journey.map(({ date, event, region }) => <li key={[date, event, region].join('-')}>
            <time dateTime={date}>{day(date)}</time>
            <p><strong>{event === 'RECEIVED' ? 'Tiếp nhận nguyên liệu' : 'Xác nhận lô thành phẩm'}</strong>{region && <span> · {region}</span>}</p>
          </li>)}
          {passport.publishedAt && <li><time dateTime={passport.publishedAt}>{day(passport.publishedAt)}</time><p><strong>Công bố hộ chiếu</strong></p></li>}
        </ol>
      </section>}
      {passport.story && <section><h2>Câu chuyện phía sau lá trà</h2>
        {passport.storyTitle && <h3>{passport.storyTitle}</h3>}
        <p className="g2-editorial-text">{passport.story}</p>
      </section>}
      {passport.culture && <section><h2>Văn hóa vùng trà</h2><p className="g2-editorial-text">{passport.culture}</p></section>}
      {passport.brand && <section><h2>Kết nối với thương hiệu</h2>
        <h3>{passport.brand.name}</h3>
        {passport.brand.description && <p className="g2-editorial-text">{passport.brand.description}</p>}
        {passport.brand.website && <a className="g2-link" href={passport.brand.website} rel="noreferrer">Tìm hiểu thêm về thương hiệu</a>}
      </section>}
      <footer>
        <h2>Về thông tin trên hộ chiếu</h2>
        <p>Đơn vị quản lý cung cấp và phê duyệt nội dung từ hồ sơ truy xuất. Hộ chiếu giúp tìm hiểu nguồn gốc và hành trình sản phẩm. Chứng nhận và kiểm nghiệm độc lập có quy trình riêng.</p>
        {!preview && <Link className="g2-link" href="/passport">Tra cứu hộ chiếu khác</Link>}
      </footer>
    </div>
  </article>;
}

export function PassportUnavailable({ retryPath }: { retryPath?: string } = {}) {
  return <main id="main" className="g2-public-main g2-lookup" tabIndex={-1}>
    <p className="g2-kicker">Hộ chiếu trà số</p>
    <h1>{retryPath ? 'Không thể kết nối' : 'Hộ chiếu hiện không khả dụng'}</h1>
    <p>{retryPath ? 'Vui lòng thử lại.' : 'Kiểm tra lại mã hoặc quét lại QR trên bao bì. Bạn có thể dùng thông tin trên bao bì để liên hệ thương hiệu.'}</p>
    {retryPath && <form method="get" action={retryPath} className="g2-lookup-form"><button type="submit" className="g2-button">Thử lại</button></form>}
    <Link className={retryPath ? 'g2-link' : 'g2-button'} href="/passport">Tra cứu hộ chiếu</Link>
  </main>;
}
