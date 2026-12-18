import fs from 'node:fs';
import path from 'node:path';
import type BetterSqlite3 from 'better-sqlite3';
import type { DbAdapter, DbExecutor } from './adapter';

const SAFEPOINT_NAME_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

function toSqliteNumberedSql(pgSql: string): string {
  return pgSql.replace(/\$(\d+)/g, '?$1');
}

function createSqliteExecutor(db: BetterSqlite3.Database): DbExecutor {
  const executor: DbExecutor = {
    dialect: 'sqlite',

    async query<T = Record<string, unknown>>(
      sql: string,
      params: unknown[] = [],
    ): Promise<T[]> {
      const stmt = db.prepare(toSqliteNumberedSql(sql));
      return stmt.all(...params) as T[];
    },

    async queryOne<T = Record<string, unknown>>(
      sql: string,
      params: unknown[] = [],
    ): Promise<T | null> {
      const stmt = db.prepare(toSqliteNumberedSql(sql));
      const row = stmt.get(...params) as T | undefined;
      return row ?? null;
    },

    async execute(
      sql: string,
      params: unknown[] = [],
    ): Promise<{ rowCount: number }> {
      const stmt = db.prepare(toSqliteNumberedSql(sql));
      const info = stmt.run(...params);
      return { rowCount: info.changes };
    },

    async execRaw(sql: string): Promise<void> {
      db.exec(sql);
    },

    async savepoint<T>(name: string, fn: () => Promise<T>): Promise<T> {
      if (!SAFEPOINT_NAME_REGEX.test(name)) {
        throw new Error(`Invalid savepoint identifier: ${name}`);
      }
      db.exec(`SAVEPOINT ${name}`);
      try {
        const result = await fn();
        db.exec(`RELEASE SAVEPOINT ${name}`);
        return result;
      } catch (err) {
        try {
          db.exec(`ROLLBACK TO SAVEPOINT ${name}`);
          db.exec(`RELEASE SAVEPOINT ${name}`);
        } catch {
          // Ignore secondary cleanup error when outer tx is unwinding
        }
        throw err;
      }
    },
  };

  return executor;
}

export class SqliteAdapter implements DbAdapter {
  public readonly dialect = 'sqlite' as const;
  public readonly storageLabel: string;
  public readonly isPersistent: boolean;

  private readonly db: BetterSqlite3.Database;
  private readonly baseExecutor: DbExecutor;
  private txLock: Promise<void> = Promise.resolve();

  private constructor(
    db: BetterSqlite3.Database,
    storageLabel: string,
    isPersistent: boolean,
  ) {
    this.db = db;
    this.storageLabel = storageLabel;
    this.isPersistent = isPersistent;
    this.baseExecutor = createSqliteExecutor(db);
  }

  static async create(options?: {
    inMemory?: boolean;
    filePath?: string;
  }): Promise<SqliteAdapter> {
    const { default: Database } = await import('better-sqlite3');

    const isMemory = options?.inMemory === true;
    let targetPath = ':memory:';
    let label = 'SQLite (:memory:)';
    let persistent = false;

    if (!isMemory) {
      if (options?.filePath) {
        targetPath = options.filePath;
      } else if (process.env.VERCEL === '1') {
        targetPath = '/tmp/expim.db';
      } else {
        targetPath = path.join(process.cwd(), 'data', 'expim.db');
      }

      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      persistent = process.env.VERCEL !== '1';
      label =
        process.env.VERCEL === '1'
          ? 'SQLite Sandbox (Ephemeral /tmp)'
          : 'SQLite (Local Persistent)';
    }

    const db = new Database(targetPath);
    if (!isMemory) {
      db.pragma('journal_mode = WAL');
      db.pragma('synchronous = NORMAL');
    }
    db.pragma('busy_timeout = 5000');
    db.pragma('foreign_keys = ON');

    return new SqliteAdapter(db, label, persistent);
  }

  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]> {
    return this.baseExecutor.query<T>(sql, params);
  }

  queryOne<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<T | null> {
    return this.baseExecutor.queryOne<T>(sql, params);
  }

  execute(sql: string, params?: unknown[]): Promise<{ rowCount: number }> {
    return this.baseExecutor.execute(sql, params);
  }

  execRaw(sql: string): Promise<void> {
    return this.baseExecutor.execRaw(sql);
  }

  savepoint<T>(name: string, fn: () => Promise<T>): Promise<T> {
    return this.baseExecutor.savepoint(name, fn);
  }

  async transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
    // Serialize async transactions on single SQLite connection to prevent nested tx errors
    const previousLock = this.txLock;
    let releaseLock!: () => void;
    this.txLock = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });

    await previousLock;
    try {
      this.db.exec('BEGIN IMMEDIATE');
      try {
        const result = await fn(this.baseExecutor);
        this.db.exec('COMMIT');
        return result;
      } catch (err) {
        try {
          this.db.exec('ROLLBACK');
        } catch {
          // Ignore rollback failure
        }
        throw err;
      }
    } finally {
      releaseLock();
    }
  }

  async close(): Promise<void> {
    this.db.close();
  }
}