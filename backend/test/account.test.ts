import assert from "node:assert/strict";
import { test } from "node:test";
import { eq } from "drizzle-orm";
import {
  call,
  db,
  enrollmentForm,
  getCookie,
  login,
  registerStudent,
  setCookie,
  tables,
} from "./fixture.js";
import { hashPassword } from "../src/lib/password.js";

test("student registration, normalized email, login, logout, and separate admin sessions", async () => {
  setCookie("");
  const weak = await call("POST", "/api/app/account/register", {
    fullName: "Test Student",
    email: "student@example.test",
    phone: "0911223301",
    password: "weak",
  });
  assert.equal(weak.status, 400);

  const registered = await registerStudent({
    fullName: "Account Student",
    email: "  STUDENT@example.test ",
  });
  assert.equal(registered.status, 201);
  assert.equal(registered.json.user.email, "student@example.test");
  assert.match(registered.cookie, /^uid=/);
  const studentCookie = registered.cookie;
  assert.equal((await call("GET", "/api/app/account/me")).json.user.id, registered.json.user.id);
  assert.equal((await call("GET", "/api/app/admin/me")).status, 401);
  assert.equal(
    (await call("POST", "/api/app/account/register", {
      fullName: "Duplicate Student",
      email: "student@example.test",
      phone: "0911223302",
      password: "StudentPass123",
    })).status,
    409,
  );

  await login();
  const adminCookie = getCookie();
  assert.match(adminCookie, /^sid=/);
  assert.equal((await call("GET", "/api/app/account/me")).status, 401);
  setCookie(studentCookie);
  assert.equal((await call("POST", "/api/app/account/logout")).status, 200);
  assert.equal((await call("GET", "/api/app/account/me")).status, 401);

  setCookie("");
  const loggedIn = await call("POST", "/api/app/account/login", {
    email: "STUDENT@example.test",
    password: "StudentPass123",
  });
  assert.equal(loggedIn.status, 200);
  assert.match(getCookie(), /^uid=/);
  assert.equal(
    (await call("POST", "/api/app/account/login", {
      email: "student@example.test",
      password: "wrong",
    })).status,
    401,
  );

  const expiring = await registerStudent({ email: "expire@example.test" });
  const expiresAt = db
    .select()
    .from(tables.userSessions)
    .where(eq(tables.userSessions.userId, expiring.json.user.id))
    .get()?.expiresAt;
  assert.ok(expiresAt && expiresAt - Date.now() <= 5 * 24 * 60 * 60 * 1000);
  db.update(tables.userSessions)
    .set({ expiresAt: Date.now() - 1 })
    .where(eq(tables.userSessions.userId, expiring.json.user.id))
    .run();
  assert.equal((await call("GET", "/api/app/account/me")).status, 401);
});

test("account enrollment ownership, progress, and notifications", async () => {
  await login();
  const adminCookie = getCookie();
  const course = await call("POST", "/api/app/admin/courses", {
    slug: "account-progress-course",
    status: "published",
    sortOrder: 1,
    title: "Account Progress Course",
    level: "Beginner",
    duration: "2 weeks",
    sessions: 2,
    labs: 1,
    description: "Course used for account integration tests.",
    skills: [],
    content: {
      outcomes: [],
      weeks: [
        { id: "week-1", title: "Week one", topics: ["Foundations"] },
        { id: "week-2", title: "Week two", topics: ["Practice"] },
      ],
      requirements: [],
      audience: [],
    },
    instructorIds: [],
    language: "en",
  });
  assert.equal(course.status, 201);
  const cohort = await call("POST", "/api/app/admin/cohorts", {
    courseSlug: "account-progress-course",
    label: "Account Cohort",
    startDate: "2026-11-20",
    totalSeats: 0,
    priceEtb: 0,
    isOpen: true,
  });
  assert.equal(cohort.status, 201);
  const student = await registerStudent({
    fullName: "Course Student",
    email: "course-student@example.test",
    phone: "0911223302",
  });
  const studentCookie = student.cookie;
  const application = await call(
    "POST",
    "/api/enroll",
    enrollmentForm({ courseSlug: "account-progress-course" }),
  );
  assert.equal(application.status, 201);
  assert.equal(
    db
      .select()
      .from(tables.enrollments)
      .where(eq(tables.enrollments.id, application.json.id))
      .get()?.userId,
    student.json.user.id,
  );

  setCookie(adminCookie);
  assert.equal(
    (await call("PATCH", `/api/app/admin/enrollments/${application.json.id}`, {
      status: "verified",
    })).status,
    200,
  );
  const otherUser = db
    .insert(tables.users)
    .values({
      fullName: "Other Student",
      email: "other-student@example.test",
      phone: "+251911223303",
      passHash: hashPassword("StudentPass123"),
    })
    .returning({ id: tables.users.id })
    .get();
  setCookie("");
  const other = await call("POST", "/api/app/account/login", {
    email: "other-student@example.test",
    password: "StudentPass123",
  });
  assert.equal(other.status, 200);
  const otherCookie = getCookie();
  assert.equal(other.json.user.id, otherUser.id);
  assert.notEqual(other.json.user.id, student.json.user.id);
  assert.equal(
    (await call("GET", `/api/app/account/enrollments/${application.json.id}`)).status,
    404,
  );
  setCookie(studentCookie);
  const detail = await call(
    "GET",
    `/api/app/account/enrollments/${application.json.id}`,
  );
  assert.equal(detail.status, 200);
  assert.deepEqual(detail.json.weeks.map((week: any) => week.id), ["week-1", "week-2"]);
  assert.equal(
    (await call(
      "PATCH",
      `/api/app/account/enrollments/${application.json.id}/progress`,
      { weekId: "unknown", completed: true },
    )).status,
    400,
  );
  assert.equal(
    (await call(
      "PATCH",
      `/api/app/account/enrollments/${application.json.id}/progress`,
      { weekId: "week-1", completed: true },
    )).json.progress.completedWeeks,
    1,
  );
  assert.equal(
    (await call(
      "PATCH",
      `/api/app/account/enrollments/${application.json.id}/progress`,
      { weekId: "week-1", completed: false },
     )).json.progress.completedWeeks,
     0,
   );
   const partial = await call(
     "PATCH",
     `/api/app/account/enrollments/${application.json.id}/progress`,
     { weekId: "week-2", completed: true },
   );
   assert.equal(partial.json.progress.courseCompleted, false);
   const complete = await call(
     "PATCH",
     `/api/app/account/enrollments/${application.json.id}/progress`,
     { weekId: "week-1", completed: true },
   );
   assert.equal(complete.json.progress.completedWeeks, 2);
   assert.equal(complete.json.progress.courseCompleted, true);
   const notifications = await call("GET", "/api/app/account/notifications");
  assert.equal(notifications.json.unreadCount, 2);
  assert.deepEqual(
    notifications.json.items.map((item: any) => item.type).sort(),
    ["enrollment_approved", "enrollment_submitted"],
  );
  const notificationId = notifications.json.items[0].id;
  assert.equal(
    (await call("POST", `/api/app/account/notifications/${notificationId}/read`)).status,
    200,
  );
  assert.equal(
    (await call("GET", "/api/app/account/notifications")).json.unreadCount,
    1,
  );
  assert.equal((await call("POST", "/api/app/account/notifications/read-all")).status, 200);
  assert.equal(
    (await call("GET", "/api/app/account/notifications")).json.unreadCount,
    0,
  );
  setCookie(otherCookie);
});
