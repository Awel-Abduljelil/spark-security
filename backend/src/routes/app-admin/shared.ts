import { sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { writeAudit as audit } from "../../repositories/audit.js";
export const bad = (s: any, m: string, status = 400) => s.status(status).json({ message: m });
export const statusToDb = (v: string) => (v === "verified" ? "approved" : v);
export const statusFromDb = (v: string) => (v === "approved" ? "verified" : v);
export function log(req: any, action: string, entity: string | null = null, detail = "") { audit(req.admin?.id ?? null, req.admin?.email ?? null, action, entity, detail, req.ip || ""); }
export const count = (where: any) => db.select({ n: sql<number>`count(*)` }).from(t.enrollments).where(where).get()?.n ?? 0;
