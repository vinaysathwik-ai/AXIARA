import type {
  DocumentDetailDTO,
  DocumentListItemDTO,
  ListDocumentsQuery,
  ProcessingJobDTO,
  ProcessingStatusDTO,
  StartProcessingInput,
} from "@recallx/shared";
import { prisma } from "../../lib/prisma.js";
import {
  ConflictError,
  NotFoundError,
} from "../../lib/errors.js";
import { logger } from "../../config/logger.js";
import {
  buildDocumentStorageKey,
  validatePdfBuffer,
} from "../storage/pdf-validator.js";
import {
  createSignedDownloadUrl,
  deleteObject,
  uploadObject,
} from "../storage/s3.service.js";
import { getDocumentProcessingQueue } from "../jobs/queues.js";

function toJobDTO(job: {
  id: string;
  documentId: string;
  queueJobId: string | null;
  externalJobId: string | null;
  stage: string;
  status: "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED";
  attemptCount: number;
  errorMessage: string | null;
  startedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): ProcessingJobDTO {
  return {
    id: job.id,
    documentId: job.documentId,
    queueJobId: job.queueJobId,
    externalJobId: job.externalJobId,
    stage: job.stage,
    status: job.status,
    attemptCount: job.attemptCount,
    errorMessage: job.errorMessage,
    startedAt: job.startedAt?.toISOString() ?? null,
    completedAt: job.completedAt?.toISOString() ?? null,
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
  };
}

export async function createDocumentFromUpload(params: {
  userId: string;
  fileBuffer: Buffer;
  originalFilename: string;
  mimeType: string;
  customTitle?: string;
}): Promise<DocumentListItemDTO> {
  const validated = validatePdfBuffer(
    params.fileBuffer,
    params.originalFilename,
    params.mimeType,
  );

  // Reserve a Document record first so storageKey includes its unique id
  const tempKey = `pending/${params.userId}/${Date.now()}-${validated.sha256.slice(0, 12)}.pdf`;
  const created = await prisma.document.create({
    data: {
      userId: params.userId,
      title: params.customTitle?.trim().slice(0, 200) || validated.titleSuggestion,
      originalFilename: validated.sanitizedFilename,
      storageKey: tempKey,
      mimeType: validated.mimeType,
      fileSizeBytes: validated.fileSizeBytes,
      sha256: validated.sha256,
      processingStatus: "UPLOADED",
      outlineStatus: "DRAFT",
      lastAccessedAt: new Date(),
    },
  });

  const finalKey = buildDocumentStorageKey(params.userId, created.id);
  try {
    await uploadObject({
      key: finalKey,
      body: params.fileBuffer,
      contentType: validated.mimeType,
      metadata: {
        userId: params.userId,
        documentId: created.id,
        sha256: validated.sha256,
      },
    });

    const updated = await prisma.document.update({
      where: { id: created.id },
      data: { storageKey: finalKey },
    });

    return {
      id: updated.id,
      title: updated.title,
      originalFilename: updated.originalFilename,
      fileSizeBytes: updated.fileSizeBytes,
      pageCount: updated.pageCount,
      processingStatus: updated.processingStatus,
      outlineStatus: updated.outlineStatus,
      chaptersCount: 0,
      topicsCount: 0,
      topicsCompletedCount: 0,
      progressPercent: 0,
      lastAccessedAt: updated.lastAccessedAt?.toISOString() ?? null,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  } catch (err) {
    await prisma.document.delete({ where: { id: created.id } }).catch(() => {});
    throw err;
  }
}

export async function listUserDocuments(
  userId: string,
  query: ListDocumentsQuery,
): Promise<{ items: DocumentListItemDTO[]; total: number; page: number; pageSize: number }> {
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 20;
  const where = {
    userId,
    deletedAt: null,
    ...(query.status ? { processingStatus: query.status } : {}),
    ...(query.search
      ? {
          OR: [
            { title: { contains: query.search, mode: "insensitive" as const } },
            {
              originalFilename: {
                contains: query.search,
                mode: "insensitive" as const,
              },
            },
          ],
        }
      : {}),
  };

  const [total, rows] = await Promise.all([
    prisma.document.count({ where }),
    prisma.document.findMany({
      where,
      include: {
        _count: { select: { chapters: true, topics: true } },
        topics: {
          select: {
            learningProgress: {
              where: { userId, status: "COMPLETED" },
              select: { id: true },
            },
          },
        },
      },
      orderBy: [{ lastAccessedAt: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  const items: DocumentListItemDTO[] = rows.map((row) => {
    const topicsCount = row._count.topics;
    const topicsCompletedCount = row.topics.reduce(
      (acc, t) => acc + (t.learningProgress.length > 0 ? 1 : 0),
      0,
    );
    const progressPercent =
      topicsCount > 0 ? Math.round((topicsCompletedCount / topicsCount) * 100) : 0;

    return {
      id: row.id,
      title: row.title,
      originalFilename: row.originalFilename,
      fileSizeBytes: row.fileSizeBytes,
      pageCount: row.pageCount,
      processingStatus: row.processingStatus,
      outlineStatus: row.outlineStatus,
      chaptersCount: row._count.chapters,
      topicsCount,
      topicsCompletedCount,
      progressPercent,
      lastAccessedAt: row.lastAccessedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  });

  return { items, total, page, pageSize };
}

export async function getDocumentDetail(
  userId: string,
  documentId: string,
): Promise<DocumentDetailDTO> {
  const row = await prisma.document.findFirst({
    where: { id: documentId, userId, deletedAt: null },
    include: {
      _count: { select: { chapters: true, topics: true } },
      topics: {
        select: {
          learningProgress: {
            where: { userId, status: "COMPLETED" },
            select: { id: true },
          },
        },
      },
      processingJobs: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
      pages: {
        where: { extractionQuality: { lt: 0.65 } },
        select: { pageNumber: true },
        orderBy: { pageNumber: "asc" },
      },
    },
  });

  if (!row) {
    throw new NotFoundError("Document not found.");
  }

  await prisma.document
    .update({
      where: { id: row.id },
      data: { lastAccessedAt: new Date() },
    })
    .catch(() => {});

  let signedPdfUrl: string | null = null;
  let signedUrlExpiresInSeconds: number | null = null;
  try {
    const signed = await createSignedDownloadUrl(
      row.storageKey,
      300,
      row.originalFilename,
    );
    signedPdfUrl = signed.url;
    signedUrlExpiresInSeconds = signed.expiresInSeconds;
  } catch (err) {
    logger.warn({ err, documentId }, "Unable to generate signed PDF URL");
  }

  const topicsCount = row._count.topics;
  const topicsCompletedCount = row.topics.reduce(
    (acc, t) => acc + (t.learningProgress.length > 0 ? 1 : 0),
    0,
  );

  return {
    id: row.id,
    title: row.title,
    originalFilename: row.originalFilename,
    fileSizeBytes: row.fileSizeBytes,
    pageCount: row.pageCount,
    processingStatus: row.processingStatus,
    outlineStatus: row.outlineStatus,
    chaptersCount: row._count.chapters,
    topicsCount,
    topicsCompletedCount,
    progressPercent:
      topicsCount > 0 ? Math.round((topicsCompletedCount / topicsCount) * 100) : 0,
    lastAccessedAt: new Date().toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    mimeType: row.mimeType,
    lastTopicId: row.lastTopicId,
    signedPdfUrl,
    signedUrlExpiresInSeconds,
    lowQualityPages: row.pages.map((p) => p.pageNumber),
    latestJob: row.processingJobs[0] ? toJobDTO(row.processingJobs[0]) : null,
  };
}

export async function renameDocument(
  userId: string,
  documentId: string,
  title: string,
): Promise<{ id: string; title: string; updatedAt: string }> {
  const existing = await prisma.document.findFirst({
    where: { id: documentId, userId, deletedAt: null },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError("Document not found.");
  }

  const updated = await prisma.document.update({
    where: { id: documentId },
    data: { title },
    select: { id: true, title: true, updatedAt: true },
  });

  return {
    id: updated.id,
    title: updated.title,
    updatedAt: updated.updatedAt.toISOString(),
  };
}

export async function deleteDocument(
  userId: string,
  documentId: string,
): Promise<{ deleted: true; storageCleaned: boolean }> {
  const existing = await prisma.document.findFirst({
    where: { id: documentId, userId, deletedAt: null },
    include: {
      revisions: {
        where: { exportStorageKey: { not: null } },
        select: { exportStorageKey: true },
      },
    },
  });
  if (!existing) {
    throw new NotFoundError("Document not found.");
  }

  // Delete database record (cascades chapters, topics, notes, jobs, pages, revisions)
  await prisma.document.delete({ where: { id: existing.id } });

  // Best-effort S3 cleanup of original PDF and any exported revision PDFs
  let storageCleaned = true;
  try {
    await deleteObject(existing.storageKey);
    for (const rev of existing.revisions) {
      if (rev.exportStorageKey) {
        await deleteObject(rev.exportStorageKey).catch(() => {});
      }
    }
  } catch (err) {
    storageCleaned = false;
    logger.warn(
      { err, documentId: existing.id, key: existing.storageKey },
      "Failed to delete S3 object after document deletion",
    );
  }

  return { deleted: true, storageCleaned };
}

export async function enqueueDocumentProcessing(
  userId: string,
  documentId: string,
  options: StartProcessingInput,
): Promise<ProcessingStatusDTO> {
  const doc = await prisma.document.findFirst({
    where: { id: documentId, userId, deletedAt: null },
  });
  if (!doc) {
    throw new NotFoundError("Document not found.");
  }

  if (
    !options.force &&
    (doc.processingStatus === "QUEUED" ||
      doc.processingStatus === "PARSING" ||
      doc.processingStatus === "ANALYZING")
  ) {
    throw new ConflictError("Document is already being processed.");
  }

  const jobRecord = await prisma.documentProcessingJob.create({
    data: {
      documentId: doc.id,
      stage: "QUEUED",
      status: "PENDING",
    },
  });

  await prisma.document.update({
    where: { id: doc.id },
    data: { processingStatus: "QUEUED" },
  });

  const queue = getDocumentProcessingQueue();
  const bullJob = await queue.add(
    "process-pdf",
    {
      documentId: doc.id,
      userId,
      processingJobId: jobRecord.id,
      language: options.language ?? "en-IN",
      digitalText: options.digitalText,
    },
    {
      jobId: `doc-${doc.id}-${jobRecord.id}`,
    },
  );

  const updatedJob = await prisma.documentProcessingJob.update({
    where: { id: jobRecord.id },
    data: { queueJobId: bullJob.id ?? null },
  });

  return {
    documentId: doc.id,
    processingStatus: "QUEUED",
    outlineStatus: doc.outlineStatus,
    pageCount: doc.pageCount,
    lowQualityPages: [],
    latestJob: toJobDTO(updatedJob),
  };
}

export async function getProcessingStatus(
  userId: string,
  documentId: string,
): Promise<ProcessingStatusDTO> {
  const doc = await prisma.document.findFirst({
    where: { id: documentId, userId, deletedAt: null },
    include: {
      processingJobs: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
      pages: {
        where: { extractionQuality: { lt: 0.65 } },
        select: { pageNumber: true },
        orderBy: { pageNumber: "asc" },
      },
    },
  });

  if (!doc) {
    throw new NotFoundError("Document not found.");
  }

  return {
    documentId: doc.id,
    processingStatus: doc.processingStatus,
    outlineStatus: doc.outlineStatus,
    pageCount: doc.pageCount,
    lowQualityPages: doc.pages.map((p) => p.pageNumber),
    latestJob: doc.processingJobs[0] ? toJobDTO(doc.processingJobs[0]) : null,
  };
}
