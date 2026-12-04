import { Router } from "express";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "../db/client.js";
import * as t from "../db/schema.js";
import { hashPassword, isStrongPassword, verifyPassword, DUMMY_PASSWORD_HASH } from "../lib/password.js";
import { normalizePhone, trimmedText } from "../lib/validation.js";
import { requireCsrfHeader } from "../middleware/csrf.js";
import { createRateLimit } from "../middleware/rateLimit.js";
import {
  createUserSession,
  requireUserSession,
  revokeOtherUserSessions,
  revokeUserSession,
} from "../middleware/userSession.js";
import { cohortWeekProgress } from "../repositories/courseContent.js";

const r = Router();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normalizeEmail = (value: unknown) =>
  String(value ?? "").trim().toLowerCase();
type UserIdentity = { id: number; email: string; fullName: string; phone: string };
const userIdentity = (user: UserIdentity) => ({
  id: user.id,
  email: user.email,
  fullName: user.fullName,
  phone: user.phone,
});
const registerLimit = createRateLimit(5, 15 * 60 * 1000);
const loginLimit = createRateLimit(
  10,
  15 * 60 * 1000,
  (req) => `${req.ip || ""}:${normalizeEmail(req.body?.email)}`,
  "Too many sign-in attempts. Please wait before trying again.",
);
const passwordLimit = createRateLimit(
  5,
  15 * 60 * 1000,
  (req) => `${req.ip || ""}:${normalizeEmail(req.body?.email)}`,
);

function getEnrollmentDetail(userId: number, enrollmentId: number) {
  const row = db
    .select({ enrollment: t.enrollments, course: t.courses })
    .from(t.enrollments)
    .innerJoin(t.courses, eq(t.enrollments.courseId, t.courses.id))
    .where(
      and(
        eq(t.enrollments.id, enrollmentId),
        eq(t.enrollments.userId, userId),
      ),
    )
    .get();
  if (!row) return null;
  const e = row.enrollment;
  const cohort = e.cohortId
    ? db.select().from(t.cohorts).where(eq(t.cohorts.id, e.cohortId)).get()
    : null;
  const weeks = e.cohortId
    ? cohortWeekProgress(e.id, e.cohortId).map((week) => ({
        id: week.key,
        title: week.title,
        topics: week.topics,
        completed: !!week.completedAt,
        unlockAt: week.unlockAt,
      }))
    : [];
  const completedWeeks = weeks.filter((week) => week.completed).length;
  return {
    id: e.id,
    reference: e.ref,
    course: {
      slug: row.course.slug,
      title: row.course.title,
    },
    cohort: cohort
      ? { id: cohort.id, label: cohort.label, startDate: cohort.startDate }
      : null,
    status: e.status,
    amount: e.amount,
    createdAt: e.createdAt,
    decidedAt: e.decidedAt,
    accessNote: e.accessNote,
    weeks,
    progress: {
      completedWeeks,
      totalWeeks: weeks.length,
      courseCompleted: weeks.length > 0 && completedWeeks === weeks.length,
    },
  };
}

r.post(
  "/register",
  registerLimit,
  requireCsrfHeader,
  (req, res) => {
    const body = req.body || {};
    const email = normalizeEmail(body.email);
    const fullName = trimmedText(body.fullName, 80);
    const phone = normalizePhone(body.phone);
    const password = body.password;
    const fields: Record<string, string> = {};
    if (fullName.length < 3) fields.fullName = "Enter your full name.";
    if (!emailPattern.test(email) || email.length > 120)
      fields.email = "Enter a valid email address.";
    if (!phone) fields.phone = "Enter a valid phone number.";
    if (!isStrongPassword(password))
      fields.password =
        "Use at least 10 characters with lowercase, uppercase, and a number.";
    if (Object.keys(fields).length)
      return res.status(400).json({ error: "Please fix the highlighted fields.", fields });
    if (db.select({ id: t.users.id }).from(t.users).where(eq(t.users.email, email)).get())
      return res.status(409).json({ error: "An account with this email already exists." });

    let user: { id: number; email: string; fullName: string; phone: string };
    try {
      user = db
        .insert(t.users)
        .values({
          email,
          passHash: hashPassword(password),
          fullName,
          phone: phone!,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })
        .returning({
          id: t.users.id,
          email: t.users.email,
          fullName: t.users.fullName,
          phone: t.users.phone,
        })
        .get();
    } catch (error) {
      if (
        error instanceof Error &&
        /unique constraint failed: users\.email/i.test(error.message)
      )
        return res.status(409).json({ error: "An account with this email already exists." });
      throw error;
    }
    createUserSession(res, user.id, req.ip || "");
    res.status(201).json({ user: userIdentity(user) });
  },
);

r.post("/login", loginLimit, requireCsrfHeader, (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const password = req.body?.password;
  const user = emailPattern.test(email)
    ? db.select().from(t.users).where(eq(t.users.email, email)).get()
    : undefined;
  if (!user || typeof password !== "string" || password.length > 200 ||
    !verifyPassword(password, user?.passHash ?? DUMMY_PASSWORD_HASH))
    return res.status(401).json({ error: "Email or password is incorrect." });
  createUserSession(res, user.id, req.ip || "");
  res.json({
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
    },
  });
});

r.post("/logout", requireCsrfHeader, requireUserSession, (req, res) => {
  revokeUserSession(req, res);
  res.json({ ok: true });
});

r.get("/me", requireUserSession, (req, res) => {
  res.json({ user: userIdentity(req.user!) });
});

r.patch("/me", requireCsrfHeader, requireUserSession, (req, res) => {
  const fullName =
    req.body?.fullName === undefined
      ? req.user!.fullName
      : trimmedText(req.body.fullName, 80);
  const phone =
    req.body?.phone === undefined ? req.user!.phone : normalizePhone(req.body.phone);
  const fields: Record<string, string> = {};
  if (fullName.length < 3) fields.fullName = "Enter your full name.";
  if (!phone) fields.phone = "Enter a valid phone number.";
  if (Object.keys(fields).length)
    return res.status(400).json({ error: "Please fix the highlighted fields.", fields });
  db.update(t.users)
    .set({ fullName, phone: phone!, updatedAt: Date.now() })
    .where(eq(t.users.id, req.user!.id))
    .run();
  res.json({ user: { ...req.user!, fullName, phone } });
});

r.post(
  "/password",
  requireCsrfHeader,
  requireUserSession,
  passwordLimit,
  (req, res) => {
    const currentPassword = req.body?.currentPassword;
    const newPassword = req.body?.newPassword;
    const user = db.select().from(t.users).where(eq(t.users.id, req.user!.id)).get();
    if (!user || typeof currentPassword !== "string" ||
      !verifyPassword(currentPassword, user.passHash))
      return res.status(400).json({ error: "Current password is incorrect." });
    if (!isStrongPassword(newPassword))
      return res.status(400).json({
        error: "Use at least 10 characters with lowercase, uppercase, and a number.",
      });
    db.update(t.users)
      .set({ passHash: hashPassword(newPassword), updatedAt: Date.now() })
      .where(eq(t.users.id, user.id))
      .run();
    revokeOtherUserSessions(user.id, req);
    res.json({ ok: true });
  },
);

r.get("/enrollments", requireUserSession, (req, res) => {
  const enrollments = db
    .select({
      enrollment: t.enrollments,
      course: t.courses,
      cohort: t.cohorts,
    })
    .from(t.enrollments)
    .innerJoin(t.courses, eq(t.enrollments.courseId, t.courses.id))
    .leftJoin(t.cohorts, eq(t.enrollments.cohortId, t.cohorts.id))
    .where(eq(t.enrollments.userId, req.user!.id))
    .orderBy(desc(t.enrollments.createdAt))
    .all()
    .map(({ enrollment, course, cohort }) => {
      const total =
        db
          .select({ n: sql<number>`count(*)` })
          .from(t.cohortWeeks)
          .where(eq(t.cohortWeeks.cohortId, enrollment.cohortId))
          .get()?.n ?? 0;
      const progress =
        db
          .select({ n: sql<number>`count(*)` })
          .from(t.weekProgress)
          .innerJoin(
            t.cohortWeeks,
            eq(t.weekProgress.cohortWeekId, t.cohortWeeks.id),
          )
          .where(
            and(
              eq(t.weekProgress.enrollmentId, enrollment.id),
              eq(t.cohortWeeks.cohortId, enrollment.cohortId),
            ),
          )
          .get()?.n ?? 0;
      return {
        id: enrollment.id,
        reference: enrollment.ref,
        status: enrollment.status,
        amount: enrollment.amount,
        createdAt: enrollment.createdAt,
        course: { title: course.title, slug: course.slug },
        cohort: cohort
          ? {
              id: cohort.id,
              label: cohort.label,
              startDate: cohort.startDate,
            }
          : null,
        progress: {
          completedWeeks: progress,
          totalWeeks: total,
          courseCompleted: total > 0 && progress === total,
        },
      };
    });
  res.json({ items: enrollments });
});

r.get("/enrollments/:id", requireUserSession, (req, res) => {
  const enrollmentId = Number(req.params.id);
  if (!Number.isSafeInteger(enrollmentId) || enrollmentId < 1)
    return res.status(404).json({ error: "Enrollment not found." });
  const detail = getEnrollmentDetail(req.user!.id, enrollmentId);
  if (!detail) return res.status(404).json({ error: "Enrollment not found." });
  res.json(detail);
});

r.patch(
  "/enrollments/:id/progress",
  requireCsrfHeader,
  requireUserSession,
  (req, res) => {
    const enrollmentId = Number(req.params.id);
    if (!Number.isSafeInteger(enrollmentId) || enrollmentId < 1)
      return res.status(404).json({ error: "Enrollment not found." });
    const detail = getEnrollmentDetail(req.user!.id, enrollmentId);
    if (!detail) return res.status(404).json({ error: "Enrollment not found." });
    if (detail.status !== "approved")
      return res.status(409).json({ error: "Progress is available after approval." });
    const weekId = req.body?.weekId;
    const completed = req.body?.completed;
    const week =
      typeof weekId === "string"
        ? db
            .select({
              cohortWeekId: t.cohortWeeks.id,
              unlockAt: t.cohortWeeks.unlockAt,
            })
            .from(t.cohortWeeks)
            .innerJoin(
              t.courseWeeks,
              eq(t.cohortWeeks.courseWeekId, t.courseWeeks.id),
            )
            .innerJoin(t.enrollments, eq(t.enrollments.cohortId, t.cohortWeeks.cohortId))
            .where(
              and(
                eq(t.enrollments.id, detail.id),
                eq(t.courseWeeks.key, weekId),
              ),
            )
            .get()
        : undefined;
    if (!week || typeof completed !== "boolean")
      return res.status(400).json({ error: "Choose a valid course week." });
    if (completed && week.unlockAt && Date.parse(week.unlockAt) > Date.now())
      return res.status(409).json({ error: "This week is not unlocked yet." });
    if (completed) {
      db.insert(t.weekProgress)
        .values({
          enrollmentId: detail.id,
          cohortWeekId: week.cohortWeekId,
          completedAt: Date.now(),
        })
        .onConflictDoNothing()
        .run();
    } else {
      db.delete(t.weekProgress)
        .where(
          and(
            eq(t.weekProgress.enrollmentId, detail.id),
            eq(t.weekProgress.cohortWeekId, week.cohortWeekId),
          ),
        )
        .run();
    }
    res.json(getEnrollmentDetail(req.user!.id, detail.id));
  },
);

r.get("/notifications", requireUserSession, (req, res) => {
  const items = db
    .select()
    .from(t.notifications)
    .where(eq(t.notifications.userId, req.user!.id))
    .orderBy(desc(t.notifications.createdAt))
    .limit(100)
    .all();
  const unreadCount =
    db
      .select({ n: sql<number>`count(*)` })
      .from(t.notifications)
      .where(
        and(
          eq(t.notifications.userId, req.user!.id),
          sql`${t.notifications.readAt} IS NULL`,
        ),
      )
      .get()?.n ?? 0;
  res.json({ items, unreadCount });
});

r.post(
  "/notifications/:id/read",
  requireCsrfHeader,
  requireUserSession,
  (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1)
      return res.status(404).json({ error: "Notification not found." });
    const updated = db.update(t.notifications)
      .set({ readAt: Date.now() })
      .where(
        and(
          eq(t.notifications.id, id),
          eq(t.notifications.userId, req.user!.id),
        ),
      )
      .returning({ id: t.notifications.id })
      .get();
    if (!updated) return res.status(404).json({ error: "Notification not found." });
    res.json({ ok: true });
  },
);

r.post(
  "/notifications/read-all",
  requireCsrfHeader,
  requireUserSession,
  (req, res) => {
    db.update(t.notifications)
      .set({ readAt: Date.now() })
      .where(
        and(
          eq(t.notifications.userId, req.user!.id),
          sql`${t.notifications.readAt} IS NULL`,
        ),
      )
      .run();
    res.json({ ok: true });
  },
);

export default r;
