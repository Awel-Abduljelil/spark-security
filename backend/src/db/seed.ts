import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db, transaction } from "./client.js";
import {
  admins,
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
  if (!db.select().from(courses).limit(1).get()) {
    db.insert(courses).values(SAMPLE_COURSES).run();
  }
  transaction(() => {
    for (const course of db.select().from(courses).all()) {
      if (
        !db
          .select()
          .from(cohorts)
          .where(eq(cohorts.courseId, course.id))
          .limit(1)
          .get()
      )
        db.insert(cohorts)
          .values({
            courseId: course.id,
            totalSeats: course.seats ?? 0,
            priceEtb:
              course.discount &&
              course.discount > 0 &&
              course.discount < course.price
                ? course.discount
                : course.price,
            schedule: course.schedule,
            isOpen: course.enrollmentOpen,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          })
          .run();
    }
  });
}
if (import.meta.url === `file://${process.argv[1]}`) seed();
