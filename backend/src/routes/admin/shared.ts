import { sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { writeAudit as audit } from "../../repositories/audit.js";
export const bad = (res: any, msg: string, status = 400) => res.status(status).json({ error: msg });
export const short = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
export function log(req: any, action: string, entity: string | null = null, detail = "") { audit(req.admin?.id ?? null, req.admin?.email ?? null, action, entity, detail, req.ip || ""); }
export const count = (table: any, where?: any) => db.select({ n: sql<number>`count(*)` }).from(table).where(where).get()?.n ?? 0;
