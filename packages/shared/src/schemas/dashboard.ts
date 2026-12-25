import { z } from "zod";
import type {
  LearningStatus,
  RevisionScheduleStatus,
} from "./common.js";

export const calendarQuerySchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Month must be in YYYY-MM format.")
    .optional(),
});
export type CalendarQuery = z.infer<typeof calendarQuerySchema>;

export interface QuoteDTO {
  text: string;
  author: string;
}

export interface PendingTopicDTO {
  topicId: string;
  topicTitle: string;
  chapterId: string;
  chapterTitle: string;
  documentId: string;
  documentTitle: string;
  status: LearningStatus;
  lastStudiedAt: string | null;
}

export interface RevisionReminderDTO {
  scheduleId: string;
  documentId: string;
  documentTitle: string;
  topicId: string | null;
  topicTitle: string | null;
  scheduledFor: string;
  status: RevisionScheduleStatus;
  notes: string | null;
}

export interface RecentLessonDTO {
  topicId: string;
  topicTitle: string;
  chapterId: string;
  chapterTitle: string;
  documentId: string;
  documentTitle: string;
  status: LearningStatus;
  lastActivityAt: string;
}

export interface DashboardSummaryDTO {
  greeting: string;
  quote: QuoteDTO;
  stats: {
    documentsCount: number;
    topicsTotal: number;
    topicsCompleted: number;
    upcomingRevisionsCount: number;
    notesCount: number;
  };
  pendingTopics: PendingTopicDTO[];
  revisionReminders: RevisionReminderDTO[];
  recentLessons: RecentLessonDTO[];
}

export interface CalendarLessonActivityDTO {
  topicId: string;
  topicTitle: string;
  chapterTitle: string;
  documentId: string;
  documentTitle: string;
  status: LearningStatus;
  studiedAt: string;
}

export interface CalendarRevisionActivityDTO {
  scheduleId: string;
  documentId: string;
  documentTitle: string;
  topicId: string | null;
  topicTitle: string | null;
  status: RevisionScheduleStatus;
  scheduledFor: string;
  completedAt: string | null;
}

export interface CalendarDayDTO {
  date: string; // YYYY-MM-DD
  lessonsStudiedCount: number;
  revisionsScheduledCount: number;
  revisionsCompletedCount: number;
  lessons: CalendarLessonActivityDTO[];
  revisions: CalendarRevisionActivityDTO[];
}

export interface CalendarMonthDTO {
  month: string; // YYYY-MM
  days: CalendarDayDTO[];
}
