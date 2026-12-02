import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { MEDIA, RECEIPTS } from "../db/client.js";

function save(buffer: Buffer, directory: string, filename: string, mode?: number) {
  const target = path.join(directory, path.basename(filename));
  fs.writeFileSync(target, buffer, {
    flag: "wx",
    ...(mode === undefined ? {} : { mode }),
  });
  return target;
}

export function storeReceipt(buffer: Buffer, extension: string) {
  const filename = `${crypto.randomBytes(16).toString("hex")}.${extension}`;
  save(buffer, RECEIPTS, filename, 0o600);
  return filename;
}

export function storePublicImage(buffer: Buffer, extension: string) {
  const filename = `${crypto.randomBytes(12).toString("hex")}.${extension}`;
  save(buffer, MEDIA, filename);
  return filename;
}

export function receiptPath(filename: string) {
  return path.join(RECEIPTS, path.basename(filename));
}

export function removeReceipt(filename: string) {
  fs.rmSync(receiptPath(filename), { force: true });
}
