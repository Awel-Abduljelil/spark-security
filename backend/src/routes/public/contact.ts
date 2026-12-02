import type { Router } from "express";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { createRateLimit as limiter } from "../../middleware/rateLimit.js";
import { trimmedText as str } from "../../lib/validation.js";
export function mountContact(r: Router) {
  r.post("/contact", limiter(5, 3600000), (q, s) => {
    const b = q.body || {};
    if (b.website) return s.json({ ok: true });
    const name = str(b.name, 80),
      email = str(b.email, 120),
      message = str(b.message, 3000);
    if (name.length < 2 || !/^\S+@\S+\.\S+$/.test(email) || message.length < 10)
      return s.status(400).json({ error: "Please complete all fields." });
    db.insert(t.messages)
      .values({ name, email, body: message, createdAt: Date.now() })
      .run();
    s.status(201).json({ ok: true });
  });
}
