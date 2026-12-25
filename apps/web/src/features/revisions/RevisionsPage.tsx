import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, BookOpen, Download, Sparkles } from "lucide-react";
import type {
  DocumentListItemDTO,
  DocumentOutlineDTO,
  RevisionDetailDTO,
  RevisionListItemDTO,
  RevisionMode,
  RevisionScope,
} from "@axiara/shared";
import { apiFetch, ApiClientError } from "../../lib/api";

export function RevisionsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const [documentId, setDocumentId] = useState(
    searchParams.get("documentId") ?? "",
  );
  const [scope, setScope] = useState<RevisionScope>("DOCUMENT");
  const [scopeId, setScopeId] = useState("");
  const [mode, setMode] = useState<RevisionMode>("QUICK");
  const [error, setError] = useState<string | null>(null);

  const docsQuery = useQuery<{ documents: DocumentListItemDTO[] }>({
    queryKey: ["documents", "revisions-picker"],
    queryFn: () => apiFetch("/documents?page=1&pageSize=100"),
  });

  const outlineQuery = useQuery<DocumentOutlineDTO>({
    queryKey: ["outline", documentId],
    queryFn: () => apiFetch(`/documents/${documentId}/outline`),
    enabled: Boolean(documentId && scope !== "DOCUMENT"),
  });

  const revisionsQuery = useQuery<{ revisions: RevisionListItemDTO[] }>({
    queryKey: ["revisions"],
    queryFn: () => apiFetch("/revisions"),
    refetchInterval: (query) =>
      query.state.data?.revisions.some((r) => r.status === "GENERATING")
        ? 3000
        : false,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ revision: RevisionDetailDTO }>("/revisions", {
        method: "POST",
        body: JSON.stringify({
          documentId,
          scope,
          ...(scope !== "DOCUMENT" ? { scopeId } : {}),
          mode,
          async: true,
        }),
      }),
    onSuccess: async (data) => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ["revisions"] });
      await queryClient.invalidateQueries({ queryKey: ["library"] });
      navigate(`/revisions/${data.revision.id}`);
    },
    onError: (err) => {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to start revision generation.",
      );
    },
  });

  const docs = docsQuery.data?.documents ?? [];
  const chapters = outlineQuery.data?.chapters ?? [];
  const topics = chapters.flatMap((c) =>
    c.topics.map((t) => ({ ...t, chapterTitle: c.title })),
  );
  const revisions = revisionsQuery.data?.revisions ?? [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!documentId) {
      setError("Select a document first.");
      return;
    }
    if (scope !== "DOCUMENT" && !scopeId) {
      setError(`Select a ${scope.toLowerCase()} for this revision.`);
      return;
    }
    createMutation.mutate();
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Revision Center
        </h1>
        <p
          className="mt-1 text-[14px]"
          style={{ color: "var(--text-secondary)" }}
        >
          Combine your uploaded documents and personal notes into versioned
          Quick and Detailed revision packets with study-ready PDF exports.
        </p>
      </div>

      {/* Generator Form */}
      <form
        onSubmit={handleSubmit}
        className="surface-card rounded-xl p-6 space-y-5"
      >
        <div className="flex items-center gap-2">
          <Sparkles
            className="w-4 h-4"
            style={{ color: "var(--text-muted)" }}
          />
          <h2 className="text-[15px] font-semibold tracking-tight">
            Generate New Revision Packet
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label
              htmlFor="rev-doc"
              className="block text-[12.5px] font-medium mb-1.5"
            >
              Document
            </label>
            <select
              id="rev-doc"
              value={documentId}
              onChange={(e) => {
                setDocumentId(e.target.value);
                setScopeId("");
              }}
              className="w-full rounded-md border px-3 py-2 text-[13.5px]"
              style={{
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-primary)",
              }}
            >
              <option value="">Choose a document…</option>
              {docs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} ({d.topicsCount} topics)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="rev-scope"
              className="block text-[12.5px] font-medium mb-1.5"
            >
              Scope
            </label>
            <select
              id="rev-scope"
              value={scope}
              onChange={(e) => {
                setScope(e.target.value as RevisionScope);
                setScopeId("");
              }}
              className="w-full rounded-md border px-3 py-2 text-[13.5px]"
              style={{
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-primary)",
              }}
            >
              <option value="DOCUMENT">Complete Document</option>
              <option value="CHAPTER">Single Chapter</option>
              <option value="TOPIC">Single Topic</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="rev-mode"
              className="block text-[12.5px] font-medium mb-1.5"
            >
              Revision Mode
            </label>
            <select
              id="rev-mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as RevisionMode)}
              className="w-full rounded-md border px-3 py-2 text-[13.5px]"
              style={{
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-primary)",
              }}
            >
              <option value="QUICK">Quick Revision (Scannable)</option>
              <option value="DETAILED">Detailed Revision (Comprehensive)</option>
            </select>
          </div>

          {scope !== "DOCUMENT" && (
            <div>
              <label
                htmlFor="rev-target"
                className="block text-[12.5px] font-medium mb-1.5"
              >
                {scope === "CHAPTER" ? "Chapter" : "Topic"}
              </label>
              <select
                id="rev-target"
                value={scopeId}
                onChange={(e) => setScopeId(e.target.value)}
                className="w-full rounded-md border px-3 py-2 text-[13.5px]"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="">
                  Choose {scope === "CHAPTER" ? "chapter" : "topic"}…
                </option>
                {scope === "CHAPTER"
                  ? chapters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))
                  : topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.chapterTitle}: {t.title}
                      </option>
                    ))}
              </select>
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-md border px-3.5 py-2.5 text-[13px]"
            style={{
              backgroundColor: "var(--danger-bg)",
              borderColor: "var(--danger-border)",
              color: "var(--danger-text)",
            }}
          >
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t">
          <p className="text-[12.5px]" style={{ color: "var(--text-muted)" }}>
            Always saves as a new version (<code>v1</code>, <code>v2</code>, …)
            — never overwrites earlier revision history.
          </p>
          <button
            type="submit"
            disabled={createMutation.isPending || !documentId}
            className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-[13.5px] font-medium disabled:opacity-60"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {createMutation.isPending
                ? "Queuing…"
                : "Generate Revision"}
            </span>
          </button>
        </div>
      </form>

      {/* Saved Revisions List */}
      <section className="space-y-3">
        <h2 className="text-[15px] font-semibold tracking-tight">
          Saved Revisions &amp; History
        </h2>

        {revisionsQuery.isLoading ? (
          <p className="text-[13.5px]" style={{ color: "var(--text-muted)" }}>
            Loading revisions…
          </p>
        ) : revisions.length === 0 ? (
          <div className="surface-card rounded-xl p-8 text-center space-y-1.5">
            <BookOpen
              className="w-5 h-5 mx-auto"
              style={{ color: "var(--text-muted)" }}
            />
            <p className="text-[14px] font-medium">No revisions generated yet</p>
            <p
              className="text-[13px]"
              style={{ color: "var(--text-secondary)" }}
            >
              Generate a Quick or Detailed revision packet above to review your
              notes and export a printable PDF.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {revisions.map((rev) => (
              <article
                key={rev.id}
                className="surface-card rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/revisions/${rev.id}`}
                      className="text-[15px] font-semibold tracking-tight hover:underline underline-offset-4 truncate"
                    >
                      {rev.title}
                    </Link>
                    <span
                      className="text-[11px] font-medium px-2 py-0.5 rounded border"
                      style={{
                        backgroundColor: "var(--bg-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {rev.mode}
                    </span>
                    <span
                      className="text-[11px] font-medium px-2 py-0.5 rounded border"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {rev.status}
                    </span>
                    {rev.hasExportPdf && (
                      <span
                        className="text-[11px] inline-flex items-center gap-1 px-2 py-0.5 rounded border"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        <Download className="w-3 h-3" /> PDF
                      </span>
                    )}
                  </div>
                  <div
                    className="text-[12.5px] flex flex-wrap gap-x-4 gap-y-1"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <span>{rev.documentTitle}</span>
                    <span>Scope: {rev.scope}</span>
                    <span>{rev.topicsCount} topics</span>
                    <span>{rev.includedNotesCount} with personal notes</span>
                    <span>
                      {new Date(rev.createdAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </span>
                  </div>
                </div>

                <Link
                  to={`/revisions/${rev.id}`}
                  className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium shrink-0"
                >
                  <span>Open</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
