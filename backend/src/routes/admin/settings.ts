import type { Router } from "express";
import { desc, eq } from "drizzle-orm";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { getSettings, setSettings } from "../../repositories/settings.js";
import { DEFAULT_SETTINGS } from "../../db/seed-data.js";
import { log } from "./shared.js";
export function mountSettings(r: Router) {
  r.get("/settings", (_q, s) => {
    const current = getSettings();
    s.json(
      Object.fromEntries(
        Object.keys(DEFAULT_SETTINGS).map((k) => [k, current[k] ?? ""]),
      ),
    );
  });
  r.put("/settings", (q: any, s) => {
    const values: any = {};
    for (const k of Object.keys(DEFAULT_SETTINGS))
      if (typeof q.body?.[k] === "string")
        values[k] = q.body[k].trim().slice(0, 2000);
    setSettings(values);
    log(q, "settings_updated");
    s.json({ ok: true });
  });
  r.get("/messages", (_q, s) =>
    s.json(
      db
        .select({
          id: t.messages.id,
          name: t.messages.name,
          email: t.messages.email,
          body: t.messages.body,
          read: t.messages.read,
          created_at: t.messages.createdAt,
        })
        .from(t.messages)
        .orderBy(desc(t.messages.id))
        .limit(200)
        .all(),
    ),
  );
  r.put("/messages/:id/read", (q: any, s) => {
    db.update(t.messages)
      .set({ read: 1 })
      .where(eq(t.messages.id, Number(q.params.id)))
      .run();
    log(q, "message_marked_read", `message:${q.params.id}`);
    s.json({ ok: true });
  });
  r.delete("/messages/:id", (q: any, s) => {
    db.delete(t.messages)
      .where(eq(t.messages.id, Number(q.params.id)))
      .run();
    log(q, "message_deleted");
    s.json({ ok: true });
  });
  r.get("/audit", (_q, s) =>
    s.json(
      db
        .select({
          email: t.audit.email,
          action: t.audit.action,
          entity: t.audit.entity,
          detail: t.audit.detail,
          ip: t.audit.ip,
          created_at: t.audit.createdAt,
        })
        .from(t.audit)
        .orderBy(desc(t.audit.id))
        .limit(200)
        .all(),
    ),
  );
}
