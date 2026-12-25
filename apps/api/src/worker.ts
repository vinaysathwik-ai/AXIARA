import { Worker } from "bullmq";
import { logger } from "./config/logger.js";
import { prisma } from "./lib/prisma.js";
import {
  DOCUMENT_PROCESSING_QUEUE,
  createRedisConnection,
  type DocumentProcessingJobPayload,
} from "./modules/jobs/queues.js";
import { executeDocumentProcessingPipeline } from "./modules/pdf-processing/pdf-processor.service.js";

const connection = createRedisConnection();

const worker = new Worker<DocumentProcessingJobPayload>(
  DOCUMENT_PROCESSING_QUEUE,
  async (job) => {
    logger.info(
      { jobId: job.id, documentId: job.data.documentId, attempt: job.attemptsMade + 1 },
      "Starting document processing job",
    );
    await executeDocumentProcessingPipeline(job.data, job.attemptsMade + 1);
  },
  {
    connection,
    concurrency: 2, // Conservative concurrency to respect Sarvam token-bucket limits
  },
);

worker.on("ready", () => {
  logger.info(
    { queue: DOCUMENT_PROCESSING_QUEUE, concurrency: 2 },
    "RecallX BullMQ worker ready",
  );
});

worker.on("completed", (job) => {
  logger.info({ jobId: job.id, documentId: job.data.documentId }, "Job completed");
});

worker.on("failed", (job, err) => {
  logger.error(
    { jobId: job?.id, documentId: job?.data?.documentId, err: err.message },
    "Job failed",
  );
});

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, "Shutting down RecallX worker");
  await worker.close().catch(() => {});
  await connection.quit().catch(() => {});
  await prisma.$disconnect().catch(() => {});
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
