import { z } from "zod";
import {
  LearningStatusValues,
  NoteKindValues,
  type LearningStatus,
  type NoteKind,
} from "./common.js";

// ---------------------------------------------------------------------------
// Lesson Depth & Modes
// ---------------------------------------------------------------------------

export const LessonDepthValues = ["STANDARD", "SIMPLER", "DEEPER"] as const;
export const lessonDepthSchema = z.enum(LessonDepthValues);
export type LessonDepth = z.infer<typeof lessonDepthSchema>;

export const AskModeValues = ["DOCUMENT_ONLY", "EXPANDED"] as const;
export const askModeSchema = z.enum(AskModeValues);
export type AskMode = z.infer<typeof askModeSchema>;

export const DiagramFormatValues = ["MERMAID", "SVG", "IMAGE"] as const;
export const diagramFormatSchema = z.enum(DiagramFormatValues);
export type DiagramFormat = z.infer<typeof diagramFormatSchema>;

// ---------------------------------------------------------------------------
// Structured AI Response Contracts (Validated against Sarvam 105B JSON)
// ---------------------------------------------------------------------------

export const aiSourceReferenceSchema = z.object({
  page: z.number().int().min(1),
  excerpt: z.string().trim().max(400).optional().default(""),
});
export type AISourceReference = z.infer<typeof aiSourceReferenceSchema>;

export const aiLessonExampleSchema = z.object({
  title: z.string().trim().min(1).max(200),
  explanation: z.string().trim().min(1).max(2000),
});
export type AILessonExample = z.infer<typeof aiLessonExampleSchema>;

export const aiComplexityOrFormulaSchema = z.object({
  label: z.string().trim().min(1).max(160),
  value: z.string().trim().min(1).max(600),
  explanation: z.string().trim().max(1000).optional().default(""),
});
export type AIComplexityOrFormula = z.infer<typeof aiComplexityOrFormulaSchema>;

export const aiVisualizationSchema = z
  .object({
    type: z.enum(["mermaid"]).default("mermaid"),
    title: z.string().trim().min(1).max(200),
    code: z.string().trim().min(1).max(6000),
    caption: z.string().trim().max(500).optional().default(""),
  })
  .nullable()
  .optional();
export type AIVisualization = z.infer<typeof aiVisualizationSchema>;

export const aiLessonResponseSchema = z.object({
  topic: z.string().trim().min(1).max(240),
  simple_explanation: z.string().trim().min(1).max(4000),
  formal_definition: z.string().trim().max(2500).nullable().optional(),
  detailed_explanation: z.string().trim().max(8000).nullable().optional(),
  examples: z.array(aiLessonExampleSchema).max(6).default([]),
  key_points: z.array(z.string().trim().min(1).max(500)).max(12).default([]),
  formulas_or_technical: z.array(aiComplexityOrFormulaSchema).max(8).default([]),
  complexities: z.array(aiComplexityOrFormulaSchema).max(6).default([]),
  visualization: aiVisualizationSchema,
  source_references: z.array(aiSourceReferenceSchema).max(15).default([]),
});
export type AILessonResponse = z.infer<typeof aiLessonResponseSchema>;

export const aiAskResponseSchema = z.object({
  answer: z.string().trim().min(1).max(6000),
  source_based_information: z.array(z.string().trim().min(1).max(1000)).default([]),
  supplementary_information: z.array(z.string().trim().min(1).max(1000)).default([]),
  source_references: z.array(aiSourceReferenceSchema).max(15).default([]),
  limitations: z.array(z.string().trim().min(1).max(600)).default([]),
});
export type AIAskResponse = z.infer<typeof aiAskResponseSchema>;

export const aiFeedbackResponseSchema = z.object({
  understood_correctly: z.array(z.string().trim().min(1).max(800)).default([]),
  missing_information: z.array(z.string().trim().min(1).max(800)).default([]),
  incorrect_or_unclear: z.array(z.string().trim().min(1).max(800)).default([]),
  improvement_suggestions: z.array(z.string().trim().min(1).max(800)).default([]),
  possible_improved_explanation: z.string().trim().min(1).max(4000),
  source_references: z.array(aiSourceReferenceSchema).max(15).default([]),
});
export type AIFeedbackResponse = z.infer<typeof aiFeedbackResponseSchema>;

// ---------------------------------------------------------------------------
// API Request Schemas
// ---------------------------------------------------------------------------

export const updateTopicSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Topic title cannot be empty.")
    .max(240, "Topic title must be 240 characters or fewer."),
});
export type UpdateTopicInput = z.infer<typeof updateTopicSchema>;

export const generateLessonSchema = z.object({
  depth: lessonDepthSchema.default("STANDARD"),
});
export type GenerateLessonInput = z.infer<typeof generateLessonSchema>;

export const createNoteSchema = z.object({
  kind: z.enum(NoteKindValues).default("GENERAL"),
  content: z.string().max(20_000, "Note content is too long."),
});
export type CreateNoteInput = z.infer<typeof createNoteSchema>;

export const updateNoteSchema = z.object({
  kind: z.enum(NoteKindValues).optional(),
  content: z.string().max(20_000, "Note content is too long."),
});
export type UpdateNoteInput = z.infer<typeof updateNoteSchema>;

export const createDiagramSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Diagram title is required.")
    .max(160, "Diagram title must be 160 characters or fewer."),
  format: diagramFormatSchema.default("MERMAID"),
  sourceData: z
    .string()
    .min(1, "Diagram source cannot be empty.")
    .max(15_000, "Diagram source is too long."),
});
export type CreateDiagramInput = z.infer<typeof createDiagramSchema>;

export const updateDiagramSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    sourceData: z.string().min(1).max(15_000).optional(),
  })
  .refine((data) => data.title !== undefined || data.sourceData !== undefined, {
    message: "Provide at least one field to update.",
  });
export type UpdateDiagramInput = z.infer<typeof updateDiagramSchema>;

export const updateProgressSchema = z.object({
  status: z.enum(LearningStatusValues),
});
export type UpdateProgressInput = z.infer<typeof updateProgressSchema>;

export const aiAskSchema = z.object({
  documentId: z.string().min(1),
  topicId: z.string().min(1).optional(),
  question: z
    .string()
    .trim()
    .min(2, "Please enter a question.")
    .max(2000, "Question must be 2000 characters or fewer."),
  mode: askModeSchema.default("DOCUMENT_ONLY"),
});
export type AIAskInput = z.infer<typeof aiAskSchema>;

export const aiEvaluateSchema = z.object({
  topicId: z.string().min(1),
  kind: z.enum(["DEFINITION", "EXPLANATION", "EXAMPLE", "GENERAL"]).default("EXPLANATION"),
  userAnswer: z
    .string()
    .trim()
    .min(5, "Write at least a short explanation before requesting feedback.")
    .max(10_000, "Submission is too long."),
});
export type AIEvaluateInput = z.infer<typeof aiEvaluateSchema>;

// ---------------------------------------------------------------------------
// Response DTOs
// ---------------------------------------------------------------------------

export interface TopicContentDTO {
  id: string;
  topicId: string;
  version: number;
  isCurrent: boolean;
  status: "GENERATING" | "READY" | "FAILED";
  simpleExplanation: string | null;
  formalDefinition: string | null;
  detailedContent: string | null;
  examples: AILessonExample[];
  keyPoints: string[];
  formulasOrTechnical: AIComplexityOrFormula[];
  complexities: AIComplexityOrFormula[];
  visualization: AIVisualization | null;
  sourceReferences: AISourceReference[];
  model: string | null;
  promptVersion: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NoteDTO {
  id: string;
  topicId: string;
  documentId: string;
  kind: NoteKind;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface DiagramDTO {
  id: string;
  topicId: string;
  title: string;
  format: DiagramFormat;
  authorType: "USER" | "AI";
  sourceData: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TopicProgressDTO {
  topicId: string;
  status: LearningStatus;
  lastStudiedAt: string | null;
  completedAt: string | null;
}

export interface TopicNavItemDTO {
  id: string;
  title: string;
  orderIndex: number;
  sourcePages: number[];
  status: LearningStatus;
}

export interface ChapterNavDTO {
  id: string;
  title: string;
  orderIndex: number;
  topicsTotal: number;
  topicsCompleted: number;
  progressPercent: number;
  topics: TopicNavItemDTO[];
}

export interface DocumentProgressDTO {
  documentId: string;
  documentTitle: string;
  outlineStatus: "DRAFT" | "APPROVED";
  lastTopicId: string | null;
  topicsTotal: number;
  topicsCompleted: number;
  topicsLearning: number;
  topicsNeedsRevision: number;
  progressPercent: number;
  chapters: ChapterNavDTO[];
}

export interface TopicWorkspaceDTO {
  topic: {
    id: string;
    title: string;
    orderIndex: number;
    sourcePages: number[];
    isUserCreated: boolean;
    chapterId: string;
    chapterTitle: string;
    documentId: string;
    documentTitle: string;
    documentPageCount: number | null;
    outlineStatus: "DRAFT" | "APPROVED";
  };
  progress: TopicProgressDTO;
  currentContent: TopicContentDTO | null;
  contentVersions: Array<{
    id: string;
    version: number;
    isCurrent: boolean;
    status: "GENERATING" | "READY" | "FAILED";
    model: string | null;
    promptVersion: string | null;
    createdAt: string;
  }>;
  notes: NoteDTO[];
  diagrams: DiagramDTO[];
  navigation: {
    prevTopic: { id: string; title: string; chapterTitle: string } | null;
    nextTopic: { id: string; title: string; chapterTitle: string } | null;
    chapters: ChapterNavDTO[];
  };
}

export interface AIAskResultDTO {
  mode: AskMode;
  question: string;
  result: AIAskResponse;
  model: string;
  promptVersion: string;
  latencyMs: number;
}

export interface AIEvaluateResultDTO {
  topicId: string;
  kind: NoteKind;
  feedback: AIFeedbackResponse;
  model: string;
  promptVersion: string;
  latencyMs: number;
}

export interface LibrarySessionItemDTO {
  topicId: string;
  topicTitle: string;
  chapterId: string;
  chapterTitle: string;
  documentId: string;
  documentTitle: string;
  status: LearningStatus;
  lastStudiedAt: string;
}

export interface LibraryNoteItemDTO {
  id: string;
  kind: NoteKind;
  content: string;
  topicId: string;
  topicTitle: string;
  documentId: string;
  documentTitle: string;
  updatedAt: string;
}

export interface LibraryCompletedTopicDTO {
  topicId: string;
  topicTitle: string;
  chapterTitle: string;
  documentId: string;
  documentTitle: string;
  completedAt: string | null;
  lastStudiedAt: string | null;
}

export interface LibraryRevisionItemDTO {
  id: string;
  documentId: string;
  documentTitle: string;
  scope: "DOCUMENT" | "CHAPTER" | "TOPIC";
  mode: "QUICK" | "DETAILED";
  version: number;
  title: string;
  status: "GENERATING" | "READY" | "FAILED";
  hasExportPdf: boolean;
  createdAt: string;
}

export interface LibraryOverviewDTO {
  sessions: LibrarySessionItemDTO[];
  notes: LibraryNoteItemDTO[];
  completedTopics: LibraryCompletedTopicDTO[];
  revisions: LibraryRevisionItemDTO[];
}
