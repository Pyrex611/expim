export type DbDialect = 'sqlite' | 'postgres';

export interface DbExecutor {
  readonly dialect: DbDialect;
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  execute(sql: string, params?: unknown[]): Promise<{ rowCount: number }>;
  execRaw(sql: string): Promise<void>;
  savepoint<T>(name: string, fn: () => Promise<T>): Promise<T>;
}

export interface DbAdapter extends DbExecutor {
  readonly storageLabel: string;
  readonly isPersistent: boolean;
  transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}