import assert from "node:assert/strict";
import { test } from "node:test";
import { eq } from "drizzle-orm";
import {
  call,
  db,
  getCookie,
  login,
  registerStudent,
  setCookie,
  tables,
} from "./fixture.js";

const content = {
  outcomes: ["Use a safe lab workflow"],
  weeks: [{ title: "Foundations", topics: ["Set up a local lab"] }],
  requirements: ["A computer"],
  audience: ["New learners"],
};

let instructorId = 0;
let foreignCohortId = 0;

function courseBody(slug: string, language: string) {
  return {
    slug,
    title: `Course ${slug}`,
    status: "published",
    sortOrder: 1,
    level: "Beginner",
    duration: "3 weeks",
    sessions: 6,
    labs: 3,
    description: "A practical integration course.",
    cover: "/media/course-cover.webp",
    skills: ["Lab setup"],
    content,
    instructorIds: instructorId ? [instructorId] : [],
    language,
    platform: "Online",
    cohortsPerYear: 2,
  };
}

test("React admin authentication and course CRUD/language filtering", async () => {
  setCookie("");
  assert.equal((await call("GET", "/api/app/admin/me")).status, 401);
  assert.equal(
    (
      await call(
        "POST",
        "/api/app/admin/login",
        { email: "admin@sparksecurity.local", password: "wrong" },
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await call(
        "POST",
        "/api/app/admin/login",
        { email: "admin@sparksecurity.local", password: "Sparkadmin123" },
        { "X-Requested-With": "" },
      )
    ).status,
    403,
  );

  await login();
  const mentor = await call("POST", "/api/admin/mentors", {
    name: "Feature Team",
    role: "Instructor",
    bio: "Practical security educators.",
    photo: "/media/instructor.webp",
    published: true,
  });
  assert.equal(mentor.status, 200);
  instructorId = mentor.json.id;
  assert.equal(
    (await call("GET", "/api/app/admin/me")).json.email,
    "admin@sparksecurity.local",
  );
  const om = await call("POST", "/api/app/admin/courses", courseBody("feature-om-course", "om"));
  const am = await call("POST", "/api/app/admin/courses", courseBody("feature-am-course", "am"));
  const en = await call("POST", "/api/app/admin/courses", courseBody("feature-en-course", "en"));
  assert.equal(om.status, 201);
  assert.equal(am.status, 201);
  assert.equal(en.status, 201);
  assert.equal(
    (await call("POST", "/api/app/admin/courses", courseBody("feature-om-course", "om"))).status,
    409,
  );
  assert.equal(
    (await call("POST", "/api/app/admin/courses", courseBody("invalid-language", "xx"))).status,
    400,
  );
  assert.equal(
    (await call("POST", "/api/app/admin/courses", {
      ...courseBody("invalid-content", "en"),
      content: { weeks: "not-an-array" },
    })).status,
    400,
  );
  assert.equal(
    (await call("PATCH", "/api/app/admin/courses/missing-course", {
      language: "en",
    })).status,
    404,
  );
  assert.equal((await call("GET", "/api/app/admin/courses/feature-om-course")).status, 200);

  const list = (await call("GET", "/api/app/admin/courses")).json;
  assert.ok(list.some((course: any) => course.slug === "feature-om-course"));
  assert.ok(list.some((course: any) => course.cohortCount === 0));
  assert.equal((await call("GET", "/api/app/courses?lang=xx")).status, 400);
  const all = (await call("GET", "/api/app/courses")).json;
  const oromo = (await call("GET", "/api/app/courses?lang=om")).json;
  const amharic = (await call("GET", "/api/app/courses?lang=am")).json;
  assert.ok(all.some((course: any) => course.slug === "feature-om-course"));
  assert.ok(all.some((course: any) => course.slug === "feature-am-course"));
  assert.ok(oromo.some((course: any) => course.language === "en"));
  assert.ok(oromo.some((course: any) => course.language === "om"));
  assert.ok(oromo.every((course: any) => course.language !== "am"));
  assert.ok(amharic.some((course: any) => course.language === "en"));
  assert.ok(amharic.some((course: any) => course.language === "am"));
  assert.ok(amharic.every((course: any) => course.language !== "om"));

  const changed = await call("PATCH", "/api/app/admin/courses/feature-om-course", {
    language: "en",
    description: "Updated course description.",
  });
  assert.equal(changed.status, 200);
  assert.equal(changed.json.language, "en");
  assert.equal(changed.json.content.weeks[0].topics[0], "Set up a local lab");
  const publicDetail = await call("GET", "/api/app/courses/feature-om-course");
  assert.equal(publicDetail.status, 200);
  assert.equal(publicDetail.json.language, "en");
  assert.equal(publicDetail.json.cover, "/media/course-cover.webp");
  assert.equal(publicDetail.json.content.instructors[0].photo, "/media/instructor.webp");
  assert.equal((await call("GET", "/api/app/courses/feature-am-course")).json.language, "am");
  assert.equal((await call("DELETE", "/api/app/admin/courses/absent")).status, 404);
});

test("cohort validation, public visibility, capacity, and cohort CRUD", async () => {
  await login();
  const invalidCourse = await call("POST", "/api/app/admin/cohorts", {
    courseSlug: "not-a-course",
    label: "Invalid",
    startDate: "2026-11-20",
    totalSeats: 2,
    priceEtb: 500,
  });
  assert.equal(invalidCourse.status, 400);
  const invalidDate = await call("POST", "/api/app/admin/cohorts", {
    courseSlug: "feature-om-course",
    startDate: "2026-02-31",
    totalSeats: 2,
    priceEtb: 500,
  });
  assert.equal(invalidDate.status, 400);
  assert.equal(
    (await call("POST", "/api/app/admin/cohorts", {
      courseSlug: "feature-om-course",
      startDate: "2026-11-20",
      totalSeats: 501,
      priceEtb: 500,
    })).status,
    400,
  );
  assert.equal(
    (await call("POST", "/api/app/admin/cohorts", {
      courseSlug: "feature-om-course",
      startDate: "2026-11-20",
      totalSeats: 2,
      priceEtb: -1,
    })).status,
    400,
  );

  const first = await call("POST", "/api/app/admin/cohorts", {
    courseSlug: "feature-om-course",
    label: "First Cohort",
    startDate: "2026-11-20",
    totalSeats: 1,
    priceEtb: 900,
    schedule: "Saturday",
    isOpen: true,
  });
  const second = await call("POST", "/api/app/admin/cohorts", {
    courseSlug: "feature-om-course",
    label: "Second Cohort",
    startDate: "2026-12-20",
    totalSeats: 3,
    priceEtb: 1200,
    schedule: "Sunday",
    isOpen: true,
  });
  const foreign = await call("POST", "/api/app/admin/cohorts", {
    courseSlug: "feature-am-course",
    label: "Other Course Cohort",
    startDate: "2026-11-25",
    totalSeats: 2,
    priceEtb: 700,
    isOpen: true,
  });
  assert.equal(first.status, 201);
  assert.equal(first.json.seatsLeft, 1);
  assert.equal(second.status, 201);
  assert.equal(foreign.status, 201);
  foreignCohortId = foreign.json.id;
  assert.equal(
    (await call("GET", "/api/app/cohorts/feature-om-course")).json.id,
    first.json.id,
  );
  const allCohorts = (await call("GET", "/api/app/admin/cohorts?courseSlug=feature-om-course")).json;
  assert.equal(allCohorts.length, 2);
  assert.equal(
    (await call("GET", "/api/app/admin/cohorts?courseSlug=feature-om-course&isOpen=false")).json.length,
    0,
  );

  const updated = await call("PATCH", `/api/app/admin/cohorts/${second.json.id}`, {
    label: "Updated Second",
    totalSeats: 4,
    priceEtb: 1300,
    isOpen: false,
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.json.label, "Updated Second");
  assert.equal(updated.json.seatsLeft, 4);
  assert.equal(
    (await call("PATCH", `/api/app/admin/cohorts/${second.json.id}`, {
      totalSeats: 501,
    })).status,
    400,
  );
  assert.equal(
    (await call("PATCH", `/api/app/admin/cohorts/${second.json.id}`, {
      priceEtb: 1000001,
    })).status,
    400,
  );
  assert.equal((await call("GET", "/api/app/cohorts/feature-om-course")).json.id, first.json.id);
  assert.equal((await call("PATCH", "/api/app/admin/cohorts/999999", {})).status, 404);
});

test("manual enrollments, move, list filters, bulk verify, CSV, and cleanup", async () => {
  await login();
  const adminCookie = getCookie();
  for (const [email, phone, fullName] of [
    ["verified@example.test", "0911223303", "Verified Student"],
    ["verified2@example.test", "0911223304", "Second Verified Student"],
    ["verified.second@example.test", "0911223307", "Second Cohort Verified Student"],
    ["pending@example.test", "0911223305", 'CSV "Student"'],
    ["bulk@example.test", "0911223306", "Bulk Verify Student"],
  ]) {
    const student = await registerStudent({ email, phone, fullName });
    assert.equal(student.status, 201);
  }
  setCookie(adminCookie);
  const cohorts = (await call("GET", "/api/app/admin/cohorts?courseSlug=feature-om-course")).json;
  const openCohort = cohorts.find((cohort: any) => cohort.label === "First Cohort");
  const closedCohort = cohorts.find((cohort: any) => cohort.label === "Updated Second");
  assert.ok(openCohort && closedCohort);
  assert.equal(
    (await call("POST", "/api/app/admin/enrollments", {
      cohortId: openCohort.id,
      fullName: "X",
      email: "bad@example.test",
      phone: "0911223301",
      telegram: "@validstudent",
      status: "pending",
    })).status,
    400,
  );
  assert.equal(
    (await call("POST", "/api/app/admin/enrollments", {
      cohortId: openCohort.id,
      fullName: "Invalid Status Student",
      email: "valid@example.test",
      phone: "0911223302",
      telegram: "@validstudent",
      status: "rejected",
    })).status,
    400,
  );

  const verifiedAtCapacity = await call("POST", "/api/app/admin/enrollments", {
    cohortId: openCohort.id,
    fullName: "Verified Student",
    email: "verified@example.test",
    phone: "0911223303",
    telegram: "@verifiedstudent",
    status: "verified",
    adminNote: "Manually verified",
  });
  assert.equal(verifiedAtCapacity.status, 201);
  assert.equal(verifiedAtCapacity.json.status, "verified");
  assert.equal(verifiedAtCapacity.json.receiptType, "manual");
  assert.equal(verifiedAtCapacity.json.createdByAdmin, true);
  assert.equal(
    (await call("POST", "/api/app/admin/enrollments", {
      cohortId: openCohort.id,
      fullName: "Second Verified Student",
      email: "verified2@example.test",
      phone: "0911223304",
      telegram: "@verifiedstudent2",
      status: "verified",
    })).status,
    409,
  );
  const verifiedInSecond = await call("POST", "/api/app/admin/enrollments", {
    cohortId: closedCohort.id,
    fullName: "Second Cohort Verified Student",
    email: "verified.second@example.test",
    phone: "0911223307",
    telegram: "@verifiedsecond",
    status: "verified",
  });
  assert.equal(verifiedInSecond.status, 201);
  assert.equal(
    (await call("POST", `/api/app/admin/enrollments/${verifiedInSecond.json.id}/move`, {
      cohortId: openCohort.id,
    })).status,
    409,
  );

  const pending = await call("POST", "/api/app/admin/enrollments", {
    cohortId: closedCohort.id,
    fullName: 'CSV "Student"',
    email: "pending@example.test",
    phone: "0911223305",
    telegram: "@pendingstudent",
    status: "pending",
    adminNote: "Created for testing",
  });
  assert.equal(pending.status, 201);
  const moved = await call("POST", `/api/app/admin/enrollments/${pending.json.id}/move`, {
    cohortId: openCohort.id,
  });
  assert.equal(moved.status, 200);
  assert.equal(moved.json.cohortId, openCohort.id);
  assert.equal(moved.json.possibleDuplicate, false);
  assert.equal(
    (await call("POST", `/api/app/admin/enrollments/${pending.json.id}/move`, {
      cohortId: foreignCohortId,
    })).status,
    400,
  );
  assert.equal(
    (await call("POST", `/api/app/admin/enrollments/${pending.json.id}/move`, {
      cohortId: 999999,
    })).status,
    404,
  );
  assert.equal(
    (await call("PATCH", `/api/app/admin/enrollments/${pending.json.id}`, {
      status: "rejected",
    })).status,
    400,
  );
  assert.equal(
    (await call("PATCH", `/api/app/admin/enrollments/${pending.json.id}`, {
      adminNote: " Updated admin note ",
      accessNote: "Private instructions",
      telegramInvited: true,
    })).json.adminNote,
    "Updated admin note",
  );
  assert.equal(
    (await call("PATCH", `/api/app/admin/enrollments/${pending.json.id}`, {
      status: "verified",
    })).status,
    409,
    "verification must respect cohort capacity",
  );
  const failedBulk = await call("POST", "/api/app/admin/enrollments/bulk-verify", {
    ids: [pending.json.id],
  });
  assert.deepEqual(failedBulk.json.verified, []);
  assert.deepEqual(failedBulk.json.skipped, [
    { id: pending.json.id, reason: "cohort_full" },
  ]);
  assert.equal(
    (await call("POST", "/api/app/admin/enrollments/bulk-verify", { ids: [] })).status,
    400,
  );
  assert.equal(
    (await call("POST", "/api/app/admin/enrollments/bulk-verify", { ids: [0] })).status,
    400,
  );

  const pendingInRoom = await call("POST", "/api/app/admin/enrollments", {
    cohortId: closedCohort.id,
    fullName: "Bulk Verify Student",
    email: "bulk@example.test",
    phone: "0911223306",
    telegram: "@bulkstudent",
    status: "pending",
  });
  const bulk = await call("POST", "/api/app/admin/enrollments/bulk-verify", {
    ids: [pendingInRoom.json.id, pendingInRoom.json.id, 999999],
  });
  assert.deepEqual(bulk.json.verified, [pendingInRoom.json.id]);
  assert.deepEqual(bulk.json.skipped, [{ id: 999999, reason: "not_found" }]);
  assert.equal(
    (await call("PATCH", `/api/app/admin/enrollments/${pendingInRoom.json.id}`, {
      status: "pending",
    })).json.status,
    "pending",
  );
  const pendingRecord = db
    .select()
    .from(tables.enrollments)
    .where(eq(tables.enrollments.id, pendingInRoom.json.id))
    .get();
  assert.ok(pendingRecord);
  assert.equal(
    (await call("POST", `/api/enroll/status`, {
      ref: pendingRecord.ref,
      phone: "0911223306",
    })).json.status,
    "pending",
  );

  const filtered = await call(
    "GET",
    `/api/app/admin/enrollments?status=pending&courseSlug=feature-om-course&q=pending@example.test`,
  );
  assert.equal(filtered.json.total, 1);
  assert.equal(filtered.json.items[0].id, pending.json.id);
  assert.equal(
    (await call("GET", `/api/app/admin/enrollments?cohortId=${openCohort.id}`)).json.total,
    2,
  );
  const page = await call("GET", "/api/app/admin/enrollments?page=0");
  assert.equal(page.json.page, 1);
  assert.ok(page.json.pageCount >= 1);
  assert.equal((await call("GET", "/api/app/admin/summary")).status, 200);

  const csv = await call("GET", "/api/app/admin/enrollments/export.csv?status=pending");
  assert.match(csv.response.headers.get("content-type") ?? "", /text\/csv/);
  assert.match(csv.response.headers.get("content-disposition") ?? "", /enrollments\.csv/);
  const csvText = await csv.response.text();
  assert.match(csvText, /"Reference","Name","Email"/);
  assert.match(csvText, /"CSV ""Student"""/);

  assert.equal((await call("DELETE", `/api/app/admin/cohorts/${openCohort.id}`)).status, 409);
  assert.equal((await call("DELETE", "/api/app/admin/courses/feature-om-course")).status, 409);
  assert.equal(
    (await call("DELETE", `/api/app/admin/enrollments/${pending.json.id}`)).json.ok,
    true,
  );
  assert.equal((await call("GET", `/api/app/admin/enrollments/${pending.json.id}`)).status, 404);
  assert.equal((await call("DELETE", `/api/app/admin/enrollments/${pendingInRoom.json.id}`)).status, 200);
  assert.equal(
    (await call("DELETE", `/api/app/admin/enrollments/${verifiedAtCapacity.json.id}`)).status,
    200,
  );
  assert.equal(
    (await call("DELETE", `/api/app/admin/enrollments/${verifiedInSecond.json.id}`)).status,
    200,
  );

  assert.equal((await call("DELETE", `/api/app/admin/cohorts/${openCohort.id}`)).status, 200);
  assert.equal((await call("DELETE", `/api/app/admin/cohorts/${closedCohort.id}`)).status, 200);
  assert.equal((await call("DELETE", `/api/app/admin/cohorts/${foreignCohortId}`)).status, 200);
  assert.equal((await call("DELETE", "/api/app/admin/cohorts/999999")).status, 404);
  assert.equal((await call("DELETE", "/api/app/admin/courses/feature-om-course")).status, 200);
  assert.equal((await call("DELETE", "/api/app/admin/courses/feature-am-course")).status, 200);
  assert.equal((await call("DELETE", "/api/app/admin/courses/feature-en-course")).status, 200);

  const loggedOut = await call("POST", "/api/app/admin/logout");
  assert.deepEqual(loggedOut.json, { ok: true });
  assert.equal((await call("GET", "/api/app/admin/summary")).status, 401);
});
