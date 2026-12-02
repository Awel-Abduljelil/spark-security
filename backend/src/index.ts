import path from "node:path";
import { fileURLToPath } from "node:url";
import { app } from "./app.js";
import { env } from "./config/env.js";
import { closeDatabase } from "./db/client.js";

export function startServer() {
  const server = app.listen(env.port, () =>
    console.log(`Spark Security v2 running on http://localhost:${env.port}`),
  );
  let shuttingDown = false;

  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Shutting down (${signal})...`);
    const timeout = setTimeout(() => {
      console.error("Graceful shutdown timed out.");
      closeDatabase();
      process.exit(1);
    }, 10_000);
    timeout.unref();
    server.close((error) => {
      clearTimeout(timeout);
      closeDatabase();
      if (error) {
        console.error("Could not close the HTTP server:", error);
        process.exitCode = 1;
      }
    });
    server.closeIdleConnections();
  };

  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("SIGINT", () => shutdown("SIGINT"));
  return server;
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
)
  startServer();
