import { useEffect, useId, useRef, useState, type DragEvent, type ReactNode, type Ref } from "react";
import { Plus } from "@craft/icons";
import { describeFileRules, partitionDroppedFiles, type DroppedFileIssue, type DropzoneFileRules } from "./dropzoneFiles";
import "./Dropzone.css";

export type DropzoneStatus = "idle" | "uploading" | "complete";

export type DropzoneTone = "default" | "audio";

export type DropzoneAccent = "dub" | "vocal" | "stems-presets" | "general";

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
  children?: ReactNode;
  tone?: DropzoneTone;
  accent?: DropzoneAccent;
  /** Slim add-more target that keeps the same input and drop behavior. */
  compact?: boolean;
  /** Empty-panel heading; touch devices see touchHeading instead. */
  heading?: string;
  touchHeading?: string;
  browseLabel?: string;
  dropActiveLabel?: string;
  /** Accessible name for the single picker control owned by this dropzone. */
  inputLabel?: string;
  inputName?: string;
  inputRequired?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  /** Appended to the derived limits guidance (for example a bundle total). */
  totalLabel?: string;
  /** Shown while disabled so the target explains why it is unavailable. */
  disabledReason?: string;
}

function useCoarsePointer() {
  const [coarse, setCoarse] = useState(false);
  useEffect(() => {
    const matcher = typeof window === "undefined" || typeof window.matchMedia !== "function"
      ? null
      : window.matchMedia("(pointer: coarse)");
    if (!matcher) return;
    setCoarse(matcher.matches);
    const update = (event: MediaQueryListEvent) => setCoarse(event.matches);
    matcher.addEventListener("change", update);
    return () => matcher.removeEventListener("change", update);
  }, []);
  return coarse;
}

export function Dropzone({ label, hint, disabled = false, showError = true, className, status = "idle", onFiles, onIssues, children, accept, maxFiles, maxSizeBytes, multiple,
  tone = "default", accent = "general", compact = false, heading, touchHeading, browseLabel, dropActiveLabel,
  inputLabel, inputName, inputRequired, inputRef, totalLabel, disabledReason }: DropzoneProps) {
  const [active, setActive] = useState(false);
  const [error, setError] = useState("");
  const depth = useRef(0);
  const fallbackInput = useRef<HTMLInputElement>(null);
  const resolvedInputRef = (inputRef ?? fallbackInput) as React.RefObject<HTMLInputElement | null>;
  const inputId = useId();
  const hintId = useId();
  const coarse = useCoarsePointer();
  const audio = tone === "audio";

  function deliver(files: File[]) {
    if (!files.length || disabled) return;
    const { accepted, issues } = partitionDroppedFiles(files, { accept, maxFiles, maxSizeBytes, multiple });
    if (issues.length) {
      setError(issues.map((issue) => issue.message).join(" "));
      onIssues?.(issues);
    } else {
      setError("");
    }
    if (accepted.length) onFiles(accepted);
  }

  function hasFiles(event: DragEvent) {
    return Array.from(event.dataTransfer?.types ?? []).includes("Files");
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    depth.current = 0;
    setActive(false);
    if (disabled) return;
    deliver(Array.from(event.dataTransfer?.files ?? []));
  }

  function openPicker() {
    if (disabled) return;
    resolvedInputRef.current?.click();
  }

  const visualState = active ? "drag-over" : status;
  const accentClass = accent === "vocal" || accent === "stems-presets" ? ` media-kind--${accent}` : "";
  return (
    <div
      className={`dropzone dropzone--${visualState}${active ? " dropzone--active" : ""}${audio ? " dropzone--audio" : ""}${audio && compact ? " dropzone--compact" : ""}${accentClass}${className ? ` ${className}` : ""}`}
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
      {audio ? <>
        <input
          id={inputId}
          ref={resolvedInputRef}
          type="file"
          className="dropzone-audio__input"
          accept={(accept ?? []).join(",")}
          multiple={multiple}
          name={inputName}
          required={inputRequired}
          disabled={disabled}
          aria-label={inputLabel ?? heading ?? label}
          aria-describedby={hintId}
          onChange={(event) => deliver(Array.from(event.currentTarget.files ?? []))}
        />
        <div className="dropzone-audio__panel" onClick={openPicker}>
          <span className="dropzone-audio__circle" aria-hidden="true"><Plus size={compact ? 20 : 36} /></span>
          {!compact && <span className="dropzone-audio__heading">{coarse && touchHeading ? touchHeading : (heading ?? "Drop files here")}</span>}
          <span className="dropzone-audio__browse">{browseLabel ?? (compact ? "Add more files" : "Browse files")}</span>
          <span className="dropzone-audio__hint" id={hintId}>{describeFileRules({ accept, maxFiles: multiple ? maxFiles : undefined, maxSizeBytes, totalLabel })}</span>
          {disabled && disabledReason && <span className="dropzone-audio__disabled">{disabledReason}</span>}
        </div>
      </> : children}
      {hint && !audio && <p className="dropzone__hint">{hint}</p>}
      {active && <span className="dropzone__overlay" role="status">{audio ? (dropActiveLabel ?? "Release to add") : label}</span>}
      {error && showError && <p className="dropzone__error" role="alert">{error}</p>}
    </div>
  );
}
