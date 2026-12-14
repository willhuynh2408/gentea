import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowDown, ArrowRight } from 'lucide-react';
import { PublicHeader } from '../components/public-navigation';
import { TeaContours } from '../components/tea-contours';
import '../components/assurance-public.css';
import '../components/landing.css';

export const metadata: Metadata = {
  title: 'GIỮ LÔ — Đúng lô trà, đúng đơn hàng, có bằng chứng',
  description: 'Quản lý lô trà, kiểm tra chất lượng, đối chiếu đơn hàng và tra cứu hộ chiếu trà số.',
};

const stages = [
  ['Tiếp nhận lô trà', 'Ghi nhận mã lô, nguồn cung, khối lượng và chứng từ nguồn gốc.'],
  ['Kiểm tra chất lượng & đối chiếu đơn hàng', 'Kiểm tra điều kiện chất lượng và đối chiếu yêu cầu từng đơn hàng. Yêu cầu bổ sung khi hồ sơ chưa đủ.'],
  ['Cấp phát có kiểm soát', 'Đề xuất lô và lượng phù hợp để người có thẩm quyền duyệt trước khi giữ tồn.'],
  ['Sản xuất & phả hệ lô', 'Ghi nhận nguyên liệu thực tế sử dụng và liên kết mẻ sản xuất với lô thành phẩm.'],
  ['Hộ chiếu trà số', 'Công bố thông tin truy xuất và câu chuyện sản phẩm đã được duyệt qua mã QR.'],
];

const solutions = [
  {
    name: 'GIỮ LÔ Business',
    description: 'Kiểm soát trước khi đưa lô trà vào sản xuất.',
    capabilities: [
      ['Quản lý lô & QC', 'Tập trung hồ sơ nguồn gốc, kết quả kiểm tra và quyết định xử lý lô.'],
      ['Đối chiếu & cấp phát', 'Xác định lô phù hợp, kiểm tra tồn khả dụng và duyệt cấp phát.'],
      ['Sản xuất & phả hệ', 'Ghi nhận nguyên liệu thực tế và liên kết với lô thành phẩm.'],
    ],
    href: '/business',
    action: 'Mở không gian Business',
  },
  {
    name: 'GIỮ LÔ Passport',
    description: 'Hiểu thêm về hành trình của sản phẩm trà.',
    capabilities: [
      ['Tra cứu nguồn gốc', 'Xem thông tin đã công bố về vùng trồng, nguyên liệu và hành trình sản phẩm.'],
      ['Khám phá câu chuyện', 'Đọc nội dung đã duyệt về con người, văn hóa và phương pháp làm trà.'],
      ['Kết nối với thương hiệu', 'Tìm hiểu thêm khi thương hiệu đã công bố thông tin và website chính thức.'],
    ],
    href: '/passport',
    action: 'Tra cứu hộ chiếu',
  },
];

const benefits = [
  ['Hợp tác xã & nhà cung cấp', 'Gắn nguồn gốc với từng lô và biết nội dung nào cần bổ sung.'],
  ['QC/QA', 'Lưu kết quả kiểm tra, quyết định xử lý và căn cứ của từng quyết định.'],
  ['Kho & quản lý đơn hàng', 'Biết lô nào phù hợp, lượng còn khả dụng và cấp phát nào chờ duyệt.'],
  ['Xưởng sản xuất', 'Đối chiếu lượng được cấp với nguyên liệu thực tế sử dụng.'],
  ['Thương hiệu', 'Quản lý nội dung truy xuất công khai dựa trên phả hệ đã xác nhận.'],
  ['Người tiêu dùng', 'Tìm hiểu nguồn gốc và câu chuyện qua thông tin đã công bố.'],
];

const questions = [
  ['GIỮ LÔ khác gì một mã QR truy xuất thông thường?', 'Mã QR mở thông tin truy xuất được công bố. Hồ sơ phía sau liên kết lô trà, chất lượng, đơn hàng, cấp phát và nguyên liệu thực tế đã sử dụng.'],
  ['Lô đã RELEASE có tự động phù hợp mọi đơn hàng không?', 'RELEASE cho biết lô đáp ứng điều kiện chất lượng tại thời điểm đánh giá. Khi cấp phát, hệ thống còn kiểm tra tiêu chí của từng đơn hàng và lượng khả dụng.'],
  ['Tôi có thể xem toàn bộ kết quả QC và dữ liệu sản xuất không?', 'Hộ chiếu chỉ hiển thị thông tin đã được phép công bố. Kết quả chi tiết, thông tin khách hàng, tồn kho và hồ sơ nội bộ được quản lý theo quyền truy cập.'],
  ['GIỮ LÔ có thay thế chứng nhận chất lượng không?', 'GIỮ LÔ hỗ trợ quản lý hồ sơ và quyết định nghiệp vụ. Chứng nhận và kiểm nghiệm độc lập vẫn do các đơn vị có thẩm quyền thực hiện.'],
  ['Tôi tìm hộ chiếu trà ở đâu?', 'Quét mã QR trên sản phẩm hoặc nhập mã tại trang Tra cứu hộ chiếu. Bạn có thể xem hộ chiếu đã công bố và còn hiệu lực.'],
];

const thread = [
  ['Lô trà', 'Hồ sơ nguồn gốc'],
  ['Kiểm tra & đối chiếu', 'Chất lượng và tiêu chí đơn hàng'],
  ['Sản xuất', 'Lô thực dùng và lô thành phẩm'],
  ['Hộ chiếu', 'Thông tin đã duyệt công bố'],
];

const marquee = ['Nguồn gốc', 'Chất lượng', 'Đối chiếu', 'Cấp phát', 'Phả hệ lô', 'Hộ chiếu'];

export default function Page() {
  return <div className="g2 g2-public g2-home assurance-landing">
    <a className="skip-link" href="#main">Đến nội dung chính</a>
    <PublicHeader landing />
    <main id="main" className="lp-main" tabIndex={-1}>
      <section className="lp-hero">
        <TeaContours />
        <div className="lp-wrap">
          <p className="lp-kicker">Nền tảng quản lý lô trà & truy xuất nguồn gốc</p>
          <h1>Đúng lô trà, đúng đơn hàng, có bằng chứng.</h1>
          <div className="lp-hero-row">
            <p>GIỮ LÔ kết nối dữ liệu từ khi tiếp nhận lô trà đến khi tạo thành phẩm. Doanh nghiệp kiểm soát chất lượng, đối chiếu đơn hàng và ghi nhận nguyên liệu thực tế sử dụng. Người tiêu dùng tìm hiểu hành trình sản phẩm qua hộ chiếu trà số.</p>
            <div className="lp-actions">
              <Link href="/business" className="lp-pill">Vào GIỮ LÔ Business<ArrowRight size={18} aria-hidden="true" /></Link>
              <Link href="/passport" className="lp-underline">Tra cứu hộ chiếu trà</Link>
              <a href="#quy-trinh" className="lp-down">Xem hành trình<ArrowDown size={16} aria-hidden="true" /></a>
            </div>
          </div>
          <figure className="lp-thread">
            <figcaption>Từ lô nguyên liệu đến hộ chiếu thành phẩm</figcaption>
            <ol>{thread.map(([name, description]) => <li key={name}><strong>{name}</strong><span>{description}</span></li>)}</ol>
          </figure>
        </div>
      </section>

      <div className="lp-band" aria-hidden="true"><div>{[0, 1].map(n => <span key={n}>{marquee.map(word => <b key={word}>{word}<i /></b>)}</span>)}</div></div>

      <section className="lp-solutions" aria-labelledby="giai-phap">
        <header className="lp-wrap lp-head">
          <h2 id="giai-phap" tabIndex={-1}>Một nền tảng, hai trải nghiệm</h2>
          <p>Cùng một dòng dữ liệu để vận hành và tìm hiểu sản phẩm.</p>
        </header>
        {solutions.map(({ name, description, capabilities, href, action }) => <article className="lp-world" key={name}>
          <div className="lp-wrap">
            <div className="lp-world-name">
              <h3><span>GIỮ LÔ </span>{name.replace('GIỮ LÔ ', '')}</h3>
              <p>{description}</p>
              <Link href={href} className="lp-go">{action}<ArrowRight size={22} aria-hidden="true" /></Link>
            </div>
            <dl>{capabilities.map(([title, copy]) => <div key={title}><dt>{title}</dt><dd>{copy}</dd></div>)}</dl>
          </div>
        </article>)}
      </section>

      <section className="lp-journey" aria-labelledby="quy-trinh">
        <header className="lp-wrap lp-head">
          <h2 id="quy-trinh" tabIndex={-1}>Từ lô trà đến hộ chiếu sản phẩm</h2>
          <p>Năm bước liên kết quyết định vận hành với bằng chứng truy xuất.</p>
        </header>
        <div className="lp-wrap lp-vine">
          <div className="lp-spine" aria-hidden="true"><i /><span /></div>
          <ol>{stages.map(([title, copy], index) => <li key={title}>
            <b aria-hidden="true">{String(index + 1).padStart(2, '0')}</b>
            <h3>{title}</h3><p>{copy}</p>
          </li>)}</ol>
        </div>
      </section>

      <section className="lp-values lp-wrap" aria-labelledby="gia-tri">
        <h2 id="gia-tri" tabIndex={-1}>Giá trị cho từng mắt xích</h2>
        <dl>{benefits.map(([audience, copy]) => <div key={audience}><dt>{audience}</dt><dd>{copy}</dd></div>)}</dl>
      </section>

      <section className="lp-faq lp-wrap" aria-labelledby="faq">
        <h2 id="faq">Câu hỏi thường gặp</h2>
        <div>{questions.map(([question, answer]) => <details key={question} name="faq">
          <summary>{question}</summary><p>{answer}</p>
        </details>)}</div>
      </section>

      <section className="lp-final" aria-labelledby="bat-dau">
        <TeaContours />
        <div className="lp-wrap">
          <h2 id="bat-dau">Bắt đầu từ thông tin của từng lô trà</h2>
          <p>Quản lý lô và đơn hàng trong Business, hoặc khám phá hành trình sản phẩm với Passport.</p>
          <div className="lp-actions">
            <Link href="/login" className="lp-pill">Đăng nhập Business<ArrowRight size={18} aria-hidden="true" /></Link>
            <Link href="/passport" className="lp-underline">Tra cứu hộ chiếu</Link>
          </div>
        </div>
      </section>
    </main>
    <footer className="lp-footer lp-wrap">
      <div><strong>GIỮ LÔ</strong><p>Đúng lô trà, đúng đơn hàng, có bằng chứng.</p></div>
      <nav aria-label="Liên kết cuối trang">
        <a href="#giai-phap">Giải pháp</a><a href="#quy-trinh">Quy trình</a>
        <Link href="/business">GIỮ LÔ Business</Link><Link href="/passport">GIỮ LÔ Passport</Link>
      </nav>
      <small>© {new Date().getFullYear()} GIỮ LÔ.</small>
      <span className="lp-wordmark" aria-hidden="true">GIỮ LÔ</span>
    </footer>
  </div>;
}
