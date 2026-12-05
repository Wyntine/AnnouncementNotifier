import { AnnouncementServer } from "./classes/Server.ts";
import { logServer } from "./utils/log.ts";

const server = new AnnouncementServer();

async function shutdown(): Promise<never> {
  logServer("\nShutting down...");
  await server.stop();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

// TODO: Wrap server.start() in try/catch; handle port-in-use and other startup errors
await server.start();
