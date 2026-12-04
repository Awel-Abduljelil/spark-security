import { and, eq, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { parseJsonList as parseJ } from "../../lib/validation.js";
import { short } from "./shared.js";
import { readCourseContent, replaceCourseContent } from "../../repositories/courseContent.js";

export function cleanArray(v: any) {
  return (Array.isArray(v) ? v : String(v || "").split("\n"))
    .map((x: any) => String(x).trim())
    .filter(Boolean)
    .slice(0, 60);
}

export function courseOutput(c: any) {
  const content = readCourseContent(c.id);
  return {
    ...c,
    enrollment_open: undefined,
    content_json: undefined,
    objectives: content.outcomes,
    topics: content.weeks.flatMap((week) => week.topics),
    prereqs: content.requirements,
    audience: content.audience,
    skills: content.skills,
    created_at: c.createdAt,
    updated_at: c.updatedAt,
  };
}

export function courseSave(body: any, id?: number) {
  const v: any = {
    title: short(body.title, 140),
    slug: short(body.slug, 80).toLowerCase(),
    status: short(body.status, 12),
    short: short(body.short, 300),
    description: short(body.description, 8000),
    level: short(body.level, 20),
    duration: short(body.duration, 60),
    format: short(body.format, 120),
    cover: short(body.cover, 300),
    sort: Math.trunc(Number(body.sort || 0)),
    sessions: Math.trunc(Number(body.sessions || 0)),
    labs: Math.trunc(Number(body.labs || 0)),
    tag: short(body.tag, 60),
    language: short(body.language || "en", 2),
    cohortsPerYear:
      body.cohortsPerYear == null || body.cohortsPerYear === ""
        ? null
        : Math.trunc(Number(body.cohortsPerYear)),
  };
  if (!v.title || !v.slug) return { error: "title and slug are required" };
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v.slug))
    return {
      error: "Slug may contain lower-case letters, numbers, and hyphens only.",
    };
  if (!["draft", "published", "archived"].includes(v.status))
    return { error: "Invalid status." };
  if (!["Beginner", "Intermediate", "Advanced"].includes(v.level))
    return { error: "Invalid level." };
  for (const k of ["sort", "sessions", "labs"])
    if (!Number.isSafeInteger(v[k]) || v[k] < 0)
      return { error: `Invalid ${k} value.` };
  if (
    v.cohortsPerYear != null &&
    (!Number.isSafeInteger(v.cohortsPerYear) || v.cohortsPerYear < 0)
  )
    return { error: "Invalid cohortsPerYear value." };
  if (!["en", "om", "am"].includes(v.language))
    return { error: "Language must be en, om, or am." };
  if (
    db
      .select()
      .from(t.courses)
      .where(
        and(
          eq(t.courses.slug, v.slug),
          id ? sql`${t.courses.id} <> ${id}` : sql`1=1`,
        ),
      )
      .limit(1)
      .get()
  )
    return { error: "A course with that slug already exists." };

  const existing = id
    ? db.select().from(t.courses).where(eq(t.courses.id, id)).get()
    : null;
  const existingContent = existing ? readCourseContent(existing.id) : null;
  const outcomes = body.objectives ? cleanArray(body.objectives) : existingContent?.outcomes ?? [];
  const requirements = body.prereqs ? cleanArray(body.prereqs) : existingContent?.requirements ?? [];
  const audience = body.audience ? cleanArray(body.audience) : existingContent?.audience ?? [];
  const skills = body.skills ? cleanArray(body.skills) : existingContent?.skills ?? [];
  let weeks = existingContent?.weeks ?? [];
  if (body.content != null) {
    try {
      const parsed = typeof body.content === "string" ? JSON.parse(body.content) : body.content;
      if (Array.isArray(parsed?.weeks))
        weeks = parsed.weeks.map((week: any, i: number) => ({
          id: String(week.id || `week-${i + 1}`).trim().slice(0, 80) || `week-${i + 1}`,
          title: short(week.title, 160),
          topics: cleanArray(week.topics),
        }));
      if (Array.isArray(parsed?.outcomes)) outcomes.splice(0, outcomes.length, ...cleanArray(parsed.outcomes));
      if (Array.isArray(parsed?.requirements)) requirements.splice(0, requirements.length, ...cleanArray(parsed.requirements));
      if (Array.isArray(parsed?.audience)) audience.splice(0, audience.length, ...cleanArray(parsed.audience));
    } catch {
      return { error: "Invalid content JSON." };
    }
  } else if (body.topics) {
    const topics = cleanArray(body.topics);
    weeks = topics.length ? [{ id: "week-1", title: "Course topics", topics }] : [];
  }

  const instructorIds = Array.isArray(body.instructorIds)
    ? body.instructorIds
        .map((id: any) => Number(id))
        .filter((id: number) => Number.isSafeInteger(id) && id > 0)
    : existingContent?.instructors.map((i) => i.id) ?? [];
  return {
    value: v,
    content: { outcomes, weeks, requirements, audience },
    instructorIds,
    skills,
  };
}

export function saveCourseContent(courseId: number, parsed: ReturnType<typeof courseSave>) {
  if ("error" in parsed || !parsed.content) return;
  replaceCourseContent(courseId, parsed.content, parsed.instructorIds, parsed.skills);
}
