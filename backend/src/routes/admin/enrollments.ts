import type { Router } from "express";
import fs from "node:fs";
import path from "node:path";
import { and, asc, desc, eq, like, or } from "drizzle-orm";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { bad, log, short, count } from "./shared.js";
import { FILE_MIME_TYPES as MIME } from "../../lib/fileValidation.js";
import { receiptPath, removeReceipt } from "../../lib/storage.js";
import { notifyUser } from "../../lib/notifications.js";
export function mountEnrollments(r: Router) {
  function enrollmentRows(query: any) {
    let conditions: any[] = [];
    if (["pending", "approved", "rejected"].includes(query.status))
      conditions.push(eq(t.enrollments.status, query.status));
    if (query.course) conditions.push(eq(t.courses.slug, String(query.course)));
    if (query.q) {
      const pattern = `%${String(query.q).slice(0, 50)}%`;
      conditions.push(
        or(
          like(t.enrollments.fullName, pattern),
          like(t.enrollments.phone, pattern),
          like(t.enrollments.username, pattern),
          like(t.enrollments.ref, pattern),
          like(t.enrollments.telegram, pattern),
        )!,
      );
    }
    return conditions.length ? and(...conditions) : undefined;
  }
  r.get("/enrollments", (q, s) => {
    const page = Math.max(1, Number(q.query.page) || 1),
      where = enrollmentRows(q.query),
      rows = db
        .select({
          id: t.enrollments.id,
          ref: t.enrollments.ref,
          full_name: t.enrollments.fullName,
          username: t.enrollments.username,
          phone: t.enrollments.phone,
          telegram: t.enrollments.telegram,
          amount: t.enrollments.amount,
          status: t.enrollments.status,
          receipt_type: t.enrollments.receiptType,
          created_at: t.enrollments.createdAt,
          course: t.courses.title,
        })
        .from(t.enrollments)
        .innerJoin(t.courses, eq(t.enrollments.courseId, t.courses.id))
        .where(where)
        .orderBy(desc(t.enrollments.id))
        .limit(20)
        .offset((page - 1) * 20)
        .all(),
      total = count(t.enrollments, where);
    s.json({
      items: rows,
      total,
      page,
      pages: Math.max(1, Math.ceil(total / 20)),
    });
  });
  r.get("/enrollments/:id", (q, s) => {
    const row = db
      .select({ enrollment: t.enrollments, course: t.courses.title })
      .from(t.enrollments)
      .innerJoin(t.courses, eq(t.enrollments.courseId, t.courses.id))
      .where(eq(t.enrollments.id, Number(q.params.id)))
      .get();
    if (!row) return bad(s, "Not found", 404);
    const e: any = { ...row.enrollment, course: row.course };
    delete e.receiptFile;
    delete e.ip;
    e.history = db
      .select({
        email: t.audit.email,
        action: t.audit.action,
        detail: t.audit.detail,
        created_at: t.audit.createdAt,
      })
      .from(t.audit)
      .where(eq(t.audit.entity, `enrollment:${q.params.id}`))
      .orderBy(asc(t.audit.id))
      .all();
    s.json(e);
  });
  r.get("/enrollments/:id/receipt", (q: any, s) => {
    const e = db
      .select()
      .from(t.enrollments)
      .where(eq(t.enrollments.id, Number(q.params.id)))
      .get();
    if (!e?.receiptFile) return bad(s, "No uploaded receipt.", 404);
    const file = receiptPath(e.receiptFile);
    if (!fs.existsSync(file)) return bad(s, "File missing.", 404);
    log(q, "receipt_viewed", `enrollment:${q.params.id}`);
    s.set({
      "Content-Type":
        MIME[path.extname(file).slice(1)] || "application/octet-stream",
      "Cache-Control": "private, no-store",
      "Content-Disposition": "inline",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    });
    fs.createReadStream(file).pipe(s);
  });
  r.post("/enrollments/:id/decision", (q: any, s) => {
    const id = Number(q.params.id),
      e = db.select().from(t.enrollments).where(eq(t.enrollments.id, id)).get(),
      decision = q.body?.decision;
    if (!["approve", "reject"].includes(decision))
      return bad(s, "Invalid decision.");
    if (!e) return bad(s, "Not found", 404);
    if (decision === "approve") {
      if (e.status !== "pending")
        return bad(s, "Only pending applications can be approved.", 409);
      const course = db
        .select()
        .from(t.courses)
        .where(eq(t.courses.id, e.courseId))
        .get();
      const cohort = e.cohortId
        ? db.select().from(t.cohorts).where(eq(t.cohorts.id, e.cohortId)).get()
        : null;
      if (
        cohort &&
        cohort.totalSeats > 0 &&
        count(
          t.enrollments,
          and(
            eq(t.enrollments.cohortId, e.cohortId),
            eq(t.enrollments.status, "approved"),
          ),
        ) >= cohort.totalSeats
      )
        return bad(s, "This cohort is full.", 409);
      db.update(t.enrollments)
        .set({
          status: "approved",
          rejectReason: null,
          accessNote: short(q.body?.accessNote, 500) || null,
          decidedBy: q.admin.id,
          decidedAt: Date.now(),
        })
        .where(eq(t.enrollments.id, id))
        .run();
      notifyUser(
        e.userId,
        "enrollment_approved",
        "Enrollment approved",
        `Your enrollment for ${course?.title ?? "a course"} has been approved.`,
        `/account/enrollments/${id}`,
      );
      log(q, "enrollment_approved", `enrollment:${id}`);
    } else {
      log(q, "enrollment_rejected_and_deleted", `enrollment:${id}`);
      notifyUser(
        e.userId,
        "enrollment_removed",
        "Enrollment update",
        `Your enrollment for this course was rejected.`,
      );
      db.delete(t.enrollments).where(eq(t.enrollments.id, id)).run();
      if (e.receiptFile)
        removeReceipt(e.receiptFile);
    }
    s.json({ ok: true });
  });
  r.put("/enrollments/:id/note", (q: any, s) => {
    db.update(t.enrollments)
      .set({ adminNote: short(q.body?.note, 1000) })
      .where(eq(t.enrollments.id, Number(q.params.id)))
      .run();
    log(q, "note_saved", `enrollment:${q.params.id}`);
    s.json({ ok: true });
  });
}
