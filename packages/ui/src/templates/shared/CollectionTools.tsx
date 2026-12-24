import { useLayoutEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { formatRelativeTime } from "../../utils/formatters";
import { packTypeLabel } from "../../organisms/DubPackCard/DubPackCard";
import { AudioLines } from "@craft/icons";
import { Button } from "../../atoms/Button/Button";
import { Modal } from "../../organisms/Modal/Modal";
import { useReleaseRail } from "../../molecules/ReleaseReview/ReleaseReview";
import type { MediaCollectionEntry as Entry } from "../../utils/mediaCollection";
import "../../molecules/CollectionTools.css";

export const recordOf = (entry: Entry) => entry.type === "pack" ? entry.pack : entry.dub;
export const downloadable = (entry: Entry) => recordOf(entry).canDownload !== false && recordOf(entry).allowDownloads !== false;
export const draft = (entry: Entry) => entry.type === "pack" && entry.pack.status === "draft";
const keyOf = (entry: Entry) => entry.type + ":" + recordOf(entry).id;

export function QuickFilters({ choices, value, change }: {
  choices: [string, number][];
  value: string;
  change: (filter: string) => void;
}) {
  return <div className="collection-quick" role="group" aria-label="Quick filters">
    {choices.map(([label, count]) => <button key={label} type="button" aria-pressed={label === value}
      onClick={() => change(label)}>{label} <span>{count}</span></button>)}
  </div>;
}

export function useCollectionDetails(items: Entry[], label: string, render: (entry: Entry, close: () => void) => ReactNode) {
  const rail = useReleaseRail();
  const [key, select] = useState("");
  const [open, setOpen] = useState(false);
  const current = items.find(item => keyOf(item) === key) ?? items.find(draft) ?? items[0];
  const setCollection = rail?.setCollection;
  const tab = current ? label : "";
  useLayoutEffect(() => {
    if (!tab || !setCollection) return;
    setCollection(tab);
    return () => setCollection(null);
  }, [tab, setCollection]);
  const host = !rail?.kind && rail?.host;
  useLayoutEffect(() => { if (host || !tab) setOpen(false); }, [host, tab]);
  const close = () => setOpen(false);
  function trigger(entry: Entry, caption: string, children?: ReactNode) {
    return <button type="button" className="collection-detail-link" aria-pressed={!!host && entry === current}
      aria-label={caption + " · " + recordOf(entry).title + " details"}
      onClick={() => {
        select(keyOf(entry));
        if (host) rail?.showDetails();
        else setOpen(true);
      }}>{children ?? caption}</button>;
  }
  if (!current || !label || rail?.kind) return { trigger, panel: null };
  const media = recordOf(current);
  const artwork = media.artworkUrl || (current.type === "pack" && current.pack.items[0]?.dub.artworkUrl);
  const content = <div className="collection-detail" key={keyOf(current)}>
    <div className="collection-cover">{artwork ? <img src={artwork} alt="" /> : <AudioLines aria-hidden="true" />}</div>
    <div>{host && <small>{draft(current) ? "Continue draft" : label + " details"}</small>}<h3>{media.title || "Untitled pack"}</h3>
      {current.type === "pack" ? <span>{current.pack.items.length + (current.pack.presets?.length ?? 0)} {current.pack.items.length + (current.pack.presets?.length ?? 0) === 1 ? "file" : "files"} · {current.pack.ownerDisplayName}</span>
        : <span>{current.dub.artist} · {current.dub.genre}{current.dub.bpm > 0 && " · " + current.dub.bpm + " BPM"}</span>}</div>
    {render(current, close)}
  </div>;
  return { trigger, panel: host ? createPortal(content, host) : open &&
    <Modal isOpen title={label + " details"} onClose={close}>{content}</Modal> };
}

export function CollectionRow({ entry, details, sender, sharedAt, shared, action, children }: {
  entry: Entry;
  details: ReturnType<typeof useCollectionDetails>;
  sender?: string;
  sharedAt?: string;
  shared?: boolean;
  action: ReactNode;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const item = recordOf(entry);
  const pack = entry.type === "pack" ? entry.pack : null;
  const cover = item.artworkUrl || pack?.items[0]?.dub.artworkUrl;
  const type = entry.type === "pack" ? packTypeLabel(entry.pack.kind)
    : entry.dub.mediaKind === "vocal" ? "Vocal" : entry.dub.mediaKind === "stems-presets" ? "Stems/Presets" : "Dub";
  const status = shared ? downloadable(entry) ? "Downloadable" : "Listen only" : draft(entry) ? "Draft" : item.distribution === "alist" ? "A-List" : item.distribution === "private" ? "Private" : "Worldwide";
  const date = shared ? sharedAt : entry.type === "pack" ? entry.pack.updatedAt : entry.dub.uploadedAt;
  const count = pack ? pack.items.length + (pack.presets?.length ?? 0) : 0;
  const sub = entry.type === "pack" ? count + (count === 1 ? " file" : " files")
    : [entry.dub.audioFormat, entry.dub.bpm > 0 && entry.dub.bpm + " BPM"].filter(Boolean).join(" / ");
  return <div className="collection-row">
    <article role={expanded ? "group" : undefined} aria-label={type + ": " + item.title}>
      {details.trigger(entry, status, <>
        {cover ? <img src={cover} alt="" /> : <AudioLines aria-hidden="true" />}
        <span><strong>{item.title || "Untitled pack"}</strong>
          <small>{sender ? "From " + sender : type}{sub && " / " + sub}</small></span>
        <span className="collection-status" data-downloadable={shared && downloadable(entry)} data-draft={draft(entry)}>{status}</span>
        {date && <time dateTime={date}>{formatRelativeTime(date)}</time>}
      </>)}
      {action}
      <button type="button" aria-label={"More actions for " + item.title} aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>{expanded ? "−" : "•••"}</button>
    </article>
    {expanded && children}
  </div>;
}
