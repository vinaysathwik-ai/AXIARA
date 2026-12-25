import type { LibraryOverviewDTO } from "@axiara/shared";
import { prisma } from "../../lib/prisma.js";

export async function getLibraryOverview(
  userId: string,
): Promise<LibraryOverviewDTO> {
  const [sessionRows, noteRows, completedRows, revisionRows] = await Promise.all([
    prisma.learningProgress.findMany({
      where: {
        userId,
        lastStudiedAt: { not: null },
        topic: { document: { userId, deletedAt: null } },
      },
      include: {
        topic: {
          include: {
            chapter: { select: { id: true, title: true } },
            document: { select: { id: true, title: true } },
          },
        },
      },
      orderBy: { lastStudiedAt: "desc" },
      take: 40,
    }),
    prisma.note.findMany({
      where: {
        userId,
        document: { userId, deletedAt: null },
      },
      include: {
        topic: { select: { id: true, title: true } },
        document: { select: { id: true, title: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 60,
    }),
    prisma.learningProgress.findMany({
      where: {
        userId,
        status: "COMPLETED",
        topic: { document: { userId, deletedAt: null } },
      },
      include: {
        topic: {
          include: {
            chapter: { select: { title: true } },
            document: { select: { id: true, title: true } },
          },
        },
      },
      orderBy: { completedAt: "desc" },
      take: 60,
    }),
    prisma.revision.findMany({
      where: {
        userId,
        document: { deletedAt: null },
      },
      include: {
        document: { select: { title: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 60,
    }),
  ]);

  return {
    sessions: sessionRows.map((p) => ({
      topicId: p.topic.id,
      topicTitle: p.topic.title,
      chapterId: p.topic.chapter.id,
      chapterTitle: p.topic.chapter.title,
      documentId: p.topic.document.id,
      documentTitle: p.topic.document.title,
      status: p.status,
      lastStudiedAt: p.lastStudiedAt!.toISOString(),
    })),
    notes: noteRows.map((n) => ({
      id: n.id,
      kind: n.kind,
      content: n.content,
      topicId: n.topic.id,
      topicTitle: n.topic.title,
      documentId: n.document.id,
      documentTitle: n.document.title,
      updatedAt: n.updatedAt.toISOString(),
    })),
    completedTopics: completedRows.map((p) => ({
      topicId: p.topic.id,
      topicTitle: p.topic.title,
      chapterTitle: p.topic.chapter.title,
      documentId: p.topic.document.id,
      documentTitle: p.topic.document.title,
      completedAt: p.completedAt?.toISOString() ?? null,
      lastStudiedAt: p.lastStudiedAt?.toISOString() ?? null,
    })),
    revisions: revisionRows.map((r) => ({
      id: r.id,
      documentId: r.documentId,
      documentTitle: r.document.title,
      scope: r.scope,
      mode: r.mode,
      version: r.version,
      title: r.title,
      status: r.status,
      hasExportPdf: Boolean(r.exportStorageKey),
      createdAt: r.createdAt.toISOString(),
    })),
  };
}
