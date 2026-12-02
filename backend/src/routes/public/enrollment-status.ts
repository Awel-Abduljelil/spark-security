import type { Router } from "express";
import { eq } from "drizzle-orm";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { createRateLimit } from "../../middleware/rateLimit.js";
import { normalizePhone } from "../../lib/validation.js";
import { getSettings } from "../../repositories/settings.js";
import { trimmedText as str } from "../../lib/validation.js";

export function mountEnrollmentStatus(r: Router) {
  r.post("/enroll/status", createRateLimit(10, 900000), (q, s) => {
    const phone = normalizePhone(q.body?.phone),
      enrollment = phone
        ? db
            .select({ enrollment: t.enrollments, title: t.courses.title })
            .from(t.enrollments)
            .innerJoin(t.courses, eq(t.enrollments.courseId, t.courses.id))
            .where(eq(t.enrollments.ref, str(q.body?.ref, 20).toUpperCase()))
            .get()
        : null;
    if (!enrollment || enrollment.enrollment.phone !== phone)
      return s
        .status(404)
        .json({ error: "No application matches those details." });
    const row = enrollment.enrollment,
      response: Record<string, unknown> = {
        ref: row.ref,
        course: enrollment.title,
        amount: row.amount,
        status: row.status,
        createdAt: row.createdAt,
      };
    if (row.status === "rejected") response.reason = row.rejectReason;
    if (row.status === "approved") {
      response.instructions =
        row.accessNote || getSettings().group_instructions;
      response.telegramInvited = !!row.telegramInvited;
    }
    s.json(response);
  });
}
