import { AnnouncementServer } from "./classes/Server.ts";
import { logServer } from "./utils/log.ts";

try {
  process.loadEnvFile();
} catch {
  // No .env file; rely on defaults and the ambient environment.
}

const server = new AnnouncementServer();

async function shutdown(): Promise<never> {
  logServer("\nShutting down...");
  await server.stop();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

try {
  await server.start();
} catch (error) {
  logServer("Failed to start server:", error);
  process.exit(1);
}
