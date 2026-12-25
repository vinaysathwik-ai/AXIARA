import { StudyCalendar } from "../dashboard/StudyCalendar";

export function RevisionsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Revision Center
        </h1>
        <p
          className="mt-1 text-[14px]"
          style={{ color: "var(--text-secondary)" }}
        >
          Generate versioned Quick and Detailed revisions combining your source
          documents and personal notes.
        </p>
      </div>

      <div className="surface-card rounded-xl p-8 space-y-3">
        <div
          className="text-[11.5px] font-medium uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          Phase 4 Module
        </div>
        <h2 className="text-lg font-semibold tracking-tight">
          Revision generation &amp; PDF export
        </h2>
        <p
          className="text-[14px] max-w-xl leading-relaxed"
          style={{ color: "var(--text-secondary)" }}
        >
          Once personal notes and lessons are built in Phase 3, you will be able
          to generate Quick and Detailed revision packets, inspect version
          history, and export printable study PDFs via headless Chromium.
        </p>
      </div>
    </div>
  );
}

export function CalendarPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Study Calendar
        </h1>
        <p
          className="mt-1 text-[14px]"
          style={{ color: "var(--text-secondary)" }}
        >
          Review real study sessions and scheduled revisions by date.
        </p>
      </div>

      <StudyCalendar />
    </div>
  );
}
