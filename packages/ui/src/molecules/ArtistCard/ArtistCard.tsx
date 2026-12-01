import type { ReactNode } from "react";
import { Avatar, type AvatarSize } from "../../atoms/Avatar/Avatar";
import { AListBadge } from "../../atoms/AListBadge/AListBadge";
import "./ArtistCard.css";

export interface ArtistCardProps {
  name: string;
  username: string;
  avatarUrl?: string;
  aListApproved?: boolean;
  detail?: ReactNode;
  action?: ReactNode;
  onOpenProfile?: (username: string) => void;
  size?: AvatarSize;
  variant?: "default" | "compact" | "card";
  className?: string;
}

export function ArtistCard({ name, username, avatarUrl, aListApproved, detail, action, onOpenProfile, size = "small", variant = "default", className }: ArtistCardProps) {
  const identity = <><strong><span className="artist-card__name" title={name}>{name}</span>{aListApproved && <AListBadge />}</strong><span title={`@${username}`}>@{username}{detail && <> · {detail}</>}</span></>;
  const avatar = <Avatar name={name} size={size} src={avatarUrl} />;
  return (
    <div className={["artist-card", variant !== "default" && "artist-card--compact", variant === "card" && "artist-card--card", className].filter(Boolean).join(" ")}>
      {onOpenProfile ? (
        <button aria-label={`View ${name}'s profile`} className="artist-card__avatar" onClick={() => onOpenProfile(username)} type="button">{avatar}</button>
      ) : avatar}
      {onOpenProfile ? (
        <button className="artist-card__identity" onClick={() => onOpenProfile(username)} type="button">{identity}</button>
      ) : <div className="artist-card__identity">{identity}</div>}
      {action && <div className="artist-card__action">{action}</div>}
    </div>
  );
}
