import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { PassportArticle, PassportUnavailable } from '../../../components/passport-article';
import { getRuntimeBindings } from '../../../lib/runtime';
import { publishedPassport } from '../../../lib/assurance-passport';
import { passportOrigin, publicCode } from '../../../lib/passport-public';

export const dynamic = 'force-dynamic';

type PassportPageProps = { params: Promise<{ publicId: string }> };

const readPassport = cache(async (code: string) => {
  if (!code) return { passport: null, failed: false };
  try {
    const { DB, GIU_ENVIRONMENT } = getRuntimeBindings();
    if (!DB) return { passport: null, failed: true };
    return { passport: await publishedPassport(DB, code, GIU_ENVIRONMENT === 'test'), failed: false };
  } catch {
    return { passport: null, failed: true };
  }
});

export async function generateMetadata({ params }: PassportPageProps): Promise<Metadata> {
  const { publicId } = await params;
  const { passport } = await readPassport(publicCode(publicId));
  return {
    title: passport ? passport.title + ' · Hộ chiếu trà GIỮ LÔ' : 'Hộ chiếu trà · GIỮ LÔ',
    description: 'Thông tin truy xuất sản phẩm được duyệt công bố qua GIỮ LÔ Passport.',
    robots: { index: false, follow: false, noarchive: true },
  };
}

export default async function PassportPage({ params }: PassportPageProps) {
  const { publicId } = await params;
  const code = publicCode(publicId);
  const { passport, failed } = await readPassport(code);
  const path = '/passport/' + code;
  if (failed) return <PassportUnavailable retryPath={path} />;
  if (!passport) notFound();
  const origin = passportOrigin(process.env.GIU_PUBLIC_ORIGIN ?? '');
  return <main id="main" className="g2-public-main" tabIndex={-1}>
    <PassportArticle passport={passport} publicId={code} publicUrl={origin + path} />
  </main>;
}
