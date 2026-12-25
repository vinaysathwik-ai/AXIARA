import type {
  CreateRevisionInput,
  ListRevisionsQuery,
  RevisionContentPayload,
  RevisionDetailDTO,
  RevisionExportDTO,
  RevisionListItemDTO,
} from "@axiara/shared";
import { prisma } from "../../lib/prisma.js";
import { BadRequestError, NotFoundError } from "../../lib/errors.js";
import { logger } from "../../config/logger.js";
import { retrieveRelevantPages } from "../ai/retrieval.service.js";
import {
  generateRevisionWithSarvam,
  type RevisionTopicContext,
} from "../ai/revision-generator.service.js";
import { isSarvamConfigured } from "../ai/sarvam.client.js";
import {
  createSignedDownloadUrl,
  uploadObject,
} from "../storage/s3.service.js";
import { getRevisionGenerationQueue } from "../jobs/queues.js";
import {
  buildRevisionPdfStorageKey,
  buildRevisionPrintHtml,
  renderHtmlToPdfBuffer,
} from "./pdf-export.service.js";

async function resolveScopeTopics(params: {
  userId: string;
  documentId: string;
  scope: "DOCUMENT" | "CHAPTER" | "TOPIC";
  scopeId?: string;
}): Promise<{
  effectiveScopeId: string;
  documentTitle: string;
  revisionTitle: string;
  topics: RevisionTopicContext[];
}> {
  const doc = await prisma.document.findFirst({
    where: { id: params.documentId, userId: params.userId, deletedAt: null },
    select: { id: true, title: true },
  });
  if (!doc) {
    throw new NotFoundError("Document not found.");
  }

  let effectiveScopeId = doc.id;
  let revisionTitle = doc.title;

  let whereTopics: {
    documentId: string;
    chapterId?: string;
    id?: string;
  } = { documentId: doc.id };

  if (params.scope === "CHAPTER") {
    if (!params.scopeId) {
      throw new BadRequestError("scopeId (chapter ID) is required for CHAPTER scope.");
    }
    const ch = await prisma.chapter.findFirst({
      where: { id: params.scopeId, documentId: doc.id },
      select: { id: true, title: true },
    });
    if (!ch) throw new NotFoundError("Chapter not found.");
    effectiveScopeId = ch.id;
    revisionTitle = `${doc.title} — ${ch.title}`;
    whereTopics = { documentId: doc.id, chapterId: ch.id };
  } else if (params.scope === "TOPIC") {
    if (!params.scopeId) {
      throw new BadRequestError("scopeId (topic ID) is required for TOPIC scope.");
    }
    const topic = await prisma.topic.findFirst({
      where: { id: params.scopeId, documentId: doc.id },
      select: { id: true, title: true },
    });
    if (!topic) throw new NotFoundError("Topic not found.");
    effectiveScopeId = topic.id;
    revisionTitle = `${topic.title}`;
    whereTopics = { documentId: doc.id, id: topic.id };
  }

  const topicRows = await prisma.topic.findMany({
    where: whereTopics,
    orderBy: [{ chapter: { orderIndex: "asc" } }, { orderIndex: "asc" }],
    include: {
      chapter: { select: { title: true } },
      notes: {
        where: { userId: params.userId },
        orderBy: { updatedAt: "desc" },
        select: { kind: true, content: true },
      },
      diagrams: {
        where: { userId: params.userId, sourceData: { not: null } },
        orderBy: { updatedAt: "desc" },
        select: { title: true, sourceData: true },
      },
    },
  });

  if (topicRows.length === 0) {
    throw new BadRequestError(
      "This scope has no topics yet. Approve an outline or add topics first.",
    );
  }

  return {
    effectiveScopeId,
    documentTitle: doc.title,
    revisionTitle,
    topics: topicRows.map((t) => ({
      topicId: t.id,
      chapterTitle: t.chapter.title,
      topicTitle: t.title,
      sourcePages: t.sourcePages,
      notes: t.notes,
      diagrams: t.diagrams
        .filter((d): d is { title: string; sourceData: string } =>
          Boolean(d.sourceData),
        )
        .map((d) => ({ title: d.title, sourceData: d.sourceData })),
    })),
  };
}

/**
 * Core generator executed by the BullMQ worker (or inline for immediate single runs).
 * Never overwrites older Revision versions.
 */
export async function executeRevisionGenerationPipeline(
  revisionId: string,
  userId: string,
): Promise<void> {
  const revision = await prisma.revision.findFirst({
    where: { id: revisionId, userId },
  });
  if (!revision) {
    logger.warn({ revisionId }, "Revision record missing; skipping job");
    return;
  }

  const startedAt = Date.now();
  try {
    const scopeData = await resolveScopeTopics({
      userId,
      documentId: revision.documentId,
      scope: revision.scope,
      scopeId: revision.scopeId,
    });

    const preferredPages = Array.from(
      new Set(scopeData.topics.flatMap((t) => t.sourcePages)),
    );
    const pages = await retrieveRelevantPages({
      documentId: revision.documentId,
      queryText: scopeData.topics.map((t) => t.topicTitle).join(" "),
      preferredPages,
      maxPages: revision.mode === "DETAILED" ? 10 : 8,
      maxTotalChars: revision.mode === "DETAILED" ? 36_000 : 28_000,
    });

    const generated = await generateRevisionWithSarvam({
      title: revision.title,
      documentTitle: scopeData.documentTitle,
      mode: revision.mode,
      topics: scopeData.topics,
      pages,
    });

    await prisma.$transaction([
      prisma.revision.update({
        where: { id: revision.id },
        data: {
          status: "READY",
          contentJson: JSON.parse(JSON.stringify(generated.content)),
          model: generated.model,
          promptVersion: generated.promptVersion,
          errorMessage: null,
        },
      }),
      prisma.aIInteraction.create({
        data: {
          userId,
          documentId: revision.documentId,
          operation:
            revision.mode === "QUICK"
              ? "REVISION_QUICK"
              : "REVISION_DETAILED",
          mode: revision.scope,
          model: generated.model,
          promptVersion: generated.promptVersion,
          latencyMs: generated.latencyMs,
          tokenUsageJson: generated.usage
            ? JSON.parse(JSON.stringify(generated.usage))
            : undefined,
          status: "SUCCEEDED",
        },
      }),
    ]);

    logger.info(
      { revisionId: revision.id, mode: revision.mode, version: revision.version },
      "Revision generation completed",
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Revision generation failed.";
    logger.error({ err, revisionId }, "Revision generation failed");

    await prisma.$transaction([
      prisma.revision.update({
        where: { id: revision.id },
        data: {
          status: "FAILED",
          errorMessage: message.slice(0, 1000),
        },
      }),
      prisma.aIInteraction.create({
        data: {
          userId,
          documentId: revision.documentId,
          operation:
            revision.mode === "QUICK"
              ? "REVISION_QUICK"
              : "REVISION_DETAILED",
          mode: revision.scope,
          latencyMs: Date.now() - startedAt,
          status: "FAILED",
          errorCode:
            err && typeof err === "object" && "code" in err
              ? String((err as { code: unknown }).code)
              : "REVISION_ERROR",
        },
      }),
    ]).catch(() => {});

    throw err;
  }
}

export async function createRevision(
  userId: string,
  input: CreateRevisionInput,
): Promise<RevisionDetailDTO> {
  // Fail fast with clear error when Sarvam key is missing (never create fake revisions)
  if (!isSarvamConfigured()) {
    const { ServiceUnavailableError } = await import("../../lib/errors.js");
    throw new ServiceUnavailableError(
      "SARVAM_API_KEY is not configured on the server. Add it to .env to generate revisions with Sarvam 105B.",
    );
  }

  const scopeData = await resolveScopeTopics({
    userId,
    documentId: input.documentId,
    scope: input.scope,
    scopeId: input.scopeId,
  });

  // Compute immutable next version for (documentId, scope, scopeId, mode)
  const latest = await prisma.revision.findFirst({
    where: {
      documentId: input.documentId,
      scope: input.scope,
      scopeId: scopeData.effectiveScopeId,
      mode: input.mode,
    },
    orderBy: { version: "desc" },
    select: { version: true },
  });
  const nextVersion = (latest?.version ?? 0) + 1;
  const title = `${scopeData.revisionTitle} (${input.mode === "QUICK" ? "Quick" : "Detailed"} v${nextVersion})`;

  const created = await prisma.revision.create({
    data: {
      userId,
      documentId: input.documentId,
      scope: input.scope,
      scopeId: scopeData.effectiveScopeId,
      mode: input.mode,
      version: nextVersion,
      title,
      status: "GENERATING",
      items: {
        create: scopeData.topics.map((t) => ({
          topicId: t.topicId,
          includedUserNote: t.notes.length > 0,
        })),
      },
    },
  });

  if (input.async !== false) {
    const queue = getRevisionGenerationQueue();
    await queue.add(
      "generate-revision",
      {
        revisionId: created.id,
        userId,
        documentId: input.documentId,
      },
      { jobId: `rev-${created.id}` },
    );
  } else {
    await executeRevisionGenerationPipeline(created.id, userId);
  }

  return getRevisionDetail(userId, created.id);
}

export async function listRevisions(
  userId: string,
  query: ListRevisionsQuery,
): Promise<RevisionListItemDTO[]> {
  const rows = await prisma.revision.findMany({
    where: {
      userId,
      document: { deletedAt: null },
      ...(query.documentId ? { documentId: query.documentId } : {}),
      ...(query.scope ? { scope: query.scope } : {}),
      ...(query.mode ? { mode: query.mode } : {}),
    },
    include: {
      document: { select: { title: true } },
      items: { select: { includedUserNote: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return rows.map((r) => ({
    id: r.id,
    documentId: r.documentId,
    documentTitle: r.document.title,
    scope: r.scope,
    scopeId: r.scopeId,
    mode: r.mode,
    version: r.version,
    title: r.title,
    status: r.status,
    hasExportPdf: Boolean(r.exportStorageKey),
    includedNotesCount: r.items.filter((i) => i.includedUserNote).length,
    topicsCount: r.items.length,
    model: r.model,
    promptVersion: r.promptVersion,
    errorMessage: r.errorMessage,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export async function getRevisionDetail(
  userId: string,
  revisionId: string,
): Promise<RevisionDetailDTO> {
  const row = await prisma.revision.findFirst({
    where: { id: revisionId, userId, document: { deletedAt: null } },
    include: {
      document: { select: { title: true } },
      items: { select: { includedUserNote: true } },
    },
  });

  if (!row) {
    throw new NotFoundError("Revision not found.");
  }

  const siblingVersions = await prisma.revision.findMany({
    where: {
      userId,
      documentId: row.documentId,
      scope: row.scope,
      scopeId: row.scopeId,
      mode: row.mode,
    },
    orderBy: { version: "desc" },
    select: {
      id: true,
      version: true,
      status: true,
      exportStorageKey: true,
      createdAt: true,
    },
  });

  let signedExportUrl: string | null = null;
  let signedUrlExpiresInSeconds: number | null = null;
  if (row.exportStorageKey) {
    try {
      const signed = await createSignedDownloadUrl(
        row.exportStorageKey,
        300,
        `${row.title.replace(/[^a-zA-Z0-9._-]+/g, "_")}.pdf`,
      );
      signedExportUrl = signed.url;
      signedUrlExpiresInSeconds = signed.expiresInSeconds;
    } catch (err) {
      logger.warn({ err, revisionId }, "Failed to sign revision PDF URL");
    }
  }

  return {
    id: row.id,
    documentId: row.documentId,
    documentTitle: row.document.title,
    scope: row.scope,
    scopeId: row.scopeId,
    mode: row.mode,
    version: row.version,
    title: row.title,
    status: row.status,
    hasExportPdf: Boolean(row.exportStorageKey),
    includedNotesCount: row.items.filter((i) => i.includedUserNote).length,
    topicsCount: row.items.length,
    model: row.model,
    promptVersion: row.promptVersion,
    errorMessage: row.errorMessage,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    content: row.contentJson
      ? (row.contentJson as unknown as RevisionContentPayload)
      : null,
    signedExportUrl,
    signedUrlExpiresInSeconds,
    versions: siblingVersions.map((v) => ({
      id: v.id,
      version: v.version,
      status: v.status,
      hasExportPdf: Boolean(v.exportStorageKey),
      createdAt: v.createdAt.toISOString(),
    })),
  };
}

/**
 * Renders a READY revision packet to PDF using headless Chromium (Playwright),
 * uploads to private S3 storage, and returns a 5-minute signed download URL.
 */
export async function exportRevisionToPdf(
  userId: string,
  revisionId: string,
): Promise<RevisionExportDTO> {
  const row = await prisma.revision.findFirst({
    where: { id: revisionId, userId, document: { deletedAt: null } },
    include: { document: { select: { title: true } } },
  });

  if (!row) {
    throw new NotFoundError("Revision not found.");
  }

  if (row.status !== "READY" || !row.contentJson) {
    throw new BadRequestError(
      "Only completed revisions can be exported as PDF.",
    );
  }

  const content = row.contentJson as unknown as RevisionContentPayload;
  const html = buildRevisionPrintHtml({
    documentTitle: row.document.title,
    revisionTitle: row.title,
    mode: row.mode,
    version: row.version,
    createdAt: row.createdAt,
    content,
  });

  const pdfBuffer = await renderHtmlToPdfBuffer(html);
  const storageKey = buildRevisionPdfStorageKey(
    userId,
    row.documentId,
    row.id,
  );

  await uploadObject({
    key: storageKey,
    body: pdfBuffer,
    contentType: "application/pdf",
    metadata: {
      userId,
      documentId: row.documentId,
      revisionId: row.id,
    },
  });

  await prisma.revision.update({
    where: { id: row.id },
    data: { exportStorageKey: storageKey },
  });

  const signed = await createSignedDownloadUrl(
    storageKey,
    300,
    `${row.title.replace(/[^a-zA-Z0-9._-]+/g, "_")}.pdf`,
  );

  return {
    revisionId: row.id,
    storageKey,
    signedPdfUrl: signed.url,
    expiresInSeconds: signed.expiresInSeconds,
    fileSizeBytes: pdfBuffer.length,
  };
}
