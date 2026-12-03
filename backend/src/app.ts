import express from "express";
import fs from "node:fs";
import path from "node:path";
import publicRoutes, { appPublic } from "./routes/public.js";
import adminRoutes from "./routes/admin.js";
import appAdminRoutes from "./routes/app-admin.js";
import accountRoutes from "./routes/account.js";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { db, MEDIA, ROOT } from "./db/client.js";
import { seed } from "./db/seed.js";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/errorHandler.js";

migrate(db, { migrationsFolder: path.join(ROOT, "drizzle") });
seed();

export const app = express();
app.disable("x-powered-by");
app.set("trust proxy", env.trustProxy);
app.use((_req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
    "Content-Security-Policy":
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  });
  next();
});
app.use(express.json({ limit: "100kb" }));
app.use("/api/app/admin", appAdminRoutes);
app.use("/api/app/account", accountRoutes);
app.use("/api/app", appPublic);
app.use("/api/admin", adminRoutes);
app.use("/api", publicRoutes);
app.use("/api", (req, res) => res.status(404).json({ error: "Not found" }));
app.use("/media", express.static(MEDIA));
app.use("/legacy-admin", (_req, res) =>
  res.redirect(302, `/${env.adminPath}/settings/website`),
);
const frontend = path.resolve(ROOT, "../frontend/dist");
if (fs.existsSync(path.join(frontend, "index.html"))) {
  app.use(
    express.static(frontend, { extensions: ["html"], index: "index.html" }),
  );
  app.get(/^(?!\/(?:api|media)(?:\/|$)).*/, (_req, res) =>
    res.sendFile(path.join(frontend, "index.html")),
  );
}
app.use(errorHandler);
