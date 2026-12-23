import Database from 'better-sqlite3';

import type { SqlDatabase, SqlValue } from '../types';

export function openTestDatabase(path = ':memory:'): SqlDatabase & { close(): void } {
  const db = new Database(path);
  return {
    execAsync: async (sql) => void db.exec(sql),
    runAsync: async (sql, params: SqlValue[]) => {
      const result = db.prepare(sql).run(...params);
      return { lastInsertRowId: Number(result.lastInsertRowid), changes: result.changes };
    },
    getAllAsync: async <T>(sql: string, params: SqlValue[]) => db.prepare(sql).all(...params) as T[],
    getFirstAsync: async <T>(sql: string, params: SqlValue[]) =>
      (db.prepare(sql).get(...params) as T | undefined) ?? null,
    close: () => void db.close(),
  };
}
