import { notFound } from 'next/navigation';
import { PassportArticle } from '../../../components/passport-article';
import { getRuntimeBindings } from '../../../lib/runtime';
import { publishedPassport } from '../../../lib/assurance-passport';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Digital Tea Passport · GIỮ LÔ' };

export default async function PassportPage({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  let passport = null;
  try {
    const { DB, GIU_ENVIRONMENT } = getRuntimeBindings();
    if (DB) passport = await publishedPassport(DB, publicId, GIU_ENVIRONMENT === 'test');
  } catch { /* Public lookup uses one error state for unavailable records. */ }
  if (!passport) notFound();
  return <main id="main" className="g2-public-main"><PassportArticle passport={passport} /></main>;
}
