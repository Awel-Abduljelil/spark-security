import crypto from "node:crypto";

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function newTotpSecret() {
  let bits = "";
  for (const byte of crypto.randomBytes(20))
    bits += byte.toString(2).padStart(8, "0");
  let secret = "";
  for (let i = 0; i < bits.length; i += 5)
    secret += BASE32[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)];
  return secret;
}

function decodeBase32(secret: string) {
  let bits = "";
  for (const character of secret) {
    const index = BASE32.indexOf(character);
    if (index < 0) return Buffer.alloc(0);
    bits += index.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8)
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

function hotp(secret: string, counter: number) {
  const counterBytes = Buffer.alloc(8);
  counterBytes.writeBigUInt64BE(BigInt(counter));
  const digest = crypto
    .createHmac("sha1", decodeBase32(secret))
    .update(counterBytes)
    .digest();
  const offset = digest[19] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1e6).padStart(6, "0");
}

export function verifyTotp(secret: string | null, code: unknown) {
  if (!secret) return false;
  const counter = Math.floor(Date.now() / 30000);
  return [-1, 0, 1].some(
    (offset) => hotp(secret, counter + offset) === String(code || "").trim(),
  );
}
