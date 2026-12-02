import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import {
  drizzle,
  type BetterSQLite3Database,
} from "drizzle-orm/better-sqlite3";
import * as schema from "./schema.js";

export const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
export const DATA = path.resolve(ROOT, process.env.DATA_DIR ?? "data");
export const RECEIPTS = path.join(DATA, "receipts");
export const MEDIA = path.resolve(
  ROOT,
  process.env.MEDIA_DIR ?? path.join("public", "media"),
);
fs.mkdirSync(RECEIPTS, { recursive: true });
fs.mkdirSync(MEDIA, { recursive: true });

const databasePath = path.resolve(
  ROOT,
  process.env.DB_FILE ?? path.join(process.env.DATA_DIR ?? "data", "spark.db"),
);
fs.mkdirSync(path.dirname(databasePath), { recursive: true });

export const sqlite = new Database(databasePath);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

export const db: BetterSQLite3Database<typeof schema> = drizzle(sqlite, {
  schema,
});

export function transaction<T>(callback: () => T): T {
  return sqlite.transaction(callback)();
}

export function closeDatabase() {
  if (sqlite.open) sqlite.close();
}
