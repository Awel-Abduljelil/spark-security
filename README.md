# Spark Security — Project Overview

A growing cybersecurity community, built for what comes next. Learn through practical courses, expert mentorship, and responsible hands-on practice.

Spark Security is a security-awareness and training platform with two main parts:

- `backend/` — a TypeScript/Express API backed by SQLite.
- `frontend/` — a React single-page application for the public site and admin console.

The platform publishes courses, mentors, FAQs, payment methods, and awareness content. Visitors can browse courses and create student accounts; signed-in students enroll with payment receipts, track course progress, and receive in-app notifications. Admins can manage courses, cohorts, enrollments, site content, messages, security settings, and audit logs.

## Architecture

The backend is an Express application using Drizzle ORM with SQLite. It exposes several API groups:

- `/api/app/*` — public site API used by the React frontend.
- `/api/app/account/*` — student account, scoped enrollment/progress, and notification APIs.
- `/api/enroll` — student enrollment submission; requires a signed-in student.
- `/api/enroll/status`, `/api/contact`, `/api/payment-methods` — public lookup, contact, and payment APIs.
- `/api/app/admin/*` — React admin API for courses, cohorts, enrollments, and dashboard data.
- `/api/admin/*` — legacy admin API for dashboard data, course CRUD, enrollment review, settings/content management, messages, audit logs, password change, TOTP, and uploads.
- `/media/*` — public uploaded images.

The frontend is a React SPA using React Router and Axios. It calls same-origin `/api` paths by default. In development, Vite proxies `/api`, `/media`, and `/legacy-admin` to the backend. In production, the backend can also serve `../frontend/dist` directly when that build exists.

The backend can be started independently as an API, or used to serve the compiled frontend.

## Main Flow

### 1. Startup flow

On startup, the backend:

1. Opens the SQLite database and prepares data directories.
2. Runs the checked-in Drizzle baseline migration automatically.
3. Seeds default settings, draft sample courses, cohorts, normalized course content, and cohort weeks if missing.
4. Creates an initial admin if the admin table is empty.
5. Applies global security headers and JSON parsing.
6. Mounts public and admin API routers.
7. Serves `/media`.
8. Optionally serves the compiled frontend and SPA fallback.
9. Starts the HTTP server and installs graceful shutdown handlers.

Key files: `backend/src/index.ts:7`, `backend/src/app.ts:14`, `backend/src/db/client.ts:11`, `backend/src/db/seed.ts:21`.

### 2. Public browsing flow

Public pages load content through hooks and API helpers:

1. React route renders a public page.
2. A hook calls a function in `frontend/src/lib/api.ts`.
3. The API helper calls the matching backend endpoint.
4. Backend reads published content from SQLite and returns normalized JSON.
5. React renders loading, ready, empty, not-found, or error states.

Examples:

- Home loads site data and FAQs from `GET /api/app/site`.
- Course catalog loads `GET /api/app/courses?lang=...`.
- Course detail loads `GET /api/app/courses/:slug` and `GET /api/app/cohorts/:slug`.
- Mentors load from `GET /api/app/site`.
- Payment methods load from `GET /api/payment-methods`.

### 3. Enrollment flow

Students need an account before enrolling:

1. A visitor registers through `POST /api/app/account/register` without choosing a course, or signs in through `POST /api/app/account/login`.
2. The backend sets a five-day `uid` cookie. Student sessions use `user_sessions` and remain separate from admin `sid` sessions.
3. The student opens `/enroll`, optionally with `?course=<slug>` preselected. Guests are redirected to `/login` with a `next` return path. The form loads courses/payment methods and prefills name, email, and phone from the account.
4. The student enters a Telegram username, selects a course/cohort, consents, and provides a receipt upload or HTTPS receipt link.
5. The frontend posts multipart form data to `POST /api/enroll`; the backend requires the student session, uses account identity for the enrollment snapshot, checks course/cohort capacity and duplicates, and stores the receipt.
6. A unique reference is saved with `pending` status. The account receives an in-app notification and shows the enrollment in its dashboard.
7. An admin reviews the enrollment. Approving, rejecting/removing, moving, or manually approving an enrollment generates an in-app notification. Account holders can view the status and, after approval, track completion by cohort week.
8. The public `POST /api/enroll/status` lookup by reference and phone remains available for now.

Key files: `frontend/src/components/enroll/EnrollForm.tsx:140`, `frontend/src/lib/api.ts:82`, `backend/src/routes/public/enrollments.ts:25`, `backend/src/routes/public/enrollment-status.ts:11`.

### 4. Student account flow

The account UI is available at `/login`, `/register`, and `/account/*`. Registration accepts full name, email, phone, and password, then signs the student in. Emails are unique and normalized to lowercase; the profile shows email read-only while name and phone remain editable for future enrollment snapshots. Passwords require at least 10 characters with lowercase, uppercase, and a number; changing a password revokes other student sessions.

Account APIs include profile and password management, scoped enrollment list/detail/progress, and notification list/read operations. Week progress can be changed only for an approved enrollment and an unlocked week in that enrollment's cohort. Course completion is derived when every cohort week is completed. Email verification and password reset are not implemented.

Student account routes use `requireUserSession`, a hashed opaque token, the `uid` cookie, CSRF headers for account mutations, and per-IP/email rate limiting for authentication. The public `POST /api/enroll` route requires a student session but does not require the CSRF header. Student sessions expire after five days and are cleaned up during validation. Students cannot use `uid` to access admin APIs, and admin `sid` sessions cannot authorize student routes.

### 5. Admin authentication flow

Admin access uses database-backed sessions, not JWTs:

1. User opens the configured admin path.
2. `AdminGuard` calls `GET /api/app/admin/me`.
3. If unauthenticated, the user is redirected to admin login.
4. Login posts email, password, and optional TOTP code to `POST /api/app/admin/login`.
5. Backend checks the CSRF header, applies rate limits, verifies the password, verifies TOTP if enabled, creates a session, and sets an `HttpOnly` cookie.
6. Later admin requests send the cookie and `X-Requested-With: spark`.
7. Backend validates the session before allowing protected routes.
8. Logout deletes the session and clears the cookie.

Key files: `frontend/src/components/admin/AdminGuard.tsx:13`, `frontend/src/lib/adminApi.ts:132`, `backend/src/routes/app-admin/auth.ts:19`, `backend/src/middleware/adminSession.ts:24`.

### 6. Admin management flow

After authentication, admins can:

- Review, verify, move, note, export, or delete enrollments; approvals, removals, and cohort moves notify the student in-app.
- Create manual enrollments for existing student accounts by email.
- Create and edit courses and cohorts.
- Publish, unpublish, archive, and restore courses.
- Open or close cohorts.
- Edit website text and contact information.
- Manage mentors, FAQs, and payment methods.
- View contact messages.
- Change password and configure TOTP.
- View audit logs.

React-admin course, cohort, and enrollment workflows use `/api/app/admin/*`. Legacy `/api/admin/*` endpoints still provide dashboard data, course CRUD, enrollment review, website/content/security management, messages, and audit logs.

Key files: `frontend/src/pages/admin/AdminEnrollments.tsx`, `frontend/src/pages/admin/AdminCourses.tsx`, `frontend/src/pages/admin/AdminCohorts.tsx`, `frontend/src/pages/admin/AdminManagement.tsx`.

---

# Backend Components

| Component | Responsibility |
|---|---|
| `backend/src/index.ts:7` | Process entrypoint. Starts the HTTP server and handles `SIGTERM`/`SIGINT` shutdown, including closing the server and database. |
| `backend/src/app.ts:14` | Runs the baseline migration and seed, then builds the Express app, sets security headers, parses JSON, mounts routers, serves media/static frontend files, and handles 404s and errors. |
| `backend/src/config/env.ts:1` | Reads and validates runtime environment configuration such as port, trust proxy, and admin path. |
| `backend/src/db/client.ts:11` | Creates data/media directories, opens SQLite with WAL and foreign keys, exports the Drizzle client and transaction helper. |
| `backend/src/db/schema.ts:3` | Defines all database tables, including separate users/user sessions, notifications, and week progress alongside admin and course data. |
| `backend/src/db/migrate.ts:1` | Standalone migration command. |
| `backend/src/db/seed.ts:21` | Idempotently seeds settings, first admin, sample FAQs, payment methods, draft sample courses, cohorts, course content, and cohort weeks. |
| `backend/src/db/importSqlite.ts:1` | Explicitly rejects legacy SQLite imports after the normalized schema reset; start with a fresh database and seed. |
| `backend/src/middleware/adminSession.ts:24` | Creates, validates, and revokes sessions. Stores only hashed session tokens and sets the `sid` cookie. |
| `backend/src/middleware/userSession.ts` | Creates, validates, and revokes student sessions. Stores only hashed tokens, sets the separate `uid` cookie, and expires sessions after five days. |
| `backend/src/middleware/csrf.ts:3` | Requires `X-Requested-With: spark` for admin and student-account mutations. Public enrollment does not use this middleware. |
| `backend/src/middleware/rateLimit.ts:3` | In-memory per-process request throttling for enrollment, status lookup, contact, and admin/student authentication endpoints. |
| `backend/src/middleware/errorHandler.ts:5` | Final JSON error handler. Logs errors and masks unexpected 500s. |
| `backend/src/lib/password.ts:3` | Scrypt password hashing, timing-safe verification, dummy hash comparison, and password policy checks. |
| `backend/src/lib/session.ts` | Shared token hashing, cookie reading, and cookie serialization for admin and student sessions. |
| `backend/src/lib/notifications.ts` | Creates in-app notifications for account-linked enrollment events. |
| `backend/src/lib/courseContent.ts` | Small week-ID normalization helper used by course content parsing. |
| `backend/src/lib/totp.ts:5` | TOTP secret generation and code verification with a small time window. |
| `backend/src/lib/validation.ts:1` | Text trimming, phone normalization, and JSON-list parsing helpers. |
| `backend/src/lib/fileValidation.ts:1` | Magic-byte file type detection for images and PDFs. |
| `backend/src/lib/storage.ts:15` | Stores private receipts with restricted permissions and manages public media files. |
| `backend/src/lib/courseQueries.ts:8` | Course availability, pricing, cohort lookup, and React-facing course transforms. |
| `backend/src/repositories/courseContent.ts` | Normalized course content reads/writes, cohort week sync, progress views, progress remapping on cohort moves, and blocking removal of weeks with progress. |
| `backend/src/repositories/*` | Small query helpers for audit logs, course lookup, cohort seat counts, enrollment duplicates, and settings. |
| `backend/src/routes/public/enrollments.ts:25` | Student-authenticated enrollment submission with validation, duplicate checks, capacity checks, receipt storage, account identity snapshots, and enrollment creation. |
| `backend/src/routes/account.ts` | Student registration/login, profile/password, scoped enrollments/progress, and notification APIs. |
| `backend/src/routes/public/enrollment-status.ts:11` | Public enrollment lookup by reference plus phone number. |
| `backend/src/routes/public/contact.ts:7` | Contact form intake with honeypot and rate limiting. |
| `backend/src/routes/public/site.ts:8` | Legacy site, health, course detail, and payment method endpoints. |
| `backend/src/routes/public/app-site.ts:8` | React public site endpoint with mentors, FAQs, and settings. |
| `backend/src/routes/public/app-courses.ts:9` | React public courses, course detail, and cohort endpoints. |
| `backend/src/routes/admin/auth.ts:26` | Legacy admin login, logout, session check, password change, and TOTP management. |
| `backend/src/routes/admin/dashboard.ts:7` | Legacy dashboard counts, revenue, and recent activity. |
| `backend/src/routes/admin/courses.ts:8` | Legacy course CRUD. |
| `backend/src/routes/admin/content.ts:44` | Legacy mentors, FAQs, and payment methods CRUD. |
| `backend/src/routes/admin/enrollments.ts:30` | Legacy enrollment list, detail, receipt access, decision, and notes; approval and rejection/removal send account notifications. |
| `backend/src/routes/admin/settings.ts:9` | Site settings, contact inbox, message handling, and audit listing. |
| `backend/src/routes/admin/media.ts:11` | Authenticated public image upload. |
| `backend/src/routes/app-admin/auth.ts:19` | React admin login and logout. |
| `backend/src/routes/app-admin/dashboard.ts:8` | React admin summary and cohort views. |
| `backend/src/routes/app-admin/courses-cohorts.ts:9` | React admin course CRUD. |
| `backend/src/routes/app-admin/course-support.ts` | Course content parsing, week ID normalization, content validation, and course value mapping. |
| `backend/src/routes/app-admin/cohorts.ts:10` | React admin cohort CRUD and validation. |
| `backend/src/routes/app-admin/enrollments.ts:9` | React admin enrollment list, detail, verification, update, delete, and bulk verify; approval and removal send account notifications. |
| `backend/src/routes/app-admin/manual-enrollments.ts:17` | Manual enrollment creation for existing student accounts and cohort moves; sends account notifications. |
| `backend/src/routes/app-admin/enrollment-export.ts:8` | CSV export for filtered enrollments. |
| `backend/test/*` | Integration tests using a temporary database, temporary file directories, and an ephemeral Express server. |

## Backend Data Model

| Table | Purpose |
|---|---|
| `admins` | Admin accounts, password hashes, and TOTP settings. |
| `sessions` | Opaque admin sessions with expiry and IP metadata. |
| `users` | Student accounts with unique lowercase email, password hash, full name, and phone. |
| `user_sessions` | Opaque student sessions with expiry and IP metadata, separate from admin sessions. |
| `notifications` | In-app per-user notifications with title, body, optional link, and read timestamp. |
| `courses` | Course catalog metadata, status, language, and normalized content. Pricing, seats, schedule, and deadline live on cohorts. |
| `cohorts` | Course offerings with dates, deadline, seats, price, schedule, and open/closed state. |
| `course_weeks` | Reusable week keys and titles for a course. |
| `course_week_topics` | Ordered topics belonging to a course week. |
| `course_content_items` | Ordered outcomes, requirements, audience notes, and skills for a course. |
| `course_instructors` | Mentor profiles assigned to teach a course. |
| `cohort_weeks` | Per-cohort week instances with optional start/end/unlock dates. |
| `enrollments` | Student applications with required course and cohort, a signed-in student account link that is nulled if the account is removed, identity snapshots, references, receipt info, status, review notes, and admin decisions. |
| `week_progress` | Completed cohort weeks per enrollment, unique by enrollment and cohort week. |
| `mentors` | Public mentor profiles. |
| `faqs` | Public FAQ entries. |
| `paymentMethods` | Public payment instructions. |
| `settings` | Key/value website configuration. |
| `messages` | Contact form submissions. |
| `audit` | Admin action log. |
| `appMigrations` | Legacy migration bookkeeping table. |

---

# Frontend Components

| Component | Responsibility |
|---|---|
| `frontend/src/main.tsx:5` | React root. Renders `App` in `StrictMode`. |
| `frontend/src/app/App.tsx:101` | Defines public, student-account, and admin route trees. Admin and account pages are lazy-loaded; admin routes are guarded; public pages share the site layout. |
| `frontend/src/lib/api.ts:39` | Public API client. Handles base URL, JSON errors, course/cohort/site/enrollment/contact calls. |
| `frontend/src/lib/accountApi.ts` | Student account API client. Sends credentials and CSRF header, normalizes errors, handles 401 redirects, and calls profile/enrollment/progress/notification endpoints. |
| `frontend/src/lib/adminApi.ts:132` | Admin API client. Sends credentials and CSRF header, handles 401 redirects, validation issues, and both React-admin and legacy admin endpoints. |
| `frontend/src/context/AccountContext.tsx` | Loads and stores the current student account and exposes login, register, logout, refresh, and profile update state. |
| `frontend/src/context/useAccount.ts` | Hook for consuming the student account context. |
| `frontend/src/components/account/AccountGuard.tsx` | Redirects guests to `/login` with a return path while account state loads. |
| `frontend/src/lib/adminPath.ts:1` | Validates and builds URLs for the configured admin path. |
| `frontend/src/lib/courseLanguage.ts` | Stores and reads the selected course language from URL/storage. |
| `frontend/src/lib/enrollmentStatusCache.ts` | Caches the latest enrollment reference and status in browser storage for 24 hours. |
| `frontend/src/i18n/LanguageContext.tsx` | Global UI language context for English, Oromo, and Amharic. |
| `frontend/src/i18n/translations.ts` | Translation tables. |
| `frontend/src/hooks/useAppSite.ts` | Loads public site settings, FAQs, and mentors. |
| `frontend/src/hooks/useCourses.ts` | Loads course list, optionally filtered by language. |
| `frontend/src/hooks/useCourse.ts` | Loads one course by slug. |
| `frontend/src/hooks/useCohort.ts` | Loads the next available cohort for a course. |
| `frontend/src/hooks/useCourseLanguage.ts` | Syncs course language with URL query string and local storage. |

## Public Site Components

| Component | Responsibility |
|---|---|
| `NavBar` | Responsive public navigation, mobile menu, active links, language picker, and account/sign-in state. |
| `Footer` | Public footer navigation and branding. |
| `ScrollToHash` | Scrolls to hash targets when navigation occurs. |
| `EffectGlitch` | Page-level visual transition wrapper. |
| `Home` | Public landing page composition. |
| `Hero`, `HeroCourseCarousel` | Hero section and interactive featured-course carousel. |
| `CourseCatalog`, `CoursePreview`, `CourseCard` | Course filtering and course preview display. |
| `Features`, `Mission`, `HowItWorks`, `AwarenessTeaser`, `EthicsNote`, `FinalCta` | Static marketing/informational sections. |
| `Faq` | Accessible FAQ accordion using API data with static fallback. |
| `Awareness` | Security-awareness content page. |
| `ThreatList`, `ThreatCard`, `Checklist`, `RedFlags`, `Recovery`, `Myths`, `AcademyBridge` | Awareness subsections and dialogs. |
| `About` | Static about page. |
| `Mentors`, `MentorCarousel` | Mentor list and interactive carousel/profile dialogs. |
| `Contact` | Contact form with client-side validation and API submission. |

## Course Detail Components

| Component | Responsibility |
|---|---|
| `CourseDetail` | Loads course and cohort data, merges cohort pricing/dates/seats/deadline, and composes the detail page. |
| `CourseHeader` | Breadcrumb, title, metadata, and cohort status. |
| `CourseEnrollmentCard` | Displays price, seats, start date, deadline, and enrollment CTA from the next cohort. |
| `LearningOutcomes` | Displays course objectives. |
| `CourseFormat` | Displays duration, sessions, labs, platform, and language. |
| `CourseSyllabus` | Displays course modules/topics. |
| `CourseAudience` | Displays audience and prerequisites. |
| `CourseInstructors` | Displays mentor profiles assigned as course instructors. |
| `RelatedCourses` | Shows other courses. |
| `CourseLanguageBadge` | Displays course language. |

## Enrollment Components

| Component | Responsibility |
|---|---|
| `Enroll` | Enrollment page composition. Loads courses, payment methods, and preselected course; redirects signed-out visitors to login. |
| `EnrollSteps` | Explains the enrollment process. |
| `PaymentInfo` | Loads and displays payment methods. |
| `EnrollForm` | Prefills account identity, validates and submits enrollment data, handles duplicate/rate-limit/file-size errors, and caches the result. |
| `ReceiptField` | Upload-or-link receipt input with accepted file types and accessible errors. |
| `EnrollmentStatusLookup` | Looks up enrollment status by reference and phone number. |

## Student Account Components

| Component | Responsibility |
|---|---|
| `AccountLayout` | Account shell with navigation, profile summary, and sign-out. |
| `AccountAuth` | Shared login/registration form with validation and safe `next` redirect. |
| `AccountDashboard` | Lists the student's enrollments, progress, and unread notification count. |
| `AccountEnrollmentDetail` | Shows enrollment status, cohort weeks, access instructions, and self-reported progress toggles gated by week unlock time. |
| `AccountNotifications` | Lists notifications and supports marking one or all as read. |
| `AccountProfile` | Edits name/phone and changes password; email is read-only. |

## Admin Components

| Component | Responsibility |
|---|---|
| `AdminLogin` | Email/password/TOTP login form. |
| `AdminGuard` | Checks the admin session before rendering protected admin routes. |
| `AdminLayout` | Admin shell, navigation, and temporary `noindex` meta tag. |
| `AdminEnrollments` | Enrollment dashboard with filters, search, pagination, status tabs, CSV export, summary data, bulk verify, and manual enrollment for existing accounts. |
| `AdminSummary` | Pending/verified/rejected counts and cohort seat summary. |
| `EnrollmentDetailDialog` | Enrollment review dialog. Shows receipt, notes, status, warnings, and supports verification, note saving, Telegram-invite flag, cohort move, and deletion. |
| `ManualEnrollmentDialog` | Creates an enrollment for an existing student account email and optionally approves it immediately. |
| `AdminCohorts` | Cohort list with open/close, edit, delete, export, and enrollment links. |
| `CohortDialog` | Cohort create/edit form with validation. |
| `AdminCourses` | Course list with publish/unpublish/archive/restore/delete actions and language filtering. |
| `AdminCourseEditor` | Course create/edit form for metadata, images, structured content, and mentor-based instructor selection. |
| `AdminManagement` | Website settings, mentors, FAQs, payment methods, messages, security, and audit sections. |

---

# API Groups

## Public and Enrollment API

- `GET /api/health`
- `GET /api/site`
- `GET /api/courses/:slug`
- `GET /api/payment-methods`
- `POST /api/enroll` — requires a signed-in student.
- `POST /api/enroll/status`
- `POST /api/contact`
- `GET /api/app/site`
- `GET /api/app/courses`
- `GET /api/app/courses/:slug`
- `GET /api/app/cohorts/:slug`

## Student Account API

Mounted at `/api/app/account`. `POST /register` and `POST /login` are public; all other routes require the `uid` session, and mutations require `X-Requested-With: spark`.

- `POST /register`, `POST /login`, `POST /logout`
- `GET/PATCH /me` and `POST /password`
- `GET /enrollments` and `GET /enrollments/:id`
- `PATCH /enrollments/:id/progress`
- `GET /notifications`, `POST /notifications/:id/read`, and `POST /notifications/read-all`

## React Admin API

- `POST /api/app/admin/login`
- `POST /api/app/admin/logout`
- `GET /api/app/admin/me`
- `GET /api/app/admin/summary`
- Course create/read/update/delete under `/api/app/admin/courses`
- Cohort create/read/update/delete under `/api/app/admin/cohorts`
- Enrollment list/detail/update/delete/export under `/api/app/admin/enrollments`
- `POST /api/app/admin/enrollments`
- `POST /api/app/admin/enrollments/bulk-verify`
- `POST /api/app/admin/enrollments/:id/move`

## Legacy Admin API

- Settings: `GET/PUT /api/admin/settings`
- Mentors, FAQs, and payment methods CRUD under `/api/admin/*`
- Messages: list, mark read, delete
- Audit log: `GET /api/admin/audit`
- Password change and TOTP under `/api/admin/password` and `/api/admin/2fa/*`
- Image upload: `POST /api/admin/upload`

---

# Security and Storage

The backend uses several security controls:

- Global headers: `nosniff`, `DENY` framing, same-origin referrer policy, and a restrictive CSP.
- Admin sessions are opaque tokens stored as SHA-256 hashes in SQLite.
- Student sessions are separate opaque tokens stored as SHA-256 hashes; their `uid` cookie cannot authorize admin routes.
- Student sessions expire after five days, and expired rows are removed during session validation.
- Student emails are stored lowercase and uniquely enforced in SQLite.
- Session cookies are `HttpOnly`, `SameSite=Strict`, and `Secure` in production.
- Passwords are hashed with scrypt.
- Student passwords require at least 10 characters with lowercase, uppercase, and a number.
- TOTP is optional for admins.
- Admin and student-account mutations require `X-Requested-With: spark`; public `POST /api/enroll` does not.
- Rate limits protect enrollment, status lookup, contact, student registration/login, password changes, and admin login endpoints.
- Uploaded files are checked by magic bytes, not just client-provided MIME type.
- Private receipts are stored outside public media under `DATA_DIR/receipts`.
- Public images are stored under `MEDIA_DIR` and served from `/media`.

The admin path provides URL obscurity. Actual authorization is enforced by backend sessions and route guards.

---

# Configuration

## Backend

| Variable | Purpose |
|---|---|
| `PORT` | HTTP port. Defaults to `3000`. |
| `NODE_ENV` | Controls production cookie behavior. |
| `TRUST_PROXY` | Enables Express trust proxy when set to `1`. |
| `ADMIN_PATH` | Admin path used for admin URL redirects. |
| `ADMIN_EMAIL` | Email for the first seeded admin. |
| `ADMIN_PASSWORD` | Password for the first seeded admin. If absent, a bootstrap password is generated and logged. |
| `DATA_DIR` | Private data directory. Defaults to `data`. |
| `DB_FILE` | SQLite file path. Defaults to `<DATA_DIR>/spark.db`. |
| `MEDIA_DIR` | Public media directory. Defaults to `public/media`. |

## Frontend

| Variable | Purpose |
|---|---|
| `VITE_ADMIN_PATH` | Secret admin path. Must match the backend `ADMIN_PATH` when configured. |
| `VITE_BACKEND_URL` | Backend URL used by the Vite dev proxy. Defaults to `http://localhost:3000`. |
| `VITE_API_URL` | Used mainly for test configuration; normal builds use same-origin API paths. |

---

# Commands

## Backend

- `npm run dev` — run TypeScript backend with watch mode.
- `npm run build` — compile TypeScript to `dist/`.
- `npm start` — run compiled backend.
- `npm test` — run backend integration tests.
- `npm run db:generate` — generate Drizzle migrations from schema changes; the checked-in baseline migration represents the normalized schema.
- `npm run db:migrate` — apply migrations. Startup also runs this automatically.
- `npm run db:import` — retained for command compatibility but rejects legacy SQLite databases after the schema reset; use a fresh database instead.
- `npm run seed` — seed default settings and draft sample course/cohort content.

## Frontend

- `npm run dev` — run Vite dev server.
- `npm run build` — type-check and build production frontend.
- `npm run lint` — run ESLint.
- `npm test` — run Vitest tests.
- `npm run test:watch` — run Vitest in watch mode.
- `npm run preview` — preview the production build.

---

# Implementation Notes

- There are two API generations in use. The React frontend uses `/api/app/*` for most course/cohort/enrollment workflows, while some management features still use `/api/admin/*`.
- Public enrollment status uses `pending | approved | rejected`; admin enrollment UI uses `pending | verified | rejected`. The admin API maps `verified` to the stored `approved` value.
- “Reject” in the React admin enrollment dialog permanently deletes the enrollment after confirmation, rather than saving a rejected row.
- Both admin approval paths check capacity on the enrollment's cohort.
- Students must have an account to enroll; enrollment rows store required course and cohort IDs, the signed-in account link, and an identity snapshot. The DB account link uses `ON DELETE SET NULL` so historical enrollments remain readable if the account is removed.
- Manual admin enrollment requires an existing student account email and uses that account's name and phone.
- Week progress is available only after approval, only for weeks in the enrollment's cohort, and only after that cohort week's `unlockAt` time. Cohort weeks are synced from course weeks, and removing a week with progress is blocked. Course completion is derived when every cohort week is completed.
- In-app notifications are generated for enrollment submission, approval, rejection/removal, manual approval, and cohort moves. There is no email, SMS, or push delivery.
- Email verification and password reset are not implemented yet. Shared frontend API types live in `frontend/src/types/apiContract.ts` and mirror the cohort-based course contract.
- Public enrollment status lookup by reference and phone remains available for now.
- No background workers, queues, cron jobs, email/SMS sending, Telegram Bot API calls, or payment gateway calls were found in the current source.
- Contact messages are stored locally in SQLite.
- Backend account coverage is in `backend/test/account.test.ts`; frontend account routing and UI coverage is in `frontend/test/accountFlow.test.tsx`.
- The frontend has no public catch-all 404 route; unmatched public paths render the public layout without a page component.
- Several visual helpers and static data files exist but are not currently imported by active routes.
