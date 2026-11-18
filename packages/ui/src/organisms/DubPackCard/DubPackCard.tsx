import { useEffect, useId, useRef, useState } from "react";
import { AudioLines, ChevronDown, Download, Folder, MessageCircle, Microphone } from "@craft/icons";
import { Badge } from "../../atoms/Badge/Badge";
import { Button } from "../../atoms/Button/Button";
import { TrackArtwork } from "../../molecules/TrackArtwork/TrackArtwork";
import { CardActions } from "../../molecules/CardActions/CardActions";
import { useAsyncSubmission } from "../../utils/useAsyncSubmission";
import { DubCard, type DubCardProps } from "../DubCard/DubCard";
import { PackPlaylist, type PackQueueControls } from "./PackPlaylist";
import { PackEditorActions } from "./PackEditorActions";
import type { Dub, DubPack } from "../../types/domain";
import "./DubPackCard.css";

export type { DubPack } from "../../types/domain";

export function packTypeLabel(kind: DubPack["kind"]) {
  return kind === "vocal" ? "Vocal Pack" : kind === "sample" ? "Sample Pack" : "Dub Pack";
}

export function packAudience(pack: Pick<DubPack, "distribution" | "aListPublic">) {
  if (pack.distribution === "alist") return pack.aListPublic ? "Public A-List" : "A-List";
  return pack.distribution === "private" ? "Private" : "Worldwide";
}

export function packFileCount(kind: DubPack["kind"], count: number) {
  const noun = kind === "vocal" ? "vocal" : kind === "sample" ? "sample" : "track";
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

export function packSize(bytes: number) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DubPackIdentity({ pack, compact = false, preview = false, onEdit }: { pack: DubPack; compact?: boolean; preview?: boolean; onEdit?: () => void }) {
  const seconds = pack.items.reduce((total, { dub }) => {
    const [minutes, seconds] = dub.duration.split(":").map(Number);
    return total + (Number.isFinite(minutes + seconds) ? minutes * 60 + seconds : 0);
  }, 0);
  const Heading = compact ? "h2" : "h1";
  return <header className={`pack-identity${compact ? " pack-identity--compact" : ""}${pack.distribution === "alist" ? " pack-identity--alist" : ""}`}>
    <div className="pack-artwork">
      {pack.artworkUrl ? <img src={pack.artworkUrl} alt="" />
        : pack.items[0] ? <TrackArtwork dub={pack.items[0].dub} large />
          : pack.kind === "vocal" ? <Microphone aria-hidden="true" /> : <AudioLines aria-hidden="true" />}
    </div>
    <div className="pack-identity__details">
      <div className="pack-badges">
        <span className="eyebrow">{packTypeLabel(pack.kind)}</span>
        <Badge variant={pack.status === "draft" ? "default" : "audio"}>{pack.status === "draft" ? "Draft" : "Published"}</Badge>
        <Badge variant={pack.distribution === "alist" ? "accent" : "default"}>{packAudience(pack)}</Badge>
      </div>
      <Heading>{pack.title}</Heading>
      <p className="pack-muted">{pack.ownerDisplayName}</p>
      <p className="pack-muted">{packFileCount(pack.kind, pack.items.length)} · {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}{preview ? " of previews" : ""} · {packSize(pack.totalBytes)}{preview ? " full download" : ""}</p>
      {!compact && pack.description && <p className="pack-description">{pack.description}</p>}
      {onEdit && <div className="pack-identity__edit"><Button size="small" variant="secondary" onClick={onEdit}>Edit pack</Button></div>}
    </div>
  </header>;
}

export interface DubPackCardProps extends PackQueueControls, Pick<DubCardProps,
  "currentTimeSeconds" | "durationSeconds" | "volume" | "playbackError" |
  "onPlay" | "onDownload" | "onSeek" | "onSeekProgress" | "onVolumeChange" | "onOpenProfile"> {
  pack: DubPack;
  nowPlayingId: string | null;
  isPlaying: boolean;
  likedDubIds: Set<string>;
  onPlayAll: (dubs: Dub[], packId?: string) => void;
  onSharePack?: (pack: DubPack) => void;
  onOpenPack: (pack: DubPack) => void;
  onEditPack?: (pack: DubPack) => void;
  onDeletePack?: (pack: DubPack) => Promise<void>;
  currentUsername?: string;
  onDownloadPack?: (pack: DubPack) => Promise<void>;
  matchingDubIds?: Set<string>;
  layout?: "list" | "grid";
}

export function DubPackCard({
  pack, nowPlayingId, isPlaying, activePackId, likedDubIds, onPlayAll, onOpenPack, onEditPack, onDeletePack, currentUsername, onDownloadPack, onSharePack, matchingDubIds, layout = "list", ...playback
}: DubPackCardProps) {
  const [expanded, setExpanded] = useState(false);
  const playlistId = useId();
  const playlist = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (expanded) playlist.current?.scrollIntoView?.({
      block: "start", inline: "nearest",
      behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }, [expanded]);
  const download = useAsyncSubmission("The pack could not be downloaded.", pack.id);
  const matches = pack.items.filter(({ dub }) => !matchingDubIds || matchingDubIds.has(dub.id));
  const tracks = pack.items.map(({ dub }) => dub);
  const current = activePackId === undefined || activePackId === pack.id ? tracks.find((dub) => dub.id === nowPlayingId) : undefined;
  const playing = Boolean(current);
  const track = current ?? tracks[0];
  const disabled = pack.status !== "published" || !tracks.length;
  function withinPack(action: () => void) {
    if (!disabled && playback.onActivateQueue?.(tracks, pack.id) !== false) action();
  }
  return <DubCard variant="collection" mediaKind={pack.kind} distribution={pack.distribution} className={`dub-pack-card${layout === "grid" ? " dub-pack-card--grid" : ""}${playing ? " dub-pack-card--current" : ""}`}
    label={`${packTypeLabel(pack.kind)}: ${pack.title}`} isCurrentTrack={playing}
    header={<DubPackIdentity pack={pack} compact />}
    playbackLabel={`${pack.title} playback controls`} playbackDisabled={disabled}
    player={track ? {
      track: {
        title: track.title, artist: track.artist, duration: track.duration,
        artistAListApproved: track.artistAListApproved,
        artworkContent: <TrackArtwork dub={track} />,
        onArtistClick: playback.onOpenProfile ? () => playback.onOpenProfile?.(track.uploader) : undefined,
      },
      distribution: pack.distribution,
      playing: playing && isPlaying,
      currentTimeSeconds: playing ? playback.currentTimeSeconds : 0,
      durationSeconds: playing ? playback.durationSeconds : undefined,
      playbackError: playing ? playback.playbackError : undefined,
      contextLabel: playing ? (isPlaying ? "Now playing" : "Paused") : undefined,
      volume: playback.volume, onVolumeChange: playback.onVolumeChange,
      shuffle: playback.shuffle, repeat: playback.repeat,
      onPlayChange: () => withinPack(() => {
        if (!playing || !isPlaying) setExpanded(true);
        if (current) playback.onPlay(current);
        else onPlayAll(tracks, pack.id);
      }),
      onPrevious: playback.onPrevious ? () => withinPack(() => playback.onPrevious?.()) : undefined,
      onNext: playback.onNext ? () => withinPack(() => playback.onNext?.()) : undefined,
      onShuffleChange: playback.onShuffleChange ? (value) => withinPack(() => playback.onShuffleChange?.(value)) : undefined,
      onRepeatChange: playback.onRepeatChange ? (value) => withinPack(() => playback.onRepeatChange?.(value)) : undefined,
      onSeek: playback.onSeek ? (time) => withinPack(() => playback.onSeek?.(time, track)) : undefined,
      onSeekProgress: playback.onSeekProgress ? (progress) => withinPack(() => playback.onSeekProgress?.(progress, track)) : undefined,
    } : undefined}
    actions={(onDownloadPack || onSharePack || (currentUsername === pack.ownerUsername && (onEditPack || onDeletePack))) ? <div className="dub-pack-card__action-groups">
      {(onDownloadPack || onSharePack) && <CardActions title={pack.title} label="Pack actions" className="dub-pack-card__actions" layout={layout === "grid" ? "grid" : "row"}>
      {onDownloadPack && <Button size="small" variant="primary" leadingIcon={<Download aria-hidden="true" />} disabled={disabled || download.pending} loading={download.pending}
        onClick={() => void download.run(() => onDownloadPack(pack))}>Download Pack</Button>}
      {onSharePack && <Button size="small" variant="primary" disabled={disabled} leadingIcon={<MessageCircle aria-hidden="true" />}
        onClick={() => onSharePack(pack)}>Share pack</Button>}
      </CardActions>}
      {currentUsername === pack.ownerUsername && <PackEditorActions title={pack.title}
        onEdit={onEditPack ? () => onEditPack(pack) : undefined}
        onDelete={onDeletePack ? () => onDeletePack(pack) : undefined} />}
    </div> : null}>
    {download.error && <p className="dub-pack-card__error" role="alert">{download.error}</p>}
    <div className="dub-pack-card__browse">
      <div className="dub-pack-card__browse-actions" role="group" aria-label="Pack browsing">
        <Button size="small" variant={expanded ? "audio" : "secondary"} className={`dub-pack-card__toggle media-kind--${pack.kind}`}
          aria-label={expanded ? "Hide playlist" : "Show playlist"} aria-describedby={`${playlistId}-count`}
          aria-expanded={expanded} aria-controls={playlistId} onClick={() => setExpanded(!expanded)}
          leadingIcon={<ChevronDown aria-hidden="true" />}>
          <span>{expanded ? "Hide playlist" : "Show playlist"}</span>
          <span id={`${playlistId}-count`} className="dub-pack-card__count">{packFileCount(pack.kind, pack.items.length)}</span>
        </Button>
        <Button size="small" variant="primary" leadingIcon={<Folder aria-hidden="true" />} onClick={() => onOpenPack(pack)}>Open pack</Button>
      </div>
      <div ref={playlist} id={playlistId} className="dub-pack-card__playlist-panel" hidden={!expanded}>
        {expanded && matches.length !== pack.items.length && <p className="pack-muted">{packFileCount(pack.kind, matches.length)} {matches.length === 1 ? "matches" : "match"} your filters. Open the pack to see all files.</p>}
        {expanded && <PackPlaylist {...playback} activePackId={activePackId} pack={pack} nowPlayingId={nowPlayingId} isPlaying={isPlaying}
          likedDubIds={likedDubIds} onPlayAll={onPlayAll} matchingDubIds={matchingDubIds}
          showControls={false} disabled={disabled} downloadDisabled={disabled} />}
      </div>
    </div>
  </DubCard>;
}
