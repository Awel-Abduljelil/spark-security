PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_admins` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`email` text NOT NULL,
	`pass_hash` text NOT NULL,
	`totp_secret` text,
	`totp_on` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_admins`("id", "email", "pass_hash", "totp_secret", "totp_on", "created_at") SELECT "id", "email", "pass_hash", "totp_secret", "totp_on", "created_at" FROM `admins`;--> statement-breakpoint
DROP TABLE `admins`;--> statement-breakpoint
ALTER TABLE `__new_admins` RENAME TO `admins`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `admins_email_unique` ON `admins` (`email`);--> statement-breakpoint
CREATE TABLE `__new_cohorts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`course_id` integer NOT NULL,
	`label` text,
	`start_date` text,
	`total_seats` integer DEFAULT 0 NOT NULL,
	`price_etb` integer,
	`schedule` text,
	`is_open` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_cohorts`("id", "course_id", "label", "start_date", "total_seats", "price_etb", "schedule", "is_open", "created_at", "updated_at") SELECT "id", "course_id", "label", "start_date", "total_seats", "price_etb", "schedule", "is_open", "created_at", "updated_at" FROM `cohorts`;--> statement-breakpoint
DROP TABLE `cohorts`;--> statement-breakpoint
ALTER TABLE `__new_cohorts` RENAME TO `cohorts`;--> statement-breakpoint
CREATE INDEX `cohort_course` ON `cohorts` (`course_id`,`start_date`,`id`);--> statement-breakpoint
CREATE TABLE `__new_courses` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`title` text NOT NULL,
	`short` text,
	`description` text,
	`level` text DEFAULT 'Beginner' NOT NULL,
	`duration` text,
	`format` text,
	`instructor` text,
	`schedule` text,
	`cover` text,
	`price` integer DEFAULT 0 NOT NULL,
	`discount` integer,
	`seats` integer,
	`deadline` text,
	`enrollment_open` integer DEFAULT 1 NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`objectives` text DEFAULT '[]' NOT NULL,
	`topics` text DEFAULT '[]' NOT NULL,
	`prereqs` text DEFAULT '[]' NOT NULL,
	`audience` text DEFAULT '[]' NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL,
	`sessions` integer DEFAULT 0 NOT NULL,
	`labs` integer DEFAULT 0 NOT NULL,
	`tag` text,
	`skills` text DEFAULT '[]' NOT NULL,
	`content_json` text DEFAULT '{}' NOT NULL,
	`language` text DEFAULT 'en' NOT NULL,
	`cohorts_per_year` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_courses`("id", "slug", "title", "short", "description", "level", "duration", "format", "instructor", "schedule", "cover", "price", "discount", "seats", "deadline", "enrollment_open", "status", "objectives", "topics", "prereqs", "audience", "sort", "sessions", "labs", "tag", "skills", "content_json", "language", "cohorts_per_year", "created_at", "updated_at") SELECT "id", "slug", "title", "short", "description", "level", "duration", "format", "instructor", "schedule", "cover", "price", "discount", "seats", "deadline", "enrollment_open", "status", "objectives", "topics", "prereqs", "audience", "sort", "sessions", "labs", "tag", "skills", "content_json", "language", "cohorts_per_year", "created_at", "updated_at" FROM `courses`;--> statement-breakpoint
DROP TABLE `courses`;--> statement-breakpoint
ALTER TABLE `__new_courses` RENAME TO `courses`;--> statement-breakpoint
CREATE UNIQUE INDEX `courses_slug_unique` ON `courses` (`slug`);--> statement-breakpoint
CREATE TABLE `__new_enrollments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`ref` text NOT NULL,
	`course_id` integer NOT NULL,
	`cohort_id` integer,
	`full_name` text NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	`username` text DEFAULT '' NOT NULL,
	`phone` text NOT NULL,
	`telegram` text NOT NULL,
	`amount` integer NOT NULL,
	`receipt_type` text NOT NULL,
	`receipt_file` text,
	`receipt_link` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`reject_reason` text,
	`admin_note` text,
	`access_note` text,
	`decided_by` integer,
	`decided_at` integer,
	`telegram_invited` integer DEFAULT 0 NOT NULL,
	`created_by_admin` integer DEFAULT 0 NOT NULL,
	`ip` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cohort_id`) REFERENCES `cohorts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_enrollments`("id", "ref", "course_id", "cohort_id", "full_name", "email", "username", "phone", "telegram", "amount", "receipt_type", "receipt_file", "receipt_link", "status", "reject_reason", "admin_note", "access_note", "decided_by", "decided_at", "telegram_invited", "created_by_admin", "ip", "created_at") SELECT "id", "ref", "course_id", "cohort_id", "full_name", "email", "username", "phone", "telegram", "amount", "receipt_type", "receipt_file", "receipt_link", "status", "reject_reason", "admin_note", "access_note", "decided_by", "decided_at", "telegram_invited", "created_by_admin", "ip", "created_at" FROM `enrollments`;--> statement-breakpoint
DROP TABLE `enrollments`;--> statement-breakpoint
ALTER TABLE `__new_enrollments` RENAME TO `enrollments`;--> statement-breakpoint
CREATE UNIQUE INDEX `enrollments_ref_unique` ON `enrollments` (`ref`);--> statement-breakpoint
CREATE INDEX `enr_status` ON `enrollments` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `enr_course` ON `enrollments` (`course_id`,`phone`);--> statement-breakpoint
CREATE TABLE `__new_messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text,
	`email` text,
	`body` text,
	`read` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_messages`("id", "name", "email", "body", "read", "created_at") SELECT "id", "name", "email", "body", "read", "created_at" FROM `messages`;--> statement-breakpoint
DROP TABLE `messages`;--> statement-breakpoint
ALTER TABLE `__new_messages` RENAME TO `messages`;