import Link from 'next/link';
import { ArrowRight, ArrowUp } from 'lucide-react';
import './site-footer.css';

const hills = {
  far: 'M0 232C170 150 330 140 520 196S850 250 1040 182S1330 120 1440 164V520H0Z',
  mid: 'M0 268C200 214 360 292 600 262S940 176 1160 232S1360 262 1440 238V520H0Z',
  near: 'M0 318C240 262 420 300 640 332S1040 300 1220 292S1380 316 1440 310V520H0Z',
  ground: 'M0 372C260 344 520 392 760 378S1180 340 1440 376V520H0Z',
};

function Rows({ hill, id }: { hill: string; id: string }) {
  return <>
    <clipPath id={id}><path d={hill} /></clipPath>
    <g clipPath={`url(#${id})`} className="sf-rows">
      {Array.from({ length: 7 }, (_, i) => <path key={i} d={hill} transform={`translate(${(i % 2 ? -1 : 1) * i * 9} ${(i + 1) * 17})`} />)}
    </g>
  </>;
}

/** Người hái trà đội nón lá. */
function Picker({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}><g className="sf-picker">
    <path className="sf-hat" d="M-19-24L0-41L19-24Q0-19-19-24Z" />
    <path d="M-7-22C-13-12-13-2-11 8H10C11-3 9-14 6-22Q0-18-7-22ZM6-14L18-4L15-1L5-8Z" />
    <path d="M9-16C18-18 21-8 17 1L9-1Z" />
  </g></g>;
}

export function SiteFooter({ lookup = true, note }: { lookup?: boolean; note?: string }) {
  return <footer className="sf">
    <svg className="sf-land" viewBox="0 0 1440 440" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <circle className="sf-sun" cx="1010" cy="172" r="86" />
      <g className="sf-layer far"><path d={hills.far} /></g>
      <g className="sf-layer mid"><path d={hills.mid} /><Rows hill={hills.mid} id="sf-clip-mid" /><Picker x={392} y={262} scale={.7} /></g>
      <g className="sf-layer near"><path d={hills.near} /><Rows hill={hills.near} id="sf-clip-near" /><Picker x={1110} y={292} /><Picker x={1168} y={298} scale={.86} /></g>
      <g className="sf-layer ground"><path d={hills.ground} /></g>
    </svg>
    <div className="sf-ground">
      <div className="sf-wrap sf-top">
        <p className="sf-motto">Đúng lô trà, đúng đơn hàng, <em>có bằng chứng.</em></p>
        {lookup && <form className="sf-form" method="get" action="/passport">
          <label htmlFor="footer-code">Có mã trên bao bì? Xem hành trình của gói trà.</label>
          <div><input id="footer-code" name="code" required maxLength={40} autoCapitalize="none" spellCheck={false} placeholder="Nhập mã hộ chiếu" />
            <button type="submit" aria-label="Tra cứu mã hộ chiếu"><ArrowRight size={22} aria-hidden="true" /></button></div>
        </form>}
      </div>
      <nav className="sf-wrap sf-links" aria-label="Liên kết cuối trang">
        <div><p>Khám phá</p><Link href="/#giai-phap">Giải pháp</Link><Link href="/#quy-trinh">Quy trình</Link><Link href="/#gia-tri">Giá trị</Link></div>
        <div><p>Sản phẩm</p><Link href="/business">GIỮ LÔ Business</Link><Link href="/passport">GIỮ LÔ Passport</Link><Link href="/login">Đăng nhập</Link></div>
        <div><p>Câu chuyện</p><Link href="/about">Về GIỮ LÔ</Link><Link href="/solution">Cách chúng tôi làm</Link></div>
        <a className="sf-up" href="#"><ArrowUp size={22} aria-hidden="true" /><span>Lên đầu trang</span></a>
      </nav>
      <span className="sf-wordmark" aria-hidden="true">GIỮ LÔ</span>
      <div className="sf-wrap sf-base">
        <small>© {new Date().getFullYear()} GIỮ LÔ.</small>
        {note && <small>{note}</small>}
      </div>
    </div>
  </footer>;
}
