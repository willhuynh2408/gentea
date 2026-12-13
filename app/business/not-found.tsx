import Link from 'next/link';

export default function BusinessNotFound() {
  return <div className="g2"><main className="g2-standalone">
    <h1>Không tìm thấy trang Business</h1>
    <p>Kiểm tra địa chỉ hoặc mở lại không gian làm việc.</p>
    <Link className="g2-button" href="/business">Mở GIỮ LÔ Business</Link>
  </main></div>;
}
