import { and, eq, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { parseJsonList as parseJ } from "../../lib/validation.js";
import { normalizeWeekIds } from "../../lib/courseContent.js";
import { short } from "./shared.js";

export function cleanArray(v: any) {
  return JSON.stringify(
    (Array.isArray(v) ? v : String(v || "").split("\n"))
      .map((x: any) => String(x).trim())
      .filter(Boolean)
      .slice(0, 60),
  );
}
export const courseProps = [
  "title",
  "slug",
  "status",
  "short",
  "description",
  "level",
  "duration",
  "format",
  "instructor",
  "schedule",
  "cover",
  "price",
  "discount",
  "seats",
  "deadline",
  "enrollmentOpen",
  "objectives",
  "topics",
  "prereqs",
  "audience",
  "sort",
  "sessions",
  "labs",
  "tag",
  "skills",
  "contentJson",
  "language",
  "cohortsPerYear",
];
export function courseOutput(c: any) {
  return {
    ...c,
    enrollment_open: c.enrollmentOpen,
    content_json: c.contentJson,
    created_at: c.createdAt,
    updated_at: c.updatedAt,
    skills: parseJ(c.skills),
    objectives: parseJ(c.objectives),
    topics: parseJ(c.topics),
    prereqs: parseJ(c.prereqs),
    audience: parseJ(c.audience),
  };
}
export function courseSave(body: any, id?: number) {
  const v: any = {};
  for (const k of courseProps) {
    if (
      [
        "price",
        "discount",
        "seats",
        "sort",
        "sessions",
        "labs",
        "cohortsPerYear",
      ].includes(k)
    ) {
      const nullable = ["discount", "seats", "cohortsPerYear"].includes(k);
      const n =
        body[k] == null || body[k] === ""
          ? nullable
            ? null
            : 0
          : Math.trunc(Number(body[k]));
      v[k] = Number.isFinite(n) ? n : null;
    } else if (["enrollmentOpen"].includes(k)) v[k] = body[k] ? 1 : 0;
    else if (
      ["objectives", "topics", "prereqs", "audience", "skills"].includes(k)
    )
      v[k] = cleanArray(body[k]);
    else if (k === "contentJson")
      v[k] = JSON.stringify(normalizeWeekIds(body.content ?? {}));
    else
      v[k] = short(
        body[k],
        {
          title: 140,
          slug: 80,
          status: 12,
          short: 300,
          description: 8000,
          level: 20,
          duration: 60,
          format: 120,
          instructor: 120,
          schedule: 200,
          cover: 300,
          deadline: 10,
          tag: 60,
          language: 2,
        }[k] || 120,
      );
  }
  if (!v.title || !v.slug) return { error: "title and slug are required" };
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v.slug))
    return {
      error: "Slug may contain lower-case letters, numbers, and hyphens only.",
    };
  if (!["draft", "published", "archived"].includes(v.status))
    return { error: "Invalid status." };
  if (!["Beginner", "Intermediate", "Advanced"].includes(v.level))
    return { error: "Invalid level." };
  if (v.price == null || v.price < 0)
    return { error: "Price must be zero or more." };
  for (const k of [
    "price",
    "discount",
    "seats",
    "sort",
    "sessions",
    "labs",
    "cohortsPerYear",
  ]) {
    const raw = body[k];
    if (
      raw != null &&
      raw !== "" &&
      !Number.isSafeInteger(Math.trunc(Number(raw)))
    )
      return { error: `Invalid ${k} value.` };
  }
  for (const k of ["sort", "sessions", "labs", "cohortsPerYear"])
    if (v[k] != null && v[k] < 0)
      return { error: `Invalid ${k} value.` };
  if (v.discount != null && (v.discount < 0 || v.discount >= v.price))
    return { error: "Discount price must be lower than the original price." };
  if (v.seats != null && v.seats < 1)
    return { error: "Seats must be at least 1." };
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
  return { value: v };
}
