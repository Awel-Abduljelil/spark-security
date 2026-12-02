import type { Router } from "express";
import crypto from "node:crypto";
import multer from "multer";
import { and, asc, eq } from "drizzle-orm";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { createRateLimit } from "../../middleware/rateLimit.js";
import { normalizePhone } from "../../lib/validation.js";
import { sniffFileType } from "../../lib/fileValidation.js";
import { removeReceipt, storeReceipt } from "../../lib/storage.js";
import { trimmedText as str } from "../../lib/validation.js";
import {
  effective,
  legacyCourse,
  avail,
  duplicateMessage,
} from "../../lib/courseQueries.js";
import { countApprovedSeats as cohortSeats } from "../../repositories/cohort.js";
import { hasActiveDuplicate } from "../../repositories/enrollment.js";
const uploadHandler = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 20 },
});
export function mountEnrollments(r: Router) {
  r.post(
    "/enroll",
    createRateLimit(
      10,
      300000,
      undefined,
      "Too many registration attempts. Please wait 5 minutes before trying again.",
    ),
    (q, s) =>
      uploadHandler.single("receipt")(q, s, (err) => {
        if (err)
          return s
            .status(400)
            .json({
              error:
                (err as any).code === "LIMIT_FILE_SIZE"
                  ? "Receipt must be 5 MB or smaller."
                  : "Upload failed.",
            });
        const b = q.body || {},
          course = db
            .select()
            .from(t.courses)
            .where(
              and(
                eq(t.courses.slug, str(b.courseSlug, 80)),
                eq(t.courses.status, "published"),
              ),
            )
            .get();
        if (!course) return s.status(404).json({ error: "Course not found" });
        const c = legacyCourse(course),
          fullName = str(b.fullName, 80),
          username = str(b.username, 24).toLowerCase(),
          email = str(b.email, 120).toLowerCase(),
          phone = normalizePhone(b.phone),
          telegram = str(b.telegram, 33).replace(/^@/, "").toLowerCase(),
          errors: Record<string, string> = {};
        let cohort: any = null;
        const requested = Number(b.cohortId);
        if (Number.isSafeInteger(requested) && requested > 0) {
          cohort = db
            .select()
            .from(t.cohorts)
            .where(
              and(eq(t.cohorts.id, requested), eq(t.cohorts.courseId, course.id)),
            )
            .get();
          if (!cohort) return s.status(404).json({ error: "Cohort not found." });
        } else
          cohort = db
            .select()
            .from(t.cohorts)
            .where(
              and(eq(t.cohorts.courseId, course.id), eq(t.cohorts.isOpen, 1)),
            )
            .orderBy(asc(t.cohorts.startDate), asc(t.cohorts.id))
            .all()
            .find(avail);
        if (fullName.length < 3) errors.fullName = "Enter your full name.";
        if (username && !/^[a-z0-9_]{3,24}$/.test(username))
          errors.username = "Use 3-24 letters, numbers, or underscores.";
        if (!email) errors.email = "Enter an email address.";
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
          errors.email = "Enter a valid email address.";
        if (!phone) errors.phone = "Enter a valid phone number.";
        if (!/^[A-Za-z0-9_]{5,32}$/.test(telegram))
          errors.telegram = "Enter your Telegram username (5-32 characters).";
        if (!["true", "on", "1"].includes(String(b.consent)))
          errors.consent = "Consent is required.";
        const duplicate = () =>
          hasActiveDuplicate({
            email,
            telegram,
            courseId: course.id,
            phone: phone || "",
          });
        if (!Object.keys(errors).length && duplicate())
          return s
            .status(409)
            .json({ error: duplicateMessage, code: "already_registered" });
        if (!c.open)
          return s
            .status(409)
            .json({ error: "Enrollment is closed for this course." });
        if (
          cohort &&
          (!cohort.isOpen ||
            (cohort.totalSeats > 0 &&
              cohortSeats(cohort.id) >= cohort.totalSeats))
        )
          return s
            .status(409)
            .json({ error: "Enrollment is closed or this cohort is full." });
        if (
          !cohort &&
          db
            .select()
            .from(t.cohorts)
            .where(eq(t.cohorts.courseId, course.id))
            .limit(1)
            .get()
        )
          return s
            .status(409)
            .json({ error: "Enrollment is closed or all cohorts are full." });
        const receiptType = b.receiptType === "link" ? "link" : "upload";
        let link: string | null = null,
          ext: string | null = null;
        if (receiptType === "link") {
          link = str(b.receiptLink, 500);
          try {
            if (new URL(link).protocol !== "https:") throw Error();
          } catch {
            errors.receipt = "Enter a valid https:// receipt link.";
          }
        } else if (!q.file) errors.receipt = "Upload your payment receipt.";
        else if (!(ext = sniffFileType(q.file.buffer)))
          errors.receipt = "Receipt must be a JPEG, PNG, WebP, or PDF file.";
        if (Object.keys(errors).length)
          return s
            .status(400)
            .json({
              error: "Please fix the highlighted fields.",
              fields: errors,
            });
        const ref = "SPK-" + crypto.randomBytes(5).toString("hex").toUpperCase(),
          file = ext ? storeReceipt(q.file!.buffer, ext) : null;
        const amount = cohort?.priceEtb ?? effective(course);
        let id: number;
        try {
          if (duplicate()) throw new Error("DUP");
          id = db
            .insert(t.enrollments)
            .values({
              ref,
              courseId: course.id,
              cohortId: cohort?.id ?? null,
              fullName,
              email,
              username,
              phone: phone!,
              telegram,
              amount,
              receiptType,
              receiptFile: file,
              receiptLink: link,
              ip: q.ip || "",
              createdAt: Date.now(),
            })
            .returning({ id: t.enrollments.id })
            .get().id;
        } catch (e) {
          if (file) removeReceipt(file);
          if ((e as Error).message === "DUP")
            return s
              .status(409)
              .json({ error: duplicateMessage, code: "already_registered" });
          throw e;
        }
        s.status(201).json({
          id,
          ref,
          course: c.title,
          amount,
          status: "pending",
          createdAt: Date.now(),
        });
      }),
  );
}
