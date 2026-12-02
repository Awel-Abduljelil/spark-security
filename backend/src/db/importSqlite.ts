import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { count } from "drizzle-orm";
import {
  db,
  MEDIA,
  RECEIPTS,
  ROOT,
  sqlite,
  transaction,
} from "./client.js";
import * as schema from "./schema.js";

const [databaseArg, receiptsArg, mediaArg] = process.argv.slice(2);
if (!databaseArg) {
  throw new Error(
    "Usage: npm run db:import -- <sqlite-file> [receipts-directory] [media-directory]",
  );
}

const sourcePath = path.resolve(databaseArg);
const sourceReceipts = path.resolve(
  receiptsArg ?? path.join(path.dirname(sourcePath), "receipts"),
);
const sourceMedia = path.resolve(
  mediaArg ?? path.join(ROOT, "../backend/public/media"),
);
const sourceConnection = new Database(sourcePath, {
  readonly: true,
  fileMustExist: true,
});
sourceConnection.pragma("foreign_keys = ON");
const source = drizzle(sourceConnection, { schema });
const tables = [
  schema.admins,
  schema.sessions,
  schema.courses,
  schema.mentors,
  schema.faqs,
  schema.paymentMethods,
  schema.settings,
  schema.cohorts,
  schema.enrollments,
  schema.messages,
  schema.audit,
  schema.appMigrations,
] as const;
const copied: string[] = [];

function copyDirectoryContents(from: string, to: string) {
  if (!fs.existsSync(from)) return;
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const sourceFile = path.join(from, entry.name);
    const targetFile = path.join(to, entry.name);
    if (fs.existsSync(targetFile))
      throw new Error(`Refusing to overwrite existing asset: ${targetFile}`);
    fs.copyFileSync(sourceFile, targetFile, fs.constants.COPYFILE_EXCL);
    copied.push(targetFile);
  }
}

try {
  migrate(db, { migrationsFolder: path.join(ROOT, "drizzle") });
  const targetHasData = tables.some(
    (table) => db.select({ value: count() }).from(table).get()?.value,
  );
  if (targetHasData)
    throw new Error(
      "The target database is not empty. Import only into a fresh database.",
    );

  const data = {
    admins: source.select().from(schema.admins).all(),
    courses: source.select().from(schema.courses).all(),
    mentors: source.select().from(schema.mentors).all(),
    faqs: source.select().from(schema.faqs).all(),
    paymentMethods: source.select().from(schema.paymentMethods).all(),
    settings: source.select().from(schema.settings).all(),
    cohorts: source.select().from(schema.cohorts).all(),
    enrollments: source.select().from(schema.enrollments).all(),
    messages: source.select().from(schema.messages).all(),
    audit: source.select().from(schema.audit).all(),
    appMigrations: source.select().from(schema.appMigrations).all(),
  };

  copyDirectoryContents(sourceReceipts, RECEIPTS);
  copyDirectoryContents(sourceMedia, MEDIA);

  transaction(() => {
    if (data.admins.length) db.insert(schema.admins).values(data.admins).run();
    if (data.courses.length) db.insert(schema.courses).values(data.courses).run();
    if (data.mentors.length) db.insert(schema.mentors).values(data.mentors).run();
    if (data.faqs.length) db.insert(schema.faqs).values(data.faqs).run();
    if (data.paymentMethods.length)
      db.insert(schema.paymentMethods).values(data.paymentMethods).run();
    if (data.settings.length)
      db.insert(schema.settings).values(data.settings).run();
    if (data.cohorts.length) db.insert(schema.cohorts).values(data.cohorts).run();
    if (data.enrollments.length)
      db.insert(schema.enrollments).values(data.enrollments).run();
    if (data.messages.length)
      db.insert(schema.messages).values(data.messages).run();
    if (data.audit.length) db.insert(schema.audit).values(data.audit).run();
    if (data.appMigrations.length)
      db.insert(schema.appMigrations).values(data.appMigrations).run();
  });

  console.log(
    `Imported admins=${data.admins.length}, courses=${data.courses.length}, cohorts=${data.cohorts.length}, enrollments=${data.enrollments.length}, mentors=${data.mentors.length}, faqs=${data.faqs.length}, paymentMethods=${data.paymentMethods.length}, settings=${data.settings.length}, messages=${data.messages.length}, audit=${data.audit.length}. Existing sessions were not imported; admins must sign in again.`,
  );
} catch (error) {
  for (const file of copied) fs.rmSync(file, { force: true });
  throw error;
} finally {
  sourceConnection.close();
}
