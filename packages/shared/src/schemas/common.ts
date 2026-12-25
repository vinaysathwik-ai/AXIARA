import { z } from "zod";

export const ThemePreferenceValues = ["LIGHT", "DARK", "SYSTEM"] as const;
export const themePreferenceSchema = z.enum(ThemePreferenceValues);
export type ThemePreference = z.infer<typeof themePreferenceSchema>;

export const ProcessingStatusValues = [
  "UPLOADED",
  "QUEUED",
  "PARSING",
  "ANALYZING",
  "READY",
  "FAILED",
] as const;
export type ProcessingStatus = (typeof ProcessingStatusValues)[number];

export const OutlineStatusValues = ["DRAFT", "APPROVED"] as const;
export type OutlineStatus = (typeof OutlineStatusValues)[number];

export const LearningStatusValues = [
  "NOT_STARTED",
  "LEARNING",
  "COMPLETED",
  "NEEDS_REVISION",
] as const;
export type LearningStatus = (typeof LearningStatusValues)[number];

export const RevisionModeValues = ["QUICK", "DETAILED"] as const;
export type RevisionMode = (typeof RevisionModeValues)[number];

export const RevisionScheduleStatusValues = [
  "SCHEDULED",
  "COMPLETED",
  "MISSED",
  "CANCELLED",
] as const;
export type RevisionScheduleStatus = (typeof RevisionScheduleStatusValues)[number];

export const NoteKindValues = [
  "DEFINITION",
  "EXPLANATION",
  "EXAMPLE",
  "GENERAL",
] as const;
export type NoteKind = (typeof NoteKindValues)[number];

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: {
    requestId?: string;
    page?: number;
    pageSize?: number;
    total?: number;
  };
}

export interface ApiErrorBody {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: {
    requestId?: string;
  };
}

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
