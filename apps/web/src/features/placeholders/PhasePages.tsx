import { Link } from "react-router-dom";
import { StudyCalendar } from "../dashboard/StudyCalendar";

export function LibraryPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">My Library</h1>
        <p
          className="mt-1 text-[14px]"
          style={{ color: "var(--text-secondary)" }}
        >
          Your private collection of documents, sessions, notes, completed
          topics, and revisions.
        </p>
      </div>

      <div className="surface-card rounded-xl p-8 space-y-3">
        <div
          className="text-[11.5px] font-medium uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          Phase 2 Module
        </div>
        <h2 className="text-lg font-semibold tracking-tight">
          PDF upload and document understanding arrive next
        </h2>
        <p
          className="text-[14px] max-w-xl leading-relaxed"
          style={{ color: "var(--text-secondary)" }}
        >
          Your account, database schema, and background infrastructure foundation
          are ready. Phase 2 connects S3-compatible object storage, BullMQ
          processing jobs, Sarvam Document AI extraction, and editable chapter
          outlines here.
        </p>
        <div className="pt-2">
          <Link
            to="/"
            className="btn-secondary inline-flex px-3.5 py-2 rounded-md text-[13.5px] font-medium"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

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
          Once documents and personal notes are added in Phases 2 and 3, you
          will be able to generate Quick and Detailed revision packets, inspect
          version history, and export printable study PDFs via headless
          Chromium.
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
