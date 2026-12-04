import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "./client.js";
import {
  admins,
  courseWeeks,
  courses,
  cohorts,
  faqs,
  paymentMethods,
  settings,
} from "./schema.js";
import { hashPassword } from "../lib/password.js";
import { DEFAULT_SETTINGS } from "./seed-data.js";
import { SAMPLE_COURSES } from "./courseSeed.js";
import { SAMPLE_FAQS } from "./faqSeed.js";
import {
  replaceCourseContent,
  syncCohortWeeks,
} from "../repositories/courseContent.js";
export function seed() {
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS))
    db.insert(settings).values({ key, value }).onConflictDoNothing().run();
  if (!db.select().from(admins).limit(1).get()) {
    const email = (
        process.env.ADMIN_EMAIL || "admin@sparksecurity.local"
      ).toLowerCase(),
      password =
        process.env.ADMIN_PASSWORD ||
        crypto.randomBytes(9).toString("base64url") + "aA1";
    db.insert(admins)
      .values({
        email,
        passHash: hashPassword(password),
        createdAt: Date.now(),
      })
      .run();
    console.log(
      `First admin created: ${email}; password ${process.env.ADMIN_PASSWORD ? "(from ADMIN_PASSWORD)" : password}`,
    );
  }
  if (!db.select().from(faqs).limit(1).get())
    SAMPLE_FAQS.forEach(([question, answer], sort) =>
      db.insert(faqs).values({ question, answer, sort, published: 1 }).run(),
    );
  if (!db.select().from(paymentMethods).limit(1).get()) {
    db.insert(paymentMethods)
      .values({
        type: "Bank transfer",
        bank: "Placeholder Bank",
        holder: "Account holder name",
        number: "0000000000",
        sort: 0,
      })
      .run();
    db.insert(paymentMethods)
      .values({
        type: "Mobile money",
        holder: "Account holder name",
        number: "09XX XXX XXX",
        sort: 1,
      })
      .run();
  }
  const samples = new Map(
    SAMPLE_COURSES.map((sample) => [sample.course.slug, sample]),
  );
  if (!db.select().from(courses).limit(1).get()) {
    for (const sample of SAMPLE_COURSES) {
      const course = db
        .insert(courses)
        .values(sample.course)
        .returning()
        .get();
      replaceCourseContent(course.id, sample.content, [], sample.skills);
      const cohort = db
        .insert(cohorts)
        .values({
          ...sample.cohort,
          courseId: course.id,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })
        .returning({ id: cohorts.id })
        .get();
      syncCohortWeeks(cohort.id, course.id);
    }
  }
  for (const course of db.select().from(courses).all()) {
    const sample = samples.get(course.slug);
    if (
      sample &&
      !db
        .select()
        .from(courseWeeks)
        .where(eq(courseWeeks.courseId, course.id))
        .limit(1)
        .get()
    )
      replaceCourseContent(course.id, sample.content, [], sample.skills);
    const existingCohort = db
      .select()
      .from(cohorts)
      .where(eq(cohorts.courseId, course.id))
      .limit(1)
      .get();
    if (!existingCohort) {
      const cohort = db
        .insert(cohorts)
        .values({
          courseId: course.id,
          totalSeats: sample?.cohort.totalSeats ?? 0,
          priceEtb: sample?.cohort.priceEtb ?? null,
          schedule: sample?.cohort.schedule ?? null,
          isOpen: sample?.cohort.isOpen ?? 1,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })
        .returning({ id: cohorts.id })
        .get();
      syncCohortWeeks(cohort.id, course.id);
    } else {
      for (const cohort of db
        .select({ id: cohorts.id })
        .from(cohorts)
        .where(eq(cohorts.courseId, course.id))
        .all())
        syncCohortWeeks(cohort.id, course.id);
    }
  }
}
if (import.meta.url === `file://${process.argv[1]}`) seed();
