import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "../db/client.js";
import * as t from "../db/schema.js";
import { getSettings } from "../repositories/settings.js";
import { countApprovedSeats as cohortSeats } from "../repositories/cohort.js";
import { parseJsonList as parseJ } from "./validation.js";

export const duplicateMessage =
  "You are already registered. Please wait up to 24 hours for your registration to be reviewed, or contact our team on Telegram.";
export const effective = (c: any) =>
  c.discount != null && c.discount > 0 && c.discount < c.price
    ? c.discount
    : c.price;
export function legacyCourse(c: any) {
  const used =
    db
      .select({ n: sql<number>`count(*)` })
      .from(t.enrollments)
      .where(
        and(
          eq(t.enrollments.courseId, c.id),
          eq(t.enrollments.status, "approved"),
        ),
      )
      .get()?.n ?? 0;
  const seatsLeft = c.seats ? Math.max(0, c.seats - used) : null,
    expired = c.deadline && new Date(c.deadline + "T23:59:59") < new Date(),
    price = effective(c);
  return {
    slug: c.slug,
    title: c.title,
    short: c.short,
    description: c.description,
    level: c.level,
    duration: c.duration,
    format: c.format,
    instructor: c.instructor,
    schedule: c.schedule,
    cover: c.cover,
    price: c.price,
    discount: price < c.price ? price : null,
    amount: price,
    seats: c.seats,
    seatsLeft,
    deadline: c.deadline,
    objectives: parseJ(c.objectives),
    topics: parseJ(c.topics),
    prereqs: parseJ(c.prereqs),
    audience: parseJ(c.audience),
    open:
      !!c.enrollmentOpen && !expired && (seatsLeft === null || seatsLeft > 0),
  };
}
export function avail(cohort: any) {
  return (
    !!cohort.isOpen &&
    (cohort.totalSeats === 0 || cohortSeats(cohort.id) < cohort.totalSeats)
  );
}
export function nextCohort(courseId: number) {
  const cohorts = db
    .select()
    .from(t.cohorts)
    .where(and(eq(t.cohorts.courseId, courseId), eq(t.cohorts.isOpen, 1)))
    .orderBy(asc(t.cohorts.startDate), asc(t.cohorts.id))
    .all();
  const c = cohorts.find(avail);
  if (!c) return null;
  return {
    startDate: c.startDate ?? "",
    label: c.label,
    priceEtb: c.priceEtb,
    seatsLeft:
      c.totalSeats === 0 ? 0 : Math.max(0, c.totalSeats - cohortSeats(c.id)),
    totalSeats: c.totalSeats,
    schedule: c.schedule,
  };
}
export function courseContent(c: any) {
  try {
    const v = JSON.parse(c.contentJson || "{}");
    if (
      ["outcomes", "weeks", "requirements", "audience", "instructors"].every(
        (k) => Array.isArray(v[k]),
      )
    )
      return v;
  } catch {}
  const topics = parseJ(c.topics);
  return {
    outcomes: parseJ(c.objectives),
    weeks: topics.length ? [{ title: "Course topics", topics }] : [],
    requirements: parseJ(c.prereqs),
    audience: parseJ(c.audience),
    instructors: c.instructor
      ? [{ name: c.instructor, role: "Instructor", bio: "" }]
      : [],
  };
}
export function card(c: any) {
  const cohort = nextCohort(c.id);
  return {
    slug: c.slug,
    title: c.title,
    level: c.level,
    duration: c.duration ?? "",
    sessions: c.sessions ?? 0,
    labs: c.labs ?? 0,
    language: c.language || "en",
    tag: c.tag || null,
    description: c.short || c.description || "",
    skills: parseJ(c.skills).length ? parseJ(c.skills) : parseJ(c.topics),
    cover: c.cover || null,
    priceEtb: c.price,
    discountPriceEtb: cohort?.priceEtb ?? c.discount ?? null,
    enrollmentOpen: !!cohort,
    nextCohort: cohort,
  };
}
export function detail(c: any) {
  return {
    ...card(c),
    description: c.description || c.short || "",
    content: courseContent(c),
    platform: c.format || null,
    language: c.language || "en",
    cohortsPerYear: c.cohortsPerYear ?? null,
  };
}
export function mentorRows() {
  return db
    .select()
    .from(t.mentors)
    .where(eq(t.mentors.published, 1))
    .orderBy(asc(t.mentors.sort), asc(t.mentors.id))
    .all()
    .map((m) => ({
      ...m,
      role: m.role ?? "",
      bio: m.bio ?? "",
      specialties: parseJ(m.specialties),
      achievements: parseJ(m.achievements),
    }));
}
