import { db } from "../db/client.js";
import { notifications } from "../db/schema.js";

export function notifyUser(
  userId: number | null,
  type: string,
  title: string,
  body: string,
  link: string | null = null,
) {
  if (userId === null) return;
  db.insert(notifications)
    .values({ userId, type, title, body, link, createdAt: Date.now() })
    .run();
}
