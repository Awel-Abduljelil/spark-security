import { and, eq, inArray, or, sql } from "drizzle-orm";
import { db } from "../db/client.js";
import * as t from "../db/schema.js";

export function hasActiveDuplicate(input: {
  email: string;
  telegram: string;
  courseId: number;
  phone: string;
  userId?: number;
}) {
  const active = inArray(t.enrollments.status, ["pending", "approved"]);
  const duplicate = input.userId
    ? and(
        eq(t.enrollments.userId, input.userId),
        eq(t.enrollments.courseId, input.courseId),
      )
    : or(
        eq(sql`lower(trim(${t.enrollments.email}))`, input.email),
        eq(
          sql`lower(replace(trim(${t.enrollments.telegram}),'@',''))`,
          input.telegram,
        ),
        and(
          eq(t.enrollments.courseId, input.courseId),
          eq(t.enrollments.phone, input.phone),
        ),
      );
  return db
    .select({ id: t.enrollments.id })
    .from(t.enrollments)
    .where(
      and(
        active,
        duplicate!,
      ),
    )
    .limit(1)
    .get();
}
