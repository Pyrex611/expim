import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { getDb } from '@/lib/db/client';
import { InsufficientStockError } from '@/lib/domain/types';
import { createSaleSchema } from '@/lib/domain/validators';
import { createSale, EntityNotFoundError } from '@/lib/services/ledger-service';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON.' } },
      { status: 400 },
    );
  }

  try {
    const parsed = createSaleSchema.parse(rawBody);
    const db = await getDb();
    const created = await createSale(db, parsed);
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    if (err instanceof ZodError) {
      return NextResponse.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: err.issues[0]?.message ?? 'Invalid sale payload.',
            issues: err.flatten(),
          },
        },
        { status: 400 },
      );
    }
    if (err instanceof EntityNotFoundError) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: err.message } },
        { status: 404 },
      );
    }
    if (err instanceof InsufficientStockError) {
      return NextResponse.json(
        {
          error: {
            code: err.code,
            message: err.message,
            details: {
              productId: err.productId,
              soldAt: err.soldAt,
              requested: err.requested,
              available: err.available,
            },
          },
        },
        { status: 422 },
      );
    }

    const message = err instanceof Error ? err.message : 'Failed to create sale.';
    return NextResponse.json(
      { error: { code: 'INTERNAL_ERROR', message } },
      { status: 500 },
    );
  }
}