import { Router } from "express";
import { requireAdminSession } from "../middleware/adminSession.js";
import { mountAuth } from "./app-admin/auth.js";
import { mountDashboard } from "./app-admin/dashboard.js";
import { mountCourses } from "./app-admin/courses-cohorts.js";
import { mountCohorts } from "./app-admin/cohorts.js";
import { mountEnrollments } from "./app-admin/enrollments.js";
import { mountManualEnrollments } from "./app-admin/manual-enrollments.js";
import { mountEnrollmentExport } from "./app-admin/enrollment-export.js";
const r = Router();
mountAuth(r);
r.use(requireAdminSession);
r.get("/me", (q: any, s) =>
  s.json({ ok: true, email: q.admin.email, totp: !!q.admin.totpOn }),
);
mountDashboard(r);
mountCourses(r);
mountCohorts(r);
mountEnrollmentExport(r);
mountEnrollments(r);
mountManualEnrollments(r);
export default r;
