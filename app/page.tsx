import Link from 'next/link';
import { PublicHeader } from '../components/passport-article';

const stages = [
  ['Tiếp nhận nguyên liệu', 'Ghi nhận mã lô, vùng nguyên liệu, khối lượng và hồ sơ cần bổ sung.'],
  ['Kiểm định và đối chiếu', 'QC quyết định HOLD hoặc RELEASE. Yêu cầu từng đơn hàng được đối chiếu riêng.'],
  ['Cấp phát có kiểm soát', 'Xem lượng khả dụng, phê duyệt đặt giữ và kiểm tra lại trước khi xuất.'],
  ['Xác nhận sử dụng thực tế', 'Ghi nhận các lô đã dùng và khối lượng thực tế tạo nên lô thành phẩm.'],
  ['Công bố Tea Passport', 'Thương hiệu duyệt thông tin truy xuất để người mua tra cứu từ mã QR.'],
];

export default function Page() {
  return <div className="g2 g2-public g2-home">
    <a className="skip-link" href="#main">Đến nội dung chính</a><PublicHeader landing />
    <main id="main" className="g2-public-main">
      <section className="g2-hero" id="giai-phap">
        <div>
          <p className="g2-kicker">Tea Lot-to-Order Assurance</p>
          <h1>Đúng lô trà, đúng đơn hàng, đúng hồ sơ.</h1>
          <p>Theo dõi chất lượng, cấp phát và sử dụng từng lô trà. Công bố thông tin nguồn gốc đã được duyệt từ hồ sơ thành phẩm.</p>
          <div className="g2-actions"><Link href="/business" className="g2-button">Vào GIỮ LÔ Business</Link><Link href="/passport" className="g2-link">Tra cứu Tea Passport</Link></div>
        </div>
        <dl className="g2-hero-index"><div><dt>Nguyên liệu</dt><dd>Hồ sơ nguồn gốc và quyết định QC</dd></div><div><dt>Đơn hàng</dt><dd>Đối chiếu tiêu chí và cấp phát</dd></div><div><dt>Thành phẩm</dt><dd>Sử dụng thực tế và hồ sơ truy xuất</dd></div></dl>
      </section>
      <section id="quy-trinh" className="g2-home-section">
        <div><h2>Hồ sơ theo từng bước</h2><p>Nông hộ và hợp tác xã cung cấp thông tin nguồn gốc. Nhà máy ghi nhận chất lượng và sử dụng. Thương hiệu duyệt hồ sơ công khai.</p></div>
        <ol className="g2-workflow">{stages.map(([label, description]) => <li key={label}><div><h3>{label}</h3><p>{description}</p></div></li>)}</ol>
      </section>
      <section className="g2-home-section"><div><h2>GIỮ LÔ Business</h2></div><div><p>Không gian làm việc cho QC, kho và nhà máy. Theo dõi hồ sơ còn thiếu, đơn hàng chờ đối chiếu và cấp phát cần xử lý.</p><Link className="g2-link" href="/business">Mở không gian làm việc</Link></div></section>
      <section className="g2-home-section"><div><h2>Digital Tea Passport</h2></div><div><p>Quét mã QR trên bao bì để xem vùng nguyên liệu, hành trình của trà và câu chuyện đã được duyệt.</p><Link className="g2-link" href="/passport">Tra cứu hồ sơ trà</Link></div></section>
    </main>
    <footer className="g2-public-footer"><span>GIỮ LÔ</span><Link href="/about">Giới thiệu</Link></footer>
  </div>;
}
