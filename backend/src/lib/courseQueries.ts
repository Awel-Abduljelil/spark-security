import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "../db/client.js";
import * as t from "../db/schema.js";
import { countApprovedSeats as cohortSeats } from "../repositories/cohort.js";
import { publicCourseContent } from "../repositories/courseContent.js";
import { parseJsonList as parseJ } from "./validation.js";

export const duplicateMessage =
  "You are already registered. Please wait up to 24 hours for your registration to be reviewed, or contact our team on Telegram.";

export function avail(cohort: typeof t.cohorts.$inferSelect) {
  return (
    !!cohort.isOpen &&
    (cohort.totalSeats === 0 || cohortSeats(cohort.id) < cohort.totalSeats)
  );
}

function openCohorts(courseId: number) {
  return db
    .select()
    .from(t.cohorts)
    .where(and(eq(t.cohorts.courseId, courseId), eq(t.cohorts.isOpen, 1)))
    .orderBy(asc(t.cohorts.startDate), asc(t.cohorts.id))
    .all();
}

export function nextCohort(courseId: number) {
  const cohort = openCohorts(courseId).find(avail);
  if (!cohort) return null;
  return {
    id: cohort.id,
    startDate: cohort.startDate ?? "",
    label: cohort.label,
    priceEtb: cohort.priceEtb,
    seatsLeft:
      cohort.totalSeats === 0
        ? 0
        : Math.max(0, cohort.totalSeats - cohortSeats(cohort.id)),
    totalSeats: cohort.totalSeats,
    schedule: cohort.schedule,
    deadline: cohort.deadline,
  };
}

export function legacyCourse(c: typeof t.courses.$inferSelect) {
  const cohort = nextCohort(c.id);
  const price = cohort?.priceEtb ?? 0;
  const content = publicCourseContent(c.id);
  const topics = content.weeks.flatMap((week) => week.topics);
  return {
    slug: c.slug,
    title: c.title,
    short: c.short,
    description: c.description,
    level: c.level,
    duration: c.duration,
    format: c.format,
    instructor: content.instructors[0]?.name ?? null,
    schedule: cohort?.schedule ?? null,
    cover: c.cover,
    price,
    discount: null,
    amount: price,
    seats: cohort?.totalSeats ?? null,
    seatsLeft: cohort?.seatsLeft ?? null,
    deadline: cohort?.deadline ?? null,
    objectives: content.outcomes,
    topics,
    prereqs: content.requirements,
    audience: content.audience,
    open: !!cohort,
  };
}

export function card(c: typeof t.courses.$inferSelect) {
  const cohort = nextCohort(c.id);
  const content = publicCourseContent(c.id);
  const skills = db
    .select({ text: t.courseContentItems.text })
    .from(t.courseContentItems)
    .where(
      and(
        eq(t.courseContentItems.courseId, c.id),
        eq(t.courseContentItems.kind, "skill"),
      ),
    )
    .orderBy(asc(t.courseContentItems.sortOrder), asc(t.courseContentItems.id))
    .all()
    .map((row) => row.text);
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
    skills: skills.length ? skills : content.weeks.flatMap((week) => week.topics),
    cover: c.cover || null,
    nextCohort: cohort
      ? {
          startDate: cohort.startDate,
          label: cohort.label,
          priceEtb: cohort.priceEtb,
          seatsLeft: cohort.seatsLeft,
          totalSeats: cohort.totalSeats,
          schedule: cohort.schedule,
          deadline: cohort.deadline,
        }
      : null,
  };
}

export function detail(c: typeof t.courses.$inferSelect) {
  return {
    ...card(c),
    description: c.description || c.short || "",
    content: publicCourseContent(c.id),
    platform: c.format || null,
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
