CREATE TABLE IF NOT EXISTS products (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    internal_sku TEXT UNIQUE NOT NULL,
    name         TEXT NOT NULL,
    created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS marketplaces (
    id   INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS marketplace_listings (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id     INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    marketplace_id INTEGER NOT NULL REFERENCES marketplaces(id) ON DELETE RESTRICT,
    external_sku   TEXT NOT NULL,
    external_name  TEXT,
    UNIQUE(marketplace_id, external_sku)
);

CREATE TABLE IF NOT EXISTS receipts (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    document_number TEXT UNIQUE,
    supplier_name   TEXT NOT NULL DEFAULT 'Primary Supplier',
    received_at     TEXT NOT NULL,
    notes           TEXT,
    created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS inventory_lots (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    receipt_id         INTEGER REFERENCES receipts(id) ON DELETE RESTRICT,
    product_id         INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    source_type        TEXT NOT NULL DEFAULT 'PURCHASE' CHECK (source_type IN ('PURCHASE', 'RETURN')),
    source_return_id   INTEGER,
    received_at        TEXT NOT NULL,
    quantity_received  INTEGER NOT NULL CHECK (quantity_received > 0),
    quantity_remaining INTEGER NOT NULL CHECK (quantity_remaining >= 0 AND quantity_remaining <= quantity_received),
    unit_cost_minor    INTEGER NOT NULL CHECK (unit_cost_minor >= 0),
    created_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sales (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    marketplace_id   INTEGER NOT NULL REFERENCES marketplaces(id) ON DELETE RESTRICT,
    product_id       INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    sold_at          TEXT NOT NULL,
    quantity         INTEGER NOT NULL CHECK (quantity > 0),
    unit_price_minor INTEGER NOT NULL CHECK (unit_price_minor >= 0),
    external_sale_id TEXT,
    created_at       TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(marketplace_id, external_sale_id)
);

CREATE TABLE IF NOT EXISTS fifo_allocations (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id         INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    lot_id          INTEGER NOT NULL REFERENCES inventory_lots(id) ON DELETE RESTRICT,
    quantity_taken  INTEGER NOT NULL CHECK (quantity_taken > 0),
    unit_cost_minor INTEGER NOT NULL CHECK (unit_cost_minor >= 0)
);

CREATE TABLE IF NOT EXISTS returns (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id            INTEGER REFERENCES sales(id) ON DELETE SET NULL,
    marketplace_id     INTEGER NOT NULL REFERENCES marketplaces(id) ON DELETE RESTRICT,
    product_id         INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    returned_at        TEXT NOT NULL,
    quantity           INTEGER NOT NULL CHECK (quantity > 0),
    refund_minor       INTEGER NOT NULL CHECK (refund_minor >= 0),
    disposition        TEXT NOT NULL CHECK (disposition IN ('RESTOCK', 'DEFECTIVE')),
    external_return_id TEXT,
    created_at         TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(marketplace_id, external_return_id)
);

CREATE TABLE IF NOT EXISTS financial_transactions (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    marketplace_id    INTEGER NOT NULL REFERENCES marketplaces(id) ON DELETE RESTRICT,
    product_id        INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    sale_id           INTEGER REFERENCES sales(id) ON DELETE SET NULL,
    occurred_at       TEXT NOT NULL,
    category          TEXT NOT NULL CHECK (category IN ('COMMISSION', 'LOGISTICS', 'ADS', 'RETURN_FEE', 'ADJUSTMENT')),
    amount_minor      INTEGER NOT NULL,
    external_event_id TEXT,
    note              TEXT,
    created_at        TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(marketplace_id, external_event_id, category)
);

CREATE TABLE IF NOT EXISTS raw_marketplace_events (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    marketplace_id    INTEGER NOT NULL REFERENCES marketplaces(id) ON DELETE RESTRICT,
    external_event_id TEXT NOT NULL,
    event_type        TEXT NOT NULL,
    payload_json      TEXT NOT NULL,
    payload_sha256    TEXT NOT NULL,
    status            TEXT NOT NULL CHECK (status IN ('APPLIED', 'UPDATED', 'QUARANTINED')),
    ingested_at       TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(marketplace_id, external_event_id, event_type)
);

CREATE INDEX IF NOT EXISTS idx_lots_product_date ON inventory_lots(product_id, received_at, id);
CREATE INDEX IF NOT EXISTS idx_sales_product_date ON sales(product_id, sold_at, id);
CREATE INDEX IF NOT EXISTS idx_sales_period_mkt ON sales(sold_at, marketplace_id, product_id);
CREATE INDEX IF NOT EXISTS idx_alloc_sale ON fifo_allocations(sale_id);
CREATE INDEX IF NOT EXISTS idx_alloc_lot ON fifo_allocations(lot_id);
CREATE INDEX IF NOT EXISTS idx_fin_period_mkt_prod ON financial_transactions(occurred_at, marketplace_id, product_id);