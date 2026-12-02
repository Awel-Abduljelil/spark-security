import type { Router } from "express";
import { asc, desc, eq, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { count } from "./shared.js";
import { cohortView } from "./enrollment-support.js";
export function mountDashboard(r: Router) {
  r.get("/summary", (_q, s) => {
    const cohorts = db
      .select({ cohort: t.cohorts, courseSlug: t.courses.slug })
      .from(t.cohorts)
      .innerJoin(t.courses, eq(t.cohorts.courseId, t.courses.id))
      .orderBy(asc(t.cohorts.startDate), asc(t.cohorts.id))
      .all()
      .map((x) => cohortView({ ...x.cohort, course_slug: x.courseSlug }));
    s.json({
      pending: count(eq(t.enrollments.status, "pending")),
      verified: count(eq(t.enrollments.status, "approved")),
      rejected: count(eq(t.enrollments.status, "rejected")),
      cohorts,
    });
  });
}
