import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import type { DocumentOutlineDTO } from "@axiara/shared";
import { apiFetch, ApiClientError } from "../../lib/api";

interface EditableTopic {
  localId: string;
  id?: string;
  title: string;
  sourcePages: number[];
  isUserCreated?: boolean;
}

interface EditableChapter {
  localId: string;
  id?: string;
  title: string;
  summary: string;
  sourcePageStart?: number | null;
  sourcePageEnd?: number | null;
  topics: EditableTopic[];
}

let tempCounter = 1;
const makeTempId = () => `tmp-${tempCounter++}`;

export function OutlineEditorPage() {
  const { documentId } = useParams<{ documentId: string }>();
  const queryClient = useQueryClient();

  const [chapters, setChapters] = useState<EditableChapter[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const outlineQuery = useQuery<DocumentOutlineDTO>({
    queryKey: ["outline", documentId],
    queryFn: () => apiFetch(`/documents/${documentId}/outline`),
    enabled: Boolean(documentId),
  });

  useEffect(() => {
    if (outlineQuery.data) {
      setChapters(
        outlineQuery.data.chapters.map((ch) => ({
          localId: ch.id,
          id: ch.id,
          title: ch.title,
          summary: ch.summary ?? "",
          sourcePageStart: ch.sourcePageStart,
          sourcePageEnd: ch.sourcePageEnd,
          topics: ch.topics.map((t) => ({
            localId: t.id,
            id: t.id,
            title: t.title,
            sourcePages: t.sourcePages,
            isUserCreated: t.isUserCreated,
          })),
        })),
      );
    }
  }, [outlineQuery.data]);

  const saveMutation = useMutation({
    mutationFn: (approve: boolean) =>
      apiFetch<DocumentOutlineDTO>(`/documents/${documentId}/outline`, {
        method: "PATCH",
        body: JSON.stringify({
          approve,
          chapters: chapters.map((ch, ci) => ({
            ...(ch.id ? { id: ch.id } : {}),
            title: ch.title.trim() || `Chapter ${ci + 1}`,
            summary: ch.summary.trim() || null,
            orderIndex: ci,
            sourcePageStart: ch.sourcePageStart ?? null,
            sourcePageEnd: ch.sourcePageEnd ?? null,
            topics: ch.topics.map((t, ti) => ({
              ...(t.id ? { id: t.id } : {}),
              title: t.title.trim() || `Topic ${ti + 1}`,
              orderIndex: ti,
              sourcePages: t.sourcePages,
              isUserCreated: t.isUserCreated,
            })),
          })),
        }),
      }),
    onSuccess: async (updated, approve) => {
      setError(null);
      setNotice(
        approve
          ? "Outline approved. These chapters and topics are now live on your dashboard and ready for Phase 3 learning."
          : "Outline draft saved.",
      );
      queryClient.setQueryData(["outline", documentId], updated);
      await queryClient.invalidateQueries({ queryKey: ["document", documentId] });
      await queryClient.invalidateQueries({ queryKey: ["documents"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err) => {
      setNotice(null);
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to save outline.",
      );
    },
  });

  const addChapter = () => {
    setChapters((prev) => [
      ...prev,
      {
        localId: makeTempId(),
        title: `Chapter ${prev.length + 1}`,
        summary: "",
        topics: [{ localId: makeTempId(), title: "New topic", sourcePages: [], isUserCreated: true }],
      },
    ]);
  };

  const addTopic = (chapterIdx: number) => {
    setChapters((prev) =>
      prev.map((ch, idx) =>
        idx === chapterIdx
          ? {
              ...ch,
              topics: [
                ...ch.topics,
                { localId: makeTempId(), title: "New topic", sourcePages: [], isUserCreated: true },
              ],
            }
          : ch,
      ),
    );
  };

  const moveTopic = (chapterIdx: number, topicIdx: number, delta: number) => {
    setChapters((prev) =>
      prev.map((ch, idx) => {
        if (idx !== chapterIdx) return ch;
        const target = topicIdx + delta;
        if (target < 0 || target >= ch.topics.length) return ch;
        const next = [...ch.topics];
        const [item] = next.splice(topicIdx, 1);
        next.splice(target, 0, item!);
        return { ...ch, topics: next };
      }),
    );
  };

  const moveTopicToChapter = (
    fromChapterIdx: number,
    topicIdx: number,
    toChapterIdx: number,
  ) => {
    if (fromChapterIdx === toChapterIdx) return;
    setChapters((prev) => {
      const next = prev.map((ch) => ({ ...ch, topics: [...ch.topics] }));
      const [moved] = next[fromChapterIdx]!.topics.splice(topicIdx, 1);
      if (moved) {
        next[toChapterIdx]!.topics.push(moved);
      }
      return next;
    });
  };

  if (outlineQuery.isLoading) {
    return (
      <p className="text-[14px]" style={{ color: "var(--text-muted)" }}>
        Loading outline…
      </p>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <Link
        to={`/documents/${documentId}`}
        className="inline-flex items-center gap-1.5 text-[13px]"
        style={{ color: "var(--text-secondary)" }}
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Document
      </Link>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Document Outline
          </h1>
          <p
            className="mt-1 text-[13.5px]"
            style={{ color: "var(--text-secondary)" }}
          >
            {outlineQuery.data?.documentTitle} · Status:{" "}
            <strong>{outlineQuery.data?.outlineStatus}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={chapters.length === 0 || saveMutation.isPending}
            onClick={() => saveMutation.mutate(false)}
            className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-[13px] font-medium disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Draft</span>
          </button>
          <button
            type="button"
            disabled={chapters.length === 0 || saveMutation.isPending}
            onClick={() => saveMutation.mutate(true)}
            className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-[13px] font-medium disabled:opacity-60"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Approve Outline</span>
          </button>
          {outlineQuery.data?.chapters.some((c) => c.topics.length > 0) && (
            <Link
              to={`/documents/${documentId}/learn`}
              className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-[13px] font-medium"
            >
              Open Workspace
            </Link>
          )}
        </div>
      </div>

      {notice && (
        <div role="status" className="surface-subtle rounded-md px-4 py-2.5 text-[13px]">
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-md border px-4 py-2.5 text-[13px]"
          style={{
            backgroundColor: "var(--danger-bg)",
            borderColor: "var(--danger-border)",
            color: "var(--danger-text)",
          }}
        >
          {error}
        </div>
      )}

      {chapters.length === 0 ? (
        <div className="surface-card rounded-xl p-8 text-center space-y-3">
          <p className="text-[14px] font-medium">No chapters yet</p>
          <p
            className="text-[13px] max-w-md mx-auto"
            style={{ color: "var(--text-secondary)" }}
          >
            Run AI processing to extract chapters automatically, or create your
            own chapter outline manually right now.
          </p>
          <button
            type="button"
            onClick={addChapter}
            className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-[13px] font-medium"
          >
            <Plus className="w-4 h-4" />
            Add Chapter
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {chapters.map((chapter, ci) => (
            <section
              key={chapter.localId}
              className="surface-card rounded-xl p-5 space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className="flex-1 space-y-2">
                  <input
                    type="text"
                    value={chapter.title}
                    onChange={(e) =>
                      setChapters((prev) =>
                        prev.map((c, idx) =>
                          idx === ci ? { ...c, title: e.target.value } : c,
                        ),
                      )
                    }
                    className="w-full rounded-md border px-3 py-1.5 text-[15px] font-semibold"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      color: "var(--text-primary)",
                    }}
                    aria-label={`Chapter ${ci + 1} title`}
                  />
                  <input
                    type="text"
                    value={chapter.summary}
                    placeholder="Optional short chapter summary…"
                    onChange={(e) =>
                      setChapters((prev) =>
                        prev.map((c, idx) =>
                          idx === ci ? { ...c, summary: e.target.value } : c,
                        ),
                      )
                    }
                    className="w-full rounded-md border px-3 py-1.5 text-[13px]"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      color: "var(--text-secondary)",
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setChapters((prev) => prev.filter((_, idx) => idx !== ci))
                  }
                  className="btn-secondary p-2 rounded-md shrink-0"
                  aria-label="Remove chapter"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-2 pl-2 border-l">
                {chapter.topics.map((topic, ti) => (
                  <div
                    key={topic.localId}
                    className="flex flex-col sm:flex-row sm:items-center gap-2"
                  >
                    <input
                      type="text"
                      value={topic.title}
                      onChange={(e) =>
                        setChapters((prev) =>
                          prev.map((c, idx) =>
                            idx === ci
                              ? {
                                  ...c,
                                  topics: c.topics.map((t, tIdx) =>
                                    tIdx === ti
                                      ? { ...t, title: e.target.value }
                                      : t,
                                  ),
                                }
                              : c,
                          ),
                        )
                      }
                      className="flex-1 rounded-md border px-3 py-1.5 text-[13.5px]"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        color: "var(--text-primary)",
                      }}
                    />

                    <div className="flex items-center gap-1.5 shrink-0">
                      {topic.sourcePages.length > 0 && (
                        <span
                          className="text-[11px] px-2 py-0.5 rounded border"
                          style={{ color: "var(--text-muted)" }}
                        >
                          p. {topic.sourcePages.join(", ")}
                        </span>
                      )}

                      {chapters.length > 1 && (
                        <select
                          aria-label="Move topic to chapter"
                          value={ci}
                          onChange={(e) =>
                            moveTopicToChapter(ci, ti, Number(e.target.value))
                          }
                          className="rounded-md border px-1.5 py-1 text-[11.5px]"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {chapters.map((dest, destIdx) => (
                            <option key={dest.localId} value={destIdx}>
                              Ch {destIdx + 1}
                            </option>
                          ))}
                        </select>
                      )}

                      <button
                        type="button"
                        onClick={() => moveTopic(ci, ti, -1)}
                        disabled={ti === 0}
                        className="btn-secondary p-1 rounded disabled:opacity-40"
                        aria-label="Move topic up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveTopic(ci, ti, 1)}
                        disabled={ti === chapter.topics.length - 1}
                        className="btn-secondary p-1 rounded disabled:opacity-40"
                        aria-label="Move topic down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setChapters((prev) =>
                            prev.map((c, idx) =>
                              idx === ci
                                ? {
                                    ...c,
                                    topics: c.topics.filter(
                                      (_, tIdx) => tIdx !== ti,
                                    ),
                                  }
                                : c,
                            ),
                          )
                        }
                        className="btn-secondary p-1 rounded"
                        aria-label="Remove topic"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => addTopic(ci)}
                  className="inline-flex items-center gap-1 text-[12.5px] font-medium pt-1"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add topic
                </button>
              </div>
            </section>
          ))}

          <button
            type="button"
            onClick={addChapter}
            className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-[13px] font-medium"
          >
            <Plus className="w-4 h-4" />
            Add chapter
          </button>
        </div>
      )}
    </div>
  );
}
