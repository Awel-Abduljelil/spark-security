import { parseJsonList as parseJ } from "../../lib/validation.js";
import { normalizeWeekIds } from "../../lib/courseContent.js";

export function contentOf(c: any) {
  try {
    const x = JSON.parse(c.contentJson || "{}");
    if (
      ["outcomes", "weeks", "requirements", "audience", "instructors"].every(
        (k) => Array.isArray(x[k]),
      )
    )
      return normalizeWeekIds(x);
  } catch {}
  const topics = parseJ(c.topics);
  return {
    outcomes: parseJ(c.objectives),
    weeks: topics.length
      ? [{ id: "week-1", title: "Course topics", topics }]
      : [],
    requirements: parseJ(c.prereqs),
    audience: parseJ(c.audience),
    instructors: c.instructor
      ? [{ name: c.instructor, role: "Instructor", bio: "" }]
      : [],
  };
}
export function courseView(c: any) {
  return {
    slug: c.slug,
    title: c.title,
    level: c.level,
    status: c.status,
    sortOrder: c.sort,
    updatedAt: c.updatedAt,
    createdAt: c.createdAt,
    duration: c.duration ?? "",
    sessions: c.sessions ?? 0,
    labs: c.labs ?? 0,
    tag: c.tag || null,
    description: c.description || "",
    cover: c.cover || null,
    skills: parseJ(c.skills),
    content: contentOf(c),
    platform: c.format || null,
    language: c.language || "en",
    cohortsPerYear: c.cohortsPerYear ?? null,
  };
}
export function validContent(c: any) {
  if (
    !c ||
    !Array.isArray(c.outcomes) ||
    !Array.isArray(c.weeks) ||
    !Array.isArray(c.requirements) ||
    !Array.isArray(c.audience) ||
    !Array.isArray(c.instructors)
  )
    return false;
  const list = (x: any) =>
    Array.isArray(x) && x.length <= 60 && x.every((y) => typeof y === "string");
  return (
    list(c.outcomes) &&
    list(c.requirements) &&
    list(c.audience) &&
    c.weeks.every(
      (w: any) =>
        w &&
        (w.id == null || (typeof w.id === "string" && w.id.trim().length <= 80)) &&
        typeof w.title === "string" &&
        list(w.topics),
    ) &&
    c.instructors.every(
      (i: any) =>
        i &&
        typeof i.name === "string" &&
        typeof i.role === "string" &&
        typeof i.bio === "string" &&
        (i.photo == null || typeof i.photo === "string"),
    )
  );
}
export function courseValues(input: any, slug?: string) {
  const content = input.content;
  if (
    !validContent(content) ||
    !Array.isArray(input.skills) ||
    input.skills.length > 60
  )
    return { error: "Enter valid course content and skills." };
  const normalizedContent = normalizeWeekIds(content);
  if (
    new Set(normalizedContent.weeks.map((week: { id: string }) => week.id))
      .size !== normalizedContent.weeks.length
  )
    return { error: "Course week IDs must be unique." };
  const v: any = {
    title: String(input.title || "")
      .trim()
      .slice(0, 140),
    slug: String(slug ?? input.slug ?? "")
      .trim()
      .toLowerCase()
      .slice(0, 80),
    status: input.status ?? "draft",
    short: String(input.description || "")
      .trim()
      .slice(0, 300),
    description: String(input.description || "")
      .trim()
      .slice(0, 8000),
    cover: String(input.cover || "")
      .trim()
      .slice(0, 500),
    level: input.level,
    duration: String(input.duration || "")
      .trim()
      .slice(0, 60),
    format: String(input.platform || "")
      .trim()
      .slice(0, 120),
    instructor: content.instructors[0]?.name || "",
    objectives: JSON.stringify(content.outcomes),
    topics: JSON.stringify(content.weeks.flatMap((w: any) => w.topics)),
    prereqs: JSON.stringify(content.requirements),
    audience: JSON.stringify(content.audience),
    contentJson: JSON.stringify(normalizedContent),
    sessions: Number(input.sessions) || 0,
    labs: Number(input.labs) || 0,
    tag: String(input.tag || "")
      .trim()
      .slice(0, 60),
    skills: JSON.stringify(input.skills),
    language: input.language ?? "en",
    cohortsPerYear:
      input.cohortsPerYear == null ? null : Number(input.cohortsPerYear),
    sort: Number(input.sortOrder) || 0,
  };
  if (!v.title || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v.slug))
    return { error: "Enter a title and a valid course slug." };
  if (!["draft", "published", "archived"].includes(v.status))
    return { error: "Invalid course status." };
  if (!["Beginner", "Intermediate", "Advanced"].includes(v.level))
    return { error: "Invalid course level." };
  if (!["en", "om", "am"].includes(v.language))
    return { error: "Language must be en, om, or am." };
  for (const k of ["sessions", "labs", "cohortsPerYear", "sort"])
    if (v[k] != null && (!Number.isSafeInteger(v[k]) || v[k] < 0))
      return { error: `Invalid ${k} value.` };
  if (v.cover && !/^(https:\/\/|\/media\/)/.test(v.cover))
    return { error: "Course cover must be an HTTPS URL or a media upload." };
  if (
    content.instructors.some(
      (i: any) => i.photo && !/^(https:\/\/|\/media\/)/.test(i.photo),
    )
  )
    return { error: "Instructor photos must be HTTPS URLs or media uploads." };
  return { value: v };
}
