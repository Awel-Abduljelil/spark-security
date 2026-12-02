import type { Router } from "express";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { count } from "./shared.js";
export function mountDashboard(r: Router) {
  r.get("/dashboard", (_q, s) =>
    s.json({
      published: count(t.courses, eq(t.courses.status, "published")),
      drafts: count(t.courses, eq(t.courses.status, "draft")),
      total: count(t.enrollments),
      pending: count(t.enrollments, eq(t.enrollments.status, "pending")),
      approved: count(t.enrollments, eq(t.enrollments.status, "approved")),
      rejected: count(t.enrollments, eq(t.enrollments.status, "rejected")),
      unread: count(t.messages, eq(t.messages.read, 0)),
      revenue:
        db
          .select({ n: sql<number>`coalesce(sum(${t.enrollments.amount}),0)` })
          .from(t.enrollments)
          .where(eq(t.enrollments.status, "approved"))
          .get()?.n ?? 0,
      activity: db
        .select({
          email: t.audit.email,
          action: t.audit.action,
          entity: t.audit.entity,
          detail: t.audit.detail,
          created_at: t.audit.createdAt,
        })
        .from(t.audit)
        .orderBy(desc(t.audit.id))
        .limit(8)
        .all(),
    }),
  );
}
