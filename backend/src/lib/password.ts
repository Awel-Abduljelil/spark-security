import crypto from "node:crypto";

export function hashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString("hex");
  return `s1$${salt}$${crypto.scryptSync(password, salt, 64).toString("hex")}`;
}

export function verifyPassword(password: string, encoded: string) {
  const [, salt, digest] = String(encoded).split("$");
  if (!salt || !digest) return false;
  const expected = Buffer.from(digest, "hex");
  const actual = crypto.scryptSync(String(password), salt, 64);
  return expected.length === actual.length &&
    crypto.timingSafeEqual(expected, actual);
}

export const DUMMY_PASSWORD_HASH = hashPassword(crypto.randomBytes(8).toString("hex"));

export function isStrongPassword(value: unknown): value is string {
  return typeof value === "string" &&
    value.length >= 10 &&
    value.length <= 200 &&
    /[a-z]/.test(value) &&
    /[A-Z]/.test(value) &&
    /\d/.test(value);
}
