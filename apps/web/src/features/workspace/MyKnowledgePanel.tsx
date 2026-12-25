import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { MessageSquarePlus, Plus, Save, Trash2 } from "lucide-react";
import type {
  AIEvaluateResultDTO,
  DiagramDTO,
  NoteDTO,
  NoteKind,
} from "@axiara/shared";
import { apiFetch, ApiClientError } from "../../lib/api";
import { MermaidDiagram } from "./MermaidDiagram";

const NOTE_SECTIONS: Array<{
  kind: NoteKind;
  title: string;
  placeholder: string;
  canEvaluate?: boolean;
}> = [
  {
    kind: "DEFINITION",
    title: "My Definition",
    placeholder: "Write this concept's definition in your own words…",
    canEvaluate: true,
  },
  {
    kind: "EXPLANATION",
    title: "My Explanation",
    placeholder: "Explain how this concept works as if teaching a friend…",
    canEvaluate: true,
  },
  {
    kind: "EXAMPLE",
    title: "My Examples",
    placeholder: "Record examples, analogies, or edge cases you find memorable…",
  },
  {
    kind: "GENERAL",
    title: "My Notes",
    placeholder: "Additional notes, questions to revisit, or exam reminders…",
  },
];

export function MyKnowledgePanel({
  topicId,
  notes,
  diagrams,
}: {
  topicId: string;
  notes: NoteDTO[];
  diagrams: DiagramDTO[];
}) {
  const queryClient = useQueryClient();
  const [drafts, setDrafts] = useState<Record<NoteKind, string>>({
    DEFINITION: "",
    EXPLANATION: "",
    EXAMPLE: "",
    GENERAL: "",
  });
  const [noteIds, setNoteIds] = useState<Partial<Record<NoteKind, string>>>({});
  const [saveStates, setSaveStates] = useState<
    Partial<Record<NoteKind, "idle" | "saving" | "saved" | "error">>
  >({});
  const [feedbacks, setFeedbacks] = useState<
    Partial<Record<NoteKind, AIEvaluateResultDTO>>
  >({});
  const [feedbackErrors, setFeedbackErrors] = useState<
    Partial<Record<NoteKind, string>>
  >({});
  const [evaluatingKind, setEvaluatingKind] = useState<NoteKind | null>(null);

  const [newDiagramTitle, setNewDiagramTitle] = useState("");
  const [newDiagramCode, setNewDiagramCode] = useState(
    "flowchart LR\n  A[Input] --> B[Process] --> C[Output]",
  );
  const [showDiagramForm, setShowDiagramForm] = useState(false);

  const timersRef = useRef<Partial<Record<NoteKind, ReturnType<typeof setTimeout>>>>(
    {},
  );
  const initializedTopicRef = useRef<string | null>(null);

  // Hydrate drafts once per topicId (never overwrite mid-typing on refetch)
  useEffect(() => {
    if (initializedTopicRef.current === topicId) return;
    initializedTopicRef.current = topicId;

    const nextDrafts: Record<NoteKind, string> = {
      DEFINITION: "",
      EXPLANATION: "",
      EXAMPLE: "",
      GENERAL: "",
    };
    const nextIds: Partial<Record<NoteKind, string>> = {};
    for (const kind of ["DEFINITION", "EXPLANATION", "EXAMPLE", "GENERAL"] as NoteKind[]) {
      const match = notes.find((n) => n.kind === kind);
      if (match) {
        nextDrafts[kind] = match.content;
        nextIds[kind] = match.id;
      }
    }
    setDrafts(nextDrafts);
    setNoteIds(nextIds);
    setSaveStates({});
    setFeedbacks({});
    setFeedbackErrors({});
  }, [topicId, notes]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const t of Object.values(timers)) {
        if (t) clearTimeout(t);
      }
    };
  }, []);

  const persistNote = async (kind: NoteKind, content: string) => {
    setSaveStates((prev) => ({ ...prev, [kind]: "saving" }));
    try {
      const existingId = noteIds[kind];
      if (existingId) {
        await apiFetch(`/notes/${existingId}`, {
          method: "PATCH",
          body: JSON.stringify({ content }),
        });
      } else {
        if (!content.trim()) {
          setSaveStates((prev) => ({ ...prev, [kind]: "idle" }));
          return;
        }
        const res = await apiFetch<{ note: NoteDTO }>(`/topics/${topicId}/notes`, {
          method: "POST",
          body: JSON.stringify({ kind, content }),
        });
        setNoteIds((prev) => ({ ...prev, [kind]: res.note.id }));
      }
      setSaveStates((prev) => ({ ...prev, [kind]: "saved" }));
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      await queryClient.invalidateQueries({ queryKey: ["library"] });
    } catch {
      setSaveStates((prev) => ({ ...prev, [kind]: "error" }));
    }
  };

  const handleDraftChange = (kind: NoteKind, value: string) => {
    setDrafts((prev) => ({ ...prev, [kind]: value }));
    setSaveStates((prev) => ({ ...prev, [kind]: "idle" }));

    const prevTimer = timersRef.current[kind];
    if (prevTimer) clearTimeout(prevTimer);
    timersRef.current[kind] = setTimeout(() => {
      void persistNote(kind, value);
    }, 900);
  };

  const requestFeedback = async (kind: NoteKind) => {
    const answer = drafts[kind].trim();
    if (answer.length < 5) {
      setFeedbackErrors((prev) => ({
        ...prev,
        [kind]: "Write a short definition or explanation before requesting feedback.",
      }));
      return;
    }
    setEvaluatingKind(kind);
    setFeedbackErrors((prev) => ({ ...prev, [kind]: undefined }));
    try {
      const res = await apiFetch<AIEvaluateResultDTO>("/ai/evaluate", {
        method: "POST",
        body: JSON.stringify({
          topicId,
          kind,
          userAnswer: answer,
        }),
      });
      setFeedbacks((prev) => ({ ...prev, [kind]: res }));
    } catch (err) {
      setFeedbackErrors((prev) => ({
        ...prev,
        [kind]:
          err instanceof ApiClientError
            ? err.message
            : "Unable to evaluate your answer right now.",
      }));
    } finally {
      setEvaluatingKind(null);
    }
  };

  const createDiagramMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ diagram: DiagramDTO }>(`/topics/${topicId}/diagrams`, {
        method: "POST",
        body: JSON.stringify({
          title: newDiagramTitle.trim() || "My Diagram",
          format: "MERMAID",
          sourceData: newDiagramCode.trim(),
        }),
      }),
    onSuccess: async () => {
      setNewDiagramTitle("");
      setShowDiagramForm(false);
      await queryClient.invalidateQueries({ queryKey: ["topic", topicId] });
    },
  });

  const deleteDiagramMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/diagrams/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["topic", topicId] });
    },
  });

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-[16px] font-semibold tracking-tight">
          My Knowledge &amp; Notes
        </h2>
        <p className="text-[13px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
          Stored separately from AI-generated content. Regenerating lessons never
          overwrites your work.
        </p>
      </div>

      <div className="space-y-4">
        {NOTE_SECTIONS.map(({ kind, title, placeholder, canEvaluate }) => {
          const state = saveStates[kind] ?? "idle";
          const feedback = feedbacks[kind];
          const fbError = feedbackErrors[kind];

          return (
            <div key={kind} className="surface-card rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor={`note-${kind}`}
                  className="text-[14px] font-semibold tracking-tight"
                >
                  {title}
                </label>
                <div className="flex items-center gap-2">
                  <span
                    className="text-[11.5px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {state === "saving"
                      ? "Saving…"
                      : state === "saved"
                        ? "Saved"
                        : state === "error"
                          ? "Save failed"
                          : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => void persistNote(kind, drafts[kind])}
                    className="btn-secondary inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[12px] font-medium"
                  >
                    <Save className="w-3 h-3" />
                    <span>Save</span>
                  </button>
                  {canEvaluate && (
                    <button
                      type="button"
                      disabled={evaluatingKind === kind}
                      onClick={() => void requestFeedback(kind)}
                      className="btn-primary inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[12px] font-medium disabled:opacity-60"
                    >
                      <MessageSquarePlus className="w-3 h-3" />
                      <span>
                        {evaluatingKind === kind ? "Reviewing…" : "AI Feedback"}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              <textarea
                id={`note-${kind}`}
                rows={kind === "DEFINITION" ? 3 : 4}
                value={drafts[kind]}
                onChange={(e) => handleDraftChange(kind, e.target.value)}
                placeholder={placeholder}
                className="w-full rounded-md border px-3 py-2.5 text-[13.5px] leading-relaxed resize-y"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  color: "var(--text-primary)",
                }}
              />

              {fbError && (
                <div
                  role="alert"
                  className="rounded-md border px-3 py-2 text-[12.5px]"
                  style={{
                    backgroundColor: "var(--danger-bg)",
                    borderColor: "var(--danger-border)",
                    color: "var(--danger-text)",
                  }}
                >
                  {fbError}
                </div>
              )}

              {feedback && (
                <div className="surface-subtle rounded-lg p-4 space-y-3 text-[13px]">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-[13px]">
                      AI Feedback on Your {kind === "DEFINITION" ? "Definition" : "Explanation"}
                    </div>
                    <span
                      className="text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Your original answer above is untouched
                    </span>
                  </div>

                  {feedback.feedback.understood_correctly.length > 0 && (
                    <div>
                      <div
                        className="text-[11.5px] font-medium uppercase tracking-wide mb-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Understood correctly
                      </div>
                      <ul className="list-disc pl-4 space-y-1">
                        {feedback.feedback.understood_correctly.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {feedback.feedback.missing_information.length > 0 && (
                    <div>
                      <div
                        className="text-[11.5px] font-medium uppercase tracking-wide mb-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Missing information
                      </div>
                      <ul className="list-disc pl-4 space-y-1">
                        {feedback.feedback.missing_information.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {feedback.feedback.incorrect_or_unclear.length > 0 && (
                    <div>
                      <div
                        className="text-[11.5px] font-medium uppercase tracking-wide mb-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Incorrect or unclear
                      </div>
                      <ul className="list-disc pl-4 space-y-1">
                        {feedback.feedback.incorrect_or_unclear.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {feedback.feedback.improvement_suggestions.length > 0 && (
                    <div>
                      <div
                        className="text-[11.5px] font-medium uppercase tracking-wide mb-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Suggestions to improve
                      </div>
                      <ul className="list-disc pl-4 space-y-1">
                        {feedback.feedback.improvement_suggestions.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="pt-2 border-t space-y-1">
                    <div
                      className="text-[11.5px] font-medium uppercase tracking-wide"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Possible improved explanation
                    </div>
                    <p
                      className="leading-relaxed"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {feedback.feedback.possible_improved_explanation}
                    </p>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* My Diagram section */}
        <div className="surface-card rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[14px] font-semibold tracking-tight">
                My Diagram
              </h3>
              <p
                className="text-[12px]"
                style={{ color: "var(--text-muted)" }}
              >
                Create flowcharts or concept maps using Mermaid syntax.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowDiagramForm((v) => !v)}
              className="btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[12px] font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showDiagramForm ? "Cancel" : "Add Diagram"}</span>
            </button>
          </div>

          {showDiagramForm && (
            <div className="space-y-3 pt-2 border-t">
              <input
                type="text"
                value={newDiagramTitle}
                onChange={(e) => setNewDiagramTitle(e.target.value)}
                placeholder="Diagram title (e.g. Binary Search Flow)"
                className="w-full rounded-md border px-3 py-2 text-[13.5px]"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  color: "var(--text-primary)",
                }}
              />
              <textarea
                rows={4}
                value={newDiagramCode}
                onChange={(e) => setNewDiagramCode(e.target.value)}
                className="w-full rounded-md border px-3 py-2 text-[12.5px] font-mono resize-y"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  color: "var(--text-primary)",
                }}
              />
              <MermaidDiagram code={newDiagramCode} title="Live preview" />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={
                    createDiagramMutation.isPending || !newDiagramCode.trim()
                  }
                  onClick={() => createDiagramMutation.mutate()}
                  className="btn-primary px-3.5 py-1.5 rounded-md text-[12.5px] font-medium disabled:opacity-60"
                >
                  {createDiagramMutation.isPending ? "Saving…" : "Save Diagram"}
                </button>
              </div>
            </div>
          )}

          {diagrams.length > 0 && (
            <div className="space-y-3">
              {diagrams.map((diagram) => (
                <div key={diagram.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-medium">
                      {diagram.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteDiagramMutation.mutate(diagram.id)}
                      className="btn-secondary p-1 rounded"
                      aria-label={`Delete ${diagram.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {diagram.sourceData && (
                    <MermaidDiagram code={diagram.sourceData} />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
