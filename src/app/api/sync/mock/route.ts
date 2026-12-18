import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { syncMarketplaceConnectors } from '@/lib/services/marketplace-sync-service';

export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    const db = await getDb();
    const summary = await syncMarketplaceConnectors(db);
    return NextResponse.json(summary);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Marketplace mock sync failed.';
    return NextResponse.json(
      { error: { code: 'SYNC_FAILED', message } },
      { status: 500 },
    );
  }
}