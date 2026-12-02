import { eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { courses } from "../db/schema.js";

export function findCourseBySlug(slug: string) {
  return db.select().from(courses).where(eq(courses.slug, slug)).get();
}
