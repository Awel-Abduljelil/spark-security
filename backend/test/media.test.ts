import assert from "node:assert/strict";
import { test } from "node:test";
import { call, imageForm, login, PNG, setCookie } from "./fixture.js";

test("authenticated image uploads validate type and size and serve local media", async () => {
  setCookie("");
  assert.equal((await call("POST", "/api/admin/upload", imageForm())).status, 401);
  await login();

  const uploaded = await call("POST", "/api/admin/upload", imageForm());
  assert.equal(uploaded.status, 200);
  assert.match(uploaded.json.url, /^\/media\/[a-f0-9]+\.png$/);
  const served = await call("GET", uploaded.json.url);
  assert.equal(served.status, 200);
  assert.match(served.response.headers.get("content-type") ?? "", /image\/png/);
  assert.equal(served.response.headers.get("x-content-type-options"), "nosniff");

  const unsupported = await call(
    "POST",
    "/api/admin/upload",
    imageForm(Buffer.from("%PDF-1.7\nnot an image"), "application/pdf"),
  );
  assert.equal(unsupported.status, 400);
  assert.match(unsupported.json.error, /JPEG, PNG, or WebP/);
  const invalid = await call(
    "POST",
    "/api/admin/upload",
    imageForm(Buffer.from("not an image"), "image/png"),
  );
  assert.equal(invalid.status, 400);
  const oversized = await call(
    "POST",
    "/api/admin/upload",
    imageForm(Buffer.alloc(2 * 1024 * 1024 + 1), "image/png"),
  );
  assert.equal(oversized.status, 400);
  assert.equal((await call("GET", "/media/not-found.png")).status, 404);
  assert.ok(PNG.length > 8);
});
