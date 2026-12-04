import { and, desc, eq, inArray, like, or, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { countApprovedSeats as cohortSeats } from "../../repositories/cohort.js";
import { statusFromDb, statusToDb } from "./shared.js";

export function cohortQuery(id: number) {
  const c = db
    .select({ cohort: t.cohorts, courseSlug: t.courses.slug })
    .from(t.cohorts)
    .innerJoin(t.courses, eq(t.cohorts.courseId, t.courses.id))
    .where(eq(t.cohorts.id, id))
    .get();
  return c ? { ...c.cohort, course_slug: c.courseSlug } : null;
}
export function cohortView(c: any) {
  const rows = db
      .select({ status: t.enrollments.status, n: sql<number>`count(*)` })
      .from(t.enrollments)
      .where(eq(t.enrollments.cohortId, c.id))
      .groupBy(t.enrollments.status)
      .all(),
    counts: any = { pending: 0, verified: 0, rejected: 0 };
  for (const x of rows) counts[statusFromDb(x.status)] = x.n;
  return {
    id: c.id,
    courseSlug: c.course_slug,
    label: c.label,
    startDate: c.startDate ?? "",
    deadline: c.deadline ?? null,
    totalSeats: c.totalSeats,
    priceEtb: c.priceEtb,
    schedule: c.schedule,
    isOpen: !!c.isOpen,
    counts,
    seatsLeft:
      c.totalSeats === 0 ? 0 : Math.max(0, c.totalSeats - counts.verified),
  };
}
export function enrollmentView(e: any) {
  const cohort = e.cohortId ? cohortQuery(e.cohortId) : null;
  const dup = !!db
    .select({ id: t.enrollments.id })
    .from(t.enrollments)
    .where(
      and(
        sql`${t.enrollments.id} <> ${e.id}`,
        eq(t.enrollments.courseId, e.courseId),
        eq(t.enrollments.phone, e.phone),
        inArray(t.enrollments.status, ["pending", "approved"]),
      ),
    )
    .limit(1)
    .get();
  return {
    id: e.id,
    cohortId: e.cohortId ?? 0,
    courseSlug: e.courseSlug,
    startDate: cohort?.startDate ?? "",
    totalSeats: cohort?.totalSeats ?? 0,
    isOpen: !!cohort?.isOpen,
    fullName: e.fullName,
    email: e.email,
    phone: e.phone,
    telegram: e.telegram,
    receiptType: e.receiptType,
    receiptRef:
      e.receiptType === "upload"
        ? `/api/admin/enrollments/${e.id}/receipt`
        : e.receiptType === "link"
          ? e.receiptLink
          : null,
    status: statusFromDb(e.status),
    createdAt: e.createdAt,
    rejectionReason: e.rejectReason,
    adminNote: e.adminNote,
    accessNote: e.accessNote,
    telegramInvited: !!e.telegramInvited,
    reviewedAt: e.decidedAt,
    possibleDuplicate: dup,
    createdByAdmin: !!e.createdByAdmin,
  };
}
export function getEnrollment(id: number) {
  const row = db
    .select({ enrollment: t.enrollments, courseSlug: t.courses.slug })
    .from(t.enrollments)
    .innerJoin(t.courses, eq(t.enrollments.courseId, t.courses.id))
    .where(eq(t.enrollments.id, id))
    .get();
  return row ? { ...row.enrollment, courseSlug: row.courseSlug } : null;
}
export function enrollmentWhere(query: any) {
  const conditions: any[] = [];
  if (["pending", "verified", "rejected"].includes(query.status))
    conditions.push(eq(t.enrollments.status, statusToDb(query.status)));
  if (query.courseSlug)
    conditions.push(eq(t.courses.slug, String(query.courseSlug).slice(0, 80)));
  if (Number(query.cohortId) > 0)
    conditions.push(eq(t.enrollments.cohortId, Number(query.cohortId)));
  if (query.q) {
    const pattern = `%${String(query.q).slice(0, 50)}%`;
    conditions.push(
      or(
        ...[
          t.enrollments.fullName,
          t.enrollments.email,
          t.enrollments.phone,
          t.enrollments.username,
          t.enrollments.ref,
          t.enrollments.telegram,
        ].map((col) => like(col, pattern)),
      )!,
    );
  }
  return conditions.length ? and(...conditions) : undefined;
}
export function atCapacity(c: any) {
  return c.totalSeats !== 0 && cohortSeats(c.id) >= c.totalSeats;
}

export const enrollQuery = (query: any) =>
  db
    .select({ enrollment: t.enrollments, courseSlug: t.courses.slug })
    .from(t.enrollments)
    .innerJoin(t.courses, eq(t.enrollments.courseId, t.courses.id))
    .where(enrollmentWhere(query))
    .orderBy(desc(t.enrollments.id));
