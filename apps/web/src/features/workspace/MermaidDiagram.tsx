import { useEffect, useId, useState } from "react";
import mermaid from "mermaid";
import { useTheme } from "../../app/ThemeContext";

export function MermaidDiagram({
  code,
  title,
  caption,
}: {
  code: string;
  title?: string;
  caption?: string;
}) {
  const { resolvedTheme } = useTheme();
  const reactId = useId();
  const safeId = `axiara-mmd-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [svg, setSvg] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const trimmed = code.trim();
    if (!trimmed) {
      setSvg("");
      setError(null);
      return;
    }

    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: resolvedTheme === "dark" ? "dark" : "neutral",
      fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
    });

    const renderDiagram = async () => {
      try {
        const { svg: renderedSvg } = await mermaid.render(
          `${safeId}-${Date.now()}`,
          trimmed,
        );
        if (!cancelled) {
          setSvg(renderedSvg);
          setError(null);
        }
      } catch {
        if (!cancelled) {
          setSvg("");
          setError("Could not render diagram syntax. Check your Mermaid notation.");
        }
      }
    };

    void renderDiagram();
    return () => {
      cancelled = true;
    };
  }, [code, resolvedTheme, safeId]);

  return (
    <figure className="surface-subtle rounded-lg p-4 space-y-2.5 overflow-x-auto">
      {title && (
        <figcaption className="text-[13px] font-medium">{title}</figcaption>
      )}
      {error ? (
        <div
          className="text-[12.5px] rounded-md border px-3 py-2"
          style={{
            backgroundColor: "var(--danger-bg)",
            borderColor: "var(--danger-border)",
            color: "var(--danger-text)",
          }}
        >
          {error}
        </div>
      ) : svg ? (
        <div
          className="flex justify-center [&_svg]:max-w-full [&_svg]:h-auto"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : (
        <p className="text-[12.5px]" style={{ color: "var(--text-muted)" }}>
          Rendering diagram…
        </p>
      )}
      {caption && (
        <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>
          {caption}
        </p>
      )}
    </figure>
  );
}
