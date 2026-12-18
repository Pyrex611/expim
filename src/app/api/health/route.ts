import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const db = await getDb();
    await db.queryOne('SELECT 1 AS ok');
    return NextResponse.json({
      ok: true,
      dialect: db.dialect,
      storageMode: db.storageLabel,
      isPersistent: db.isPersistent,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Database health check failed.';
    return NextResponse.json(
      { ok: false, error: { code: 'HEALTH_CHECK_FAILED', message } },
      { status: 500 },
    );
  }
}