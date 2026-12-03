import crypto from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { and, eq, gt, lt, ne } from "drizzle-orm";
import { db } from "../db/client.js";
import { userSessions, users } from "../db/schema.js";
import { readCookie, serializeCookie, tokenDigest } from "../lib/session.js";

const SESSION_TTL_MS = 5 * 24 * 60 * 60 * 1000;

export function createUserSession(res: Response, userId: number, ip: string) {
  const token = crypto.randomBytes(32).toString("hex");
  const now = Date.now();
  db.insert(userSessions)
    .values({
      tokenHash: tokenDigest(token),
      userId,
      expiresAt: now + SESSION_TTL_MS,
      ip,
      createdAt: now,
    })
    .run();
  res.setHeader(
    "Set-Cookie",
    serializeCookie("uid", token, SESSION_TTL_MS / 1000),
  );
}

export function revokeUserSession(req: Request, res: Response) {
  const token = readCookie(req, "uid");
  if (token)
    db.delete(userSessions)
      .where(eq(userSessions.tokenHash, tokenDigest(token)))
      .run();
  res.setHeader("Set-Cookie", serializeCookie("uid", "", 0));
}

export function revokeOtherUserSessions(userId: number, req: Request) {
  db.delete(userSessions)
    .where(
      and(
        eq(userSessions.userId, userId),
        ne(userSessions.tokenHash, tokenDigest(readCookie(req, "uid") || "")),
      ),
    )
    .run();
}

export function requireUserSession(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  db.delete(userSessions)
    .where(lt(userSessions.expiresAt, Date.now()))
    .run();
  const token = readCookie(req, "uid");
  const user = token
    ? db
        .select({
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          phone: users.phone,
        })
        .from(userSessions)
        .innerJoin(users, eq(userSessions.userId, users.id))
        .where(
          and(
            eq(userSessions.tokenHash, tokenDigest(token)),
            gt(userSessions.expiresAt, Date.now()),
          ),
        )
        .get()
    : undefined;
  if (!user) return res.status(401).json({ error: "Not signed in" });
  req.user = user;
  next();
}
