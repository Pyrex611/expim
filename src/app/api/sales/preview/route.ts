import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { getDb } from '@/lib/db/client';
import { salePreviewQuerySchema } from '@/lib/domain/validators';
import { simulateSalePreview } from '@/lib/services/ledger-service';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const parsed = salePreviewQuerySchema.parse({
      productId: searchParams.get('productId'),
      soldAt: searchParams.get('soldAt'),
      quantity: searchParams.get('quantity'),
    });

    const db = await getDb();
    const preview = await simulateSalePreview(db, parsed);
    return NextResponse.json(preview);
  } catch (err) {
    if (err instanceof ZodError) {
      return NextResponse.json(
        {
          error: {
            code: 'INVALID_QUERY',
            message: err.issues[0]?.message ?? 'Invalid preview parameters.',
            issues: err.flatten(),
          },
        },
        { status: 400 },
      );
    }

    const message = err instanceof Error ? err.message : 'Preview simulation failed.';
    return NextResponse.json(
      { error: { code: 'INTERNAL_ERROR', message } },
      { status: 500 },
    );
  }
}