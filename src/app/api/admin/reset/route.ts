import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { resetAndSeedDatabase } from '@/lib/db/seed';

export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    const db = await getDb();
    await resetAndSeedDatabase(db);
    return NextResponse.json({ ok: true, message: 'Demo baseline restored.' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to reset demo data.';
    return NextResponse.json(
      { error: { code: 'RESET_FAILED', message } },
      { status: 500 },
    );
  }
}