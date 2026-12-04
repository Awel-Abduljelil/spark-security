# Spark Security backend

The TypeScript/Express API for Spark Security. It uses Drizzle ORM with SQLite, filesystem-backed receipts/media, opaque database-backed sessions, SameSite/HttpOnly cookies, CSRF header validation for admin and student-account mutations, optional TOTP, and in-memory rate limiting. No JWT is used.

## Setup

Requires Node.js 22.13+.

```sh
cd backend
npm ci
cp .env.example .env
npm run db:migrate
npm run seed
npm run dev
```

The API listens on port 3000 by default. Configure `ADMIN_EMAIL` and `ADMIN_PASSWORD` before first startup; if no password is supplied, a generated bootstrap password is logged once. `DATA_DIR` controls private local files; `DB_FILE` selects the SQLite database; `MEDIA_DIR` selects the local public-image directory. Uploaded receipts are private in `DATA_DIR/receipts`.

To run the API on a different port, set `PORT=3001` here and `VITE_BACKEND_URL=http://localhost:3001` in `frontend/.env`; Vite proxies API and media requests through that setting.

Legacy SQLite imports are rejected after the normalized course/cohort schema reset. Set `DB_FILE` to a fresh path and run `npm run seed`. `npm run db:import` is retained only for command compatibility and returns an error for legacy databases.

## Routes and compatibility

Supports legacy public endpoints (`/api/health`, `/api/site`, `/api/courses/:slug`, `/api/payment-methods`, enrollment submission/status, and contact), legacy admin endpoints (`/api/admin/*`, including dashboard, course CRUD, enrollment review, settings/content, messages, audit, password/TOTP, and upload), and React API endpoints (`/api/app/*`, including `/api/app/admin/*`). Admin and student-account mutations require `X-Requested-With: spark`; public `POST /api/enroll` does not. Admin sessions expire after eight hours. Public receipt uploads accept JPEG, PNG, WebP, or PDF up to 5 MB; admin image uploads allow JPEG, PNG, or WebP up to 2 MB. Set `ADMIN_PATH` to an optional 32-character URL-safe path used by the legacy admin redirect.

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
    importSqlite.ts        Legacy import command; rejects legacy databases after schema reset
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
