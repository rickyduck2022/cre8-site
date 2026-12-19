import { useEffect } from "react";
import { ProgressBar } from "../../atoms/ProgressBar/ProgressBar";
import type { UploadProgressState, UploadResult } from "../notificationTypes";
import "./NotificationToast.css";

export interface UploadToastProps {
  progress?: UploadProgressState | null;
  results?: UploadResult[];
  onDismissResult: (id: string) => void;
  /** How long a success result stays before fading. Errors never auto-dismiss. */
  autoDismissMs?: number;
}

// Upload activity on the shared toast shell, so progress stays fixed on
// screen in the notification viewport instead of scrolling away in page
// flow. While a file is in flight there is no dismiss control; the caller
// owns cancellation. Success results fade, failures wait for a click.
export function UploadToast({ progress, results = [], onDismissResult, autoDismissMs = 5000 }: UploadToastProps) {
  const result = progress ? undefined : results[0];

  useEffect(() => {
    if (!result || result.type !== "success" || autoDismissMs <= 0) return;
    const timer = setTimeout(() => onDismissResult(result.id), autoDismissMs);
    return () => clearTimeout(timer);
  }, [result, autoDismissMs, onDismissResult]);

  if (progress) {
    const publishing = progress.phase === "publishing";
    const label = publishing ? "Publishing your dub" : `Uploading ${progress.fileName}`;
    return (
      <div className="notification-toast notification-toast--progress" role="status">
        <span aria-hidden="true" className="notification-toast__marker" />
        <div className="notification-toast__content">
          <div className="notification-toast__meta">
            <p className="notification-toast__message">{label}</p>
            <span className="notification-toast__percent">{publishing ? "Almost there" : `${progress.progress}%`}</span>
          </div>
          <ProgressBar label={label} value={progress.progress} />
          <p className="notification-toast__hint">
            {publishing ? "Finishing your post and updating the Dub Vault." : "Keep this window open while your file uploads."}
          </p>
        </div>
      </div>
    );
  }

  if (!result) return null;
  return (
    <div
      className={`notification-toast notification-toast--${result.type}`}
      role={result.type === "error" ? "alert" : "status"}
    >
      <span aria-hidden="true" className="notification-toast__marker" />
      <p className="notification-toast__message">{result.message}</p>
      <button
        aria-label="Dismiss notification"
        className="notification-toast__dismiss"
        onClick={() => onDismissResult(result.id)}
        type="button"
      >
        ×
      </button>
    </div>
  );
}
