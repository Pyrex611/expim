import type { DbAdapter } from './adapter';
import { PostgresAdapter } from './postgres-adapter';
import { seedDatabaseIfEmptyInTx } from './seed';
import { loadSqlFile } from './sql-loader';
import { SqliteAdapter } from './sqlite-adapter';

const globalForDb = globalThis as typeof globalThis & {
  __expimDbAdapterPromise?: Promise<DbAdapter>;
};

async function initializeAdapter(adapter: DbAdapter): Promise<DbAdapter> {
  const schemaPath =
    adapter.dialect === 'postgres'
      ? 'src/lib/db/schema.postgres.sql'
      : 'src/lib/db/schema.sqlite.sql';

  const schemaSql = loadSqlFile(schemaPath);

  await adapter.transaction(async (tx) => {
    if (tx.dialect === 'postgres') {
      // Prevent cold-start concurrent lambdas from racing DDL + initial seed
      await tx.queryOne('SELECT pg_advisory_xact_lock(789456123)');
    }
    await tx.execRaw(schemaSql);
    await seedDatabaseIfEmptyInTx(tx);
  });

  return adapter;
}

async function createConfiguredAdapter(): Promise<DbAdapter> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const forceSqlite = process.env.CI_DB_DIALECT === 'sqlite';

  const adapter: DbAdapter =
    databaseUrl && !forceSqlite
      ? new PostgresAdapter(databaseUrl)
      : await SqliteAdapter.create();

  return initializeAdapter(adapter);
}

/**
 * Returns the singleton initialized database adapter across API routes & SSR.
 * Selects Vercel/Neon PostgreSQL when DATABASE_URL is configured, or falls back to SQLite.
 */
export async function getDb(): Promise<DbAdapter> {
  if (!globalForDb.__expimDbAdapterPromise) {
    globalForDb.__expimDbAdapterPromise = createConfiguredAdapter().catch((err) => {
      globalForDb.__expimDbAdapterPromise = undefined;
      throw err;
    });
  }
  return globalForDb.__expimDbAdapterPromise;
}

/**
 * Creates a clean isolated database adapter for Vitest integration suites.
 * Uses SQLite :memory: by default, or PostgreSQL when CI_DB_DIALECT=postgres & DATABASE_URL are set.
 */
export async function createTestDb(): Promise<DbAdapter> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const usePostgres =
    process.env.CI_DB_DIALECT === 'postgres' && Boolean(databaseUrl);

  const adapter: DbAdapter = usePostgres
    ? new PostgresAdapter(databaseUrl!)
    : await SqliteAdapter.create({ inMemory: true });

  return initializeAdapter(adapter);
}