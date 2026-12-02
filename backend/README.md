# Spark Security backend v2

A parallel TypeScript/Express implementation of the Spark Security API. This application uses Drizzle ORM with SQLite, filesystem-backed receipts/media, opaque database-backed sessions, SameSite/HttpOnly cookies, CSRF header validation, optional TOTP, and in-memory rate limiting. No JWT is used. It is isolated from the legacy `backend/` directory.

## Setup

Requires Node.js 22.13+.

```sh
cd backend-v2
npm ci
cp .env.example .env
npm run db:migrate
npm run seed
npm run dev
```

The API listens on port 3000 by default. Configure `ADMIN_EMAIL` and `ADMIN_PASSWORD` before first startup; if no password is supplied, a generated bootstrap password is logged once. `DATA_DIR` controls private local files; `DB_FILE` selects the SQLite database; `MEDIA_DIR` selects the local public-image directory. Uploaded receipts are private in `DATA_DIR/receipts`.

To run it beside the current backend, set `PORT=3001` here and `VITE_BACKEND_URL=http://localhost:3001` in `frontend/.env`; Vite proxies API and media requests through that setting. This lets you verify the frontend against v2 without replacing the current backend.

To copy the current Node/SQLite backend into a fresh v2 database, set `DB_FILE` to a new path in `.env`, then run:

```sh
npm run db:import -- ../backend/data/spark.db
```

By default the import reads receipts beside the source database and media from `../backend/public/media`. Pass explicit receipt and media directories after the database path when they are stored elsewhere. The target database must be empty; imported sessions are intentionally invalidated, so admins sign in again after cutover. Back up the source database and its files before importing.

## Routes and compatibility

Supports legacy public endpoints (`/api/health`, `/api/site`, `/api/courses/:slug`, `/api/payment-methods`, enrollment submission/status, and contact), legacy admin endpoints (`/api/admin/*`), and React API endpoints (`/api/app/*`, including `/api/app/admin/*`). State changes require `X-Requested-With: spark`. Admin sessions expire after eight hours. Public receipt uploads accept JPEG, PNG, WebP, or PDF up to 5 MB; admin image uploads allow JPEG, PNG, or WebP up to 2 MB. Set `ADMIN_PATH` to an optional 32-character URL-safe path used by the legacy admin redirect.

## Development

```sh
npm run build
npm test
```

## Project structure

```text
src/
  app.ts                   Express middleware and route assembly
  index.ts                 Process entry point and graceful shutdown
  config/env.ts            Runtime configuration validation
  db/
    client.ts              SQLite connection and Drizzle instance
    schema.ts              Typed Drizzle table definitions
    seed.ts                Seed orchestration
    courseSeed.ts          Sample course records
    faqSeed.ts             Sample FAQ records
    importSqlite.ts        Legacy database and local asset import command
  lib/                     Password/TOTP, file, validation, and course helpers
  middleware/              Session auth, CSRF, rate limits, and error handling
  repositories/            Drizzle queries grouped by data domain
  routes/
    admin/                 Legacy admin HTTP endpoints
    app-admin/             React admin HTTP endpoints
    public/                Public website and enrollment endpoints
  types/express.d.ts       Express request augmentation
```

`app.ts` configures middleware and mounts `routes/admin.ts`, `routes/app-admin.ts`, and `routes/public.ts`; those route files only compose domain routers. Authentication, storage, and shared validation are separate from HTTP routes. Keep route-specific database work in Drizzle query-builder calls and move reused data access into `repositories/`. Avoid raw SQL statements and do not put unrelated API domains back into a single router file.

The Drizzle schema is in `src/db/schema.ts`; migration files are generated under `drizzle/` and applied by `npm run db:migrate`. SQL expressions through Drizzle are used only for operations such as counts and normalized comparisons.
