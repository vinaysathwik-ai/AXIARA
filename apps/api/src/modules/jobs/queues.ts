import { Queue } from "bullmq";
import { Redis } from "ioredis";
import { env } from "../../config/env.js";

export const DOCUMENT_PROCESSING_QUEUE = "document-processing";

export interface DocumentProcessingJobPayload {
  documentId: string;
  userId: string;
  processingJobId: string;
  language?: string;
  digitalText?: boolean;
}

let queueConnection: Redis | null = null;
let docQueue: Queue<DocumentProcessingJobPayload> | null = null;

export function createRedisConnection(): Redis {
  return new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  });
}

export function getDocumentProcessingQueue(): Queue<DocumentProcessingJobPayload> {
  if (!docQueue) {
    queueConnection = createRedisConnection();
    docQueue = new Queue<DocumentProcessingJobPayload>(
      DOCUMENT_PROCESSING_QUEUE,
      {
        connection: queueConnection,
        defaultJobOptions: {
          attempts: 3,
          backoff: {
            type: "exponential",
            delay: 5_000,
          },
          removeOnComplete: { count: 100 },
          removeOnFail: { count: 200 },
        },
      },
    );
  }
  return docQueue;
}

export async function closeQueues(): Promise<void> {
  if (docQueue) {
    await docQueue.close().catch(() => {});
    docQueue = null;
  }
  if (queueConnection) {
    await queueConnection.quit().catch(() => {});
    queueConnection = null;
  }
}
