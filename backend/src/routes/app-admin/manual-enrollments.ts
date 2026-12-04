import type { Router } from "express";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { findCourseBySlug as courseBySlug } from "../../repositories/course.js";
import { bad, log, statusToDb } from "./shared.js";
import {
  cohortQuery,
  enrollmentView,
  getEnrollment,
  atCapacity,
} from "./enrollment-support.js";
import { notifyUser } from "../../lib/notifications.js";
import { remapEnrollmentProgress } from "../../repositories/courseContent.js";

export function mountManualEnrollments(r: Router) {
  r.post("/enrollments", (q: any, s) => {
    const b = q.body || {},
      cohort = cohortQuery(Number(b.cohortId)),
      email = String(b.email || "").trim().toLowerCase().slice(0, 120),
      telegram = String(b.telegram || "")
        .trim()
        .replace(/^@/, "")
        .slice(0, 32);
    if (!cohort) return bad(s, "Choose a valid cohort.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return bad(s, "Enter a valid email address.");
    const user = db.select().from(t.users).where(eq(t.users.email, email)).get();
    if (!user) return bad(s, "No student account exists for this email.");
    if (!/^[A-Za-z0-9_]{5,32}$/.test(telegram))
      return bad(s, "Enter a valid Telegram username.");
    if (!["pending", "verified"].includes(b.status))
      return bad(s, "Invalid enrollment status.");
    if (b.status === "verified" && atCapacity(cohort))
      return bad(s, "This cohort is full.", 409);
    const course = courseBySlug(cohort.course_slug),
      status = statusToDb(b.status),
      id = db
        .insert(t.enrollments)
        .values({
          ref: "SPK-" + crypto.randomBytes(5).toString("hex").toUpperCase(),
          courseId: cohort.courseId,
          cohortId: cohort.id,
          userId: user.id,
          fullName: user.fullName,
          email: user.email,
          username: "",
          phone: user.phone,
          telegram,
          amount: cohort.priceEtb ?? 0,
          receiptType: "manual",
          status,
          adminNote:
            String(b.adminNote || "")
              .trim()
              .slice(0, 5000) || null,
          decidedBy: status === "approved" ? q.admin.id : null,
          decidedAt: status === "approved" ? Date.now() : null,
          createdByAdmin: 1,
          ip: q.ip || "",
          createdAt: Date.now(),
        })
        .returning({ id: t.enrollments.id })
        .get().id;
    log(q, "enrollment_created", `enrollment:${id}`, user.fullName);
    if (status === "approved")
      notifyUser(
        user.id,
        "manual_enrollment_approved",
        "Enrollment approved",
        `Your enrollment for ${course?.title ?? "a course"} has been approved.`,
        `/account/enrollments/${id}`,
      );
    s.status(201).json(enrollmentView(getEnrollment(id)));
  });

  r.post("/enrollments/:id/move", (q: any, s) => {
    const enrollment = getEnrollment(Number(q.params.id)),
      cohort = cohortQuery(Number(q.body?.cohortId));
    if (!enrollment || !cohort)
      return bad(s, "Enrollment or cohort not found.", 404);
    if (enrollment.courseId !== cohort.courseId)
      return bad(s, "Enrollments can only be moved within the same course.");
    if (enrollment.status === "approved" && atCapacity(cohort))
      return bad(s, "This cohort is full.", 409);
    const course = courseBySlug(cohort.course_slug);
    if (enrollment.cohortId !== cohort.id) {
      try {
        remapEnrollmentProgress(enrollment.id, cohort.id);
      } catch (error) {
        return bad(
          s,
          error instanceof Error
            ? error.message
            : "Could not move enrollment progress.",
          409,
        );
      }
    }
    db.update(t.enrollments)
      .set({
        cohortId: cohort.id,
        amount: cohort.priceEtb ?? 0,
      })
      .where(eq(t.enrollments.id, enrollment.id))
      .run();
    if (enrollment.cohortId !== cohort.id)
      notifyUser(
        enrollment.userId,
        "enrollment_moved",
        "Enrollment cohort updated",
        `Your enrollment for ${course?.title ?? "a course"} has been moved to another cohort.`,
        `/account/enrollments/${enrollment.id}`,
      );
    log(
      q,
      "enrollment_moved",
      `enrollment:${enrollment.id}`,
      `cohort:${cohort.id}`,
    );
    s.json(enrollmentView(getEnrollment(enrollment.id)));
  });
}
