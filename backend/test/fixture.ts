import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before } from "node:test";

export const DATA_DIR = fs.mkdtempSync(
  path.join(os.tmpdir(), "spark-security-backend-test-"),
);
process.env.DATA_DIR = DATA_DIR;
process.env.DB_FILE = path.join(DATA_DIR, "spark.db");
process.env.MEDIA_DIR = path.join(DATA_DIR, "media");
process.env.ADMIN_PASSWORD = "Sparkadmin123";
process.env.ADMIN_PATH = "0123456789abcdef0123456789abcdef";
process.env.NODE_ENV = "test";

const [{ app }, database, schema] = await Promise.all([
  import("../src/app.js"),
  import("../src/db/client.js"),
  import("../src/db/schema.js"),
]);

export const { db, closeDatabase } = database;
export const tables = schema;
export const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(64),
]);

let server: ReturnType<typeof app.listen>;
let base = "";
let cookie = "";
let studentSequence = 0;

before(async () => {
  server = app.listen(0);
  await new Promise<void>((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Test server did not bind to a TCP port.");
  base = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (server?.listening)
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  closeDatabase();
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
});

export function setCookie(value: string) {
  cookie = value;
}

export function getCookie() {
  return cookie;
}

export async function registerStudent(input: {
  fullName?: string;
  email?: string;
  phone?: string;
  password?: string;
} = {}) {
  const sequence = ++studentSequence;
  const email = input.email ?? `student${sequence}@example.test`;
  const result = await call("POST", "/api/app/account/register", {
    fullName: input.fullName ?? "Test Student",
    email,
    phone: input.phone ?? "0911223301",
    password: input.password ?? "StudentPass123",
  });
  return { ...result, email, cookie };
}

export async function call(
  method: string,
  route: string,
  body?: unknown,
  headers: Record<string, string> = {},
  redirect: RequestRedirect = "follow",
) {
  const isForm = body instanceof FormData;
  const response = await fetch(`${base}${route}`, {
    method,
    headers: {
      "X-Requested-With": "spark",
      ...(cookie ? { cookie } : {}),
      ...(body && !isForm ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    redirect,
    body: body
      ? isForm
        ? body
        : JSON.stringify(body)
      : undefined,
  });
  const setCookieHeader = response.headers.get("set-cookie");
  if (setCookieHeader) cookie = setCookieHeader.split(";")[0];
  return {
    status: response.status,
    json: (await response.clone().json().catch(() => ({}))) as any,
    response,
  };
}

export async function login() {
  const result = await call("POST", "/api/admin/login", {
    email: "admin@sparksecurity.local",
    password: "Sparkadmin123",
  });
  if (result.status !== 200)
    throw new Error(`Admin login failed with HTTP ${result.status}.`);
  return result;
}

export function enrollmentForm(
  fields: Record<string, string> = {},
  file: "png" | "none" = "png",
) {
  const form = new FormData();
  const values = {
    courseSlug: "feature-course",
    fullName: "Feature Student",
    email: "feature.student@example.test",
    username: "feature_student",
    phone: "0911223301",
    telegram: "@featurestudent",
    consent: "true",
    receiptType: "upload",
    ...fields,
  };
  for (const [key, value] of Object.entries(values)) form.set(key, value);
  if (file === "png")
    form.set("receipt", new Blob([PNG], { type: "image/png" }), "receipt.png");
  return form;
}

export function imageForm(buffer: Buffer = PNG, mime = "image/png") {
  const form = new FormData();
  form.set("file", new Blob([buffer], { type: mime }), "image.png");
  return form;
}
