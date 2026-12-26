import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { prisma } from "./lib/prisma.js";
import { closeQueues } from "./modules/jobs/queues.js";

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info(
    { port: env.PORT, env: env.NODE_ENV, origin: env.WEB_ORIGIN },
    "AXIARA API server listening",
  );
});

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, "Shutting down AXIARA API server");
  server.close(async () => {
    await closeQueues().catch((err) => {
      logger.error({ err }, "Error closing BullMQ queues");
    });
    await prisma.$disconnect().catch((err) => {
      logger.error({ err }, "Error disconnecting Prisma");
    });
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
