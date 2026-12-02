import type { Router } from "express";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { statusFromDb } from "./shared.js";
import { cohortQuery, enrollQuery } from "./enrollment-support.js";

export function mountEnrollmentExport(r: Router) {
  r.get("/enrollments/export.csv", (q, s) => {
    const rows = enrollQuery(q.query).all(),
      cell = (x: any) => `"${String(x ?? "").replaceAll('"', '""')}"`;
    s.type("text/csv")
      .set("Content-Disposition", 'attachment; filename="enrollments.csv"')
      .send(
        [
          [
            "Reference",
            "Name",
            "Email",
            "Phone",
            "Telegram",
            "Course",
            "Cohort start",
            "Amount",
            "Status",
            "Created",
          ]
            .map(cell)
            .join(","),
          ...rows.map(({ enrollment: e, courseSlug }) =>
            [
              e.ref,
              e.fullName,
              e.email,
              e.phone,
              e.telegram,
              courseSlug,
              e.cohortId ? cohortQuery(e.cohortId)?.startDate : "",
              e.amount,
              statusFromDb(e.status),
              e.createdAt,
            ]
              .map(cell)
              .join(","),
          ),
        ].join("\r\n"),
      );
  });
}
