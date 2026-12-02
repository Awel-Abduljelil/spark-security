import type { Router } from "express";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { findCourseBySlug as courseBySlug } from "../../repositories/course.js";
import { countApprovedSeats as cohortSeats } from "../../repositories/cohort.js";
import { avail, card, detail } from "../../lib/courseQueries.js";
export function mountAppCourses(r: Router) {
  r.get("/courses", (q, s) => {
    const language = q.query.lang === undefined ? "en" : q.query.lang;
    if (typeof language !== "string" || !["en", "om", "am"].includes(language))
      return s.status(400).json({ error: "Language must be en, om, or am." });
    const rows = db
      .select()
      .from(t.courses)
      .where(
        language === "om"
          ? and(
              eq(t.courses.status, "published"),
              inArray(t.courses.language, ["en", "om"]),
            )
          : language === "am"
            ? and(
                eq(t.courses.status, "published"),
                inArray(t.courses.language, ["en", "am"]),
              )
            : eq(t.courses.status, "published"),
      )
      .orderBy(asc(t.courses.sort), desc(t.courses.id))
      .all();
    s.json(rows.map(card));
  });
  r.get("/courses/:slug", (q, s) => {
    const c = db
      .select()
      .from(t.courses)
      .where(
        and(eq(t.courses.slug, q.params.slug), eq(t.courses.status, "published")),
      )
      .get();
    c
      ? s.json(detail(c))
      : s.status(404).json({ error: "Course was not found." });
  });
  r.get("/cohorts/:slug", (q, s) => {
    const course = courseBySlug(q.params.slug);
    if (!course || course.status !== "published")
      return s.status(404).json({ error: "Cohort was not found." });
    const c = db
      .select()
      .from(t.cohorts)
      .where(and(eq(t.cohorts.courseId, course.id), eq(t.cohorts.isOpen, 1)))
      .orderBy(asc(t.cohorts.startDate), asc(t.cohorts.id))
      .all()
      .find(avail);
    if (!c) return s.status(404).json({ error: "Cohort was not found." });
    s.json({
      id: c.id,
      courseSlug: q.params.slug,
      startDate: c.startDate ?? "",
      label: c.label,
      totalSeats: c.totalSeats,
      seatsLeft:
        c.totalSeats === 0 ? 0 : Math.max(0, c.totalSeats - cohortSeats(c.id)),
      priceEtb: c.priceEtb,
      schedule: c.schedule,
    });
  });
}
