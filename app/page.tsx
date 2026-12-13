import type { Metadata } from 'next';
import Link from 'next/link';
import { ClipboardCheck, Factory, Layers3, QrCode } from 'lucide-react';
import { PublicHeader } from '../components/public-navigation';
import '../components/assurance-public.css';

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

const overview = [
  { Icon: Layers3, name: 'Lô trà', description: 'Hồ sơ nguồn gốc' },
  { Icon: ClipboardCheck, name: 'Kiểm tra & đối chiếu', description: 'Chất lượng và tiêu chí đơn hàng' },
  { Icon: Factory, name: 'Sản xuất', description: 'Lô thực dùng và lô thành phẩm' },
  { Icon: QrCode, name: 'Hộ chiếu', description: 'Thông tin đã duyệt công bố' },
];

export default function Page() {
  return <div className="g2 g2-public g2-home assurance-landing">
    <a className="skip-link" href="#main">Đến nội dung chính</a>
    <PublicHeader landing />
    <main id="main" className="g2-public-main" tabIndex={-1}>
      <section className="g2-hero">
        <div>
          <p className="g2-kicker">Nền tảng quản lý lô trà & truy xuất nguồn gốc</p>
          <h1>Đúng lô trà, đúng đơn hàng, có bằng chứng.</h1>
          <p>GIỮ LÔ kết nối dữ liệu từ khi tiếp nhận lô trà đến khi tạo thành phẩm. Doanh nghiệp kiểm soát chất lượng, đối chiếu đơn hàng và ghi nhận nguyên liệu thực tế sử dụng. Người tiêu dùng tìm hiểu hành trình sản phẩm qua hộ chiếu trà số.</p>
          <div className="g2-actions">
            <Link href="/business" className="g2-button">Vào GIỮ LÔ Business</Link>
            <Link href="/passport" className="g2-secondary">Tra cứu hộ chiếu trà</Link>
          </div>
        </div>
        <figure className="assurance-overview">
          <figcaption>Từ lô nguyên liệu đến hộ chiếu thành phẩm</figcaption>
          <ol>{overview.map(({ Icon, name, description }) => <li key={name}>
            <span className="assurance-overview-icon"><Icon size={22} aria-hidden="true" /></span>
            <div><strong>{name}</strong><span>{description}</span></div>
          </li>)}</ol>
        </figure>
      </section>
      <section className="assurance-home-section" aria-labelledby="giai-phap">
        <h2 id="giai-phap" tabIndex={-1}>Một nền tảng, hai trải nghiệm</h2>
        <p>Cùng một dòng dữ liệu để vận hành và tìm hiểu sản phẩm.</p>
        <div className="assurance-solutions">{solutions.map(({ name, description, capabilities, href, action }) => <article key={name}>
          <h3>{name}</h3>
          <p>{description}</p>
          <dl>{capabilities.map(([title, copy]) => <div key={title}><dt>{title}</dt><dd>{copy}</dd></div>)}</dl>
          <Link href={href} className="g2-link">{action}</Link>
        </article>)}</div>
      </section>
      <section className="assurance-home-section" aria-labelledby="quy-trinh">
        <h2 id="quy-trinh" tabIndex={-1}>Từ lô trà đến hộ chiếu sản phẩm</h2>
        <p>Năm bước liên kết quyết định vận hành với bằng chứng truy xuất.</p>
        <ol className="assurance-stages">{stages.map(([title, copy]) => <li key={title}>
          <h3>{title}</h3><p>{copy}</p>
        </li>)}</ol>
      </section>
      <section className="assurance-home-section" aria-labelledby="gia-tri">
        <h2 id="gia-tri" tabIndex={-1}>Giá trị cho từng mắt xích</h2>
        <dl className="assurance-benefits">{benefits.map(([audience, copy]) => <div key={audience}>
          <dt>{audience}</dt><dd>{copy}</dd>
        </div>)}</dl>
      </section>
      <section className="assurance-home-section assurance-faq" aria-labelledby="faq">
        <h2 id="faq">Câu hỏi thường gặp</h2>
        <div>{questions.map(([question, answer]) => <details key={question}>
          <summary>{question}</summary><p>{answer}</p>
        </details>)}</div>
      </section>
      <section className="assurance-home-section assurance-final" aria-labelledby="bat-dau">
        <div><h2 id="bat-dau">Bắt đầu từ thông tin của từng lô trà</h2>
          <p>Quản lý lô và đơn hàng trong Business, hoặc khám phá hành trình sản phẩm với Passport.</p></div>
        <div className="g2-actions">
          <Link href="/login" className="g2-button">Đăng nhập Business</Link>
          <Link href="/passport" className="g2-link">Tra cứu hộ chiếu</Link>
        </div>
      </section>
    </main>
    <footer className="g2-public-footer assurance-footer">
      <div><strong>GIỮ LÔ</strong><p>Đúng lô trà, đúng đơn hàng, có bằng chứng.</p><small>© {new Date().getFullYear()} GIỮ LÔ.</small></div>
      <nav aria-label="Liên kết cuối trang">
        <a href="#giai-phap">Giải pháp</a><a href="#quy-trinh">Quy trình</a>
        <Link href="/business">GIỮ LÔ Business</Link><Link href="/passport">GIỮ LÔ Passport</Link>
      </nav>
    </footer>
  </div>;
}
