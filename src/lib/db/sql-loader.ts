import fs from 'node:fs';
import path from 'node:path';

const sqlCache = new Map<string, string>();

/**
 * Loads an authoritative .sql file relative to project root (`process.cwd()`)
 * and caches it in memory across invocations.
 */
export function loadSqlFile(relativeFromRoot: string): string {
  const cached = sqlCache.get(relativeFromRoot);
  if (cached !== undefined) {
    return cached;
  }

  const fullPath = path.join(process.cwd(), relativeFromRoot);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Required SQL artifact missing at path: ${fullPath}`);
  }

  const content = fs.readFileSync(fullPath, 'utf8');
  sqlCache.set(relativeFromRoot, content);
  return content;
}