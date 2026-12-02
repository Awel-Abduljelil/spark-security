import type { Router } from "express";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { bad, log, count, short } from "./shared.js";
import { courseOutput, courseSave, cleanArray, courseProps } from "./course-support.js";
export function mountCourses(r: Router) {
  r.get("/courses", (_q, s) =>
    s.json(
      db
        .select()
        .from(t.courses)
        .orderBy(asc(t.courses.sort), desc(t.courses.id))
        .all()
        .map(courseOutput),
    ),
  );
  r.post("/courses", (q: any, s) => {
    const p = courseSave(q.body);
    if (p.error) return bad(s, p.error, p.error.includes("exists") ? 409 : 400);
    const values = { ...p.value, createdAt: Date.now(), updatedAt: Date.now() };
    const c = db.insert(t.courses).values(values).returning().get();
    log(q, "courses_created", `courses:${c.id}`, c.title);
    s.json(courseOutput(c));
  });
  r.put("/courses/:id", (q: any, s) => {
    const id = Number(q.params.id),
      p = courseSave(q.body, id);
    if (p.error) return bad(s, p.error, p.error.includes("exists") ? 409 : 400);
    const old = db.select().from(t.courses).where(eq(t.courses.id, id)).get();
    if (!old) return bad(s, "Not found", 404);
    db.update(t.courses)
      .set({ ...p.value, updatedAt: Date.now() })
      .where(eq(t.courses.id, id))
      .run();
    log(q, "courses_updated", `courses:${id}`, p.value.title);
    s.json(
      courseOutput(db.select().from(t.courses).where(eq(t.courses.id, id)).get()),
    );
  });
  r.delete("/courses/:id", (q: any, s) => {
    const id = Number(q.params.id);
    if (count(t.enrollments, eq(t.enrollments.courseId, id)))
      return bad(
        s,
        "This course has enrollments. Archive it instead of deleting.",
        409,
      );
    db.delete(t.courses).where(eq(t.courses.id, id)).run();
    log(q, "courses_deleted", `courses:${id}`);
    s.json({ ok: true });
  });
}
