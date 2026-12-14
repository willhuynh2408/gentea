import { notFound } from 'next/navigation';
import { BusinessShell } from '../../../components/business';

export const metadata = { title: 'GIỮ LÔ Business' };

const recordSections = new Set(['lots', 'qc', 'orders', 'allocations', 'production', 'genealogy', 'passports']);
const standaloneSections = new Set(['activity', 'settings', 'access']);

export default async function BusinessPage({ params }: { params: Promise<{ section?: string[] }> }) {
  const { section } = await params;
  const segments = section ?? [];
  const [area, record, action, ...extra] = segments;
  if (area && !standaloneSections.has(area) && !recordSections.has(area)) notFound();
  if (record && standaloneSections.has(area)) notFound();
  if (extra.length || (action && (area !== 'passports' || (record !== 'new' && action !== 'preview')))) notFound();
  if (area === 'passports' && record === 'new' && (!action || action === 'preview')) notFound();
  return <BusinessShell segments={segments} />;
}
