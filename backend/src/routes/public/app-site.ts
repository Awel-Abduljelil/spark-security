import type { Router } from "express";
import { asc, eq } from "drizzle-orm";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { getSettings } from "../../repositories/settings.js";
import { mentorRows } from "../../lib/courseQueries.js";
export function mountAppSite(r: Router) {
  r.get("/site", (_q, s) => {
    const settings = getSettings();
    delete settings.group_instructions;
    s.json({
      settings,
      mentors: mentorRows(),
      faqs: db
        .select({ question: t.faqs.question, answer: t.faqs.answer })
        .from(t.faqs)
        .where(eq(t.faqs.published, 1))
        .orderBy(asc(t.faqs.sort), asc(t.faqs.id))
        .all(),
    });
  });
}
