import { LikeButton } from "../../molecules/LikeButton";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AudioLines, ChevronDown, Download, Folder, MessageCircle, Microphone } from "@craft/icons";
import { Badge } from "../../atoms/Badge/Badge";
import { TrackTag } from "../../atoms/TrackTag/TrackTag";
import { NowPlaying } from "../../molecules/NowPlaying/NowPlaying";
import { Button } from "../../atoms/Button/Button";
import { TrackArtwork } from "../../molecules/TrackArtwork/TrackArtwork";
import { useAsyncSubmission } from "../../utils/useAsyncSubmission";
import { CardEngagement, DubCard, type DubCardProps } from "../DubCard/DubCard";
import { PackPlaylist, type PackQueueControls } from "./PackPlaylist";
import { PackEditorActions } from "./PackEditorActions";
import type { Dub, DubPack } from "../../types/domain";
import "./DubPackCard.css";

export type { DubPack } from "../../types/domain";

export function packTypeLabel(kind: DubPack["kind"]) {
  return kind === "vocal" ? "Vocal Pack" : kind === "stems-presets" ? "Stems/Presets Bundle" : "Dub Pack";
}

export function packAudience(pack: Pick<DubPack, "distribution" | "aListPublic">) {
  if (pack.distribution === "alist") return "A-List";
  return pack.distribution === "private" ? "Private" : "Worldwide";
}

export function packFileCount(kind: DubPack["kind"], count: number) {
  const noun = kind === "vocal" ? "vocal" : kind === "stems-presets" ? "sample" : "track";
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

export function packSize(bytes: number) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function PresetFileCard({ preset, owner, restrictedPack, distribution = "private", downloadDisabled = false }: {
  restrictedPack?: DubPack;
  preset: NonNullable<DubPack["presets"]>[number]; owner: string; distribution?: DubPack["distribution"]; downloadDisabled?: boolean;
}) {
  return <article aria-label={`Preset: ${preset.name}`}
    className={`dub-card dub-card--compact dub-card--file media-kind--stems-presets${distribution === "alist" ? " dub-card--alist" : ""}`}>
    <NowPlaying title={preset.name} artist={owner} artworkContent={<Folder aria-hidden="true" />} isPlaying={false} />
    <div className="dub-card__compact-footer">
      <TrackTag variant="audio">Preset ZIP</TrackTag>
      <span className="dub-card__compact-shared">{packSize(preset.bytes)}</span>
      {restrictedPack ? <LikeButton entry={restrictedPack} /> : downloadDisabled ? <Button actionDomain="stems-presets" disabled aria-label={`Download ${preset.name}`} size="small" leadingIcon={<Download />}>Download</Button>
        : <a data-action-domain="stems-presets" className="button button--primary button--small" href={preset.downloadUrl} download={preset.name} aria-label={`Download ${preset.name}`}>
          <span className="button__icon" aria-hidden="true"><Download /></span><span className="button__label">Download</span>
        </a>}
    </div>
  </article>;
}

export function DubPackIdentity({ pack, compact = false, preview = false, onEdit, onTitle }: { onTitle?: () => void; pack: DubPack; compact?: boolean; preview?: boolean; onEdit?: () => void }) {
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
      <Heading>{onTitle ? <button className="pack-identity__title" aria-label={`Open ${pack.kind === "stems-presets" ? "bundle" : "pack"}: ${pack.title}`} type="button" onClick={onTitle}>{pack.title}</button> : pack.title}</Heading>
      <p className="pack-muted">{pack.ownerDisplayName}</p>
      <p className="pack-muted">{pack.presets ? `${pack.items.length} audio · ${pack.presets.length} preset ZIP${pack.presets.length === 1 ? "" : "s"}` : `${packFileCount(pack.kind, pack.items.length)} · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}${preview ? " of previews" : ""}`} · {packSize(pack.totalBytes)}{preview ? " full download" : ""}</p>
      {!compact && pack.description && <p className="pack-description">{pack.description}</p>}
      {onEdit && <div className="pack-identity__edit"><Button actionDomain={pack.kind} size="small" variant="primary" onClick={onEdit}>Edit pack</Button></div>}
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
  ownerDetails?: ReactNode;
  matchingDubIds?: Set<string>;
  savedDubIds?: Set<string>;
  layout?: "list" | "grid";
  autoScrollPlaylist?: boolean;
  variant?: "default" | "message";
}

export function DubPackCard({
  pack, nowPlayingId, isPlaying, activePackId, likedDubIds, onPlayAll, onOpenPack, onEditPack, onDeletePack, currentUsername, onDownloadPack, onSharePack, matchingDubIds, savedDubIds, ownerDetails, layout = "list", autoScrollPlaylist = true, variant = "default", ...playback
}: DubPackCardProps) {
  const [expanded, setExpanded] = useState(false);
  const playlistId = useId();
  const playlist = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (expanded && autoScrollPlaylist) playlist.current?.scrollIntoView?.({
      block: "start", inline: "nearest",
      behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }, [expanded, autoScrollPlaylist]);
  const download = useAsyncSubmission("The pack could not be downloaded.", pack.id);
  const matches = pack.items.filter(({ dub }) => !matchingDubIds || matchingDubIds.has(dub.id));
  const tracks = pack.items.map(({ dub }) => dub);
  const isBundle = pack.kind === "stems-presets";
  const fileLabel = (count: number) => isBundle ? count + (count === 1 ? " File" : " Files") : packFileCount(pack.kind, count);
  const releaseNoun = isBundle ? "bundle" : "pack";
  const disclosureLabel = `${expanded ? "Hide" : "Show"} ${isBundle ? "Bundle" : "playlist"}`;
  const current = activePackId === undefined || activePackId === pack.id ? tracks.find((dub) => dub.id === nowPlayingId) : undefined;
  const playing = Boolean(current);
  const track = current ?? tracks[0];
  const isDraft = pack.status === "draft";
  const disabled = (isDraft && currentUsername !== pack.ownerUsername) || !tracks.length;
  function withinPack(action: () => void) {
    if (!disabled && playback.onActivateQueue?.(tracks, pack.id) !== false) action();
  }
  return <DubCard variant="collection" mediaKind={pack.kind} distribution={pack.distribution} className={`dub-pack-card${variant === "message" ? " dub-card--message" : ""}${layout === "grid" ? " dub-pack-card--grid" : ""}${playing ? " dub-pack-card--current" : ""}`}
    label={`${packTypeLabel(pack.kind)}: ${pack.title}`} isCurrentTrack={playing}
    header={<DubPackIdentity pack={pack} compact onTitle={!isDraft || currentUsername === pack.ownerUsername ? () => onOpenPack(pack) : undefined} />}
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
    actions={null}>
    {download.error && <p className="dub-pack-card__error" role="alert">{download.error}</p>}
    {savedDubIds && <p className="pack-muted">{pack.items.filter(({ dub }) => savedDubIds.has(dub.id)).length} of {pack.items.length} files saved in your vault. Other files are not saved automatically.</p>}
    <div className="dub-pack-card__browse">
      <Button size="small" variant={expanded ? "audio" : "secondary"} className={`dub-pack-card__toggle media-kind--${pack.kind}`}
        aria-label={disclosureLabel} aria-describedby={`${playlistId}-count`}
        aria-expanded={expanded} aria-controls={playlistId} onClick={() => setExpanded(!expanded)}
        leadingIcon={<ChevronDown aria-hidden="true" />}>
        <span>{disclosureLabel}</span>
        <span id={`${playlistId}-count`} className="dub-pack-card__count">{fileLabel(pack.items.length + (pack.presets?.length ?? 0))}</span>
      </Button>
      <div className="dub-card__footer" role="group" aria-label={isBundle ? "Bundle actions" : "Pack actions"}>
        {tracks.length > 0 && <CardEngagement items={tracks} />}
        <div className="dub-card__buttons">
          {onSharePack && <Button social hideLabelOnMobile aria-label={`Share ${releaseNoun}`} actionDomain="general" size="small" variant="primary" disabled={isDraft || (disabled && !pack.presets?.length)} leadingIcon={<MessageCircle aria-hidden="true" />}
            onClick={() => onSharePack(pack)}>Share {releaseNoun}</Button>}
          {!isDraft && (pack.canDownload === false || pack.allowDownloads === false) ? <LikeButton entry={pack} /> : onDownloadPack && <Button actionDomain={pack.kind} size="small" variant="primary" leadingIcon={<Download aria-hidden="true" />} disabled={isDraft || (disabled && !pack.presets?.length) || download.pending} loading={download.pending}
            onClick={() => void download.run(() => onDownloadPack(pack))}>Download {isBundle ? "Bundle" : "Pack"}</Button>}
          {currentUsername === pack.ownerUsername && <PackEditorActions title={pack.title} mediaKind={pack.kind}
            onEdit={onEditPack ? () => onEditPack(pack) : undefined}
            onDelete={onDeletePack ? () => onDeletePack(pack) : undefined} />}
        </div>
      </div>
      <div ref={playlist} id={playlistId} className="dub-pack-card__playlist-panel" hidden={!expanded}>
        {expanded && matches.length !== pack.items.length && <p className="pack-muted">{fileLabel(matches.length)} {matches.length === 1 ? "matches" : "match"} your filters. Open the {releaseNoun} to see all files.</p>}
        {expanded && tracks.length > 0 && <PackPlaylist {...playback} activePackId={activePackId} pack={pack} nowPlayingId={nowPlayingId} isPlaying={isPlaying}
          likedDubIds={likedDubIds} onPlayAll={onPlayAll} matchingDubIds={matchingDubIds} savedDubIds={savedDubIds}
          showControls={false} disabled={disabled} downloadDisabled={isDraft || disabled} />}
        {expanded && Boolean(pack.presets?.length) && <ul className="dub-pack-card__playlist" aria-label="Preset files">
          {pack.presets?.map((preset) => <li key={preset.id}><PresetFileCard preset={preset} owner={pack.ownerDisplayName}
            distribution={pack.distribution} restrictedPack={!isDraft && pack.allowDownloads === false ? pack : undefined} downloadDisabled={isDraft} /></li>)}
        </ul>}
      </div>
    </div>
    {currentUsername === pack.ownerUsername && ownerDetails}
  </DubCard>;
}
