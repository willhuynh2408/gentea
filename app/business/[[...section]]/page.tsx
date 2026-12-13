import { BusinessShell } from '../../../components/business';

export const metadata = { title: 'GIỮ LÔ Business' };

export default async function BusinessPage({ params }: { params: Promise<{ section?: string[] }> }) {
  const { section } = await params;
  return <BusinessShell segments={section ?? []} />;
}
