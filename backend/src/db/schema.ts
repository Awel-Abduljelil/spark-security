import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
  primaryKey,
} from "drizzle-orm/sqlite-core";

export const admins = sqliteTable("admins", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  passHash: text("pass_hash").notNull(),
  totpSecret: text("totp_secret"),
  totpOn: integer("totp_on").notNull().default(0),
  createdAt: integer("created_at").notNull().$defaultFn(() => Date.now()),
});
export const sessions = sqliteTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  adminId: integer("admin_id")
    .notNull()
    .references(() => admins.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at").notNull(),
  ip: text("ip").notNull().default(""),
  createdAt: integer("created_at").notNull().$defaultFn(() => Date.now()),
});
export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  passHash: text("pass_hash").notNull(),
  fullName: text("full_name").notNull(),
  phone: text("phone").notNull(),
  createdAt: integer("created_at").notNull().$defaultFn(() => Date.now()),
  updatedAt: integer("updated_at").notNull().$defaultFn(() => Date.now()),
});
export const userSessions = sqliteTable(
  "user_sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at").notNull(),
    ip: text("ip").notNull().default(""),
    createdAt: integer("created_at").notNull().$defaultFn(() => Date.now()),
  },
  (table) => [index("user_sessions_user_id").on(table.userId)],
);
export const notifications = sqliteTable(
  "notifications",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    link: text("link"),
    readAt: integer("read_at"),
    createdAt: integer("created_at").notNull().$defaultFn(() => Date.now()),
  },
  (table) => [
    index("notifications_user_read_created").on(
      table.userId,
      table.readAt,
      table.createdAt,
    ),
  ],
);
export const courses = sqliteTable("courses", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  short: text("short"),
  description: text("description"),
  level: text("level").notNull().default("Beginner"),
  duration: text("duration"),
  format: text("format"),
  cover: text("cover"),
  status: text("status").notNull().default("draft"),
  sort: integer("sort").notNull().default(0),
  sessions: integer("sessions").notNull().default(0),
  labs: integer("labs").notNull().default(0),
  tag: text("tag"),
  language: text("language").notNull().default("en"),
  cohortsPerYear: integer("cohorts_per_year"),
  createdAt: integer("created_at").notNull().$defaultFn(() => Date.now()),
  updatedAt: integer("updated_at").notNull().$defaultFn(() => Date.now()),
});
export const courseWeeks = sqliteTable(
  "course_weeks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    title: text("title").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    uniqueIndex("course_weeks_course_key").on(table.courseId, table.key),
    index("course_weeks_course_sort").on(table.courseId, table.sortOrder),
  ],
);
export const courseWeekTopics = sqliteTable(
  "course_week_topics",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    courseWeekId: integer("course_week_id")
      .notNull()
      .references(() => courseWeeks.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    uniqueIndex("course_week_topics_week_sort").on(
      table.courseWeekId,
      table.sortOrder,
    ),
  ],
);
export const courseContentItems = sqliteTable(
  "course_content_items",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    text: text("text").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    index("course_content_items_course_kind_sort").on(
      table.courseId,
      table.kind,
      table.sortOrder,
    ),
  ],
);
export const mentors = sqliteTable("mentors", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  role: text("role"),
  bio: text("bio"),
  specialties: text("specialties").notNull().default("[]"),
  achievements: text("achievements").notNull().default("[]"),
  photo: text("photo"),
  linkedin: text("linkedin"),
  github: text("github"),
  published: integer("published").notNull().default(0),
  sort: integer("sort").notNull().default(0),
});
export const courseInstructors = sqliteTable(
  "course_instructors",
  {
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    mentorId: integer("mentor_id")
      .notNull()
      .references(() => mentors.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.courseId, table.mentorId] }),
    index("course_instructors_course_sort").on(table.courseId, table.sortOrder),
  ],
);
export const faqs = sqliteTable("faqs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  published: integer("published").notNull().default(1),
  sort: integer("sort").notNull().default(0),
});
export const paymentMethods = sqliteTable("payment_methods", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  type: text("type").notNull(),
  holder: text("holder"),
  number: text("number"),
  bank: text("bank"),
  notes: text("notes"),
  active: integer("active").notNull().default(1),
  sort: integer("sort").notNull().default(0),
});
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
export const cohorts = sqliteTable(
  "cohorts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    label: text("label"),
    startDate: text("start_date"),
    deadline: text("deadline"),
    totalSeats: integer("total_seats").notNull().default(0),
    priceEtb: integer("price_etb"),
    schedule: text("schedule"),
    isOpen: integer("is_open").notNull().default(1),
    createdAt: integer("created_at").notNull().$defaultFn(() => Date.now()),
    updatedAt: integer("updated_at").notNull().$defaultFn(() => Date.now()),
  },
  (table) => [
    index("cohort_course").on(
      table.courseId,
      table.startDate,
      table.id,
    ),
  ],
);
export const cohortWeeks = sqliteTable(
  "cohort_weeks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    cohortId: integer("cohort_id")
      .notNull()
      .references(() => cohorts.id, { onDelete: "cascade" }),
    courseWeekId: integer("course_week_id")
      .notNull()
      .references(() => courseWeeks.id, { onDelete: "cascade" }),
    startDate: text("start_date"),
    endDate: text("end_date"),
    unlockAt: text("unlock_at"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    uniqueIndex("cohort_weeks_cohort_course_week").on(
      table.cohortId,
      table.courseWeekId,
    ),
    index("cohort_weeks_cohort_sort").on(table.cohortId, table.sortOrder),
    index("cohort_weeks_course_week").on(table.courseWeekId),
  ],
);
export const enrollments = sqliteTable(
  "enrollments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    ref: text("ref").notNull().unique(),
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id),
    cohortId: integer("cohort_id")
      .notNull()
      .references(() => cohorts.id),
    userId: integer("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    fullName: text("full_name").notNull(),
    email: text("email").notNull().default(""),
    username: text("username").notNull().default(""),
    phone: text("phone").notNull(),
    telegram: text("telegram").notNull(),
    amount: integer("amount").notNull(),
    receiptType: text("receipt_type").notNull(),
    receiptFile: text("receipt_file"),
    receiptLink: text("receipt_link"),
    status: text("status").notNull().default("pending"),
    rejectReason: text("reject_reason"),
    adminNote: text("admin_note"),
    accessNote: text("access_note"),
    decidedBy: integer("decided_by"),
    decidedAt: integer("decided_at"),
    telegramInvited: integer("telegram_invited").notNull().default(0),
    createdByAdmin: integer("created_by_admin").notNull().default(0),
    ip: text("ip"),
    createdAt: integer("created_at").notNull().$defaultFn(() => Date.now()),
  },
  (table) => [
    index("enr_status").on(table.status, table.createdAt),
    index("enr_course").on(table.courseId, table.phone),
    index("enr_cohort_status").on(table.cohortId, table.status),
  ],
);
export const weekProgress = sqliteTable(
  "week_progress",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    enrollmentId: integer("enrollment_id")
      .notNull()
      .references(() => enrollments.id, { onDelete: "cascade" }),
    cohortWeekId: integer("cohort_week_id")
      .notNull()
      .references(() => cohortWeeks.id, { onDelete: "cascade" }),
    completedAt: integer("completed_at").notNull(),
  },
  (table) => [
    index("week_progress_enrollment_id").on(table.enrollmentId),
    uniqueIndex("week_progress_enrollment_week").on(
      table.enrollmentId,
      table.cohortWeekId,
    ),
  ],
);
export const messages = sqliteTable("messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name"),
  email: text("email"),
  body: text("body"),
  read: integer("read").notNull().default(0),
  createdAt: integer("created_at").notNull().$defaultFn(() => Date.now()),
});
export const audit = sqliteTable("audit", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  adminId: integer("admin_id"),
  email: text("email"),
  action: text("action").notNull(),
  entity: text("entity"),
  detail: text("detail"),
  ip: text("ip"),
  createdAt: integer("created_at").notNull().$defaultFn(() => Date.now()),
});
export const appMigrations = sqliteTable("app_migrations", {
  name: text("name").primaryKey(),
  appliedAt: integer("applied_at").notNull().$defaultFn(() => Date.now()),
});
