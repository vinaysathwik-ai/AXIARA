import type {
  AIComplexityOrFormula,
  AILessonExample,
  AISourceReference,
  AIVisualization,
  ChapterNavDTO,
  DocumentProgressDTO,
  LessonDepth,
  TopicContentDTO,
  TopicWorkspaceDTO,
} from "@axiara/shared";
import { prisma } from "../../lib/prisma.js";
import { NotFoundError } from "../../lib/errors.js";
import { retrieveRelevantPages } from "../ai/retrieval.service.js";
import { generateTopicLessonWithSarvam } from "../ai/lesson-generator.service.js";

function toTopicContentDTO(row: {
  id: string;
  topicId: string;
  version: number;
  isCurrent: boolean;
  status: "GENERATING" | "READY" | "FAILED";
  simpleExplanation: string | null;
  formalDefinition: string | null;
  detailedContent: string | null;
  examplesJson: unknown;
  keyPointsJson: unknown;
  technicalJson: unknown;
  visualizationJson: unknown;
  sourceRefsJson: unknown;
  model: string | null;
  promptVersion: string | null;
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
}): TopicContentDTO {
  const technical = (row.technicalJson ?? {}) as {
    formulas_or_technical?: AIComplexityOrFormula[];
    complexities?: AIComplexityOrFormula[];
  };

  return {
    id: row.id,
    topicId: row.topicId,
    version: row.version,
    isCurrent: row.isCurrent,
    status: row.status,
    simpleExplanation: row.simpleExplanation,
    formalDefinition: row.formalDefinition,
    detailedContent: row.detailedContent,
    examples: Array.isArray(row.examplesJson)
      ? (row.examplesJson as AILessonExample[])
      : [],
    keyPoints: Array.isArray(row.keyPointsJson)
      ? (row.keyPointsJson as string[])
      : [],
    formulasOrTechnical: Array.isArray(technical.formulas_or_technical)
      ? technical.formulas_or_technical
      : [],
    complexities: Array.isArray(technical.complexities)
      ? technical.complexities
      : [],
    visualization:
      row.visualizationJson && typeof row.visualizationJson === "object"
        ? (row.visualizationJson as AIVisualization)
        : null,
    sourceReferences: Array.isArray(row.sourceRefsJson)
      ? (row.sourceRefsJson as AISourceReference[])
      : [],
    model: row.model,
    promptVersion: row.promptVersion,
    errorMessage: row.errorMessage,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function buildChapterNavigation(
  userId: string,
  documentId: string,
): Promise<{
  chapters: ChapterNavDTO[];
  flatTopics: Array<{ id: string; title: string; chapterTitle: string }>;
}> {
  const chapters = await prisma.chapter.findMany({
    where: { documentId },
    orderBy: { orderIndex: "asc" },
    include: {
      topics: {
        orderBy: { orderIndex: "asc" },
        include: {
          learningProgress: {
            where: { userId },
            take: 1,
          },
        },
      },
    },
  });

  const flatTopics: Array<{ id: string; title: string; chapterTitle: string }> =
    [];
  const navChapters: ChapterNavDTO[] = chapters.map((ch) => {
    const topics = ch.topics.map((t) => {
      const status = t.learningProgress[0]?.status ?? "NOT_STARTED";
      flatTopics.push({ id: t.id, title: t.title, chapterTitle: ch.title });
      return {
        id: t.id,
        title: t.title,
        orderIndex: t.orderIndex,
        sourcePages: t.sourcePages,
        status,
      };
    });

    const topicsTotal = topics.length;
    const topicsCompleted = topics.filter((t) => t.status === "COMPLETED").length;

    return {
      id: ch.id,
      title: ch.title,
      orderIndex: ch.orderIndex,
      topicsTotal,
      topicsCompleted,
      progressPercent:
        topicsTotal > 0 ? Math.round((topicsCompleted / topicsTotal) * 100) : 0,
      topics,
    };
  });

  return { chapters: navChapters, flatTopics };
}

export async function getOwnedTopicOrThrow(userId: string, topicId: string) {
  const topic = await prisma.topic.findFirst({
    where: {
      id: topicId,
      document: { userId, deletedAt: null },
    },
    include: {
      chapter: { select: { id: true, title: true } },
      document: {
        select: {
          id: true,
          title: true,
          pageCount: true,
          outlineStatus: true,
          lastTopicId: true,
        },
      },
    },
  });

  if (!topic) {
    throw new NotFoundError("Topic not found.");
  }
  return topic;
}

export async function getTopicWorkspace(
  userId: string,
  topicId: string,
): Promise<TopicWorkspaceDTO> {
  const topic = await getOwnedTopicOrThrow(userId, topicId);

  const [nav, contents, notes, diagrams, progressRow] = await Promise.all([
    buildChapterNavigation(userId, topic.documentId),
    prisma.topicContent.findMany({
      where: { topicId: topic.id },
      orderBy: { version: "desc" },
    }),
    prisma.note.findMany({
      where: { userId, topicId: topic.id },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.diagram.findMany({
      where: { userId, topicId: topic.id },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.learningProgress.findUnique({
      where: { userId_topicId: { userId, topicId: topic.id } },
    }),
  ]);

  // Preserve learner's reading position & last accessed timestamp
  await prisma.document
    .update({
      where: { id: topic.documentId },
      data: { lastTopicId: topic.id, lastAccessedAt: new Date() },
    })
    .catch(() => {});

  const idx = nav.flatTopics.findIndex((t) => t.id === topic.id);
  const prevTopic = idx > 0 ? nav.flatTopics[idx - 1]! : null;
  const nextTopic =
    idx !== -1 && idx < nav.flatTopics.length - 1
      ? nav.flatTopics[idx + 1]!
      : null;

  const currentContentRow =
    contents.find((c) => c.isCurrent && c.status === "READY") ??
    contents.find((c) => c.isCurrent) ??
    null;

  return {
    topic: {
      id: topic.id,
      title: topic.title,
      orderIndex: topic.orderIndex,
      sourcePages: topic.sourcePages,
      isUserCreated: topic.isUserCreated,
      chapterId: topic.chapter.id,
      chapterTitle: topic.chapter.title,
      documentId: topic.document.id,
      documentTitle: topic.document.title,
      documentPageCount: topic.document.pageCount,
      outlineStatus: topic.document.outlineStatus,
    },
    progress: {
      topicId: topic.id,
      status: progressRow?.status ?? "NOT_STARTED",
      lastStudiedAt: progressRow?.lastStudiedAt?.toISOString() ?? null,
      completedAt: progressRow?.completedAt?.toISOString() ?? null,
    },
    currentContent: currentContentRow
      ? toTopicContentDTO(currentContentRow)
      : null,
    contentVersions: contents.map((c) => ({
      id: c.id,
      version: c.version,
      isCurrent: c.isCurrent,
      status: c.status,
      model: c.model,
      promptVersion: c.promptVersion,
      createdAt: c.createdAt.toISOString(),
    })),
    notes: notes.map((n) => ({
      id: n.id,
      topicId: n.topicId,
      documentId: n.documentId,
      kind: n.kind,
      content: n.content,
      createdAt: n.createdAt.toISOString(),
      updatedAt: n.updatedAt.toISOString(),
    })),
    diagrams: diagrams.map((d) => ({
      id: d.id,
      topicId: d.topicId,
      title: d.title,
      format: d.format,
      authorType: d.authorType,
      sourceData: d.sourceData,
      createdAt: d.createdAt.toISOString(),
      updatedAt: d.updatedAt.toISOString(),
    })),
    navigation: {
      prevTopic,
      nextTopic,
      chapters: nav.chapters,
    },
  };
}

export async function renameTopic(
  userId: string,
  topicId: string,
  title: string,
): Promise<{ id: string; title: string; updatedAt: string }> {
  await getOwnedTopicOrThrow(userId, topicId);
  const updated = await prisma.topic.update({
    where: { id: topicId },
    data: { title },
    select: { id: true, title: true, updatedAt: true },
  });
  return {
    id: updated.id,
    title: updated.title,
    updatedAt: updated.updatedAt.toISOString(),
  };
}

export async function listTopicContentVersions(
  userId: string,
  topicId: string,
): Promise<TopicContentDTO[]> {
  await getOwnedTopicOrThrow(userId, topicId);
  const rows = await prisma.topicContent.findMany({
    where: { topicId },
    orderBy: { version: "desc" },
  });
  return rows.map(toTopicContentDTO);
}

/**
 * Generates a new versioned TopicContent using Sarvam 105B grounded in retrieved
 * document pages. Never overwrites or modifies user Notes or Diagrams.
 */
export async function generateTopicLesson(
  userId: string,
  topicId: string,
  depth: LessonDepth,
): Promise<TopicContentDTO> {
  const topic = await getOwnedTopicOrThrow(userId, topicId);

  const pages = await retrieveRelevantPages({
    documentId: topic.documentId,
    queryText: `${topic.chapter.title} ${topic.title}`,
    preferredPages: topic.sourcePages,
    maxPages: 6,
  });

  const startedAt = Date.now();
  try {
    const result = await generateTopicLessonWithSarvam({
      documentTitle: topic.document.title,
      chapterTitle: topic.chapter.title,
      topicTitle: topic.title,
      depth,
      pages,
    });

    const latest = await prisma.topicContent.findFirst({
      where: { topicId: topic.id },
      orderBy: { version: "desc" },
      select: { version: true },
    });
    const nextVersion = (latest?.version ?? 0) + 1;

    const created = await prisma.$transaction(async (tx) => {
      await tx.topicContent.updateMany({
        where: { topicId: topic.id, isCurrent: true },
        data: { isCurrent: false },
      });

      return tx.topicContent.create({
        data: {
          topicId: topic.id,
          version: nextVersion,
          isCurrent: true,
          status: "READY",
          simpleExplanation: result.lesson.simple_explanation,
          formalDefinition: result.lesson.formal_definition ?? null,
          detailedContent: result.lesson.detailed_explanation ?? null,
          examplesJson: JSON.parse(JSON.stringify(result.lesson.examples)),
          keyPointsJson: JSON.parse(JSON.stringify(result.lesson.key_points)),
          technicalJson: JSON.parse(
            JSON.stringify({
              formulas_or_technical: result.lesson.formulas_or_technical,
              complexities: result.lesson.complexities,
            }),
          ),
          visualizationJson: result.lesson.visualization
            ? JSON.parse(JSON.stringify(result.lesson.visualization))
            : undefined,
          sourceRefsJson: JSON.parse(
            JSON.stringify(result.lesson.source_references),
          ),
          model: result.model,
          promptVersion: result.promptVersion,
        },
      });
    });

    // Mark topic as studied in LearningProgress if still NOT_STARTED
    const existingProg = await prisma.learningProgress.findUnique({
      where: { userId_topicId: { userId, topicId: topic.id } },
    });
    if (!existingProg) {
      await prisma.learningProgress.create({
        data: {
          userId,
          topicId: topic.id,
          status: "LEARNING",
          lastStudiedAt: new Date(),
        },
      });
    } else {
      await prisma.learningProgress.update({
        where: { id: existingProg.id },
        data: { lastStudiedAt: new Date() },
      });
    }

    await prisma.aIInteraction.create({
      data: {
        userId,
        documentId: topic.documentId,
        topicId: topic.id,
        operation: "LESSON_GENERATION",
        mode: depth,
        model: result.model,
        promptVersion: result.promptVersion,
        latencyMs: result.latencyMs,
        tokenUsageJson: result.usage
          ? JSON.parse(JSON.stringify(result.usage))
          : undefined,
        status: "SUCCEEDED",
      },
    });

    return toTopicContentDTO(created);
  } catch (err) {
    await prisma.aIInteraction
      .create({
        data: {
          userId,
          documentId: topic.documentId,
          topicId: topic.id,
          operation: "LESSON_GENERATION",
          mode: depth,
          latencyMs: Date.now() - startedAt,
          status: "FAILED",
          errorCode:
            err && typeof err === "object" && "code" in err
              ? String((err as { code: unknown }).code)
              : "LESSON_ERROR",
        },
      })
      .catch(() => {});
    throw err;
  }
}

export async function getDocumentProgressRollup(
  userId: string,
  documentId: string,
): Promise<DocumentProgressDTO> {
  const doc = await prisma.document.findFirst({
    where: { id: documentId, userId, deletedAt: null },
    select: {
      id: true,
      title: true,
      outlineStatus: true,
      lastTopicId: true,
    },
  });

  if (!doc) {
    throw new NotFoundError("Document not found.");
  }

  const nav = await buildChapterNavigation(userId, doc.id);
  const allStatuses = nav.chapters.flatMap((c) => c.topics.map((t) => t.status));
  const topicsTotal = allStatuses.length;
  const topicsCompleted = allStatuses.filter((s) => s === "COMPLETED").length;
  const topicsLearning = allStatuses.filter((s) => s === "LEARNING").length;
  const topicsNeedsRevision = allStatuses.filter(
    (s) => s === "NEEDS_REVISION",
  ).length;

  return {
    documentId: doc.id,
    documentTitle: doc.title,
    outlineStatus: doc.outlineStatus,
    lastTopicId: doc.lastTopicId,
    topicsTotal,
    topicsCompleted,
    topicsLearning,
    topicsNeedsRevision,
    progressPercent:
      topicsTotal > 0 ? Math.round((topicsCompleted / topicsTotal) * 100) : 0,
    chapters: nav.chapters,
  };
}
