import type { Router } from "express";
import { asc, eq } from "drizzle-orm";
import { db } from "../../db/client.js";
import * as t from "../../db/schema.js";
import { bad, log, short } from "./shared.js";
import { parseJsonList as parseJ } from "../../lib/validation.js";
export function mountContent(r: Router) {
  function listField(value: any) {
    return JSON.stringify(
      Array.isArray(value)
        ? value.filter((x: any) => typeof x === "string")
        : String(value || "")
            .split("\n")
            .filter(Boolean),
    );
  }
  function resource(
    name: "mentors" | "faqs" | "paymentMethods",
    schema: any,
    columns: any,
    limits: Record<string, number>,
    required: string[],
    validator?: (v: any) => string,
  ) {
    const route = name === "paymentMethods" ? "/payment-methods" : `/${name}`,
      table = schema;
    const map = (b: any) => {
      const o: any = {};
      for (const [key, col] of Object.entries(columns)) {
        const value = b[key];
        o[col as string] =
          key === "published" || key === "active"
            ? value
              ? 1
              : 0
            : key === "sort"
              ? Math.trunc(Number(value) || 0)
              : ["specialties", "achievements"].includes(key)
                ? listField(value)
                : short(value, limits[key] || 500);
      }
      return o;
    };
    r.get(route, (_q, s) =>
      s.json(
        db
          .select()
          .from(table)
          .orderBy(asc(table.sort), asc(table.id))
          .all()
          .map((row: any) => ({
            ...row,
            ...Object.fromEntries(
              ["specialties", "achievements"]
                .filter((k) => row[k])
                .map((k) => [k, parseJ(row[k])]),
            ),
          })),
      ),
    );
    const save = (q: any, s: any, id?: number) => {
      const o = map(q.body || {});
      for (const field of required) {
        const col = columns[field];
        if (!o[col]) return bad(s, `${field} is required.`);
      }
      const e = validator?.(q.body || {});
      if (e) return bad(s, e);
      let key = id;
      if (id) {
        if (!db.update(table).set(o).where(eq(table.id, id)).run().changes)
          return bad(s, "Not found", 404);
      } else
        key = db.insert(table).values(o).returning({ id: table.id }).get().id;
      log(q, id ? `${name}_updated` : `${name}_created`, `${name}:${key}`);
      s.json({
        ...db.select().from(table).where(eq(table.id, key!)).get(),
        ...Object.fromEntries(
          ["specialties", "achievements"]
            .filter((k) => o[columns[k]])
            .map((k) => [k, parseJ(o[columns[k]])]),
        ),
      });
    };
    r.post(route, (q: any, s) => save(q, s));
    r.put(`${route}/:id`, (q: any, s) => save(q, s, Number(q.params.id)));
    r.delete(`${route}/:id`, (q: any, s) => {
      db.delete(table)
        .where(eq(table.id, Number(q.params.id)))
        .run();
      log(q, `${name}_deleted`);
      s.json({ ok: true });
    });
  }
  resource(
    "mentors",
    t.mentors,
    {
      name: "name",
      role: "role",
      bio: "bio",
      specialties: "specialties",
      achievements: "achievements",
      photo: "photo",
      linkedin: "linkedin",
      github: "github",
      published: "published",
      sort: "sort",
    },
    { name: 120, role: 120, bio: 2000, photo: 300, linkedin: 300, github: 300 },
    ["name"],
    (b) => {
      for (const key of ["linkedin", "github"])
        if (b[key])
          try {
            if (new URL(b[key]).protocol !== "https:")
              return `${key === "linkedin" ? "LinkedIn" : "GitHub"} links must be valid https:// URLs.`;
          } catch {
            return `${key === "linkedin" ? "LinkedIn" : "GitHub"} links must be valid https:// URLs.`;
          }
      if (
        b.photo &&
        !/^https:\/\//.test(b.photo) &&
        !/^\/media\/[A-Za-z0-9_-]+\.(jpg|png|webp)$/i.test(b.photo)
      )
        return "Photo must be an https:// URL or a valid uploaded image.";
      return "";
    },
  );
  resource(
    "faqs",
    t.faqs,
    {
      question: "question",
      answer: "answer",
      published: "published",
      sort: "sort",
    },
    { question: 300, answer: 3000 },
    ["question", "answer"],
  );
  resource(
    "paymentMethods",
    t.paymentMethods,
    {
      type: "type",
      bank: "bank",
      holder: "holder",
      number: "number",
      notes: "notes",
      active: "active",
      sort: "sort",
    },
    { type: 60, bank: 80, holder: 120, number: 60, notes: 300 },
    ["type"],
  );
}
