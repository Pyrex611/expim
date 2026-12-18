import { z } from 'zod';
import { rublesInputToMinor } from './money';

const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format.');

const rubAmountSchema = z
  .union([z.string(), z.number()])
  .transform((val, ctx) => {
    const normalized = String(val).trim().replace(/\s+/g, '').replace(',', '.');
    if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Enter a valid non-negative amount with up to 2 decimals.',
      });
      return z.NEVER;
    }
    const minor = rublesInputToMinor(normalized);
    if (minor > 1_000_000_000) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Amount exceeds prototype safety limit (10,000,000 ₽).',
      });
      return z.NEVER;
    }
    return minor;
  });

export const analyticsQuerySchema = z
  .object({
    from: isoDateSchema.default('2026-12-01'),
    to: isoDateSchema.default('2026-12-31'),
    marketplace: z.enum(['ALL', 'OZON', 'WB']).default('ALL'),
  })
  .refine((data) => data.from <= data.to, {
    message: 'Start date (from) cannot be after end date (to).',
    path: ['from'],
  });

export const salePreviewQuerySchema = z.object({
  productId: z.coerce.number().int().positive('Select a valid product.'),
  soldAt: isoDateSchema,
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1.').max(100_000),
});

export const createReceiptSchema = z.object({
  receivedAt: isoDateSchema,
  productId: z.coerce.number().int().positive('Select a product.'),
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1.').max(100_000),
  unitCostRub: rubAmountSchema,
  supplierName: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .optional()
    .default('Primary Supplier'),
  notes: z.string().trim().max(300).optional(),
});

export const createSaleSchema = z.object({
  soldAt: isoDateSchema,
  marketplaceCode: z.enum(['OZON', 'WB']),
  productId: z.coerce.number().int().positive('Select a product.'),
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1.').max(100_000),
  unitPriceRub: rubAmountSchema,
  commissionRub: rubAmountSchema.optional().default(0),
  logisticsRub: rubAmountSchema.optional().default(0),
  adsRub: rubAmountSchema.optional().default(0),
});

export type AnalyticsQueryInput = z.infer<typeof analyticsQuerySchema>;
export type SalePreviewQueryInput = z.infer<typeof salePreviewQuerySchema>;
export type CreateReceiptInput = z.infer<typeof createReceiptSchema>;
export type CreateSaleInput = z.infer<typeof createSaleSchema>;