import type { Router } from "express";
import { eq } from "drizzle-orm";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { requireCsrfHeader as csrf } from "../../middleware/csrf.js";
import { createRateLimit as limiter } from "../../middleware/rateLimit.js";
import {
  DUMMY_PASSWORD_HASH as DUMMY,
  verifyPassword as verify,
} from "../../lib/password.js";
import {
  createAdminSession as startSession,
  revokeAdminSession as endSession,
} from "../../middleware/adminSession.js";
import { verifyTotp as totpOk } from "../../lib/totp.js";
import { bad, log } from "./shared.js";
export function mountAuth(r: Router) {
  r.use(csrf);
  r.post(
    "/login",
    limiter(20, 900000),
    limiter(5, 900000, (q) => `${q.ip}|${String(q.body?.email).toLowerCase()}`),
    (q, s) => {
      const email = String(q.body?.email ?? "")
          .trim()
          .toLowerCase(),
        a = db.select().from(t.admins).where(eq(t.admins.email, email)).get(),
        pass = verify(q.body?.password || "", a?.passHash || DUMMY),
        ok = !!a && pass && (!a.totpOn || totpOk(a.totpSecret, q.body?.code));
      if (!ok) {
        log(q, "login_failed", null, email);
        return bad(
          s,
          a && pass && a.totpOn && !q.body?.code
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
}
