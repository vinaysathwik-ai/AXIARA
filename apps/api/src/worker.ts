import { Worker } from "bullmq";
import { logger } from "./config/logger.js";
import { prisma } from "./lib/prisma.js";
import {
  DOCUMENT_PROCESSING_QUEUE,
  REVISION_GENERATION_QUEUE,
  createRedisConnection,
  type DocumentProcessingJobPayload,
  type RevisionGenerationJobPayload,
} from "./modules/jobs/queues.js";
import { executeDocumentProcessingPipeline } from "./modules/pdf-processing/pdf-processor.service.js";
import { executeRevisionGenerationPipeline } from "./modules/revisions/revisions.service.js";

const docConnection = createRedisConnection();
const revConnection = createRedisConnection();

const docWorker = new Worker<DocumentProcessingJobPayload>(
  DOCUMENT_PROCESSING_QUEUE,
  async (job) => {
    logger.info(
      { jobId: job.id, documentId: job.data.documentId, attempt: job.attemptsMade + 1 },
      "Starting document processing job",
    );
    await executeDocumentProcessingPipeline(job.data, job.attemptsMade + 1);
  },
  {
    connection: docConnection,
    concurrency: 2, // Conservative concurrency to respect Sarvam token-bucket limits
  },
);

const revisionWorker = new Worker<RevisionGenerationJobPayload>(
  REVISION_GENERATION_QUEUE,
  async (job) => {
    logger.info(
      { jobId: job.id, revisionId: job.data.revisionId, attempt: job.attemptsMade + 1 },
      "Starting revision generation job",
    );
    await executeRevisionGenerationPipeline(
      job.data.revisionId,
      job.data.userId,
    );
  },
  {
    connection: revConnection,
    concurrency: 2,
  },
);

docWorker.on("ready", () => {
  logger.info(
    { queue: DOCUMENT_PROCESSING_QUEUE, concurrency: 2 },
    "AXIARA document worker ready",
  );
});

revisionWorker.on("ready", () => {
  logger.info(
    { queue: REVISION_GENERATION_QUEUE, concurrency: 2 },
    "AXIARA revision worker ready",
  );
});

docWorker.on("failed", (job, err) => {
  logger.error(
    { jobId: job?.id, documentId: job?.data?.documentId, err: err.message },
    "Document job failed",
  );
});

revisionWorker.on("failed", (job, err) => {
  logger.error(
    { jobId: job?.id, revisionId: job?.data?.revisionId, err: err.message },
    "Revision job failed",
  );
});

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, "Shutting down AXIARA workers");
  await docWorker.close().catch(() => {});
  await revisionWorker.close().catch(() => {});
  await docConnection.quit().catch(() => {});
  await revConnection.quit().catch(() => {});
  await prisma.$disconnect().catch(() => {});
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
