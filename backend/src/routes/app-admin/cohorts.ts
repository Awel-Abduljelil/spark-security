import type { Router } from "express";
import { and, asc, eq } from "drizzle-orm";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { findCourseBySlug as courseBySlug } from "../../repositories/course.js";
import { bad, log } from "./shared.js";
import { cohortQuery, cohortView } from "./enrollment-support.js";
import { syncCohortWeeks } from "../../repositories/courseContent.js";

export function mountCohorts(r: Router) {
  r.get("/cohorts", (q, s) => {
    const filter = q.query.courseSlug
      ? eq(t.courses.slug, String(q.query.courseSlug).slice(0, 80))
      : undefined;
    const rows = db
      .select({ cohort: t.cohorts, courseSlug: t.courses.slug })
      .from(t.cohorts)
      .innerJoin(t.courses, eq(t.cohorts.courseId, t.courses.id))
      .where(filter)
      .orderBy(asc(t.cohorts.startDate), asc(t.cohorts.id))
      .all();
    s.json(
      rows
        .filter(
          (x) =>
            (q.query.isOpen !== "true" && q.query.isOpen !== "false") ||
            !!x.cohort.isOpen === (q.query.isOpen === "true"),
        )
        .map((x) => cohortView({ ...x.cohort, course_slug: x.courseSlug })),
    );
  });

  r.post("/cohorts", (q: any, s) => {
    const b = q.body || {},
      course = courseBySlug(String(b.courseSlug || "")),
      date = String(b.startDate || ""),
      seats = Number(b.totalSeats),
      price = Number(b.priceEtb);
    if (!course || course.status === "archived")
      return bad(s, "Choose an existing, non-archived course.");
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      new Date(date + "T00:00:00.000Z").toISOString?.().slice(0, 10) !== date
    )
      return bad(s, "Enter a valid cohort start date.");
    if (!Number.isInteger(seats) || seats < 0 || seats > 500)
      return bad(s, "Seats must be an integer from 0 to 500.");
    if (!Number.isInteger(price) || price < 0 || price > 1000000)
      return bad(s, "Price must be an integer from 0 to 1,000,000 ETB.");
    const id = db
      .insert(t.cohorts)
      .values({
        courseId: course.id,
        label:
          String(b.label || "")
            .trim()
            .slice(0, 120) || null,
        startDate: date,
        deadline:
          b.deadline == null || String(b.deadline).trim() === ""
            ? null
            : String(b.deadline).trim().slice(0, 10),
        totalSeats: seats,
        priceEtb: price,
        schedule:
          String(b.schedule || "")
            .trim()
            .slice(0, 200) || null,
        isOpen: b.isOpen === false ? 0 : 1,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
      .returning({ id: t.cohorts.id })
      .get().id;
    syncCohortWeeks(id, course.id);
    log(q, "cohort_created", `cohorts:${id}`, course.slug);
    s.status(201).json(cohortView(cohortQuery(id)));
  });

  r.patch("/cohorts/:id", (q: any, s) => {
    const id = Number(q.params.id),
      old = cohortQuery(id);
    if (!old) return bad(s, "Cohort not found.", 404);
    const b = q.body || {},
      course = courseBySlug(String(b.courseSlug ?? old.course_slug)),
      seats = b.totalSeats === undefined ? old.totalSeats : Number(b.totalSeats),
      price =
        b.priceEtb === undefined
          ? old.priceEtb
          : b.priceEtb === null
            ? null
            : Number(b.priceEtb),
      date = String(b.startDate ?? old.startDate ?? "");
    if (!course || course.status === "archived")
      return bad(s, "Choose an existing, non-archived course.");
    if (!Number.isInteger(seats) || seats < 0 || seats > 500)
      return bad(s, "Seats must be an integer from 0 to 500.");
    if (
      price !== null &&
      (!Number.isInteger(price) || price < 0 || price > 1000000)
    )
      return bad(s, "Price must be an integer from 0 to 1,000,000 ETB.");
    if (course.id !== old.courseId) {
      const hasEnrollments = db
        .select({ id: t.enrollments.id })
        .from(t.enrollments)
        .where(eq(t.enrollments.cohortId, id))
        .limit(1)
        .get();
      if (hasEnrollments)
        return bad(s, "Cannot change the course of a cohort with enrollments.", 409);
    }
    db.update(t.cohorts)
      .set({
        courseId: course.id,
        startDate: date || null,
        deadline:
          b.deadline === undefined
            ? old.deadline
            : b.deadline == null || String(b.deadline).trim() === ""
              ? null
              : String(b.deadline).trim().slice(0, 10),
        totalSeats: seats,
        priceEtb: price,
        label:
          b.label === undefined
            ? old.label
            : String(b.label || "").slice(0, 120) || null,
        schedule:
          b.schedule === undefined
            ? old.schedule
            : String(b.schedule || "").slice(0, 200) || null,
        isOpen: b.isOpen === undefined ? old.isOpen : b.isOpen ? 1 : 0,
        updatedAt: Date.now(),
      })
      .where(eq(t.cohorts.id, id))
      .run();
    syncCohortWeeks(id, course.id);
    log(q, "cohort_updated", `cohorts:${id}`, course.slug);
    s.json(cohortView(cohortQuery(id)));
  });

  r.delete("/cohorts/:id", (q, s) => {
    const id = Number(q.params.id),
      cohort = cohortQuery(id);
    if (!cohort) return bad(s, "Cohort not found.", 404);
    if (
      db
        .select()
        .from(t.enrollments)
        .where(eq(t.enrollments.cohortId, id))
        .limit(1)
        .get()
    )
      return bad(s, "This cohort has enrollments and cannot be deleted.", 409);
    db.delete(t.cohorts).where(eq(t.cohorts.id, id)).run();
    log(q, "cohort_deleted", `cohorts:${id}`, cohort.course_slug);
    s.json({ ok: true });
  });
}
