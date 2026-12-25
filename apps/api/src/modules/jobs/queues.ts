import { Queue } from "bullmq";
import { Redis } from "ioredis";
import { env } from "../../config/env.js";

export const DOCUMENT_PROCESSING_QUEUE = "document-processing";
export const REVISION_GENERATION_QUEUE = "revision-generation";

export interface DocumentProcessingJobPayload {
  documentId: string;
  userId: string;
  processingJobId: string;
  language?: string;
  digitalText?: boolean;
}

export interface RevisionGenerationJobPayload {
  revisionId: string;
  userId: string;
  documentId: string;
}

let queueConnection: Redis | null = null;
let docQueue: Queue<DocumentProcessingJobPayload> | null = null;
let revisionQueue: Queue<RevisionGenerationJobPayload> | null = null;

export function createRedisConnection(): Redis {
  return new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  });
}

function getSharedQueueConnection(): Redis {
  if (!queueConnection) {
    queueConnection = createRedisConnection();
  }
  return queueConnection;
}

export function getDocumentProcessingQueue(): Queue<DocumentProcessingJobPayload> {
  if (!docQueue) {
    docQueue = new Queue<DocumentProcessingJobPayload>(
      DOCUMENT_PROCESSING_QUEUE,
      {
        connection: getSharedQueueConnection(),
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: "exponential", delay: 5_000 },
          removeOnComplete: { count: 100 },
          removeOnFail: { count: 200 },
        },
      },
    );
  }
  return docQueue;
}

export function getRevisionGenerationQueue(): Queue<RevisionGenerationJobPayload> {
  if (!revisionQueue) {
    revisionQueue = new Queue<RevisionGenerationJobPayload>(
      REVISION_GENERATION_QUEUE,
      {
        connection: getSharedQueueConnection(),
        defaultJobOptions: {
          attempts: 2,
          backoff: { type: "exponential", delay: 5_000 },
          removeOnComplete: { count: 100 },
          removeOnFail: { count: 200 },
        },
      },
    );
  }
  return revisionQueue;
}

export async function closeQueues(): Promise<void> {
  if (docQueue) {
    await docQueue.close().catch(() => {});
    docQueue = null;
  }
  if (revisionQueue) {
    await revisionQueue.close().catch(() => {});
    revisionQueue = null;
  }
  if (queueConnection) {
    await queueConnection.quit().catch(() => {});
    queueConnection = null;
  }
}
