import type { Router } from "express";
import multer from "multer";
import { log, bad } from "./shared.js";
import { sniffFileType as sniff } from "../../lib/fileValidation.js";
import { storePublicImage } from "../../lib/storage.js";
export function mountMedia(r: Router) {
  const img = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  });
  r.post("/upload", (q: any, s) =>
    img.single("file")(q, s, (err) => {
      if (err || !q.file) return bad(s, "Upload failed (max 2 MB).");
      const ext = sniff(q.file.buffer);
      if (!ext || ext === "pdf") return bad(s, "Use a JPEG, PNG, or WebP image.");
      const name = storePublicImage(q.file.buffer, ext);
      log(q, "image_uploaded", null, name);
      s.json({ url: "/media/" + name });
    }),
  );
}
