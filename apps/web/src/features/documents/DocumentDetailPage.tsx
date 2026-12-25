import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  ExternalLink,
  ListTree,
  Play,
  RefreshCw,
} from "lucide-react";
import {
  SupportedDocLanguages,
  type DocLanguage,
  type DocumentDetailDTO,
  type ProcessingStatusDTO,
} from "@axiara/shared";
import { apiFetch, ApiClientError } from "../../lib/api";

const STAGES = [
  { key: "UPLOADED", label: "Uploaded" },
  { key: "QUEUED", label: "Queued" },
  { key: "PARSING", label: "Extracting Pages (Sarvam Doc AI)" },
  { key: "ANALYZING", label: "Organizing Outline (Sarvam 105B)" },
  { key: "READY", label: "Ready for Review" },
] as const;

function stageIndex(status: string): number {
  const idx = STAGES.findIndex((s) => s.key === status);
  return idx === -1 ? 0 : idx;
}

export function DocumentDetailPage() {
  const { documentId } = useParams<{ documentId: string }>();
  const queryClient = useQueryClient();
  const [language, setLanguage] = useState<DocLanguage>("en-IN");
  const [digitalText, setDigitalText] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);

  const docQuery = useQuery<{ document: DocumentDetailDTO }>({
    queryKey: ["document", documentId],
    queryFn: () => apiFetch(`/documents/${documentId}`),
    enabled: Boolean(documentId),
  });

  const activeProcessing =
    docQuery.data?.document.processingStatus === "QUEUED" ||
    docQuery.data?.document.processingStatus === "PARSING" ||
    docQuery.data?.document.processingStatus === "ANALYZING";

  const statusQuery = useQuery<ProcessingStatusDTO>({
    queryKey: ["document-status", documentId],
    queryFn: () => apiFetch(`/documents/${documentId}/processing-status`),
    enabled: Boolean(documentId),
    refetchInterval: activeProcessing ? 3000 : false,
  });

  const processMutation = useMutation({
    mutationFn: (force: boolean) =>
      apiFetch<ProcessingStatusDTO>(`/documents/${documentId}/process`, {
        method: "POST",
        body: JSON.stringify({ language, digitalText, force }),
      }),
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ["document", documentId] });
      await queryClient.invalidateQueries({
        queryKey: ["document-status", documentId],
      });
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to queue processing job.",
      );
    },
  });

  if (docQuery.isLoading) {
    return (
      <p className="text-[14px]" style={{ color: "var(--text-muted)" }}>
        Loading document…
      </p>
    );
  }

  if (docQuery.isError || !docQuery.data) {
    return (
      <div className="space-y-4">
        <p className="text-[14px]">Document not found or inaccessible.</p>
        <Link to="/library" className="btn-secondary inline-flex px-3 py-1.5 rounded-md text-[13px]">
          Back to Library
        </Link>
      </div>
    );
  }

  const doc = docQuery.data.document;
  const currentStatus =
    statusQuery.data?.processingStatus ?? doc.processingStatus;
  const latestJob = statusQuery.data?.latestJob ?? doc.latestJob;
  const currentStageIdx = stageIndex(currentStatus);

  return (
    <div className="space-y-6 max-w-4xl">
      <Link
        to="/library"
        className="inline-flex items-center gap-1.5 text-[13px]"
        style={{ color: "var(--text-secondary)" }}
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Library
      </Link>

      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">{doc.title}</h1>
          <div
            className="text-[13px] flex flex-wrap gap-x-3 gap-y-1"
            style={{ color: "var(--text-muted)" }}
          >
            <span>{doc.originalFilename}</span>
            <span>{doc.pageCount ? `${doc.pageCount} pages` : "Page count pending"}</span>
            <span>{doc.chaptersCount} chapters</span>
            <span>{doc.topicsCount} topics</span>
            <span>Outline: {doc.outlineStatus}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {doc.signedPdfUrl && (
            <a
              href={doc.signedPdfUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-[13px] font-medium"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>View PDF</span>
            </a>
          )}
          <Link
            to={`/documents/${doc.id}/outline`}
            className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-[13px] font-medium"
          >
            <ListTree className="w-3.5 h-3.5" />
            <span>{doc.chaptersCount > 0 ? "Edit Outline" : "Build Outline"}</span>
          </Link>
          {doc.topicsCount > 0 && (
            <>
              <Link
                to={`/revisions?documentId=${doc.id}`}
                className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-[13px] font-medium"
              >
                <span>Revise</span>
              </Link>
              <Link
                to={`/documents/${doc.id}/learn`}
                className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-[13px] font-medium"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{doc.lastTopicId ? "Continue Studying" : "Start Studying"}</span>
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Processing Pipeline Stepper */}
      <section className="surface-card rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold tracking-tight">
            Document Understanding Pipeline
          </h2>
          <span
            className="text-[11.5px] font-medium px-2 py-0.5 rounded border"
            style={{
              backgroundColor: "var(--bg-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            {currentStatus}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          {STAGES.map((stage, idx) => {
            const reached =
              currentStatus !== "FAILED" && idx <= currentStageIdx;
            return (
              <div
                key={stage.key}
                className="rounded-md border p-3 text-[12px]"
                style={{
                  backgroundColor: reached
                    ? "var(--bg-subtle)"
                    : "var(--bg-canvas)",
                  borderColor: reached
                    ? "var(--border-strong)"
                    : "var(--border-subtle)",
                  color: reached
                    ? "var(--text-primary)"
                    : "var(--text-muted)",
                }}
              >
                <div className="text-[10.5px] mb-1 tabular-nums">
                  0{idx + 1}
                </div>
                <div className="font-medium leading-snug">{stage.label}</div>
              </div>
            );
          })}
        </div>

        {currentStatus === "FAILED" && latestJob?.errorMessage && (
          <div
            role="alert"
            className="rounded-md border p-3.5 text-[13px] space-y-1"
            style={{
              backgroundColor: "var(--danger-bg)",
              borderColor: "var(--danger-border)",
              color: "var(--danger-text)",
            }}
          >
            <div className="font-medium">Processing failed</div>
            <div>{latestJob.errorMessage}</div>
          </div>
        )}

        {(doc.lowQualityPages.length > 0 ||
          (statusQuery.data?.lowQualityPages.length ?? 0) > 0) && (
          <div className="surface-subtle rounded-md p-3.5 flex items-start gap-2.5 text-[13px]">
            <AlertTriangle
              className="w-4 h-4 shrink-0 mt-0.5"
              style={{ color: "var(--text-muted)" }}
            />
            <div>
              Some pages had lower OCR extraction confidence:{" "}
              <strong>
                {(
                  statusQuery.data?.lowQualityPages ?? doc.lowQualityPages
                ).join(", ")}
              </strong>
              . Review the extracted outline carefully and edit any missing
              topics.
            </div>
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="rounded-md border p-3 text-[13px]"
            style={{
              backgroundColor: "var(--danger-bg)",
              borderColor: "var(--danger-border)",
              color: "var(--danger-text)",
            }}
          >
            {actionError}
          </div>
        )}

        {/* Controls */}
        <div className="pt-4 border-t flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label
                htmlFor="doc-lang"
                className="block text-[12px] font-medium mb-1"
              >
                Document language
              </label>
              <select
                id="doc-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value as DocLanguage)}
                className="rounded-md border px-2.5 py-1.5 text-[13px]"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  color: "var(--text-primary)",
                }}
              >
                {SupportedDocLanguages.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>
            <label className="inline-flex items-center gap-2 text-[13px] pb-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={digitalText}
                onChange={(e) => setDigitalText(e.target.checked)}
              />
              <span>Born-digital PDF (use embedded text layer)</span>
            </label>
          </div>

          <button
            type="button"
            disabled={processMutation.isPending}
            onClick={() => processMutation.mutate(currentStatus === "READY" || currentStatus === "FAILED")}
            className="btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md text-[13px] font-medium disabled:opacity-60"
          >
            {currentStatus === "UPLOADED" ? (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Start AI Processing</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Re-run Processing</span>
              </>
            )}
          </button>
        </div>

        <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>
          Processing runs asynchronously through BullMQ + Redis using Sarvam
          Document AI (<code>/doc-ai/v1/job/parse</code>) and Sarvam 105B (
          <code>/v2/chat/completions</code>). Ensure the worker process and{" "}
          <code>SARVAM_API_KEY</code> are configured.
        </p>
      </section>
    </div>
  );
}
