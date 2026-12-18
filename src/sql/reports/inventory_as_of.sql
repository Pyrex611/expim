-- Point-in-Time FIFO Inventory Lot Valuation As Of :dateTo ($1)
-- Evaluates shared physical warehouse stock regardless of marketplace channel filter.

SELECT
    l.id AS lot_id,
    l.receipt_id,
    r.document_number,
    COALESCE(r.supplier_name, 'Return Restock') AS supplier_name,
    l.product_id,
    p.internal_sku,
    p.name AS product_name,
    l.received_at,
    l.quantity_received,
    COALESCE(alloc.allocated_as_of, 0) AS quantity_allocated_as_of,
    (l.quantity_received - COALESCE(alloc.allocated_as_of, 0)) AS quantity_remaining_as_of,
    l.unit_cost_minor,
    (l.quantity_received - COALESCE(alloc.allocated_as_of, 0)) * l.unit_cost_minor AS remaining_value_minor
FROM inventory_lots l
INNER JOIN products p ON p.id = l.product_id
LEFT JOIN receipts r ON r.id = l.receipt_id
LEFT JOIN (
    SELECT
        fa.lot_id,
        SUM(fa.quantity_taken) AS allocated_as_of
    FROM fifo_allocations fa
    INNER JOIN sales s ON s.id = fa.sale_id
    WHERE s.sold_at <= $1
    GROUP BY fa.lot_id
) alloc ON alloc.lot_id = l.id
WHERE l.received_at <= $1
ORDER BY l.received_at ASC, l.id ASC;