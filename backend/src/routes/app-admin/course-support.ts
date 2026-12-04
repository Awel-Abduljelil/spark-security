import { normalizeWeekIds } from "../../lib/courseContent.js";
import { readCourseContent } from "../../repositories/courseContent.js";

export function contentOf(c: any) {
  const content = readCourseContent(c.id);
  return {
    outcomes: content.outcomes,
    weeks: content.weeks,
    requirements: content.requirements,
    audience: content.audience,
    instructors: content.instructors.map(({ name, role, bio, photo }) => ({
      name,
      role,
      bio,
      photo,
    })),
  };
}

export function courseView(c: any) {
  const content = readCourseContent(c.id);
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
    skills: content.skills,
    content: {
      outcomes: content.outcomes,
      weeks: content.weeks,
      requirements: content.requirements,
      audience: content.audience,
      instructors: content.instructors,
    },
    platform: c.format || null,
    language: c.language || "en",
    cohortsPerYear: c.cohortsPerYear ?? null,
  };
}

function isStringList(x: any, max = 60) {
  return (
    Array.isArray(x) &&
    x.length <= max &&
    x.every((y) => typeof y === "string" && y.trim().length > 0)
  );
}

export function validContent(c: any) {
  if (
    !c ||
    !Array.isArray(c.outcomes) ||
    !Array.isArray(c.weeks) ||
    !Array.isArray(c.requirements) ||
    !Array.isArray(c.audience)
  )
    return false;
  return (
    isStringList(c.outcomes) &&
    isStringList(c.requirements) &&
    isStringList(c.audience) &&
    c.weeks.every(
      (w: any) =>
        w &&
        (w.id == null ||
          (typeof w.id === "string" && w.id.trim().length <= 80)) &&
        typeof w.title === "string" &&
        w.title.trim().length > 0 &&
        isStringList(w.topics),
    )
  );
}

export function courseValues(input: any, slug?: string) {
  const content = normalizeWeekIds(input.content);
  if (
    !validContent(content) ||
    !Array.isArray(input.skills) ||
    input.skills.length > 60 ||
    !input.skills.every((s: any) => typeof s === "string")
  )
    return { error: "Enter valid course content and skills." };
  if (
    new Set(content.weeks.map((week: { id: string }) => week.id)).size !==
    content.weeks.length
  )
    return { error: "Course week IDs must be unique." };
  const rawInstructorIds = Array.isArray(input.instructorIds)
    ? input.instructorIds
    : Array.isArray(content.instructors)
      ? content.instructors.map((i: any) => Number(i?.id))
      : [];
  if (
    !rawInstructorIds.every(
      (id: any) => Number.isSafeInteger(Number(id)) && Number(id) > 0,
    )
  )
    return { error: "Choose valid mentor profiles for instructors." };
  const instructorIds = rawInstructorIds.map((id: any) => Number(id));
  if (new Set(instructorIds).size !== instructorIds.length)
    return { error: "Choose each mentor only once." };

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
    sessions: Number(input.sessions) || 0,
    labs: Number(input.labs) || 0,
    tag: String(input.tag || "")
      .trim()
      .slice(0, 60),
    language: input.language ?? "en",
    cohortsPerYear:
      input.cohortsPerYear == null || input.cohortsPerYear === ""
        ? null
        : Number(input.cohortsPerYear),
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
  for (const k of ["sessions", "labs", "sort"]) {
    if (!Number.isSafeInteger(v[k]) || v[k] < 0)
      return { error: `Invalid ${k} value.` };
  }
  if (
    v.cohortsPerYear != null &&
    (!Number.isSafeInteger(v.cohortsPerYear) || v.cohortsPerYear < 0)
  )
    return { error: "Invalid cohortsPerYear value." };
  if (v.cover && !/^(https:\/\/|\/media\/)/.test(v.cover))
    return { error: "Course cover must be an HTTPS URL or a media upload." };

  return {
    value: v,
    content: {
      outcomes: content.outcomes.map((x: string) => x.trim()),
      weeks: content.weeks.map((w: any) => ({
        id: String(w.id).trim(),
        title: String(w.title).trim(),
        topics: w.topics.map((x: string) => x.trim()),
      })),
      requirements: content.requirements.map((x: string) => x.trim()),
      audience: content.audience.map((x: string) => x.trim()),
    },
    instructorIds,
    skills: input.skills.map((x: string) => x.trim()).filter(Boolean),
  };
}
