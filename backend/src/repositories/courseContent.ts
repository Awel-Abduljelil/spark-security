import { and, asc, eq, inArray } from "drizzle-orm";
import { db, transaction } from "../db/client.js";
import * as t from "../db/schema.js";

export type ContentKind = "outcome" | "requirement" | "audience" | "skill";

export interface CourseContentInput {
  outcomes: string[];
  weeks: { id: string; title: string; topics: string[] }[];
  requirements: string[];
  audience: string[];
}

export interface CourseContentData extends CourseContentInput {
  instructors: {
    id: number;
    name: string;
    role: string;
    bio: string;
    photo: string | null;
  }[];
  skills: string[];
}

export interface CohortWeekProgress {
  cohortWeekId: number;
  courseWeekId: number;
  key: string;
  title: string;
  topics: string[];
  startDate: string | null;
  endDate: string | null;
  unlockAt: string | null;
  sortOrder: number;
  completedAt: number | null;
}

function textItems(courseId: number, kind: ContentKind) {
  return db
    .select({ text: t.courseContentItems.text })
    .from(t.courseContentItems)
    .where(
      and(
        eq(t.courseContentItems.courseId, courseId),
        eq(t.courseContentItems.kind, kind),
      ),
    )
    .orderBy(asc(t.courseContentItems.sortOrder), asc(t.courseContentItems.id))
    .all()
    .map((row) => row.text);
}

export function readCourseContent(courseId: number): CourseContentData {
  const weeks = db
    .select()
    .from(t.courseWeeks)
    .where(eq(t.courseWeeks.courseId, courseId))
    .orderBy(asc(t.courseWeeks.sortOrder), asc(t.courseWeeks.id))
    .all();
  const topicsByWeek = new Map<number, string[]>();
  if (weeks.length) {
    const topics = db
      .select()
      .from(t.courseWeekTopics)
      .where(
        inArray(
          t.courseWeekTopics.courseWeekId,
          weeks.map((week) => week.id),
        ),
      )
      .orderBy(
        asc(t.courseWeekTopics.courseWeekId),
        asc(t.courseWeekTopics.sortOrder),
        asc(t.courseWeekTopics.id),
      )
      .all();
    for (const topic of topics) {
      const list = topicsByWeek.get(topic.courseWeekId) ?? [];
      list.push(topic.text);
      topicsByWeek.set(topic.courseWeekId, list);
    }
  }
  const instructors = db
    .select({
      id: t.mentors.id,
      name: t.mentors.name,
      role: t.mentors.role,
      bio: t.mentors.bio,
      photo: t.mentors.photo,
    })
    .from(t.courseInstructors)
    .innerJoin(t.mentors, eq(t.courseInstructors.mentorId, t.mentors.id))
    .where(eq(t.courseInstructors.courseId, courseId))
    .orderBy(
      asc(t.courseInstructors.sortOrder),
      asc(t.courseInstructors.mentorId),
    )
    .all()
    .map((row) => ({
      id: row.id,
      name: row.name,
      role: row.role ?? "Instructor",
      bio: row.bio ?? "",
      photo: row.photo,
    }));
  return {
    outcomes: textItems(courseId, "outcome"),
    weeks: weeks.map((week) => ({
      id: week.key,
      title: week.title,
      topics: topicsByWeek.get(week.id) ?? [],
    })),
    requirements: textItems(courseId, "requirement"),
    audience: textItems(courseId, "audience"),
    instructors,
    skills: textItems(courseId, "skill"),
  };
}

export function publicCourseContent(courseId: number) {
  const { skills: _skills, ...content } = readCourseContent(courseId);
  return content;
}

export function syncCohortWeeks(cohortId: number, courseId: number) {
  const weeks = db
    .select({
      id: t.courseWeeks.id,
      sortOrder: t.courseWeeks.sortOrder,
    })
    .from(t.courseWeeks)
    .where(eq(t.courseWeeks.courseId, courseId))
    .orderBy(asc(t.courseWeeks.sortOrder), asc(t.courseWeeks.id))
    .all();
  const existing = db
    .select({
      id: t.cohortWeeks.id,
      courseWeekId: t.cohortWeeks.courseWeekId,
    })
    .from(t.cohortWeeks)
    .where(eq(t.cohortWeeks.cohortId, cohortId))
    .all();
  const weekIds = new Set(weeks.map((week) => week.id));
  const stale = existing
    .filter((row) => !weekIds.has(row.courseWeekId))
    .map((row) => row.id);
  if (stale.length)
    db.delete(t.cohortWeeks).where(inArray(t.cohortWeeks.id, stale)).run();
  const byWeek = new Map(existing.map((row) => [row.courseWeekId, row]));
  for (const week of weeks) {
    const current = byWeek.get(week.id);
    if (current)
      db.update(t.cohortWeeks)
        .set({ sortOrder: week.sortOrder })
        .where(eq(t.cohortWeeks.id, current.id))
        .run();
    else
      db.insert(t.cohortWeeks)
        .values({
          cohortId,
          courseWeekId: week.id,
          sortOrder: week.sortOrder,
        })
        .run();
  }
}

function assertNoProgressOnRemovedWeeks(cohortWeekIds: number[]) {
  if (!cohortWeekIds.length) return;
  const progress = db
    .select({ id: t.weekProgress.id })
    .from(t.weekProgress)
    .where(inArray(t.weekProgress.cohortWeekId, cohortWeekIds))
    .limit(1)
    .get();
  if (progress)
    throw new Error("Cannot remove a course week that has student progress.");
}

export function replaceCourseContent(
  courseId: number,
  content: CourseContentInput,
  instructorIds: number[],
  skills: string[],
) {
  const uniqueInstructorIds = Array.from(new Set(instructorIds));
  if (uniqueInstructorIds.length) {
    const found = db
      .select({ id: t.mentors.id })
      .from(t.mentors)
      .where(inArray(t.mentors.id, uniqueInstructorIds))
      .all();
    if (found.length !== uniqueInstructorIds.length)
      throw new Error("Choose valid mentor profiles for instructors.");
  }

  const existingWeeks = db
    .select()
    .from(t.courseWeeks)
    .where(eq(t.courseWeeks.courseId, courseId))
    .all();
  const existingByKey = new Map(existingWeeks.map((week) => [week.key, week]));
  const nextKeys = new Set(content.weeks.map((week) => week.id));
  const removed = existingWeeks.filter((week) => !nextKeys.has(week.key));
  if (removed.length) {
    const cohortWeeks = db
      .select({ id: t.cohortWeeks.id })
      .from(t.cohortWeeks)
      .where(
        inArray(
          t.cohortWeeks.courseWeekId,
          removed.map((week) => week.id),
        ),
      )
      .all();
    assertNoProgressOnRemovedWeeks(cohortWeeks.map((week) => week.id));
  }

  transaction(() => {
    for (const week of removed)
      db.delete(t.courseWeeks).where(eq(t.courseWeeks.id, week.id)).run();

    if (existingWeeks.length)
      db.delete(t.courseWeekTopics)
        .where(
          inArray(
            t.courseWeekTopics.courseWeekId,
            existingWeeks.map((week) => week.id),
          ),
        )
        .run();

    content.weeks.forEach((week, sortOrder) => {
      const existing = existingByKey.get(week.id);
      const courseWeekId = existing
        ? existing.id
        : db
            .insert(t.courseWeeks)
            .values({
              courseId,
              key: week.id,
              title: week.title,
              sortOrder,
            })
            .returning({ id: t.courseWeeks.id })
            .get().id;
      if (existing)
        db.update(t.courseWeeks)
          .set({ title: week.title, sortOrder })
          .where(eq(t.courseWeeks.id, courseWeekId))
          .run();
      week.topics.forEach((text, topicSort) =>
        db.insert(t.courseWeekTopics)
          .values({ courseWeekId, text, sortOrder: topicSort })
          .run(),
      );
    });

    db.delete(t.courseContentItems)
      .where(eq(t.courseContentItems.courseId, courseId))
      .run();
    const contentRows: { kind: ContentKind; values: string[] }[] = [
      { kind: "outcome", values: content.outcomes },
      { kind: "requirement", values: content.requirements },
      { kind: "audience", values: content.audience },
      { kind: "skill", values: skills },
    ];
    for (const row of contentRows)
      row.values.forEach((text, sortOrder) =>
        db.insert(t.courseContentItems)
          .values({ courseId, kind: row.kind, text, sortOrder })
          .run(),
      );

    db.delete(t.courseInstructors)
      .where(eq(t.courseInstructors.courseId, courseId))
      .run();
    uniqueInstructorIds.forEach((mentorId, sortOrder) =>
      db.insert(t.courseInstructors)
        .values({ courseId, mentorId, sortOrder })
        .run(),
    );

    const cohorts = db
      .select({ id: t.cohorts.id })
      .from(t.cohorts)
      .where(eq(t.cohorts.courseId, courseId))
      .all();
    for (const cohort of cohorts) syncCohortWeeks(cohort.id, courseId);
  });
}

export function cohortWeekProgress(
  enrollmentId: number,
  cohortId: number,
): CohortWeekProgress[] {
  const rows = db
    .select({
      cohortWeekId: t.cohortWeeks.id,
      courseWeekId: t.courseWeeks.id,
      key: t.courseWeeks.key,
      title: t.courseWeeks.title,
      startDate: t.cohortWeeks.startDate,
      endDate: t.cohortWeeks.endDate,
      unlockAt: t.cohortWeeks.unlockAt,
      sortOrder: t.cohortWeeks.sortOrder,
      completedAt: t.weekProgress.completedAt,
    })
    .from(t.cohortWeeks)
    .innerJoin(t.courseWeeks, eq(t.cohortWeeks.courseWeekId, t.courseWeeks.id))
    .leftJoin(
      t.weekProgress,
      and(
        eq(t.weekProgress.cohortWeekId, t.cohortWeeks.id),
        eq(t.weekProgress.enrollmentId, enrollmentId),
      ),
    )
    .where(eq(t.cohortWeeks.cohortId, cohortId))
    .orderBy(asc(t.cohortWeeks.sortOrder), asc(t.cohortWeeks.id))
    .all();
  const weekIds = rows.map((row) => row.courseWeekId);
  const topicsByWeek = new Map<number, string[]>();
  if (weekIds.length) {
    const topics = db
      .select()
      .from(t.courseWeekTopics)
      .where(inArray(t.courseWeekTopics.courseWeekId, weekIds))
      .orderBy(
        asc(t.courseWeekTopics.courseWeekId),
        asc(t.courseWeekTopics.sortOrder),
        asc(t.courseWeekTopics.id),
      )
      .all();
    for (const topic of topics) {
      const list = topicsByWeek.get(topic.courseWeekId) ?? [];
      list.push(topic.text);
      topicsByWeek.set(topic.courseWeekId, list);
    }
  }
  return rows.map((row) => ({
    ...row,
    topics: topicsByWeek.get(row.courseWeekId) ?? [],
  }));
}

export function remapEnrollmentProgress(
  enrollmentId: number,
  toCohortId: number,
) {
  const progress = db
    .select({
      id: t.weekProgress.id,
      courseWeekId: t.cohortWeeks.courseWeekId,
    })
    .from(t.weekProgress)
    .innerJoin(t.cohortWeeks, eq(t.weekProgress.cohortWeekId, t.cohortWeeks.id))
    .where(eq(t.weekProgress.enrollmentId, enrollmentId))
    .all();
  if (!progress.length) return;
  const target = db
    .select({
      id: t.cohortWeeks.id,
      courseWeekId: t.cohortWeeks.courseWeekId,
    })
    .from(t.cohortWeeks)
    .where(eq(t.cohortWeeks.cohortId, toCohortId))
    .all();
  const byWeek = new Map(target.map((row) => [row.courseWeekId, row.id]));
  const updates = progress.map((row) => {
    const cohortWeekId = byWeek.get(row.courseWeekId);
    if (!cohortWeekId)
      throw new Error(
        "The target cohort is missing a week that already has progress.",
      );
    return { id: row.id, cohortWeekId };
  });
  transaction(() => {
    for (const update of updates)
      db.update(t.weekProgress)
        .set({ cohortWeekId: update.cohortWeekId })
        .where(eq(t.weekProgress.id, update.id))
        .run();
  });
}
