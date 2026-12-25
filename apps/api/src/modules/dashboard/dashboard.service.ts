import type {
  CalendarDayDTO,
  CalendarMonthDTO,
  DashboardSummaryDTO,
} from "@recallx/shared";
import { prisma } from "../../lib/prisma.js";
import { buildGreeting, pickRandomQuote } from "./quotes.js";

function toDateKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export async function getDashboardSummary(
  userId: string,
  userName: string,
): Promise<DashboardSummaryDTO> {
  const now = new Date();

  const [
    documentsCount,
    topicsTotal,
    topicsCompleted,
    upcomingRevisionsCount,
    notesCount,
    pendingTopicRows,
    reminderRows,
    recentProgressRows,
  ] = await Promise.all([
    prisma.document.count({
      where: { userId, deletedAt: null },
    }),
    prisma.topic.count({
      where: {
        document: { userId, deletedAt: null, outlineStatus: "APPROVED" },
      },
    }),
    prisma.learningProgress.count({
      where: {
        userId,
        status: "COMPLETED",
        topic: { document: { userId, deletedAt: null } },
      },
    }),
    prisma.revisionSchedule.count({
      where: {
        userId,
        status: "SCHEDULED",
        scheduledFor: { gte: now },
        document: { userId, deletedAt: null },
      },
    }),
    prisma.note.count({
      where: {
        userId,
        document: { userId, deletedAt: null },
      },
    }),
    // Pending topics: approved topics whose progress is missing or not COMPLETED
    prisma.topic.findMany({
      where: {
        document: { userId, deletedAt: null, outlineStatus: "APPROVED" },
        OR: [
          { learningProgress: { none: { userId } } },
          {
            learningProgress: {
              some: { userId, status: { not: "COMPLETED" } },
            },
          },
        ],
      },
      include: {
        chapter: { select: { id: true, title: true } },
        document: { select: { id: true, title: true } },
        learningProgress: {
          where: { userId },
          select: { status: true, lastStudiedAt: true },
          take: 1,
        },
      },
      orderBy: [{ updatedAt: "desc" }, { orderIndex: "asc" }],
      take: 6,
    }),
    prisma.revisionSchedule.findMany({
      where: {
        userId,
        status: "SCHEDULED",
        document: { userId, deletedAt: null },
      },
      include: {
        document: { select: { id: true, title: true } },
        topic: { select: { id: true, title: true } },
      },
      orderBy: { scheduledFor: "asc" },
      take: 5,
    }),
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
      take: 6,
    }),
  ]);

  return {
    greeting: buildGreeting(userName, now),
    quote: pickRandomQuote(),
    stats: {
      documentsCount,
      topicsTotal,
      topicsCompleted,
      upcomingRevisionsCount,
      notesCount,
    },
    pendingTopics: pendingTopicRows.map((t) => ({
      topicId: t.id,
      topicTitle: t.title,
      chapterId: t.chapter.id,
      chapterTitle: t.chapter.title,
      documentId: t.document.id,
      documentTitle: t.document.title,
      status: t.learningProgress[0]?.status ?? "NOT_STARTED",
      lastStudiedAt:
        t.learningProgress[0]?.lastStudiedAt?.toISOString() ?? null,
    })),
    revisionReminders: reminderRows.map((r) => ({
      scheduleId: r.id,
      documentId: r.document.id,
      documentTitle: r.document.title,
      topicId: r.topic?.id ?? null,
      topicTitle: r.topic?.title ?? null,
      scheduledFor: r.scheduledFor.toISOString(),
      status: r.status,
      notes: r.notes,
    })),
    recentLessons: recentProgressRows.map((p) => ({
      topicId: p.topic.id,
      topicTitle: p.topic.title,
      chapterId: p.topic.chapter.id,
      chapterTitle: p.topic.chapter.title,
      documentId: p.topic.document.id,
      documentTitle: p.topic.document.title,
      status: p.status,
      lastActivityAt: p.lastStudiedAt!.toISOString(),
    })),
  };
}

export async function getCalendarMonth(
  userId: string,
  monthParam?: string,
): Promise<CalendarMonthDTO> {
  const now = new Date();
  const month =
    monthParam ??
    `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;

  const [yearStr, monthStr] = month.split("-");
  const year = Number(yearStr);
  const monthIndex = Number(monthStr) - 1;
  const start = new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, monthIndex + 1, 1, 0, 0, 0, 0));

  const [progressRows, revisionRows] = await Promise.all([
    prisma.learningProgress.findMany({
      where: {
        userId,
        lastStudiedAt: { gte: start, lt: end },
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
      orderBy: { lastStudiedAt: "asc" },
    }),
    prisma.revisionSchedule.findMany({
      where: {
        userId,
        document: { userId, deletedAt: null },
        OR: [
          { scheduledFor: { gte: start, lt: end } },
          { completedAt: { gte: start, lt: end } },
        ],
      },
      include: {
        document: { select: { id: true, title: true } },
        topic: { select: { id: true, title: true } },
      },
      orderBy: { scheduledFor: "asc" },
    }),
  ]);

  const dayMap = new Map<string, CalendarDayDTO>();
  const ensureDay = (dateKey: string): CalendarDayDTO => {
    let existing = dayMap.get(dateKey);
    if (!existing) {
      existing = {
        date: dateKey,
        lessonsStudiedCount: 0,
        revisionsScheduledCount: 0,
        revisionsCompletedCount: 0,
        lessons: [],
        revisions: [],
      };
      dayMap.set(dateKey, existing);
    }
    return existing;
  };

  for (const p of progressRows) {
    if (!p.lastStudiedAt) continue;
    const day = ensureDay(toDateKey(p.lastStudiedAt));
    day.lessonsStudiedCount += 1;
    day.lessons.push({
      topicId: p.topic.id,
      topicTitle: p.topic.title,
      chapterTitle: p.topic.chapter.title,
      documentId: p.topic.document.id,
      documentTitle: p.topic.document.title,
      status: p.status,
      studiedAt: p.lastStudiedAt.toISOString(),
    });
  }

  for (const r of revisionRows) {
    const targetDate =
      r.status === "COMPLETED" && r.completedAt
        ? r.completedAt
        : r.scheduledFor;
    const day = ensureDay(toDateKey(targetDate));
    if (r.status === "COMPLETED") {
      day.revisionsCompletedCount += 1;
    } else if (r.status === "SCHEDULED") {
      day.revisionsScheduledCount += 1;
    }
    day.revisions.push({
      scheduleId: r.id,
      documentId: r.document.id,
      documentTitle: r.document.title,
      topicId: r.topic?.id ?? null,
      topicTitle: r.topic?.title ?? null,
      status: r.status,
      scheduledFor: r.scheduledFor.toISOString(),
      completedAt: r.completedAt?.toISOString() ?? null,
    });
  }

  const days = Array.from(dayMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date),
  );

  return { month, days };
}
