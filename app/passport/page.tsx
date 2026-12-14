import { redirect } from 'next/navigation';
import { TeaContours } from '../../components/tea-contours';
import { publicCode } from '../../lib/passport-public';

export const metadata = {
  title: 'Tra cứu hộ chiếu trà · GIỮ LÔ',
  description: 'Tra cứu hộ chiếu trà đã công bố bằng mã in trên bao bì.',
};

export default async function PassportLookup({ searchParams }: { searchParams: Promise<{ code?: string | string[] }> }) {
  const { code } = await searchParams;
  const value = typeof code === 'string' ? publicCode(code) : '';
  if (value) redirect('/passport/' + value);
  const error = code === undefined ? '' : typeof code === 'string' && !code.trim() ? 'Vui lòng nhập mã hộ chiếu.' : 'Mã hộ chiếu không hợp lệ. Kiểm tra mã trên bao bì rồi thử lại.';
  return <main id="main" className="g2-public-main g2-lookup" tabIndex={-1}>
    <TeaContours />
    <svg className="pp-seal" viewBox="0 0 200 200" aria-hidden="true">
      <path id="pp-seal-path" d="M100 24a76 76 0 1 1 0 152a76 76 0 1 1 0-152" fill="none" />
      <text><textPath href="#pp-seal-path" textLength="470">HỘ CHIẾU TRÀ SỐ · GIỮ LÔ · HỘ CHIẾU TRÀ SỐ · GIỮ LÔ ·</textPath></text>
      <path className="pp-seal-leaf" d="M70 130C62 90 90 66 134 68C136 112 110 138 70 130ZM70 130C88 108 104 96 120 84" />
    </svg>
    <p className="g2-kicker">Hộ chiếu trà số</p>
    <h1>Khám phá hành trình của trà trong từng sản phẩm.</h1>
    <p>Nhập mã hộ chiếu hoặc quét mã QR trên bao bì để tìm hiểu nguồn gốc, hành trình sản phẩm và những câu chuyện đã được công bố.</p>
    <form method="get" className="g2-lookup-form">
      <label htmlFor="passport-code">Mã hộ chiếu</label>
      {error && <p id="passport-error" className="g2-error" role="alert">{error}</p>}
      <div><input id="passport-code" name="code" required maxLength={40} autoCapitalize="none" spellCheck={false}
        placeholder="Nhập mã trên bao bì" defaultValue={typeof code === 'string' ? code.slice(0, 40) : ''}
        aria-invalid={!!error || undefined} aria-describedby={error ? 'passport-error passport-help' : 'passport-help'} />
        <button className="g2-button" type="submit">Tra cứu</button></div>
      <p id="passport-help" className="assurance-lookup-help">Bạn có thể dùng camera điện thoại để quét mã QR in trên sản phẩm.</p>
    </form>
  </main>;
}
