import React from "react";

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(error: Error): void {
    // Keep console logging concise without leaking user data
    console.error("AXIARA UI error:", error.message);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div
          className="min-h-screen flex items-center justify-center p-6"
          style={{ backgroundColor: "var(--bg-canvas)", color: "var(--text-primary)" }}
        >
          <div className="surface-card rounded-xl p-8 max-w-md w-full space-y-4 text-center">
            <h1 className="text-xl font-semibold tracking-tight">
              Something went wrong
            </h1>
            <p
              className="text-[14px] leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              An unexpected display error interrupted this page. Your saved
              documents and notes are safe in your workspace.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-primary px-4 py-2 rounded-md text-[13.5px] font-medium"
            >
              Reload workspace
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
