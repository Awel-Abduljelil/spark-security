import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import path from "node:path";
import { db, ROOT } from "./client.js";

migrate(db, { migrationsFolder: path.join(ROOT, "drizzle") });
