import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNotificationPortalTarget } from "./NotificationViewport";
import { Bell, WindowMinimize, WindowRestore, X } from "@craft/icons";
import { Button } from "../../atoms/Button/Button";
import type { NotificationMessage, UploadProgressState, UploadResult } from "../../molecules/notificationTypes";
import { UploadProgress } from "../../molecules/UploadProgress/UploadProgress";
import { NotificationToast } from "../../molecules/NotificationToast/NotificationToast";
import "../Window/Window.css";
import "./ActivityWindows.css";

function ActivityWindow({ title, children, summary, onClose, closeDisabled = false, onReturnFocus, pulse }: {
  title: string; summary?: string; children: ReactNode; onClose?: () => void; closeDisabled?: boolean; onReturnFocus?: () => void; pulse?: boolean;
}) {
  const [minimized, setMinimized] = useState(false);
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    return () => {
      if (element?.contains(document.activeElement)) queueMicrotask(() => onReturnFocus?.());
    };
  }, [onReturnFocus]);
  return <section ref={ref} role="dialog" aria-label={title} className="activity-window"
    onKeyDown={(event) => {
      if (event.key === "Escape" && onClose && !closeDisabled) { event.preventDefault(); event.stopPropagation(); onClose(); }
    }}>
    <header className="floating-window__header">
      <h2>{pulse && <span className="activity-window__pulse" aria-hidden="true" />}{title}{minimized && summary ? ` · ${summary}` : ""}</h2>
      <Button size="small" variant="tertiary" aria-label={`${minimized ? "Restore" : "Minimize"} ${title}`}
        aria-expanded={!minimized} onClick={() => setMinimized(!minimized)}
        leadingIcon={minimized ? <WindowRestore aria-hidden="true" /> : <WindowMinimize aria-hidden="true" />} />
      {onClose && <Button size="small" variant="tertiary" aria-label={`Close ${title}`} disabled={closeDisabled}
        onClick={onClose} leadingIcon={<X aria-hidden="true" />} />}
    </header>
    <div className="activity-window__content" hidden={minimized}>{children}</div>
  </section>;
}

export function ActivityWindows({ notifications, activeNotifications, unreadCount, onRead, onDismiss, onClear, onActivate,
  uploadProgress, uploadResults = [], session = false, onResume, onAdd, onDismissUpload }: {
  notifications: NotificationMessage[]; activeNotifications: NotificationMessage[]; unreadCount: number;
  onRead: () => void; onDismiss: (id: string) => void; onClear: () => void;
  onActivate?: (notification: NotificationMessage) => void;
  onResume?: () => void; session?: boolean; onAdd?: () => void;
  uploadProgress?: UploadProgressState | null; uploadResults?: UploadResult[]; onDismissUpload: (id: string) => void;
}) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [uploads, setUploads] = useState<"open" | "collapsed" | "dismissed">("open");
  const [filter, setFilter] = useState("All");
  const uploadTrigger = useRef<HTMLButtonElement>(null);
  const focusUploads = useCallback(() => uploadTrigger.current?.focus({ preventScroll: true }), []);
  const running = uploadResults.find(item => item.progress !== undefined);
  const hasProgress = Boolean(uploadProgress || running);
  const latest = uploadResults.at(-1)?.id;
  useEffect(() => {
    if (hasProgress || !latest) setFilter("All");
    if (!latest && !hasProgress) setUploads("open");
    else if (hasProgress) setUploads(current => current === "dismissed" ? "open" : current);
  }, [hasProgress, latest]);
  useEffect(() => {
    if (latest) setUploads(current => current === "dismissed" ? "open" : current);
  }, [latest]);
  const status = (item: UploadResult) => item.progress !== undefined ? "Uploading" : item.skipped ? "Skipped" : item.type === "error" ? "Failed" : "Completed";
  const count = (name: string) => uploadResults.filter(item => status(item) === name).length;
  const completedTotal = uploadResults.length + Number(Boolean(uploadProgress));
  const unresolvedCount = completedTotal - count("Completed") - count("Skipped");
  const summary = running ? running.progress + "%" : uploadProgress ? uploadProgress.phase === "publishing" ? "Publishing" : `${uploadProgress.progress}%`
    : `${count("Completed")} of ${completedTotal} completed${unresolvedCount ? ` · ${unresolvedCount} unresolved` : ""}`;
  const trigger = useRef<HTMLButtonElement>(null);
  const returnFocus = useCallback(() => trigger.current?.focus({ preventScroll: true }), []);
  const portalTarget = useNotificationPortalTarget(true);
  const overlay = portalTarget && portalTarget !== document.body;
  const content = <div className={`activity-windows${overlay ? " activity-windows--overlay" : ""}`} data-window-system data-workspace-navigator>
    {activeNotifications.map((notification) => <ActivityWindow key={notification.id} title="Notification" onClose={() => onDismiss(notification.id)} onReturnFocus={returnFocus}>
      <NotificationToast notification={notification} onDismiss={onDismiss} dismissible={false} />
    </ActivityWindow>)}
    {session && (hasProgress || uploadResults.length > 0) && uploads === "collapsed" && (
      <div className="activity-windows__collapsed">
        <Button ref={uploadTrigger} size="small" variant="secondary" aria-expanded={false} onClick={() => setUploads("open")}>
          Activity · {summary}
        </Button>
        <Button size="small" variant="secondary" aria-label="Dismiss upload activity" onClick={() => setUploads("dismissed")}
          leadingIcon={<X aria-hidden="true" />} />
      </div>
    )}
    {uploads === "open" && (uploadProgress || uploadResults.length > 0) && <ActivityWindow title="Uploads" pulse summary={summary} closeDisabled={!session && Boolean(uploadProgress)} onReturnFocus={session ? focusUploads : returnFocus}
      onClose={() => session ? setUploads("collapsed") : uploadResults.forEach((result) => onDismissUpload(result.id))}>
      {session && <div className="activity-filters" role="group" aria-label="Filter activity">
        {["All", "Completed", "Skipped", "Failed"].map(name => {
          const total = name === "All" ? uploadResults.length + Number(Boolean(uploadProgress)) : count(name);
          return <Button key={name} variant="secondary" size="small" aria-pressed={filter === name}
            onClick={() => setFilter(name)}>{name}{total ? " " + total : ""}</Button>;
        })}
      </div>}
      {filter === "All" && uploadProgress && <UploadProgress progress={uploadProgress} />}
      {filter !== "All" && !count(filter) && <p role="status">No {filter.toLowerCase()} items.</p>}
      {uploadResults.filter(result => filter === "All" || status(result) === filter).map((result) => <div key={result.id} role={result.progress !== undefined ? undefined : result.type === "error" ? "alert" : "status"} className="activity-window__result">
        <div><strong>{[result.domain, result.destination].filter(Boolean).join(" · ")}{result.domain || result.destination ? " · " : ""}<span className={`activity-window__status activity-window__status--${status(result).toLowerCase()}`}>{result.type === "error" && result.saved ? "Saved privately · Delivery failed" : status(result)}</span></strong><p>{result.message}</p>{result.progress !== undefined && <progress aria-label={result.message} value={result.progress} max={100} />}</div>
        <Button disabled={result.progress !== undefined} size="small" variant="tertiary" aria-label={`Close upload result: ${result.message}`} onClick={() => onDismissUpload(result.id)}
          leadingIcon={<X aria-hidden="true" />} />
      </div>)}
      {session && <footer><span role={hasProgress ? undefined : "status"}>{summary}</span>
        {onResume && <Button variant="secondary" size="small" onClick={onResume}>Resume editor</Button>}
        {onAdd && <Button variant="secondary" size="small" onClick={onAdd}>Add</Button>}
        {uploadResults.some(item => item.progress === undefined) && <Button variant="tertiary" size="small" onClick={() => uploadResults.filter(item => item.progress === undefined).forEach(item => onDismissUpload(item.id))}>Clear results</Button>}
      </footer>}
    </ActivityWindow>}
    {notifications.length > 0 && <Button ref={trigger} size="small" variant="secondary" className="activity-windows__trigger"
      aria-label={`Notifications, ${unreadCount} unread`} aria-expanded={historyOpen}
      leadingIcon={<Bell aria-hidden="true" />} onClick={() => { setHistoryOpen(!historyOpen); onRead(); }}>
      [{unreadCount}] notifications
    </Button>}
    {historyOpen && <ActivityWindow title="Notification history" onClose={() => setHistoryOpen(false)} onReturnFocus={returnFocus}>
      {notifications.length > 0 ? <>
        <Button size="small" variant="tertiary" onClick={onClear}>Clear all notifications</Button>
        {notifications.map((notification) => <div key={notification.id}>
          <NotificationToast notification={notification} onDismiss={onDismiss} announce={false} />
          {notification.conversationId && onActivate && <Button size="small" variant="secondary"
            onClick={() => { onActivate(notification); setHistoryOpen(false); }}>Open conversation</Button>}
        </div>)}
      </> : <p>No notifications.</p>}
    </ActivityWindow>}
  </div>;
  return overlay ? createPortal(content, portalTarget) : content;
}
