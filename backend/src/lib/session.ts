import crypto from "node:crypto";
import type { Request } from "express";

export function tokenDigest(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function readCookie(req: Request, name: string) {
  const item = req.headers.cookie
    ?.split(/;\s*/)
    .find((cookie) => cookie.startsWith(`${name}=`));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : null;
}

export function serializeCookie(name: string, value: string, maxAge: number) {
  return `${name}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${
    process.env.NODE_ENV === "production" ? "; Secure" : ""
  }`;
}
