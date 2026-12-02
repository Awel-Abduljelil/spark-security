import { db, transaction } from "../db/client.js";
import { settings } from "../db/schema.js";

export function getSettings() {
  return Object.fromEntries(
    db
      .select()
      .from(settings)
      .all()
      .map((row) => [row.key, row.value]),
  );
}

export function setSettings(values: Record<string, string>) {
  transaction(() => {
    for (const [key, value] of Object.entries(values))
      db.insert(settings)
        .values({ key, value })
        .onConflictDoUpdate({ target: settings.key, set: { value } })
        .run();
  });
}
