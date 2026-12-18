import { ExecutiveCockpit } from '@/components/cockpit/ExecutiveCockpit';
import { getDb } from '@/lib/db/client';
import { getDashboardAnalytics } from '@/lib/services/analytics-service';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const db = await getDb();
  const initialData = await getDashboardAnalytics(db, {
    from: '2026-12-01',
    to: '2026-12-31',
    marketplace: 'ALL',
  });

  return <ExecutiveCockpit initialData={initialData} />;
}