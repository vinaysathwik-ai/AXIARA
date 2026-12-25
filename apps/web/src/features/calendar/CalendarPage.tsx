import React, { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, Check, Trash2 } from "lucide-react";
import type {
  DocumentListItemDTO,
  RevisionScheduleDTO,
} from "@axiara/shared";
import { apiFetch, ApiClientError } from "../../lib/api";
import { StudyCalendar } from "../dashboard/StudyCalendar";

export function CalendarPage() {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const [documentId, setDocumentId] = useState(
    searchParams.get("documentId") ?? "",
  );
  const [revisionId] = useState(searchParams.get("revisionId") ?? "");
  const [scheduledFor, setScheduledFor] = useState(() => {
    const tomorrow = new Date(Date.now() + 86_400_000);
    return tomorrow.toISOString().slice(0, 10);
  });
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  const docsQuery = useQuery<{ documents: DocumentListItemDTO[] }>({
    queryKey: ["documents", "calendar-picker"],
    queryFn: () => apiFetch("/documents?page=1&pageSize=100"),
  });

  const schedulesQuery = useQuery<{ schedules: RevisionScheduleDTO[] }>({
    queryKey: ["revision-schedules"],
    queryFn: () => apiFetch("/revision-schedules"),
  });

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ["revision-schedules"] });
    await queryClient.invalidateQueries({ queryKey: ["calendar"] });
    await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch("/revision-schedules", {
        method: "POST",
        body: JSON.stringify({
          documentId,
          ...(revisionId ? { revisionId } : {}),
          scheduledFor,
          notes: notes.trim() || null,
        }),
      }),
    onSuccess: async () => {
      setError(null);
      setNotes("");
      await invalidateAll();
    },
    onError: (err) => {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to schedule revision.",
      );
    },
  });

  const completeMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/revision-schedules/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "COMPLETED" }),
      }),
    onSuccess: invalidateAll,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/revision-schedules/${id}`, { method: "DELETE" }),
    onSuccess: invalidateAll,
  });

  const rescheduleMutation = useMutation({
    mutationFn: (vars: { id: string; scheduledFor: string }) =>
      apiFetch(`/revision-schedules/${vars.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          scheduledFor: vars.scheduledFor,
          status: "SCHEDULED",
        }),
      }),
    onSuccess: invalidateAll,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!documentId) {
      setError("Select a document to schedule.");
      return;
    }
    createMutation.mutate();
  };

  const docs = docsQuery.data?.documents ?? [];
  const schedules = schedulesQuery.data?.schedules ?? [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Study Calendar &amp; Revision Schedule
        </h1>
        <p
          className="mt-1 text-[14px]"
          style={{ color: "var(--text-secondary)" }}
        >
          Plan upcoming revisions and review real study activity by date.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <StudyCalendar />
        </div>

        <div className="lg:col-span-5 space-y-6">
          {/* Schedule Form */}
          <form
            onSubmit={handleSubmit}
            className="surface-card rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <CalendarPlus
                className="w-4 h-4"
                style={{ color: "var(--text-muted)" }}
              />
              <h2 className="text-[14.5px] font-semibold tracking-tight">
                Schedule a Revision
              </h2>
            </div>

            <div>
              <label
                htmlFor="sched-doc"
                className="block text-[12.5px] font-medium mb-1"
              >
                Document
              </label>
              <select
                id="sched-doc"
                value={documentId}
                onChange={(e) => setDocumentId(e.target.value)}
                className="w-full rounded-md border px-3 py-2 text-[13.5px]"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="">Select document…</option>
                {docs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="sched-date"
                className="block text-[12.5px] font-medium mb-1"
              >
                Date
              </label>
              <input
                id="sched-date"
                type="date"
                value={scheduledFor}
                onChange={(e) => setScheduledFor(e.target.value)}
                className="w-full rounded-md border px-3 py-2 text-[13.5px]"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <div>
              <label
                htmlFor="sched-notes"
                className="block text-[12.5px] font-medium mb-1"
              >
                Notes (optional)
              </label>
              <input
                id="sched-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Focus on complexity proofs"
                className="w-full rounded-md border px-3 py-2 text-[13.5px]"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-md border px-3 py-2 text-[12.5px]"
                style={{
                  backgroundColor: "var(--danger-bg)",
                  borderColor: "var(--danger-border)",
                  color: "var(--danger-text)",
                }}
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={createMutation.isPending}
              className="btn-primary w-full py-2 rounded-md text-[13.5px] font-medium disabled:opacity-60"
            >
              {createMutation.isPending ? "Scheduling…" : "Add to Calendar"}
            </button>
          </form>

          {/* Scheduled Revisions List */}
          <section className="surface-card rounded-xl p-5 space-y-3">
            <h2 className="text-[14.5px] font-semibold tracking-tight">
              Scheduled Revisions
            </h2>
            {schedulesQuery.isLoading ? (
              <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                Loading schedules…
              </p>
            ) : schedules.length === 0 ? (
              <p
                className="text-[13px]"
                style={{ color: "var(--text-secondary)" }}
              >
                No revisions scheduled yet.
              </p>
            ) : (
              <ul className="divide-y">
                {schedules.map((s) => (
                  <li key={s.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-medium truncate">
                          {s.revisionTitle ?? s.topicTitle ?? s.documentTitle}
                        </div>
                        <div
                          className="text-[12px]"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {s.status} ·{" "}
                          {new Date(s.scheduledFor).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </div>
                        {s.notes && (
                          <div
                            className="text-[12px] mt-0.5"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            {s.notes}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {s.status !== "COMPLETED" && (
                          <button
                            type="button"
                            onClick={() => completeMutation.mutate(s.id)}
                            className="btn-secondary p-1.5 rounded-md"
                            aria-label="Mark completed"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteMutation.mutate(s.id)}
                          className="btn-secondary p-1.5 rounded-md"
                          aria-label="Delete schedule"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {s.status !== "COMPLETED" && (
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor={`resched-${s.id}`}
                          className="text-[11.5px]"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Reschedule:
                        </label>
                        <input
                          id={`resched-${s.id}`}
                          type="date"
                          defaultValue={s.scheduledFor.slice(0, 10)}
                          onChange={(e) => {
                            if (e.target.value) {
                              rescheduleMutation.mutate({
                                id: s.id,
                                scheduledFor: e.target.value,
                              });
                            }
                          }}
                          className="rounded border px-2 py-0.5 text-[11.5px]"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            color: "var(--text-secondary)",
                          }}
                        />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
