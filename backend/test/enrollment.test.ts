import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { eq } from "drizzle-orm";
import {
  call,
  db,
  enrollmentForm,
  login,
  registerStudent,
  setCookie,
  tables,
} from "./fixture.js";
import { receiptPath } from "../src/lib/storage.js";

let courseId = 0;
let uploadedRef = "";
let linkedRef = "";
let uploadedEnrollmentId = 0;
let linkedEnrollmentId = 0;

test("prepare a published course and exercise enrollment validation", async () => {
  await login();
  const course = await call("POST", "/api/admin/courses", {
    title: "Enrollment Feature Course",
    slug: "feature-course",
    status: "published",
    level: "Beginner",
    language: "en",
    objectives: ["Practice safe enrollment"],
    topics: ["Local lab"],
    skills: ["Testing"],
  });
  assert.equal(course.status, 200);
  courseId = course.json.id;
  const cohort = await call("POST", "/api/app/admin/cohorts", {
    courseSlug: "feature-course",
    label: "Enrollment Cohort",
    startDate: "2026-11-20",
    totalSeats: 1,
    priceEtb: 300,
    isOpen: true,
  });
  assert.equal(cohort.status, 201);
  setCookie("");

  assert.equal(
    (await call("POST", "/api/enroll", enrollmentForm())).status,
    401,
  );
  const uploadStudent = await registerStudent({
    fullName: "Upload Student",
    email: "upload.student@example.test",
    phone: "0911223304",
  });
  const uploadCookie = uploadStudent.cookie;

  assert.equal(
    (await call("POST", "/api/enroll", enrollmentForm({ courseSlug: "missing-course" }))).status,
    404,
  );
  assert.equal(
    (
      await call(
        "POST",
        "/api/enroll",
        enrollmentForm({ telegram: "bad" }, "none"),
      )
    ).status,
    400,
  );
  const invalidReceipt = await call(
    "POST",
    "/api/enroll",
    enrollmentForm(
      { email: "invalid-receipt@example.test", receiptType: "link", receiptLink: "http://example.test/receipt" },
      "none",
    ),
  );
  assert.equal(invalidReceipt.status, 400);
  assert.equal(invalidReceipt.json.fields.receipt, "Enter a valid https:// receipt link.");
  assert.equal(
    (await call(
      "POST",
      "/api/enroll",
      enrollmentForm({ email: "missing-receipt@example.test" }, "none"),
    )).status,
    400,
  );
  const badBytes = new FormData();
  for (const [key, value] of Object.entries({
    courseSlug: "feature-course",
    fullName: "Bad File Student",
    email: "bad-file@example.test",
    phone: "0911223302",
    telegram: "@badfilestudent",
    consent: "true",
  }))
    badBytes.set(key, value);
  badBytes.set("receipt", new Blob(["not an image"], { type: "image/png" }), "bad.png");
  assert.equal((await call("POST", "/api/enroll", badBytes)).status, 400);

  const oversized = new FormData();
  for (const [key, value] of Object.entries({
    courseSlug: "feature-course",
    fullName: "Large File Student",
    email: "large-file@example.test",
    phone: "0911223303",
    telegram: "@largefilestudent",
    consent: "true",
  }))
    oversized.set(key, value);
  oversized.set(
    "receipt",
    new Blob([Buffer.alloc(5 * 1024 * 1024 + 1)], { type: "application/pdf" }),
    "large.pdf",
  );
  const tooLarge = await call("POST", "/api/enroll", oversized);
  assert.equal(tooLarge.status, 400);
  assert.match(tooLarge.json.error, /5 MB/);

  const uploaded = await call(
    "POST",
    "/api/enroll",
    enrollmentForm({
      email: "upload.student@example.test",
      phone: "0911223304",
      telegram: "@uploadstudent",
    }),
  );
  assert.equal(uploaded.status, 201);
  uploadedRef = uploaded.json.ref;
  uploadedEnrollmentId = uploaded.json.id;
  assert.equal(uploaded.json.amount, 300);
  assert.match(uploadedRef, /^SPK-[0-9A-F]{10}$/);

  const linkStudent = await registerStudent({
    fullName: "Link Student",
    email: "link.student@example.test",
    phone: "0911223305",
  });
  const linked = await call(
    "POST",
    "/api/enroll",
    enrollmentForm(
      {
        email: "link.student@example.test",
        phone: "0911223305",
        telegram: "@linkstudent",
        receiptType: "link",
        receiptLink: "https://receipts.example.test/payment/abc",
      },
      "none",
    ),
  );
  assert.equal(linked.status, 201);
  linkedRef = linked.json.ref;
  linkedEnrollmentId = linked.json.id;

  setCookie(uploadCookie);
  const duplicate = await call(
    "POST",
    "/api/enroll",
    enrollmentForm({
      email: "UPLOAD.STUDENT@example.test",
      phone: "0911223999",
      telegram: "@anotherstudent",
    }),
  );
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.json.code, "already_registered");
});

test("private receipt access, admin filtering, review actions, and status lookup", async () => {
  await login();
  const storedEnrollment = db
    .select()
    .from(tables.enrollments)
    .where(eq(tables.enrollments.id, uploadedEnrollmentId))
    .get();
  assert.ok(storedEnrollment?.receiptFile);
  const storedPath = receiptPath(storedEnrollment.receiptFile);
  assert.equal(fs.existsSync(storedPath), true);

  const unauthenticatedCookie = "";
  setCookie(unauthenticatedCookie);
  assert.equal(
    (await call("GET", `/api/admin/enrollments/${uploadedEnrollmentId}/receipt`)).status,
    401,
  );
  await login();

  const privateReceipt = await call(
    "GET",
    `/api/admin/enrollments/${uploadedEnrollmentId}/receipt`,
  );
  assert.equal(privateReceipt.status, 200);
  assert.equal(privateReceipt.response.headers.get("content-type"), "image/png");
  assert.equal(privateReceipt.response.headers.get("cache-control"), "private, no-store");
  assert.equal(privateReceipt.response.headers.get("content-disposition"), "inline");
  assert.match(privateReceipt.response.headers.get("content-security-policy") ?? "", /sandbox/);

  const legacyList = await call("GET", "/api/admin/enrollments?q=uploadstudent");
  assert.equal(legacyList.json.total, 1);
  assert.equal(legacyList.json.items[0].id, uploadedEnrollmentId);
  assert.equal(
    (await call("GET", "/api/admin/enrollments?status=approved")).json.total,
    0,
  );
  const details = await call("GET", `/api/admin/enrollments/${uploadedEnrollmentId}`);
  assert.equal(details.status, 200);
  assert.equal("receiptFile" in details.json, false);
  assert.equal("ip" in details.json, false);
  assert.ok(Array.isArray(details.json.history));
  assert.equal((await call("GET", "/api/admin/enrollments/999999")).status, 404);
  assert.equal(
    (await call("PUT", `/api/admin/enrollments/${uploadedEnrollmentId}/note`, {
      note: "Reviewed through the feature suite",
    })).status,
    200,
  );
  assert.equal(
    (await call("GET", `/api/admin/enrollments/${uploadedEnrollmentId}`)).json.adminNote,
    "Reviewed through the feature suite",
  );

  const list = (await call("GET", "/api/app/admin/enrollments?status=pending")).json;
  assert.ok(list.items.some((entry: any) => entry.id === uploadedEnrollmentId));
  const linked = list.items.find((entry: any) => entry.id === linkedEnrollmentId);
  assert.equal(linked.receiptType, "link");
  assert.equal(linked.receiptRef, "https://receipts.example.test/payment/abc");
  assert.equal(
    (await call("GET", `/api/app/admin/enrollments/${uploadedEnrollmentId}`)).json.id,
    uploadedEnrollmentId,
  );
  assert.equal((await call("GET", "/api/app/admin/enrollments/999999")).status, 404);

  assert.equal(
    (await call("POST", "/api/enroll/status", { ref: uploadedRef, phone: "0900000000" })).status,
    404,
  );
  assert.equal(
    (await call("POST", "/api/enroll/status", { ref: uploadedRef.toLowerCase(), phone: "+251911223304" })).json.status,
    "pending",
  );
  assert.equal(
    (await call("POST", "/api/enroll/status", { ref: "not-a-reference", phone: "0911223304" })).status,
    404,
  );

  const approved = await call(
    "POST",
    `/api/admin/enrollments/${uploadedEnrollmentId}/decision`,
    { decision: "approve", accessNote: "https://class.example.test/join" },
  );
  assert.deepEqual(approved.json, { ok: true });
  assert.equal(
    (await call("POST", `/api/admin/enrollments/${uploadedEnrollmentId}/decision`, {
      decision: "approve",
    })).status,
    409,
  );
  assert.equal(
    (await call("POST", `/api/admin/enrollments/${uploadedEnrollmentId}/decision`, {
      decision: "unknown",
    })).status,
    400,
  );
  const status = await call("POST", "/api/enroll/status", {
    ref: uploadedRef,
    phone: "0911223304",
  });
  assert.equal(status.json.status, "approved");
  assert.equal(status.json.instructions, "https://class.example.test/join");
  assert.equal((await call("GET", "/api/site")).json.courses[0].open, false);

  const rejected = await call(
    "POST",
    `/api/admin/enrollments/${linkedEnrollmentId}/decision`,
    { decision: "reject" },
  );
  assert.deepEqual(rejected.json, { ok: true });
  assert.equal((await call("GET", `/api/admin/enrollments/${linkedEnrollmentId}`)).status, 404);
  assert.equal(
    (await call("POST", "/api/enroll/status", { ref: linkedRef, phone: "0911223305" })).status,
    404,
  );
  assert.equal(fs.existsSync(storedPath), true, "rejection of a link receipt must not remove another file");

  const receiptMissing = await call("GET", "/api/admin/enrollments/999999/receipt");
  assert.equal(receiptMissing.status, 404);
});
