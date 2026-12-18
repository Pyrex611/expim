import crypto from 'node:crypto';
import type { IMarketplaceConnector, NormalizedMarketplaceEvent } from '@/lib/connectors/interface';
import { MockOzonConnector } from '@/lib/connectors/mock-ozon';
import { MockWBConnector } from '@/lib/connectors/mock-wb';
import type { DbAdapter } from '@/lib/db/adapter';
import { recomputeProductFifoInTx } from '@/lib/db/fifo-persistence';
import { domainEventBus } from '@/lib/domain/domain-events';
import { InsufficientStockError, type MockSyncResultDTO } from '@/lib/domain/types';

function hashPayload(payload: unknown): string {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(payload))
    .digest('hex');
}

export async function syncMarketplaceConnectors(
  db: DbAdapter,
  connectors: readonly IMarketplaceConnector[] = [
    new MockOzonConnector(),
    new MockWBConnector(),
  ],
): Promise<MockSyncResultDTO> {
  const batches: Array<{
    connector: IMarketplaceConnector;
    events: NormalizedMarketplaceEvent[];
  }> = [];

  for (const connector of connectors) {
    const { events } = await connector.fetchUpdates();
    batches.push({ connector, events });
  }

  let processed = 0;
  let inserted = 0;
  let updated = 0;
  let skippedIdempotent = 0;
  const quarantined: MockSyncResultDTO['quarantined'] = [];

  await db.transaction(async (tx) => {
    let eventIdx = 0;

    for (const { connector, events } of batches) {
      const mktRow = await tx.queryOne<{ id: number }>(
        'SELECT id FROM marketplaces WHERE code = $1',
        [connector.marketplaceCode],
      );
      if (!mktRow) {
        throw new Error(`Marketplace ${connector.marketplaceCode} missing from catalog.`);
      }
      const marketplaceId = Number(mktRow.id);

      for (const evt of events) {
        processed++;
        eventIdx++;
        const payloadJson = JSON.stringify(evt.rawPayload);
        const payloadSha256 = hashPayload(evt.rawPayload);
        const nowIso = new Date().toISOString();

        const existingRaw = await tx.queryOne<{
          payload_sha256: string;
          status: 'APPLIED' | 'UPDATED' | 'QUARANTINED';
        }>(
          `SELECT payload_sha256, status
           FROM raw_marketplace_events
           WHERE marketplace_id = $1 AND external_event_id = $2 AND event_type = $3`,
          [marketplaceId, evt.externalEventId, evt.eventType],
        );

        if (
          existingRaw &&
          existingRaw.payload_sha256 === payloadSha256 &&
          existingRaw.status !== 'QUARANTINED'
        ) {
          skippedIdempotent++;
          continue;
        }

        const mapping = await tx.queryOne<{ product_id: number }>(
          `SELECT product_id
           FROM marketplace_listings
           WHERE marketplace_id = $1 AND external_sku = $2`,
          [marketplaceId, evt.externalSku],
        );

        if (!mapping) {
          await tx.execute(
            `INSERT INTO raw_marketplace_events (
               marketplace_id, external_event_id, event_type,
               payload_json, payload_sha256, status, ingested_at
             ) VALUES ($1, $2, $3, $4, $5, 'QUARANTINED', $6)
             ON CONFLICT (marketplace_id, external_event_id, event_type)
             DO UPDATE SET payload_json = EXCLUDED.payload_json,
                           payload_sha256 = EXCLUDED.payload_sha256,
                           status = 'QUARANTINED',
                           ingested_at = EXCLUDED.ingested_at`,
            [
              marketplaceId,
              evt.externalEventId,
              evt.eventType,
              payloadJson,
              payloadSha256,
              nowIso,
            ],
          );
          quarantined.push({
            marketplaceCode: connector.marketplaceCode,
            externalEventId: evt.externalEventId,
            reason: `Unmapped external SKU "${evt.externalSku}"`,
          });
          continue;
        }

        const productId = Number(mapping.product_id);

        // Handle retroactive payload updates for an already applied sale
        if (existingRaw && existingRaw.status !== 'QUARANTINED') {
          const existingSale = await tx.queryOne<{ id: number }>(
            `SELECT id FROM sales
             WHERE marketplace_id = $1 AND external_sale_id = $2`,
            [marketplaceId, evt.externalEventId],
          );

          if (existingSale) {
            const saleId = Number(existingSale.id);
            const currentFees = await tx.queryOne<{ total_minor: number }>(
              `SELECT COALESCE(SUM(amount_minor), 0) AS total_minor
               FROM financial_transactions
               WHERE sale_id = $1`,
              [saleId],
            );

            const expectedFeeTotal =
              evt.fees.commissionMinor + evt.fees.logisticsMinor + evt.fees.adsMinor;
            const currentFeeTotal = Number(currentFees?.total_minor ?? 0);
            const deltaMinor = expectedFeeTotal - currentFeeTotal;

            if (deltaMinor !== 0) {
              await tx.execute(
                `INSERT INTO financial_transactions (
                   marketplace_id, product_id, sale_id, occurred_at,
                   category, amount_minor, external_event_id, note
                 ) VALUES ($1, $2, $3, $4, 'ADJUSTMENT', $5, $6, $7)`,
                [
                  marketplaceId,
                  productId,
                  saleId,
                  evt.occurredAt,
                  deltaMinor,
                  `${evt.externalEventId}-ADJ-${payloadSha256.slice(0, 8)}`,
                  'Retroactive marketplace fee delta adjustment',
                ],
              );
            }

            await tx.execute(
              `UPDATE raw_marketplace_events
               SET payload_json = $1, payload_sha256 = $2, status = 'UPDATED', ingested_at = $3
               WHERE marketplace_id = $4 AND external_event_id = $5 AND event_type = $6`,
              [
                payloadJson,
                payloadSha256,
                nowIso,
                marketplaceId,
                evt.externalEventId,
                evt.eventType,
              ],
            );
            updated++;
            continue;
          }
        }

        // Fault-isolated per-event execution inside SAVEPOINT
        try {
          await tx.savepoint(`evt_${eventIdx}`, async () => {
            const saleRow = await tx.queryOne<{ id: number }>(
              `INSERT INTO sales (
                 marketplace_id, product_id, sold_at, quantity, unit_price_minor, external_sale_id
               ) VALUES ($1, $2, $3, $4, $5, $6)
               RETURNING id`,
              [
                marketplaceId,
                productId,
                evt.occurredAt,
                evt.quantity,
                evt.unitPriceMinor,
                evt.externalEventId,
              ],
            );
            if (!saleRow) throw new Error('Failed to insert marketplace sale.');
            const saleId = Number(saleRow.id);

            const feeEntries: Array<['COMMISSION' | 'LOGISTICS' | 'ADS', number]> = [
              ['COMMISSION', evt.fees.commissionMinor],
              ['LOGISTICS', evt.fees.logisticsMinor],
              ['ADS', evt.fees.adsMinor],
            ];
            for (const [category, amountMinor] of feeEntries) {
              if (amountMinor > 0) {
                await tx.execute(
                  `INSERT INTO financial_transactions (
                     marketplace_id, product_id, sale_id, occurred_at,
                     category, amount_minor, external_event_id, note
                   ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
                  [
                    marketplaceId,
                    productId,
                    saleId,
                    evt.occurredAt,
                    category,
                    amountMinor,
                    `${evt.externalEventId}-${category}`,
                    `Synced from ${connector.marketplaceCode} API (${evt.externalSku})`,
                  ],
                );
              }
            }

            await recomputeProductFifoInTx(tx, productId);
          });

          await tx.execute(
            `INSERT INTO raw_marketplace_events (
               marketplace_id, external_event_id, event_type,
               payload_json, payload_sha256, status, ingested_at
             ) VALUES ($1, $2, $3, $4, $5, 'APPLIED', $6)
             ON CONFLICT (marketplace_id, external_event_id, event_type)
             DO UPDATE SET payload_json = EXCLUDED.payload_json,
                           payload_sha256 = EXCLUDED.payload_sha256,
                           status = 'APPLIED',
                           ingested_at = EXCLUDED.ingested_at`,
            [
              marketplaceId,
              evt.externalEventId,
              evt.eventType,
              payloadJson,
              payloadSha256,
              nowIso,
            ],
          );
          inserted++;
        } catch (err) {
          if (err instanceof InsufficientStockError) {
            await tx.execute(
              `INSERT INTO raw_marketplace_events (
                 marketplace_id, external_event_id, event_type,
                 payload_json, payload_sha256, status, ingested_at
               ) VALUES ($1, $2, $3, $4, $5, 'QUARANTINED', $6)
               ON CONFLICT (marketplace_id, external_event_id, event_type)
               DO UPDATE SET payload_json = EXCLUDED.payload_json,
                             payload_sha256 = EXCLUDED.payload_sha256,
                             status = 'QUARANTINED',
                             ingested_at = EXCLUDED.ingested_at`,
              [
                marketplaceId,
                evt.externalEventId,
                evt.eventType,
                payloadJson,
                payloadSha256,
                nowIso,
              ],
            );
            quarantined.push({
              marketplaceCode: connector.marketplaceCode,
              externalEventId: evt.externalEventId,
              reason: err.message,
            });
          } else {
            throw err;
          }
        }
      }
    }
  });

  domainEventBus.emit({
    type: 'SyncCompleted',
    inserted,
    skippedIdempotent,
    quarantinedCount: quarantined.length,
  });

  return {
    processed,
    inserted,
    updated,
    skippedIdempotent,
    quarantined,
  };
}