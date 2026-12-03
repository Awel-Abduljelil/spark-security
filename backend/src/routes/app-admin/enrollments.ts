import type { Router } from "express";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { bad, log, statusToDb, statusFromDb } from "./shared.js";
import { cohortQuery, enrollmentView, getEnrollment, enrollmentWhere, atCapacity, enrollQuery } from "./enrollment-support.js";
import { removeReceipt } from "../../lib/storage.js";
import { notifyUser } from "../../lib/notifications.js";
export function mountEnrollments(r: Router) {
  r.get("/enrollments", (q, s) => {
    const page = Math.max(1, Number(q.query.page) || 1),
      where = enrollmentWhere(q.query),
      rows = enrollQuery(q.query)
        .limit(20)
        .offset((page - 1) * 20)
        .all(),
      total =
        db
          .select({ n: sql<number>`count(*)` })
          .from(t.enrollments)
          .innerJoin(t.courses, eq(t.enrollments.courseId, t.courses.id))
          .where(where)
          .get()?.n ?? 0;
    s.json({
      items: rows.map((x) =>
        enrollmentView({ ...x.enrollment, courseSlug: x.courseSlug }),
      ),
      total,
      page,
      pageCount: Math.max(1, Math.ceil(total / 20)),
    });
  });
  r.get("/enrollments/:id", (q, s) => {
    const e = getEnrollment(Number(q.params.id));
    e ? s.json(enrollmentView(e)) : bad(s, "Enrollment not found.", 404);
  });
  r.patch("/enrollments/:id", (q: any, s) => {
    const id = Number(q.params.id),
      e = getEnrollment(id),
      b = q.body || {};
    if (!e) return bad(s, "Enrollment not found.", 404);
    const changes: any = {};
    if (b.status !== undefined) {
      const next = statusToDb(b.status);
      if (next === "rejected")
        return bad(
          s,
          "Use DELETE to reject and permanently delete this enrollment.",
        );
      if (
        next === "approved" &&
        e.status !== "approved" &&
        e.cohortId &&
        atCapacity(cohortQuery(e.cohortId))
      )
        return bad(s, "This cohort is full.", 409);
      changes.status = next;
      changes.rejectReason = null;
      changes.decidedBy = next === "pending" ? null : q.admin.id;
      changes.decidedAt = next === "pending" ? null : Date.now();
      log(
        q,
        next === "approved" ? "enrollment_approved" : "enrollment_reopened",
        `enrollment:${id}`,
      );
      if (next === "approved" && e.status !== "approved")
        notifyUser(
          e.userId,
          "enrollment_approved",
          "Enrollment approved",
          `Your enrollment for ${e.courseSlug} has been approved.`,
          `/account/enrollments/${id}`,
        );
    }
    if (b.adminNote !== undefined) {
      changes.adminNote = String(b.adminNote || "")
        .trim()
        .slice(0, 5000);
      log(q, "enrollment_note_saved", `enrollment:${id}`);
    }
    if (b.accessNote !== undefined)
      changes.accessNote = String(b.accessNote || "")
        .trim()
        .slice(0, 500);
    if (b.telegramInvited !== undefined)
      changes.telegramInvited = b.telegramInvited ? 1 : 0;
    db.update(t.enrollments).set(changes).where(eq(t.enrollments.id, id)).run();
    s.json(enrollmentView(getEnrollment(id)));
  });
  r.delete("/enrollments/:id", (q: any, s) => {
    const id = Number(q.params.id),
      e = db.select().from(t.enrollments).where(eq(t.enrollments.id, id)).get();
    if (!e) return bad(s, "Enrollment not found.", 404);
    log(q, "enrollment_rejected_and_deleted", `enrollment:${id}`);
    notifyUser(
      e.userId,
      "enrollment_removed",
      "Enrollment update",
      "Your enrollment was removed.",
    );
    db.delete(t.enrollments).where(eq(t.enrollments.id, id)).run();
    if (e.receiptFile) removeReceipt(e.receiptFile);
    s.json({ ok: true });
  });
  r.post("/enrollments/bulk-verify", (q: any, s) => {
    const ids: number[] = Array.isArray(q.body?.ids)
      ? Array.from(
          new Set<number>(
            q.body.ids.map((value: unknown) => Number(value) as number),
          ),
        )
      : [];
    if (
      !ids.length ||
      ids.length > 100 ||
      ids.some((id: number) => !Number.isSafeInteger(id) || id < 1)
    )
      return bad(s, "Select between 1 and 100 valid enrollments.");
    const verified: number[] = [],
      skipped: any[] = [];
    for (const id of ids) {
      const e = getEnrollment(id);
      if (!e) {
        skipped.push({ id, reason: "not_found" });
        continue;
      }
      if (e.status !== "pending") {
        skipped.push({ id, reason: "not_pending" });
        continue;
      }
      const cohort = e.cohortId ? cohortQuery(e.cohortId) : null;
      if (cohort && atCapacity(cohort)) {
        skipped.push({ id, reason: "cohort_full" });
        continue;
      }
      db.update(t.enrollments)
        .set({ status: "approved", decidedBy: q.admin.id, decidedAt: Date.now() })
        .where(eq(t.enrollments.id, id))
        .run();
      notifyUser(
        e.userId,
        "enrollment_approved",
        "Enrollment approved",
        `Your enrollment for ${e.courseSlug} has been approved.`,
        `/account/enrollments/${id}`,
      );
      verified.push(id);
      log(q, "enrollment_approved", `enrollment:${id}`);
    }
    s.json({ verified, skipped });
  });
}
