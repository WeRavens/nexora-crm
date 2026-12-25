import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

/**
 * Lightweight in-memory D1Database adapter backed by Node 24's built-in `node:sqlite`.
 * Executes all numbered SQL migrations in sorted order and enforces real constraints & triggers.
 */
export function createTestD1(): D1Database {
  const sqlite = new DatabaseSync(":memory:");
  const migrationsDir = resolve("migrations");
  const files = readdirSync(migrationsDir)
    .filter((f) => /^\d+.*\.sql$/.test(f))
    .sort();
  for (const file of files) {
    sqlite.exec(readFileSync(resolve(migrationsDir, file), "utf8"));
  }
  sqlite.exec("PRAGMA foreign_keys = ON;");

  const makeStmt = (sql: string, bound: unknown[] = []): any => ({
    bind(...values: unknown[]) {
      return makeStmt(sql, values);
    },
    async first<T = any>() {
      const stmt = sqlite.prepare(sql);
      return (stmt.get(...(bound as any[])) as T | undefined) ?? null;
    },
    async all<T = any>() {
      const stmt = sqlite.prepare(sql);
      const results = stmt.all(...(bound as any[])) as T[];
      return { results, success: true, meta: { changes: 0, last_row_id: 0 } };
    },
    async run() {
      const stmt = sqlite.prepare(sql);
      const info = stmt.run(...(bound as any[]));
      return {
        results: [],
        success: true,
        meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) },
      };
    },
    _exec() {
      const stmt = sqlite.prepare(sql);
      const info = stmt.run(...(bound as any[]));
      return {
        results: [],
        success: true,
        meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) },
      };
    },
  });

  const db = {
    prepare(sql: string) {
      return makeStmt(sql);
    },
    async batch(stmts: any[]) {
      sqlite.exec("BEGIN");
      try {
        const out = stmts.map((s) => s._exec());
        sqlite.exec("COMMIT");
        return out;
      } catch (err) {
        sqlite.exec("ROLLBACK");
        throw err;
      }
    },
    async exec(sql: string) {
      sqlite.exec(sql);
      return { count: 1, duration: 0 };
    },
  };

  return db as unknown as D1Database;
}
