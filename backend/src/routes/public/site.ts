import type { Router } from "express";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { getSettings } from "../../repositories/settings.js";
import { legacyCourse, mentorRows } from "../../lib/courseQueries.js";
export function mountSite(r: Router) {
  r.get("/health", (_q, s) => s.json({ ok: true }));
  r.get("/site", (_q, s) => {
    const settings = getSettings();
    delete settings.group_instructions;
    s.json({
      settings,
      courses: db
        .select()
        .from(t.courses)
        .where(eq(t.courses.status, "published"))
        .orderBy(asc(t.courses.sort), desc(t.courses.id))
        .all()
        .map(legacyCourse),
      mentors: mentorRows(),
      faqs: db
        .select({ question: t.faqs.question, answer: t.faqs.answer })
        .from(t.faqs)
        .where(eq(t.faqs.published, 1))
        .orderBy(asc(t.faqs.sort), asc(t.faqs.id))
        .all(),
    });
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
      ? s.json(legacyCourse(c))
      : s.status(404).json({ error: "Course not found" });
  });
  r.get("/payment-methods", (_q, s) =>
    s.json({
      methods: db
        .select({
          type: t.paymentMethods.type,
          bank: t.paymentMethods.bank,
          holder: t.paymentMethods.holder,
          number: t.paymentMethods.number,
          notes: t.paymentMethods.notes,
        })
        .from(t.paymentMethods)
        .where(eq(t.paymentMethods.active, 1))
        .orderBy(asc(t.paymentMethods.sort), asc(t.paymentMethods.id))
        .all(),
      reference: getSettings().payment_reference,
    }),
  );
}
