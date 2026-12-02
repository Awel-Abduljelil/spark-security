import { and, eq, sql } from "drizzle-orm";
import { db } from "../db/client.js";
import { enrollments } from "../db/schema.js";

export function countApprovedSeats(cohortId: number) {
  return (
    db
      .select({ count: sql<number>`count(*)` })
      .from(enrollments)
      .where(
        and(eq(enrollments.cohortId, cohortId), eq(enrollments.status, "approved")),
      )
      .get()?.count ?? 0
  );
}
