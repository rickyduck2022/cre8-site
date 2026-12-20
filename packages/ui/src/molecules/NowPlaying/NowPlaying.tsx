import type { ReactNode } from "react";
import { AudioLines } from "@craft/icons";
import { Badge } from "../../atoms/Badge/Badge";
import { AListBadge } from "../../atoms/AListBadge/AListBadge";
import "../Molecules.css";

export interface NowPlayingProps {
  title: string;
  artist: string;
  artistAListApproved?: boolean;
  artwork?: string;
  artworkContent?: ReactNode;
  titleAction?: { label: string; onClick: () => void };
  onArtistClick?: () => void;
  isPlaying?: boolean;
  showArtwork?: boolean;
  className?: string;
  contextLabel?: string;
}

export function NowPlaying({
  artist,
  artistAListApproved,
  artworkContent,
  artwork,
  className,
  contextLabel,
  isPlaying = true,
  titleAction,
  onArtistClick,
  showArtwork = true,
  title,
}: NowPlayingProps) {
  const artistContent = <><span className="now-playing__artist-name">{artist}</span>{artistAListApproved && <AListBadge />}</>;
  return (
    <div
      className={[
        "now-playing",
        !showArtwork && "now-playing--text-only",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {showArtwork &&
        (artworkContent ? (
          <span className="now-playing__artwork now-playing__artwork--custom">
            {artworkContent}
          </span>
        ) : artwork ? (
          <img className="now-playing__artwork" src={artwork} alt="" />
        ) : (
          <span className="now-playing__artwork now-playing__artwork--fallback">
            <AudioLines aria-hidden="true" />
          </span>
        ))}
      <span className="now-playing__copy">
        {contextLabel && <span className="now-playing__context" title={contextLabel}>{contextLabel}</span>}
        {titleAction ? <button className="now-playing__title" type="button" aria-label={titleAction.label} onClick={titleAction.onClick} title={title}>{title}</button>
          : <span className="now-playing__title" title={title}>{title}</span>}
        {onArtistClick ? (
          <button
            className="now-playing__artist now-playing__artist-button"
            onClick={onArtistClick}
            title={artist}
            type="button"
          >
            {artistContent}
          </button>
        ) : (
          <span className="now-playing__artist" title={artist}>{artistContent}</span>
        )}
      </span>
      {isPlaying && <Badge dot variant="audio" role="status" aria-label="Now playing" />}
    </div>
  );
}
