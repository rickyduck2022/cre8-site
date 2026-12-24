import { createContext, useContext, useEffect, useId, useLayoutEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AudioLines, Check, ChevronRight, Download, Users } from "@craft/icons";
import { Button } from "../../atoms/Button/Button";
import type { MediaKind } from "../../types/domain";
import "./ReleaseReview.css";

/** A selected file survives tab changes and moves between the page and rail. */
export function useReleaseArtwork(file?: File | null) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!file || !URL.createObjectURL) { setUrl(undefined); return; }
    const preview = URL.createObjectURL(file);
    setUrl(preview);
    return () => URL.revokeObjectURL?.(preview);
  }, [file]);
  return file ? url : undefined;
}

// Only mount points cross the dashboard boundary. The editor owns all draft data.
interface Rail {
  collection: string | null;
  setCollection: (label: string | null) => void;
  reveal: number;
  showDetails: () => void;
  kind: MediaKind | null;
  setKind: (kind: MediaKind | null) => void;
  host: HTMLDivElement | null;
  setHost: (host: HTMLDivElement | null) => void;
}
const RailContext = createContext<Rail | null>(null);
export function ReleaseRailProvider({ children }: { children: ReactNode }) {
  const [kind, setKind] = useState<MediaKind | null>(null);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [collection, setCollection] = useState<string | null>(null);
  const [reveal, setReveal] = useState(0);
  return <RailContext.Provider value={{ collection, setCollection, reveal, showDetails: () => setReveal(n => n + 1), kind, setKind, host, setHost }}>{children}</RailContext.Provider>;
}
export function useReleaseRail() { return useContext(RailContext); }

interface Page {
  header: HTMLDivElement | null;
  panel: HTMLDivElement | null;
  open: boolean;
  setOpen: (open: boolean) => void;
}
export const ReviewPageContext = createContext<Page | null>(null);

export interface ReviewItem {
  label: string;
  detail?: string;
  target?: string;
  failed?: boolean;
}
interface Props {
  kind: MediaKind;
  formId: string;
  title: string;
  format: string;
  editing?: boolean;
  checkLabel?: string;
  dirty?: boolean;
  audience: string;
  delivery?: string;
  downloads: string;
  warning?: string;
  issues: ((ReviewItem & { target: string }) | false | undefined)[];
  files: ReviewItem[];
  fileInfo?: string;
  artwork?: ReactNode;
  children: ReactNode;
  error?: string;
  busy?: boolean;
  fixedAudience?: boolean;
}

export function ReleaseReview({ kind, formId, title, format, editing, checkLabel, dirty, audience, delivery, downloads,
  warning, issues, files, fileInfo, artwork, children, error, busy, fixedAudience }: Props) {
  const page = useContext(ReviewPageContext);
  const rail = useReleaseRail();
  const register = page && rail?.setKind;
  const host = page && rail?.host;
  const id = useId();
  const required = issues.filter((item): item is ReviewItem & { target: string } => Boolean(item));
  const count = required.length;
  const setOpen = page?.setOpen;
  useLayoutEffect(() => {
    if (!register) return;
    register(kind);
    return () => register(null);
  }, [register, kind]);
  useLayoutEffect(() => {
    if (host) setOpen?.(false);
    return () => setOpen?.(false);
  }, [host, setOpen]);

  // Standalone forms and floating windows retain the inline artwork and summary.
  if (!page) return <aside className="release-sidebar">{artwork}{children}</aside>;
  const target = host || page.panel;
  if (!target) return null;

  function jump(key: string) {
    if (page?.open) setOpen?.(false);
    requestAnimationFrame(() => {
      const form = document.getElementById(formId);
      const sharing = form?.querySelector<HTMLElement>('[data-review="sharing"]');
      const anchor = key === "delivery" ? sharing?.querySelector<HTMLElement>(".private-delivery") || sharing
        : form?.querySelector<HTMLElement>(`[data-review="${key}"]`);
      if (!anchor) return;
      for (let node: HTMLElement | null = anchor; node; node = node.parentElement) {
        if (node instanceof HTMLDetailsElement) node.open = true;
      }
      const details = anchor.querySelector("details");
      if (key.startsWith("queue-") && details) details.open = true;
      const control = key === "sharing" && anchor.querySelector<HTMLElement>('select[name="distribution"]:not(:disabled)') ||
        (anchor.matches("input, select, textarea, button") ? anchor
        : anchor.querySelector<HTMLElement>("input:not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled)"));
      (control || anchor).focus({ preventScroll: true });
      anchor.scrollIntoView?.({ block: "center", inline: "nearest" });
    });
  }

  const panel = <div id={id} className={`release-review media-kind--${kind}`}>
    <div className="release-review__identity">
      <strong>{title.trim() || "Untitled"}</strong>
      <span>{format}{editing ? dirty ? " · Unsaved changes" : " · Published" : ""}</span>
    </div>
    {artwork}
    <section aria-label="Release checks">
      <h3>{checkLabel || (editing ? "Before saving" : "Before publishing")}
        <span aria-live="polite" className={count || error ? "needs-attention" : "checks-complete"}>
          {busy ? "Working…" : count ? `${count} required` : error ? "Check error" : <><Check size={15} aria-hidden="true" /> Ready</>}
        </span>
      </h3>
      {error && <p className="release-review__error">{error}</p>}
      {required.map((item) => <button type="button" className="release-review__issue" key={item.target + ":" + item.label}
        disabled={busy} onClick={() => jump(item.target)}>
        <span><strong>{item.label}</strong>{item.detail && <small>{item.detail}</small>}</span>
        <ChevronRight aria-hidden="true" size={16} />
      </button>)}
      {fixedAudience ? <div className="release-review__link"><Users size={17} aria-hidden="true" /><span>{audience}<small>{delivery}</small></span></div> :
      <button type="button" className="release-review__link" onClick={() => jump("sharing")}>
        <Users size={17} aria-hidden="true" /><span>{audience}<small>{delivery || (audience === "Worldwide" ? "All members can listen" : audience === "A-List" ? "Approved A-List members only" : "Access is restricted")}</small></span>
        <ChevronRight size={15} aria-hidden="true" />
      </button>}
      <button type="button" className="release-review__link" onClick={() => jump("downloads")}>
        <Download size={17} aria-hidden="true" /><span>{downloads}{warning && <small className="needs-attention">{warning}</small>}</span>
        <ChevronRight size={15} aria-hidden="true" />
      </button>
    </section>
    {files.length > 0 && <section>
      <h3><AudioLines size={17} aria-hidden="true" />{files.length === 1 ? "1 file" : `${files.length} files`}</h3>
      {fileInfo && <p>{fileInfo}</p>}
      {files.map((file, i) => {
        const content = <><small>{String(i + 1).padStart(2, "0")}</small><span>{file.label}
          {file.detail && <small className={file.failed ? "release-review__error" : undefined}>{file.detail}</small>}</span></>;
        return file.target ? <button type="button" key={file.target} className="release-review__link" onClick={() => jump(file.target!)}>
          {content}<ChevronRight size={15} aria-hidden="true" /></button>
          : <div className="release-review__link" key={i}>{content}</div>;
      })}
    </section>}
    <details><summary>Release summary</summary>{children}</details>
  </div>;
  return <>
    {!host && page.header && createPortal(<Button size="small" variant="secondary" type="button"
      aria-expanded={page.open} aria-controls={id} onClick={() => page.setOpen(!page.open)}>
      {page.open ? "Back" : count ? `Review · ${count}` : error ? "Review · !" : "Review"}
    </Button>, page.header)}
    {createPortal(panel, target)}
  </>;
}
