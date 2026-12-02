import { db } from "../db/client.js";
import { audit as auditTable } from "../db/schema.js";

export function writeAudit(
  adminId: number | null,
  email: string | null,
  action: string,
  entity: string | null,
  detail: string,
  ip: string,
) {
  db.insert(auditTable)
    .values({
      adminId,
      email,
      action,
      entity,
      detail: detail.slice(0, 500),
      ip,
      createdAt: Date.now(),
    })
    .run();
}
