import { useRef, useState, type DragEvent, type ReactNode } from "react";
import { partitionDroppedFiles, type DroppedFileIssue, type DropzoneFileRules } from "./dropzoneFiles";
import "./Dropzone.css";

export type DropzoneStatus = "idle" | "uploading" | "complete";

export interface DropzoneProps extends DropzoneFileRules {
  label: string;
  hint?: string;
  disabled?: boolean;
  showError?: boolean;
  className?: string;
  /** Activity owned by the caller. Drag-over is internal and wins over this. */
  status?: DropzoneStatus;
  onFiles: (files: File[]) => void;
  onIssues?: (issues: DroppedFileIssue[]) => void;
  children: ReactNode;
}

export function Dropzone({ label, hint, disabled = false, showError = true, className, status = "idle", onFiles, onIssues, children, accept, maxFiles, maxSizeBytes, multiple }: DropzoneProps) {
  const [active, setActive] = useState(false);
  const [error, setError] = useState("");
  const depth = useRef(0);

  function hasFiles(event: DragEvent) {
    return Array.from(event.dataTransfer?.types ?? []).includes("Files");
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    depth.current = 0;
    setActive(false);
    if (disabled) return;
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (!files.length) return;
    const { accepted, issues } = partitionDroppedFiles(files, { accept, maxFiles, maxSizeBytes, multiple });
    if (issues.length) {
      const message = issues.map((issue) => issue.message).join(" ");
      setError(message);
      onIssues?.(issues);
    } else {
      setError("");
    }
    if (accepted.length) onFiles(accepted);
  }

  const visualState = active ? "drag-over" : status;
  return (
    <div
      className={`dropzone dropzone--${visualState}${active ? " dropzone--active" : ""}${className ? ` ${className}` : ""}`}
      data-dropzone-active={active || undefined}
      data-dropzone-state={visualState}
      aria-busy={visualState === "uploading" || undefined}
      aria-disabled={disabled || undefined}
      onDragEnter={(event) => {
        if (disabled || !hasFiles(event)) return;
        event.preventDefault();
        depth.current += 1;
        setActive(true);
        setError("");
      }}
      onDragOver={(event) => {
        if (disabled || !hasFiles(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
      }}
      onDragLeave={(event) => {
        if (disabled) return;
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setActive(false);
      }}
      onDrop={handleDrop}
    >
      {children}
      {hint && !active && <p className="dropzone__hint">{hint}</p>}
      {active && <span className="dropzone__overlay" role="status">{label}</span>}
      {error && showError && <p className="dropzone__error" role="alert">{error}</p>}
    </div>
  );
}
