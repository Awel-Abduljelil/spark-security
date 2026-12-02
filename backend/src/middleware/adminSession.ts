import crypto from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { and, eq, gt, lt, ne } from "drizzle-orm";
import { db } from "../db/client.js";
import { admins, sessions } from "../db/schema.js";

const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const tokenDigest = (token: string) =>
  crypto.createHash("sha256").update(token).digest("hex");

export function readCookie(req: Request, name: string) {
  const item = req.headers.cookie
    ?.split(/;\s*/)
    .find((cookie) => cookie.startsWith(`${name}=`));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : null;
}

function cookieAttributes(maxAge: number) {
  return `HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${
    process.env.NODE_ENV === "production" ? "; Secure" : ""
  }`;
}

export function createAdminSession(res: Response, adminId: number, ip: string) {
  const token = crypto.randomBytes(32).toString("hex");
  const now = Date.now();
  db.insert(sessions)
    .values({
      tokenHash: tokenDigest(token),
      adminId,
      expiresAt: now + SESSION_TTL_MS,
      ip,
      createdAt: now,
    })
    .run();
  res.setHeader(
    "Set-Cookie",
    `sid=${token}; ${cookieAttributes(SESSION_TTL_MS / 1000)}`,
  );
}

export function revokeAdminSession(req: Request, res: Response) {
  const token = readCookie(req, "sid");
  if (token)
    db.delete(sessions)
      .where(eq(sessions.tokenHash, tokenDigest(token)))
      .run();
  res.setHeader("Set-Cookie", `sid=; ${cookieAttributes(0)}`);
}

export function revokeOtherAdminSessions(adminId: number, req: Request) {
  db.delete(sessions)
    .where(
      and(
        eq(sessions.adminId, adminId),
        ne(sessions.tokenHash, tokenDigest(readCookie(req, "sid") || "")),
      ),
    )
    .run();
}

export function requireAdminSession(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  db.delete(sessions)
    .where(lt(sessions.expiresAt, Date.now()))
    .run();

  const token = readCookie(req, "sid");
  const admin = token
    ? db
        .select({ id: admins.id, email: admins.email, totpOn: admins.totpOn })
        .from(sessions)
        .innerJoin(admins, eq(sessions.adminId, admins.id))
        .where(
          and(
            eq(sessions.tokenHash, tokenDigest(token)),
            gt(sessions.expiresAt, Date.now()),
          ),
        )
        .get()
    : undefined;
  if (!admin) return res.status(401).json({ error: "Not signed in" });
  req.admin = admin;
  next();
}
