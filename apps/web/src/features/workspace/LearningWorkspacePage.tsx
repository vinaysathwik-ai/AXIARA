import { useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Volume2,
} from "lucide-react";
import type {
  DocumentProgressDTO,
  LearningStatus,
  LessonDepth,
  TTSResponseDTO,
  TopicContentDTO,
  TopicWorkspaceDTO,
} from "@axiara/shared";
import { apiFetch, ApiClientError } from "../../lib/api";
import { MermaidDiagram } from "./MermaidDiagram";
import { MyKnowledgePanel } from "./MyKnowledgePanel";
import { TopicTutorPanel } from "./TopicTutorPanel";

const STATUS_OPTIONS: Array<{ value: LearningStatus; label: string }> = [
  { value: "NOT_STARTED", label: "Not Started" },
  { value: "LEARNING", label: "Learning" },
  { value: "COMPLETED", label: "Completed" },
  { value: "NEEDS_REVISION", label: "Needs Revision" },
];

/**
 * Entry route `/documents/:documentId/learn` that resumes the learner's last
 * studied topic or opens the first topic in the document outline.
 */
export function DocumentLearnEntryPage() {
  const { documentId } = useParams<{ documentId: string }>();

  const progressQuery = useQuery<DocumentProgressDTO>({
    queryKey: ["document-progress", documentId],
    queryFn: () => apiFetch(`/documents/${documentId}/progress`),
    enabled: Boolean(documentId),
  });

  if (progressQuery.isLoading) {
    return (
      <p className="text-[14px]" style={{ color: "var(--text-muted)" }}>
        Opening learning workspace…
      </p>
    );
  }

  const prog = progressQuery.data;
  const firstTopicId = prog?.chapters.flatMap((c) => c.topics)[0]?.id;
  const targetTopicId = prog?.lastTopicId ?? firstTopicId;

  if (!targetTopicId) {
    return (
      <div className="space-y-4 max-w-xl">
        <h1 className="text-xl font-semibold tracking-tight">
          No topics ready to study yet
        </h1>
        <p className="text-[14px]" style={{ color: "var(--text-secondary)" }}>
          Process your PDF or add chapters and topics in the outline editor
          before entering the learning workspace.
        </p>
        <Link
          to={`/documents/${documentId}/outline`}
          className="btn-primary inline-flex px-4 py-2 rounded-md text-[13.5px] font-medium"
        >
          Open Outline Editor
        </Link>
      </div>
    );
  }

  return (
    <Navigate
      to={`/documents/${documentId}/learn/${targetTopicId}`}
      replace
    />
  );
}

export function LearningWorkspacePage() {
  const { documentId, topicId } = useParams<{
    documentId: string;
    topicId: string;
  }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [tutorOpen, setTutorOpen] = useState(false);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(
    null,
  );
  const [lessonError, setLessonError] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [collapsedChapters, setCollapsedChapters] = useState<
    Record<string, boolean>
  >({});

  const workspaceQuery = useQuery<TopicWorkspaceDTO>({
    queryKey: ["topic", topicId],
    queryFn: () => apiFetch(`/topics/${topicId}`),
    enabled: Boolean(topicId),
  });

  const versionsQuery = useQuery<{ versions: TopicContentDTO[] }>({
    queryKey: ["topic-versions", topicId],
    queryFn: () => apiFetch(`/topics/${topicId}/content`),
    enabled: Boolean(topicId && selectedVersionId),
  });

  const generateMutation = useMutation({
    mutationFn: (depth: LessonDepth) =>
      apiFetch<{ content: TopicContentDTO }>(
        `/topics/${topicId}/generate-lesson`,
        {
          method: "POST",
          body: JSON.stringify({ depth }),
        },
      ),
    onSuccess: async () => {
      setLessonError(null);
      setSelectedVersionId(null);
      await queryClient.invalidateQueries({ queryKey: ["topic", topicId] });
      await queryClient.invalidateQueries({
        queryKey: ["topic-versions", topicId],
      });
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err) => {
      setLessonError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to generate lesson right now.",
      );
    },
  });

  const statusMutation = useMutation({
    mutationFn: (status: LearningStatus) =>
      apiFetch(`/topics/${topicId}/progress`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["topic", topicId] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      await queryClient.invalidateQueries({ queryKey: ["documents"] });
      await queryClient.invalidateQueries({ queryKey: ["calendar"] });
      await queryClient.invalidateQueries({ queryKey: ["library"] });
    },
  });

  const ttsMutation = useMutation({
    mutationFn: (text: string) =>
      apiFetch<TTSResponseDTO>("/ai/tts", {
        method: "POST",
        body: JSON.stringify({
          text: text.slice(0, 2400),
          languageCode: "en-IN",
        }),
      }),
    onSuccess: (res) => {
      setLessonError(null);
      setAudioUrl(`data:${res.mimeType};base64,${res.audioBase64}`);
    },
    onError: (err) => {
      setLessonError(
        err instanceof ApiClientError
          ? err.message
          : "Bulbul text-to-speech is unavailable.",
      );
    },
  });

  if (workspaceQuery.isLoading) {
    return (
      <p className="text-[14px]" style={{ color: "var(--text-muted)" }}>
        Loading topic…
      </p>
    );
  }

  if (workspaceQuery.isError || !workspaceQuery.data) {
    return (
      <div className="space-y-4">
        <p className="text-[14px]">Topic not found or inaccessible.</p>
        <Link
          to="/library"
          className="btn-secondary inline-flex px-3.5 py-2 rounded-md text-[13px]"
        >
          Back to Library
        </Link>
      </div>
    );
  }

  const ws = workspaceQuery.data;
  const activeLesson =
    (selectedVersionId
      ? versionsQuery.data?.versions.find((v) => v.id === selectedVersionId)
      : null) ?? ws.currentContent;

  const docTotal = ws.navigation.chapters.reduce(
    (sum, c) => sum + c.topicsTotal,
    0,
  );
  const docDone = ws.navigation.chapters.reduce(
    (sum, c) => sum + c.topicsCompleted,
    0,
  );
  const docPct = docTotal > 0 ? Math.round((docDone / docTotal) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/documents/${ws.topic.documentId}`}
          className="inline-flex items-center gap-1.5 text-[13px]"
          style={{ color: "var(--text-secondary)" }}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {ws.topic.documentTitle}
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Topic learning status"
            value={ws.progress.status}
            disabled={statusMutation.isPending}
            onChange={(e) =>
              statusMutation.mutate(e.target.value as LearningStatus)
            }
            className="rounded-md border px-2.5 py-1.5 text-[12.5px] font-medium"
            style={{
              backgroundColor: "var(--bg-surface)",
              color: "var(--text-primary)",
            }}
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <Link
            to={`/calendar?documentId=${ws.topic.documentId}`}
            className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12.5px] font-medium"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            <span>Schedule</span>
          </Link>

          <button
            type="button"
            onClick={() => setTutorOpen((v) => !v)}
            className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12.5px] font-medium"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>{tutorOpen ? "Hide Assistant" : "Ask Assistant"}</span>
          </button>
        </div>
      </div>

      {/* Main Layout: Chapter Nav | Content | Optional Tutor Drawer */}
      <div
        className={`grid grid-cols-1 gap-6 items-start ${
          tutorOpen
            ? "xl:grid-cols-[240px_minmax(0,1fr)_320px]"
            : "lg:grid-cols-[240px_minmax(0,1fr)]"
        }`}
      >
        {/* Chapter / Topic Navigation Sidebar */}
        <nav
          aria-label="Chapters and topics"
          className="surface-card rounded-xl p-4 space-y-4 lg:sticky lg:top-6 max-h-[78vh] overflow-y-auto"
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-medium">Document Progress</span>
              <span
                className="tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                {docDone}/{docTotal} ({docPct}%)
              </span>
            </div>
            <div
              className="h-1.5 rounded-full overflow-hidden"
              style={{ backgroundColor: "var(--bg-subtle)" }}
            >
              <div
                className="h-full transition-all"
                style={{
                  width: `${docPct}%`,
                  backgroundColor: "var(--accent)",
                }}
              />
            </div>
          </div>

          <div className="space-y-3">
            {ws.navigation.chapters.map((ch) => {
              const collapsed = Boolean(collapsedChapters[ch.id]);
              return (
                <div key={ch.id} className="space-y-1">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedChapters((prev) => ({
                        ...prev,
                        [ch.id]: !prev[ch.id],
                      }))
                    }
                    className="w-full flex items-center justify-between gap-1.5 text-left text-[12.5px] font-semibold py-1"
                  >
                    <span className="flex items-center gap-1 min-w-0">
                      {collapsed ? (
                        <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">{ch.title}</span>
                    </span>
                    <span
                      className="text-[11px] font-normal shrink-0 tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {ch.topicsCompleted}/{ch.topicsTotal}
                    </span>
                  </button>

                  {!collapsed && (
                    <ul className="space-y-0.5 pl-4">
                      {ch.topics.map((t) => {
                        const active = t.id === ws.topic.id;
                        return (
                          <li key={t.id}>
                            <Link
                              to={`/documents/${ws.topic.documentId}/learn/${t.id}`}
                              onClick={() => setSelectedVersionId(null)}
                              className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-[12.5px] transition-colors"
                              style={{
                                backgroundColor: active
                                  ? "var(--bg-subtle)"
                                  : "transparent",
                                color: active
                                  ? "var(--text-primary)"
                                  : "var(--text-secondary)",
                                fontWeight: active ? 600 : 400,
                              }}
                            >
                              <span className="truncate">{t.title}</span>
                              {t.status !== "NOT_STARTED" && (
                                <span
                                  className="text-[10px] shrink-0 uppercase"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {t.status === "COMPLETED"
                                    ? "Done"
                                    : t.status === "NEEDS_REVISION"
                                      ? "Rev"
                                      : "In prog"}
                                </span>
                              )}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </nav>

        {/* Central Topic Column */}
        <div className="space-y-8 min-w-0">
          {/* Topic Header */}
          <header className="space-y-2">
            <div
              className="text-[12.5px]"
              style={{ color: "var(--text-muted)" }}
            >
              {ws.topic.chapterTitle}
              {ws.topic.sourcePages.length > 0 &&
                ` · Source pages: ${ws.topic.sourcePages.join(", ")}`}
            </div>
            <h1 className="text-2xl sm:text-[26px] font-semibold tracking-tight">
              {ws.topic.title}
            </h1>
          </header>

          {/* AI-Generated Lesson Card */}
          <section className="surface-card rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b">
              <div>
                <h2 className="text-[15px] font-semibold tracking-tight">
                  Structured Lesson
                </h2>
                <p
                  className="text-[12px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  {activeLesson
                    ? `Version ${activeLesson.version} · ${activeLesson.model ?? "sarvam-105b"} · Generated on demand`
                    : "Generated on demand via Sarvam 105B grounded in your document"}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {ws.contentVersions.length > 1 && (
                  <select
                    aria-label="Select lesson version"
                    value={selectedVersionId ?? ws.currentContent?.id ?? ""}
                    onChange={(e) => setSelectedVersionId(e.target.value)}
                    className="rounded-md border px-2 py-1 text-[12px]"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    {ws.contentVersions.map((v) => (
                      <option key={v.id} value={v.id}>
                        v{v.version}
                        {v.isCurrent ? " (current)" : ""}
                      </option>
                    ))}
                  </select>
                )}

                {activeLesson && (
                  <>
                    <button
                      type="button"
                      disabled={ttsMutation.isPending}
                      onClick={() =>
                        ttsMutation.mutate(
                          `${ws.topic.title}. ${activeLesson.simpleExplanation ?? ""} ${activeLesson.formalDefinition ?? ""}`,
                        )
                      }
                      className="btn-secondary inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[12px] font-medium disabled:opacity-60"
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>{ttsMutation.isPending ? "Audio…" : "Listen"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={generateMutation.isPending}
                      onClick={() => generateMutation.mutate("SIMPLER")}
                      className="btn-secondary px-2.5 py-1 rounded-md text-[12px] font-medium disabled:opacity-60"
                    >
                      Simpler
                    </button>
                    <button
                      type="button"
                      disabled={generateMutation.isPending}
                      onClick={() => generateMutation.mutate("DEEPER")}
                      className="btn-secondary px-2.5 py-1 rounded-md text-[12px] font-medium disabled:opacity-60"
                    >
                      Deeper
                    </button>
                    <button
                      type="button"
                      disabled={generateMutation.isPending}
                      onClick={() => generateMutation.mutate("STANDARD")}
                      className="btn-secondary inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[12px] font-medium disabled:opacity-60"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Regenerate</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {lessonError && (
              <div
                role="alert"
                className="rounded-md border px-3.5 py-2.5 text-[13px]"
                style={{
                  backgroundColor: "var(--danger-bg)",
                  borderColor: "var(--danger-border)",
                  color: "var(--danger-text)",
                }}
              >
                {lessonError}
              </div>
            )}

            {audioUrl && (
              <div className="surface-subtle rounded-lg p-3 flex items-center gap-3">
                <span className="text-[12px] font-medium" style={{ color: "var(--text-muted)" }}>
                  Bulbul Audio
                </span>
                <audio controls src={audioUrl} className="flex-1 h-8" />
              </div>
            )}

            {!activeLesson ? (
              <div className="surface-subtle rounded-lg p-6 text-center space-y-3">
                <Sparkles
                  className="w-5 h-5 mx-auto"
                  style={{ color: "var(--text-muted)" }}
                />
                <p className="text-[14px] font-medium">
                  No lesson generated for this topic yet
                </p>
                <p
                  className="text-[13px] max-w-md mx-auto"
                  style={{ color: "var(--text-secondary)" }}
                >
                  AXIARA generates lessons only when you open a topic and
                  saves them permanently so you don't waste API calls.
                </p>
                <button
                  type="button"
                  disabled={generateMutation.isPending}
                  onClick={() => generateMutation.mutate("STANDARD")}
                  className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-[13.5px] font-medium disabled:opacity-60"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {generateMutation.isPending
                      ? "Generating lesson…"
                      : "Generate Lesson"}
                  </span>
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Simple explanation */}
                {activeLesson.simpleExplanation && (
                  <div className="space-y-1.5">
                    <h3
                      className="text-[12px] font-medium uppercase tracking-wider"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Simple Explanation
                    </h3>
                    <p className="text-[14.5px] leading-relaxed whitespace-pre-wrap">
                      {activeLesson.simpleExplanation}
                    </p>
                  </div>
                )}

                {/* Formal definition */}
                {activeLesson.formalDefinition && (
                  <div className="surface-subtle rounded-lg p-4 space-y-1.5">
                    <h3
                      className="text-[12px] font-medium uppercase tracking-wider"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Formal Definition
                    </h3>
                    <p className="text-[14px] leading-relaxed whitespace-pre-wrap">
                      {activeLesson.formalDefinition}
                    </p>
                  </div>
                )}

                {/* Detailed explanation */}
                {activeLesson.detailedContent && (
                  <div className="space-y-1.5">
                    <h3
                      className="text-[12px] font-medium uppercase tracking-wider"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Detailed Explanation
                    </h3>
                    <p
                      className="text-[14px] leading-relaxed whitespace-pre-wrap"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {activeLesson.detailedContent}
                    </p>
                  </div>
                )}

                {/* Practical examples */}
                {activeLesson.examples.length > 0 && (
                  <div className="space-y-2.5">
                    <h3
                      className="text-[12px] font-medium uppercase tracking-wider"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Practical Examples
                    </h3>
                    <div className="space-y-2.5">
                      {activeLesson.examples.map((ex, i) => (
                        <div
                          key={i}
                          className="rounded-lg border p-3.5 space-y-1"
                        >
                          <div className="text-[13.5px] font-medium">
                            {ex.title}
                          </div>
                          <p
                            className="text-[13px] leading-relaxed whitespace-pre-wrap"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            {ex.explanation}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Key points */}
                {activeLesson.keyPoints.length > 0 && (
                  <div className="space-y-2">
                    <h3
                      className="text-[12px] font-medium uppercase tracking-wider"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Important Points
                    </h3>
                    <ul className="list-disc pl-5 space-y-1 text-[13.5px]">
                      {activeLesson.keyPoints.map((pt, i) => (
                        <li key={i}>{pt}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Formulas / technical details (adaptive) */}
                {activeLesson.formulasOrTechnical.length > 0 && (
                  <div className="space-y-2">
                    <h3
                      className="text-[12px] font-medium uppercase tracking-wider"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Formulas &amp; Technical Details
                    </h3>
                    <div className="space-y-2">
                      {activeLesson.formulasOrTechnical.map((item, i) => (
                        <div
                          key={i}
                          className="surface-subtle rounded-md p-3 text-[13px] space-y-1"
                        >
                          <div className="font-medium">{item.label}</div>
                          <code className="block text-[12.5px]">
                            {item.value}
                          </code>
                          {item.explanation && (
                            <p style={{ color: "var(--text-secondary)" }}>
                              {item.explanation}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Complexities (adaptive) */}
                {activeLesson.complexities.length > 0 && (
                  <div className="space-y-2">
                    <h3
                      className="text-[12px] font-medium uppercase tracking-wider"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Complexity Analysis
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {activeLesson.complexities.map((c, i) => (
                        <div
                          key={i}
                          className="surface-subtle rounded-md p-3 text-[13px]"
                        >
                          <div
                            className="text-[12px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {c.label}
                          </div>
                          <div className="font-semibold font-mono text-[13.5px] mt-0.5">
                            {c.value}
                          </div>
                          {c.explanation && (
                            <p
                              className="text-[12px] mt-1"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              {c.explanation}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Visualization (adaptive) */}
                {activeLesson.visualization?.code && (
                  <div className="space-y-2">
                    <h3
                      className="text-[12px] font-medium uppercase tracking-wider"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Visual Explanation
                    </h3>
                    <MermaidDiagram
                      code={activeLesson.visualization.code}
                      title={activeLesson.visualization.title}
                      caption={activeLesson.visualization.caption}
                    />
                  </div>
                )}

                {/* Grounded source references */}
                {activeLesson.sourceReferences.length > 0 && (
                  <div className="pt-4 border-t space-y-2">
                    <div
                      className="text-[11.5px] font-medium uppercase tracking-wider"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Source References
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {activeLesson.sourceReferences.map((ref, i) => (
                        <span
                          key={i}
                          className="text-[12px] px-2.5 py-1 rounded border"
                          style={{
                            backgroundColor: "var(--bg-subtle)",
                            color: "var(--text-secondary)",
                          }}
                          title={ref.excerpt || undefined}
                        >
                          Page {ref.page}
                          {ref.excerpt ? `: ${ref.excerpt.slice(0, 60)}` : ""}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Learner-authored Knowledge & Notes (strictly separated) */}
          <MyKnowledgePanel
            key={ws.topic.id}
            topicId={ws.topic.id}
            notes={ws.notes}
            diagrams={ws.diagrams}
          />

          {/* Prev / Next Topic Footer */}
          <footer className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t">
            {ws.navigation.prevTopic ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedVersionId(null);
                  navigate(
                    `/documents/${ws.topic.documentId}/learn/${ws.navigation.prevTopic!.id}`,
                  );
                }}
                className="btn-secondary inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-[13px] font-medium"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{ws.navigation.prevTopic.title}</span>
              </button>
            ) : (
              <span />
            )}

            {ws.navigation.nextTopic && (
              <button
                type="button"
                onClick={() => {
                  setSelectedVersionId(null);
                  navigate(
                    `/documents/${ws.topic.documentId}/learn/${ws.navigation.nextTopic!.id}`,
                  );
                }}
                className="btn-primary inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-[13px] font-medium"
              >
                <span>{ws.navigation.nextTopic.title}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </footer>
        </div>

        {/* Optional Contextual AI Tutor Panel */}
        {tutorOpen && documentId && topicId && (
          <TopicTutorPanel
            documentId={documentId}
            topicId={topicId}
            topicTitle={ws.topic.title}
            open={tutorOpen}
            onClose={() => setTutorOpen(false)}
          />
        )}
      </div>
    </div>
  );
}
