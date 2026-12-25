import React, { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { MessageSquare, Send, X } from "lucide-react";
import type { AIAskResultDTO, AskMode } from "@axiara/shared";
import { apiFetch, ApiClientError } from "../../lib/api";

const SUGGESTIONS = [
  "Explain this concept in simpler language.",
  "Give another practical example.",
  "What are the most important exam points here?",
  "Compare the key definitions covered in this topic.",
];

export function TopicTutorPanel({
  documentId,
  topicId,
  topicTitle,
  open,
  onClose,
}: {
  documentId: string;
  topicId: string;
  topicTitle: string;
  open: boolean;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<AskMode>("DOCUMENT_ONLY");
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState<AIAskResultDTO[]>([]);
  const [error, setError] = useState<string | null>(null);

  const askMutation = useMutation({
    mutationFn: (q: string) =>
      apiFetch<AIAskResultDTO>("/ai/ask", {
        method: "POST",
        body: JSON.stringify({
          documentId,
          topicId,
          question: q,
          mode,
        }),
      }),
    onSuccess: (data) => {
      setError(null);
      setQuestion("");
      setHistory((prev) => [data, ...prev]);
    },
    onError: (err) => {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to get a response right now.",
      );
    },
  });

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (trimmed.length < 2) return;
    askMutation.mutate(trimmed);
  };

  return (
    <aside
      className="surface-card rounded-xl flex flex-col max-h-[78vh] sticky top-6"
      aria-label="Contextual AI Assistant"
    >
      <div className="p-4 border-b flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2">
          <MessageSquare
            className="w-4 h-4 shrink-0"
            style={{ color: "var(--text-muted)" }}
          />
          <div className="min-w-0">
            <h2 className="text-[13.5px] font-semibold leading-tight">
              AI Learning Assistant
            </h2>
            <p
              className="text-[11.5px] truncate"
              style={{ color: "var(--text-muted)" }}
            >
              {topicTitle}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-md"
          style={{ color: "var(--text-muted)" }}
          aria-label="Close AI Assistant"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Mode toggle */}
      <div className="px-4 py-3 border-b space-y-1.5">
        <div
          className="grid grid-cols-2 rounded-md border p-0.5 text-[12px] font-medium"
          style={{ backgroundColor: "var(--bg-subtle)" }}
        >
          <button
            type="button"
            onClick={() => setMode("DOCUMENT_ONLY")}
            className="py-1.5 px-2 rounded transition-colors"
            style={{
              backgroundColor:
                mode === "DOCUMENT_ONLY" ? "var(--bg-surface)" : "transparent",
              color:
                mode === "DOCUMENT_ONLY"
                  ? "var(--text-primary)"
                  : "var(--text-muted)",
            }}
          >
            Document only
          </button>
          <button
            type="button"
            onClick={() => setMode("EXPANDED")}
            className="py-1.5 px-2 rounded transition-colors"
            style={{
              backgroundColor:
                mode === "EXPANDED" ? "var(--bg-surface)" : "transparent",
              color:
                mode === "EXPANDED"
                  ? "var(--text-primary)"
                  : "var(--text-muted)",
            }}
          >
            Expanded
          </button>
        </div>
        <p className="text-[11.5px]" style={{ color: "var(--text-muted)" }}>
          {mode === "DOCUMENT_ONLY"
            ? "Answers strictly from your uploaded PDF pages."
            : "Uses PDF first, labeling general knowledge separately."}
        </p>
      </div>

      {/* Question form */}
      <form onSubmit={handleSubmit} className="p-4 border-b space-y-2.5">
        <textarea
          rows={2}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about this topic or a page…"
          className="w-full rounded-md border px-3 py-2 text-[13px] resize-none"
          style={{
            backgroundColor: "var(--bg-canvas)",
            color: "var(--text-primary)",
          }}
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            Powered by Sarvam 105B
          </span>
          <button
            type="submit"
            disabled={askMutation.isPending || question.trim().length < 2}
            className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12.5px] font-medium disabled:opacity-60"
          >
            <Send className="w-3 h-3" />
            <span>{askMutation.isPending ? "Thinking…" : "Ask"}</span>
          </button>
        </div>
        {error && (
          <div
            role="alert"
            className="rounded-md border px-3 py-2 text-[12px]"
            style={{
              backgroundColor: "var(--danger-bg)",
              borderColor: "var(--danger-border)",
              color: "var(--danger-text)",
            }}
          >
            {error}
          </div>
        )}
      </form>

      {/* Results & quick prompts */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {history.length === 0 ? (
          <div className="space-y-2">
            <div
              className="text-[11.5px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              Suggested questions
            </div>
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setQuestion(s)}
                className="w-full text-left surface-subtle rounded-md px-3 py-2 text-[12.5px] hover:bg-[var(--bg-hover)] transition-colors"
              >
                {s}
              </button>
            ))}
          </div>
        ) : (
          history.map((item, idx) => (
            <div key={idx} className="space-y-2.5 pb-4 border-b last:border-b-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-semibold">
                  {item.question}
                </span>
                <span
                  className="text-[10.5px] px-1.5 py-0.5 rounded border shrink-0"
                  style={{ color: "var(--text-muted)" }}
                >
                  {item.mode === "DOCUMENT_ONLY" ? "Source" : "Expanded"}
                </span>
              </div>

              <p
                className="text-[13px] leading-relaxed whitespace-pre-wrap"
                style={{ color: "var(--text-secondary)" }}
              >
                {item.result.answer}
              </p>

              {item.result.source_based_information.length > 0 && (
                <div className="space-y-1">
                  <div
                    className="text-[11px] font-medium uppercase tracking-wide"
                    style={{ color: "var(--text-muted)" }}
                  >
                    From document
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-[12.5px]">
                    {item.result.source_based_information.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </div>
              )}

              {item.result.supplementary_information.length > 0 && (
                <div className="surface-subtle rounded-md p-2.5 space-y-1">
                  <div
                    className="text-[11px] font-medium uppercase tracking-wide"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Supplementary explanation
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-[12.5px]">
                    {item.result.supplementary_information.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </div>
              )}

              {item.result.limitations.length > 0 && (
                <div className="text-[12px]" style={{ color: "var(--text-muted)" }}>
                  <strong>Note:</strong> {item.result.limitations.join(" ")}
                </div>
              )}

              {item.result.source_references.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {item.result.source_references.map((ref, i) => (
                    <span
                      key={i}
                      className="text-[11px] px-2 py-0.5 rounded border"
                      style={{
                        backgroundColor: "var(--bg-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      p. {ref.page}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
