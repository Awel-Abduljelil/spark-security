import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { and, eq } from "drizzle-orm";
import {
  call,
  db,
  login,
  setCookie,
  tables,
} from "./fixture.js";

test("public routes, hidden settings, response headers, and unknown routes", async () => {
  const health = await call("GET", "/api/health");
  assert.equal(health.status, 200);
  assert.deepEqual(health.json, { ok: true });
  assert.equal(health.response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(health.response.headers.get("x-frame-options"), "DENY");
  assert.equal(health.response.headers.get("x-powered-by"), null);

  const site = await call("GET", "/api/site");
  assert.equal(site.status, 200);
  assert.ok(site.json.settings);
  assert.equal("group_instructions" in site.json.settings, false);
  assert.ok(Array.isArray(site.json.courses));
  assert.ok(Array.isArray(site.json.mentors));
  assert.ok(Array.isArray(site.json.faqs));
  assert.equal((await call("GET", "/api/app/site")).status, 200);
  assert.equal((await call("GET", "/api/courses/not-a-real-course")).status, 404);
  assert.equal(
    (await call("GET", "/api/app/courses/not-a-real-course")).status,
    404,
  );
  assert.equal((await call("GET", "/api/app/cohorts/not-a-real-course")).status, 404);
  assert.deepEqual(
    (await call("GET", "/api/payment-methods")).json.methods.map((item: any) => item.type),
    ["Bank transfer", "Mobile money"],
  );

  const unknown = await call("GET", "/api/not-a-route");
  assert.equal(unknown.status, 404);
  assert.deepEqual(unknown.json, { error: "Not found" });
  const redirect = await call(
    "GET",
    "/legacy-admin/",
    undefined,
    { cookie: "" },
    "manual",
  );
  assert.equal(redirect.status, 302);
  assert.equal(
    redirect.response.headers.get("location"),
    `/${process.env.ADMIN_PATH}/settings/website`,
  );
});

test("admin authorization, CSRF, opaque session lifecycle, and expiration cleanup", async () => {
  setCookie("");
  assert.equal((await call("GET", "/api/admin/dashboard")).status, 401);
  assert.equal((await call("GET", "/api/app/admin/summary")).status, 401);
  assert.equal((await call("GET", "/api/admin/courses")).status, 401);
  assert.equal((await call("GET", "/api/app/admin/courses")).status, 401);
  assert.equal(
    (
      await call(
        "POST",
        "/api/admin/login",
        { email: "admin@sparksecurity.local", password: "Sparkadmin123" },
        { "X-Requested-With": "" },
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call("POST", "/api/admin/login", {
        email: "admin@sparksecurity.local",
        password: "wrong",
      })
    ).status,
    401,
  );

  const signedIn = await login();
  const setCookieHeader = signedIn.response.headers.get("set-cookie") ?? "";
  const token = setCookieHeader.match(/sid=([a-f0-9]{64})/)?.[1];
  assert.ok(token, "session token should be a 32-byte opaque hex value");
  assert.match(setCookieHeader, /HttpOnly/);
  assert.match(setCookieHeader, /SameSite=Strict/);
  assert.doesNotMatch(token, /^\w+\.\w+\.\w+$/);
  assert.equal((await call("GET", "/api/admin/me")).json.email, "admin@sparksecurity.local");
  assert.equal((await call("GET", "/api/app/admin/me")).json.email, "admin@sparksecurity.local");

  assert.deepEqual((await call("POST", "/api/admin/logout")).json, { ok: true });
  assert.equal((await call("GET", "/api/admin/dashboard")).status, 401);
  await login();

  const admin = db
    .select()
    .from(tables.admins)
    .where(eq(tables.admins.email, "admin@sparksecurity.local"))
    .get();
  assert.ok(admin);
  const expiredToken = "expired-test-session";
  const expiredHash = createHash("sha256").update(expiredToken).digest("hex");
  db.insert(tables.sessions)
    .values({
      tokenHash: expiredHash,
      adminId: admin.id,
      expiresAt: Date.now() - 1000,
      ip: "",
      createdAt: Date.now() - 10000,
    })
    .run();
  const expired = await call(
    "GET",
    "/api/admin/dashboard",
    undefined,
    { cookie: `sid=${expiredToken}` },
  );
  assert.equal(expired.status, 401);
  assert.equal(
    db
      .select()
      .from(tables.sessions)
      .where(eq(tables.sessions.tokenHash, expiredHash))
      .get(),
    undefined,
    "expired sessions should be deleted when an authenticated route is checked",
  );
  await login();

  assert.equal(
    db
      .select()
      .from(tables.sessions)
      .where(and(eq(tables.sessions.adminId, admin.id), eq(tables.sessions.tokenHash, expiredHash)))
      .get(),
    undefined,
  );
});

test("legacy admin CRUD, validation, publication, and settings filtering", async () => {
  await login();
  const draft = {
    title: "Feature Legacy Course",
    slug: "feature-course",
    status: "draft",
    level: "Beginner",
    language: "en",
    objectives: ["Understand the fundamentals"],
    topics: ["Local lab"],
    skills: ["Testing"],
  };
  const created = await call("POST", "/api/admin/courses", draft);
  assert.equal(created.status, 200);
  assert.equal(created.json.slug, draft.slug);
  assert.deepEqual(created.json.objectives, draft.objectives);
  assert.equal((await call("POST", "/api/admin/courses", draft)).status, 409);

  const invalidLevel = await call("PUT", `/api/admin/courses/${created.json.id}`, {
    ...created.json,
    level: "Expert",
  });
  assert.equal(invalidLevel.status, 400);
  const published = await call("PUT", `/api/admin/courses/${created.json.id}`, {
    ...created.json,
    status: "published",
  });
  assert.equal(published.status, 200);
  const cohort = await call("POST", "/api/app/admin/cohorts", {
    courseSlug: "feature-course",
    label: "Legacy Cohort",
    startDate: "2026-11-20",
    totalSeats: 0,
    priceEtb: 300,
    isOpen: true,
  });
  assert.equal(cohort.status, 201);
  assert.equal((await call("GET", "/api/courses/feature-course")).json.amount, 300);
  assert.equal((await call("GET", "/api/admin/courses/999999")).status, 404);
  assert.equal(
    (await call("DELETE", "/api/admin/courses/999999")).json.ok,
    true,
  );

  const faq = await call("POST", "/api/admin/faqs", {
    question: "Feature FAQ?",
    answer: "A useful answer.",
    published: true,
    sort: 2,
  });
  assert.equal(faq.status, 200);
  assert.ok((await call("GET", "/api/site")).json.faqs.some(
    (item: any) => item.question === "Feature FAQ?",
  ));
  assert.equal((await call("PUT", `/api/admin/faqs/${faq.json.id}`, {
    question: "Updated feature FAQ?",
    answer: "Updated answer.",
    published: false,
  })).status, 200);
  assert.equal(
    (await call("GET", "/api/site")).json.faqs.some(
      (item: any) => item.question === "Updated feature FAQ?",
    ),
    false,
  );
  assert.equal((await call("POST", "/api/admin/faqs", { answer: "Missing question" })).status, 400);
  assert.equal((await call("PUT", "/api/admin/faqs/999999", {
    question: "Missing FAQ",
    answer: "Not found.",
  })).status, 404);
  assert.deepEqual((await call("DELETE", `/api/admin/faqs/${faq.json.id}`)).json, { ok: true });

  const mentor = await call("POST", "/api/admin/mentors", {
    name: "Feature Mentor",
    role: "Instructor",
    specialties: ["Secure coding"],
    published: true,
  });
  assert.equal(mentor.status, 200);
  assert.ok((await call("GET", "/api/site")).json.mentors.some(
    (item: any) => item.name === "Feature Mentor",
  ));
  assert.equal((await call("PUT", `/api/admin/mentors/${mentor.json.id}`, {
    name: "Updated Feature Mentor",
    published: false,
  })).status, 200);
  assert.equal((await call("GET", "/api/site")).json.mentors.some(
    (item: any) => item.name === "Updated Feature Mentor",
  ), false);
  assert.equal((await call("DELETE", `/api/admin/mentors/${mentor.json.id}`)).status, 200);

  const method = await call("POST", "/api/admin/payment-methods", {
    type: "Bank transfer",
    bank: "Local Bank",
    holder: "Spark Security",
    number: "123456",
    active: true,
  });
  assert.equal(method.status, 200);
  assert.equal((await call("GET", "/api/payment-methods")).json.methods.length, 3);
  assert.equal((await call("PUT", `/api/admin/payment-methods/${method.json.id}`, {
    type: "Bank transfer",
    bank: "Local Bank",
    holder: "Spark Security",
    number: "123456",
    active: false,
  })).status, 200);
  assert.equal((await call("GET", "/api/payment-methods")).json.methods.length, 2);
  assert.equal((await call("POST", "/api/admin/payment-methods", {})).status, 400);
  assert.deepEqual((await call("DELETE", `/api/admin/payment-methods/${method.json.id}`)).json, { ok: true });

  const setting = await call("PUT", "/api/admin/settings", {
    contact_email: " feature@example.test ",
    does_not_exist: "ignored",
    group_instructions: "Private class link",
  });
  assert.equal(setting.status, 200);
  const settings = (await call("GET", "/api/admin/settings")).json;
  assert.equal(settings.contact_email, "feature@example.test");
  assert.equal(settings.does_not_exist, undefined);
  assert.equal((await call("GET", "/api/site")).json.settings.group_instructions, undefined);
  assert.equal((await call("GET", "/api/app/site")).json.settings.group_instructions, undefined);

  const audit = (await call("GET", "/api/admin/audit")).json;
  for (const action of ["courses_created", "courses_updated", "faqs_created", "mentors_created", "paymentMethods_created", "settings_updated"])
    assert.ok(audit.some((entry: any) => entry.action === action), `missing audit action ${action}`);
  assert.equal((await call("DELETE", `/api/admin/courses/${created.json.id}`)).status, 200);
});

test("contact form spam filtering, validation, inbox lifecycle, and rate limiting", async () => {
  const invalid = await call("POST", "/api/contact", {
    name: "A",
    email: "not-an-email",
    message: "short",
  });
  assert.equal(invalid.status, 400);
  const honeypot = await call("POST", "/api/contact", {
    name: "Hidden Bot",
    email: "bot@example.test",
    message: "This should not be stored.",
    website: "https://spam.example.test",
  });
  assert.equal(honeypot.status, 200);

  for (let i = 1; i <= 3; i++) {
    const submitted = await call("POST", "/api/contact", {
      name: `Feature Contact ${i}`,
      email: `contact${i}@example.test`,
      message: "A sufficiently long message for integration testing.",
    });
    assert.equal(submitted.status, 201);
  }
  const limited = await call("POST", "/api/contact", {
    name: "Rate Limited",
    email: "limited@example.test",
    message: "A sufficiently long message for integration testing.",
  });
  assert.equal(limited.status, 429);

  const messages = (await call("GET", "/api/admin/messages")).json;
  assert.equal(messages.length, 3);
  const first = messages[0];
  assert.equal(typeof first.created_at, "number");
  assert.equal("createdAt" in first, false);
  assert.equal((await call("PUT", `/api/admin/messages/${first.id}/read`)).status, 200);
  assert.equal((await call("GET", "/api/admin/messages")).json.find(
    (message: any) => message.id === first.id,
  ).read, 1);
  assert.deepEqual((await call("DELETE", `/api/admin/messages/${first.id}`)).json, { ok: true });
  assert.equal((await call("GET", "/api/admin/messages")).json.length, 2);
});
