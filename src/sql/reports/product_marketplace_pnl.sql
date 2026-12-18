-- Authoritative Product x Marketplace P&L Report
-- Uses 4 isolated CTEs to prevent Cartesian fan-out across fifo_allocations & financial_transactions.
-- Parameters: $1 = dateFrom (YYYY-MM-DD), $2 = dateTo (YYYY-MM-DD), $3 = marketplaceCode ('OZON' | 'WB' | NULL)

WITH active_pairs AS (
    SELECT DISTINCT s.marketplace_id, s.product_id
    FROM sales s
    INNER JOIN marketplaces m ON m.id = s.marketplace_id
    WHERE s.sold_at BETWEEN $1 AND $2
      AND (CAST($3 AS TEXT) IS NULL OR m.code = CAST($3 AS TEXT))
    UNION
    SELECT DISTINCT ft.marketplace_id, ft.product_id
    FROM financial_transactions ft
    INNER JOIN marketplaces m ON m.id = ft.marketplace_id
    WHERE ft.occurred_at BETWEEN $1 AND $2
      AND (CAST($3 AS TEXT) IS NULL OR m.code = CAST($3 AS TEXT))
    UNION
    SELECT DISTINCT r.marketplace_id, r.product_id
    FROM returns r
    INNER JOIN marketplaces m ON m.id = r.marketplace_id
    WHERE r.returned_at BETWEEN $1 AND $2
      AND (CAST($3 AS TEXT) IS NULL OR m.code = CAST($3 AS TEXT))
),
sales_agg AS (
    SELECT
        s.marketplace_id,
        s.product_id,
        SUM(s.quantity) AS units_sold,
        SUM(s.quantity * s.unit_price_minor) AS revenue_minor
    FROM sales s
    WHERE s.sold_at BETWEEN $1 AND $2
    GROUP BY s.marketplace_id, s.product_id
),
cogs_agg AS (
    SELECT
        s.marketplace_id,
        s.product_id,
        SUM(fa.quantity_taken * fa.unit_cost_minor) AS cogs_minor
    FROM fifo_allocations fa
    INNER JOIN sales s ON s.id = fa.sale_id
    WHERE s.sold_at BETWEEN $1 AND $2
    GROUP BY s.marketplace_id, s.product_id
),
returns_agg AS (
    SELECT
        r.marketplace_id,
        r.product_id,
        SUM(r.quantity) AS units_returned,
        SUM(r.refund_minor) AS refunds_minor
    FROM returns r
    WHERE r.returned_at BETWEEN $1 AND $2
    GROUP BY r.marketplace_id, r.product_id
),
expenses_agg AS (
    SELECT
        ft.marketplace_id,
        ft.product_id,
        SUM(CASE WHEN ft.category = 'COMMISSION' THEN ft.amount_minor ELSE 0 END) AS commission_minor,
        SUM(CASE WHEN ft.category = 'LOGISTICS'  THEN ft.amount_minor ELSE 0 END) AS logistics_minor,
        SUM(CASE WHEN ft.category = 'ADS'        THEN ft.amount_minor ELSE 0 END) AS ads_minor,
        SUM(CASE WHEN ft.category IN ('RETURN_FEE', 'ADJUSTMENT') THEN ft.amount_minor ELSE 0 END) AS other_fees_minor,
        SUM(ft.amount_minor) AS total_expenses_minor
    FROM financial_transactions ft
    WHERE ft.occurred_at BETWEEN $1 AND $2
    GROUP BY ft.marketplace_id, ft.product_id
)
SELECT
    m.code AS marketplace_code,
    m.name AS marketplace_name,
    p.id AS product_id,
    p.internal_sku,
    p.name AS product_name,
    COALESCE(sa.units_sold, 0) AS units_sold,
    COALESCE(ra.units_returned, 0) AS units_returned,
    COALESCE(sa.revenue_minor, 0) - COALESCE(ra.refunds_minor, 0) AS net_revenue_minor,
    COALESCE(ca.cogs_minor, 0) AS cogs_minor,
    COALESCE(ea.commission_minor, 0) AS commission_minor,
    COALESCE(ea.logistics_minor, 0) AS logistics_minor,
    COALESCE(ea.ads_minor, 0) AS ads_minor,
    COALESCE(ea.other_fees_minor, 0) AS other_fees_minor,
    COALESCE(ea.total_expenses_minor, 0) AS total_expenses_minor,
    (COALESCE(sa.revenue_minor, 0) - COALESCE(ra.refunds_minor, 0))
        - COALESCE(ca.cogs_minor, 0)
        - COALESCE(ea.total_expenses_minor, 0) AS net_profit_minor,
    CASE
        WHEN (COALESCE(sa.revenue_minor, 0) - COALESCE(ra.refunds_minor, 0)) > 0
        THEN ROUND(
            CAST(
                (
                    (COALESCE(sa.revenue_minor, 0) - COALESCE(ra.refunds_minor, 0))
                    - COALESCE(ca.cogs_minor, 0)
                    - COALESCE(ea.total_expenses_minor, 0)
                ) * 100.0
                / (COALESCE(sa.revenue_minor, 0) - COALESCE(ra.refunds_minor, 0))
                AS NUMERIC
            ),
            1
        )
        ELSE NULL
    END AS margin_pct
FROM active_pairs ap
INNER JOIN marketplaces m ON m.id = ap.marketplace_id
INNER JOIN products p ON p.id = ap.product_id
LEFT JOIN sales_agg sa ON sa.marketplace_id = ap.marketplace_id AND sa.product_id = ap.product_id
LEFT JOIN cogs_agg ca ON ca.marketplace_id = ap.marketplace_id AND ca.product_id = ap.product_id
LEFT JOIN returns_agg ra ON ra.marketplace_id = ap.marketplace_id AND ra.product_id = ap.product_id
LEFT JOIN expenses_agg ea ON ea.marketplace_id = ap.marketplace_id AND ea.product_id = ap.product_id
ORDER BY net_profit_minor DESC, p.name ASC, m.code ASC;