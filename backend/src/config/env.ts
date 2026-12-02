const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error("PORT must be an integer between 1 and 65535.");

const adminPath = process.env.ADMIN_PATH ?? "";
if (adminPath && !/^[A-Za-z0-9_-]{32}$/.test(adminPath))
  throw new Error("ADMIN_PATH must be exactly 32 URL-safe characters.");

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port,
  trustProxy: process.env.TRUST_PROXY === "1",
  adminPath: adminPath || "admin",
};
