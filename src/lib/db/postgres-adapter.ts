import { attachDatabasePool } from '@vercel/functions';
import { Pool, types, type PoolClient } from 'pg';
import type { DbAdapter, DbExecutor } from './adapter';

// Parse PostgreSQL INT8 (BIGINT, OID 20) and NUMERIC (OID 1700) into JS numbers
// so SUM(kopecks) and ROUND(..., 1) behave identically across SQLite and PostgreSQL.
types.setTypeParser(20, (val: string) => Number(val));
types.setTypeParser(1700, (val: string) => Number(val));

const SAFEPOINT_NAME_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

function createClientExecutor(client: PoolClient | Pool): DbExecutor {
  return {
    dialect: 'postgres',

    async query<T = Record<string, unknown>>(
      sql: string,
      params: unknown[] = [],
    ): Promise<T[]> {
      const res = await client.query(sql, params);
      return res.rows as T[];
    },

    async queryOne<T = Record<string, unknown>>(
      sql: string,
      params: unknown[] = [],
    ): Promise<T | null> {
      const res = await client.query(sql, params);
      return (res.rows[0] as T | undefined) ?? null;
    },

    async execute(
      sql: string,
      params: unknown[] = [],
    ): Promise<{ rowCount: number }> {
      const res = await client.query(sql, params);
      return { rowCount: res.rowCount ?? 0 };
    },

    async execRaw(sql: string): Promise<void> {
      await client.query(sql);
    },

    async savepoint<T>(name: string, fn: () => Promise<T>): Promise<T> {
      if (!SAFEPOINT_NAME_REGEX.test(name)) {
        throw new Error(`Invalid savepoint identifier: ${name}`);
      }
      await client.query(`SAVEPOINT ${name}`);
      try {
        const result = await fn();
        await client.query(`RELEASE SAVEPOINT ${name}`);
        return result;
      } catch (err) {
        try {
          await client.query(`ROLLBACK TO SAVEPOINT ${name}`);
          await client.query(`RELEASE SAVEPOINT ${name}`);
        } catch {
          // Ignore cleanup error during outer rollback
        }
        throw err;
      }
    },
  };
}

export class PostgresAdapter implements DbAdapter {
  public readonly dialect = 'postgres' as const;
  public readonly storageLabel: string;
  public readonly isPersistent = true;

  private readonly pool: Pool;
  private readonly poolExecutor: DbExecutor;

  constructor(connectionString: string) {
    this.pool = new Pool({
      connectionString,
      max: process.env.VERCEL === '1' ? 2 : 5,
      idleTimeoutMillis: 5000,
      connectionTimeoutMillis: 10000,
    });

    if (process.env.VERCEL === '1') {
      attachDatabasePool(this.pool);
      this.storageLabel = 'Vercel Postgres (Persistent)';
    } else {
      this.storageLabel = 'PostgreSQL 16 (Persistent)';
    }

    this.poolExecutor = createClientExecutor(this.pool);
  }

  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]> {
    return this.poolExecutor.query<T>(sql, params);
  }

  queryOne<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<T | null> {
    return this.poolExecutor.queryOne<T>(sql, params);
  }

  execute(sql: string, params?: unknown[]): Promise<{ rowCount: number }> {
    return this.poolExecutor.execute(sql, params);
  }

  execRaw(sql: string): Promise<void> {
    return this.poolExecutor.execRaw(sql);
  }

  async savepoint<T>(name: string, fn: () => Promise<T>): Promise<T> {
    return this.transaction((tx) => tx.savepoint(name, fn));
  }

  async transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    const txExecutor = createClientExecutor(client);
    try {
      await client.query('BEGIN');
      const result = await fn(txExecutor);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Ignore rollback failure
      }
      throw err;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}