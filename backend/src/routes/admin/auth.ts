import type { Router } from "express";
import { eq } from "drizzle-orm";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { requireCsrfHeader as csrf } from "../../middleware/csrf.js";
import { requireAdminSession as requireAdmin } from "../../middleware/adminSession.js";
import { createRateLimit as limiter } from "../../middleware/rateLimit.js";
import {
  DUMMY_PASSWORD_HASH as DUMMY,
  hashPassword as hash,
  verifyPassword as verify,
  isStrongPassword as pwOk,
} from "../../lib/password.js";
import {
  createAdminSession as startSession,
  revokeAdminSession as endSession,
  revokeOtherAdminSessions as dropOtherSessions,
} from "../../middleware/adminSession.js";
import {
  newTotpSecret as newSecret,
  verifyTotp as totpOk,
} from "../../lib/totp.js";
import { bad, log, short } from "./shared.js";
export function mountAuth(r: Router) {
  r.use(csrf);
  r.post(
    "/login",
    limiter(20, 900000),
    limiter(5, 900000, (q) => `${q.ip}|${String(q.body?.email).toLowerCase()}`),
    (q, s) => {
      const email = short(q.body?.email, 120).toLowerCase(),
        a = db.select().from(t.admins).where(eq(t.admins.email, email)).get(),
        password = verify(q.body?.password || "", a?.passHash || DUMMY),
        ok = !!a && password && (!a.totpOn || totpOk(a.totpSecret, q.body?.code));
      if (!ok) {
        log(q, "login_failed", null, email);
        return bad(
          s,
          a && password && a.totpOn && !q.body?.code
            ? "Enter your authentication code."
            : "Invalid credentials.",
          401,
        );
      }
      startSession(s, a.id, q.ip || "");
      log(q, "login", null, a.email);
      s.json({ ok: true });
    },
  );
  r.post("/logout", (q, s) => {
    endSession(q, s);
    s.json({ ok: true });
  });
  r.use(requireAdmin);
  r.get("/me", (q: any, s) =>
    s.json({ email: q.admin.email, totp: !!q.admin.totpOn }),
  );
  r.post("/password", limiter(5, 900000), (q: any, s) => {
    const a = db.select().from(t.admins).where(eq(t.admins.id, q.admin.id)).get(),
      { current, next, confirm } = q.body || {};
    if (!a || !verify(current || "", a.passHash))
      return bad(s, "Current password is incorrect.", 403);
    if (next !== confirm) return bad(s, "New passwords do not match.");
    if (!pwOk(next))
      return bad(
        s,
        "Use at least 10 characters with upper case, lower case, and a number.",
      );
    db.update(t.admins)
      .set({ passHash: hash(next) })
      .where(eq(t.admins.id, a.id))
      .run();
    dropOtherSessions(a.id, q);
    log(q, "password_changed", `admin:${a.id}`);
    s.json({ ok: true });
  });
  r.post("/2fa/setup", (q: any, s) => {
    const secret = newSecret();
    db.update(t.admins)
      .set({ totpSecret: secret, totpOn: 0 })
      .where(eq(t.admins.id, q.admin.id))
      .run();
    s.json({
      secret,
      uri: `otpauth://totp/Spark%20Security:${encodeURIComponent(q.admin.email)}?secret=${secret}&issuer=Spark%20Security`,
    });
  });
  r.post("/2fa/enable", (q: any, s) => {
    const a = db.select().from(t.admins).where(eq(t.admins.id, q.admin.id)).get();
    if (!a?.totpSecret || !totpOk(a.totpSecret, q.body?.code))
      return bad(s, "Code is incorrect.");
    db.update(t.admins)
      .set({ totpOn: 1 })
      .where(eq(t.admins.id, q.admin.id))
      .run();
    log(q, "2fa_enabled");
    s.json({ ok: true });
  });
  r.post("/2fa/disable", (q: any, s) => {
    const a = db.select().from(t.admins).where(eq(t.admins.id, q.admin.id)).get();
    if (!a || !verify(q.body?.password || "", a.passHash))
      return bad(s, "Password is incorrect.", 403);
    db.update(t.admins)
      .set({ totpOn: 0, totpSecret: null })
      .where(eq(t.admins.id, q.admin.id))
      .run();
    log(q, "2fa_disabled");
    s.json({ ok: true });
  });
}
