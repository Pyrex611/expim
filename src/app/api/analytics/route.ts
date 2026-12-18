import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { getDb } from '@/lib/db/client';
import { analyticsQuerySchema } from '@/lib/domain/validators';
import { getDashboardAnalytics } from '@/lib/services/analytics-service';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const parsed = analyticsQuerySchema.parse({
      from: searchParams.get('from') ?? undefined,
      to: searchParams.get('to') ?? undefined,
      marketplace: searchParams.get('marketplace') ?? undefined,
    });

    const db = await getDb();
    const payload = await getDashboardAnalytics(db, parsed);
    return NextResponse.json(payload);
  } catch (err) {
    if (err instanceof ZodError) {
      return NextResponse.json(
        {
          error: {
            code: 'INVALID_QUERY',
            message: err.issues[0]?.message ?? 'Invalid analytics filter query.',
            issues: err.flatten(),
          },
        },
        { status: 400 },
      );
    }

    const message =
      err instanceof Error ? err.message : 'Failed to compute analytics report.';
    return NextResponse.json(
      { error: { code: 'INTERNAL_ERROR', message } },
      { status: 500 },
    );
  }
}