import { redirect } from 'next/navigation';
import { publicCode } from '../../lib/passport-public';

export const metadata = { title: 'Tra cứu Tea Passport · GIỮ LÔ' };

export default async function PassportLookup({ searchParams }: { searchParams: Promise<{ code?: string | string[] }> }) {
  const { code } = await searchParams;
  const value = typeof code === 'string' ? publicCode(code) : '';
  if (value) redirect('/passport/' + value);
  return <main id="main" className="g2-public-main g2-lookup">
    <p className="g2-kicker">Digital Tea Passport</p>
    <h1>Tra cứu hồ sơ trà</h1>
    <p>Mở camera điện thoại để quét mã QR trên bao bì, hoặc nhập mã Passport bên dưới.</p>
    <form method="get" className="g2-lookup-form">
      <label htmlFor="passport-code">Mã Passport</label>
      {code !== undefined && <p id="passport-error" className="g2-error" role="alert">Hồ sơ hiện không khả dụng. Kiểm tra mã rồi thử lại.</p>}
      <div><input id="passport-code" name="code" required maxLength={40} autoCapitalize="none" spellCheck={false} defaultValue={typeof code === 'string' ? code.slice(0, 40) : ''} aria-invalid={code !== undefined || undefined} aria-describedby={code !== undefined ? 'passport-error' : undefined} />
        <button className="g2-button" type="submit">Tra cứu</button></div>
    </form>
  </main>;
}
