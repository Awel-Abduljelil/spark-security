CREATE TABLE `admins` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`email` text NOT NULL,
	`pass_hash` text NOT NULL,
	`totp_secret` text,
	`totp_on` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `admins_email_unique` ON `admins` (`email`);--> statement-breakpoint
CREATE TABLE `app_migrations` (
	`name` text PRIMARY KEY NOT NULL,
	`applied_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `audit` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`admin_id` integer,
	`email` text,
	`action` text NOT NULL,
	`entity` text,
	`detail` text,
	`ip` text,
	`created_at` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cohorts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`course_id` integer NOT NULL,
	`label` text,
	`start_date` text,
	`total_seats` integer DEFAULT 0 NOT NULL,
	`price_etb` integer,
	`schedule` text,
	`is_open` integer DEFAULT 1 NOT NULL,
	`created_at` integer DEFAULT 0 NOT NULL,
	`updated_at` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `cohort_course` ON `cohorts` (`course_id`,`start_date`,`id`);--> statement-breakpoint
CREATE TABLE `courses` (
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
	`created_at` integer DEFAULT 0 NOT NULL,
	`updated_at` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `courses_slug_unique` ON `courses` (`slug`);--> statement-breakpoint
CREATE TABLE `enrollments` (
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
	`created_at` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cohort_id`) REFERENCES `cohorts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `enrollments_ref_unique` ON `enrollments` (`ref`);--> statement-breakpoint
CREATE INDEX `enr_status` ON `enrollments` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `enr_course` ON `enrollments` (`course_id`,`phone`);--> statement-breakpoint
CREATE TABLE `faqs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`question` text NOT NULL,
	`answer` text NOT NULL,
	`published` integer DEFAULT 1 NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `mentors` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`role` text,
	`bio` text,
	`specialties` text DEFAULT '[]' NOT NULL,
	`achievements` text DEFAULT '[]' NOT NULL,
	`photo` text,
	`linkedin` text,
	`github` text,
	`published` integer DEFAULT 0 NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text,
	`email` text,
	`body` text,
	`read` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `payment_methods` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`holder` text,
	`number` text,
	`bank` text,
	`notes` text,
	`active` integer DEFAULT 1 NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`admin_id` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`ip` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`admin_id`) REFERENCES `admins`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
