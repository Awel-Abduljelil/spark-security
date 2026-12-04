import type { Router } from "express";
import { asc, desc, eq, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { findCourseBySlug as courseBySlug } from "../../repositories/course.js";
import { bad, log, count } from "./shared.js";
import { courseValues, courseView } from "./course-support.js";
import { replaceCourseContent } from "../../repositories/courseContent.js";
export function mountCourses(r: Router) {
  r.get("/courses", (_q, s) =>
    s.json(
      db
        .select()
        .from(t.courses)
        .orderBy(asc(t.courses.sort), desc(t.courses.id))
        .all()
        .map((c) => ({
          slug: c.slug,
          title: c.title,
          level: c.level,
          status: c.status,
          language: c.language || "en",
          sortOrder: c.sort,
          updatedAt: c.updatedAt,
          cohortCount:
            db
              .select({ n: sql<number>`count(*)` })
              .from(t.cohorts)
              .where(eq(t.cohorts.courseId, c.id))
              .get()?.n ?? 0,
          enrollmentCount: count(eq(t.enrollments.courseId, c.id)),
        })),
    ),
  );
  r.get("/courses/:slug", (q, s) => {
    const c = courseBySlug(q.params.slug);
    c ? s.json(courseView(c)) : bad(s, "Course not found.", 404);
  });
  r.post("/courses", (q: any, s) => {
    const p = courseValues(q.body);
    if ("error" in p) return bad(s, p.error ?? "Invalid course.");
    if (courseBySlug(p.value.slug))
      return bad(s, "A course with that slug already exists.", 409);
    const now = Date.now(),
      c = db
        .insert(t.courses)
        .values({ ...p.value, createdAt: now, updatedAt: now })
        .returning()
        .get();
    replaceCourseContent(c.id, p.content, p.instructorIds, p.skills);
    log(
      q,
      "course_created",
      `courses:${c.id}`,
      `${c.title} (language: ${c.language})`,
    );
    s.status(201).json(courseView(courseBySlug(String(c.slug))));
  });
  r.patch("/courses/:slug", (q: any, s) => {
    const old = courseBySlug(q.params.slug);
    if (!old) return bad(s, "Course not found.", 404);
    const merged = { ...courseView(old), ...q.body, slug: old.slug };
    if (q.body?.content) merged.content = { ...courseView(old).content, ...q.body.content };
    const p = courseValues(merged, old.slug);
    if ("error" in p) return bad(s, p.error ?? "Invalid course.");
    db.update(t.courses)
      .set({ ...p.value, updatedAt: Date.now() })
      .where(eq(t.courses.id, old.id))
      .run();
    replaceCourseContent(old.id, p.content, p.instructorIds, p.skills);
    log(q, "course_updated", `courses:${old.id}`, old.title);
    if (p.value.language !== old.language)
      log(
        q,
        "course_language_updated",
        `courses:${old.id}`,
        `${old.language} -> ${p.value.language}`,
      );
    s.json(courseView(courseBySlug(String(old.slug))));
  });
  r.delete("/courses/:slug", (q: any, s) => {
    const c = courseBySlug(q.params.slug);
    if (!c) return bad(s, "Course not found.", 404);
    if (count(eq(t.enrollments.courseId, c.id)))
      return bad(
        s,
        "This course has enrollments. Archive it instead of deleting.",
        409,
      );
    db.delete(t.cohorts).where(eq(t.cohorts.courseId, c.id)).run();
    db.delete(t.courses).where(eq(t.courses.id, c.id)).run();
    log(q, "course_deleted", `courses:${c.id}`, c.title);
    s.json({ ok: true });
  });
}
