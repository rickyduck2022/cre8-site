import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { Users } from "@craft/icons";
import { ScrollViewport } from "../../atoms/ScrollViewport/ScrollViewport";
import { CircleShortcut } from "../../molecules/CircleShortcut/CircleShortcut";
import type { FriendRequestProps } from "../../molecules/FriendRequest/FriendRequest";
import type { SuggestedFriendProps } from "../../molecules/SuggestedFriend/SuggestedFriend";
import { FriendDiscovery } from "../FriendDiscovery/FriendDiscovery";
import { FriendRequests } from "../FriendRequests/FriendRequests";
import { InviteCard } from "../InviteCard/InviteCard";
import {
  OnlineFriends,
  type OnlineFriendsGroup,
} from "../OnlineFriends/OnlineFriends";
import "../Organisms.css";
import "./CommunityPanel.css";

const defaultRequests: FriendRequestProps[] = [
  { name: "Serena", detail: "2 mutual friends" },
  { name: "Malaa", detail: "Friend request" },
];

const defaultSuggestions: SuggestedFriendProps[] = [
  { name: "Dickey", detail: "Shared music taste" },
  { name: "Kaskade", detail: "3 mutual friends" },
];

const defaultOnlineGroups: OnlineFriendsGroup[] = [
  {
    title: "In the studio",
    friends: [{ name: "MelaDee" }, { name: "Evan" }, { name: "Kai" }],
  },
  {
    title: "What's good",
    friends: [{ name: "Serena" }, { name: "Malaa" }],
  },
];

export interface CommunityPanelProps {
  variant?: "default" | "sidebar" | "page";
  children?: ReactNode;
  navigation?: ReactNode;
  scrollResetKey?: unknown;
  circleName?: string;
  circleDetail?: string;
  circleMembers?: string[];
  requests?: FriendRequestProps[];
  suggestions?: SuggestedFriendProps[];
  onlineGroups?: OnlineFriendsGroup[];
  className?: string;
}

export function CommunityPanel({
  children,
  navigation,
  scrollResetKey,
  circleDetail = "Your friends and their latest dubs",
  circleMembers = ["MelaDee", "Evan", "Serena"],
  circleName = "Your circle",
  className,
  variant = "default",
  onlineGroups = defaultOnlineGroups,
  requests = defaultRequests,
  suggestions = defaultSuggestions,
}: CommunityPanelProps) {
  const headingId = useId();
  const viewport = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (viewport.current) viewport.current.scrollTop = 0;
  }, [scrollResetKey, variant]);
  if (children !== undefined) {
    return <section aria-labelledby={headingId}
      className={["community-panel", "community-panel--composed", `community-panel--${variant}`,
        navigation != null && "community-panel--tabbed", className].filter(Boolean).join(" ")}>
      <header className="community-panel__header">
        <Users aria-hidden="true" />
        <div><h2 id={headingId}>{circleName}</h2><p>{circleDetail}</p></div>
      </header>
      {navigation != null && <div className="community-panel__navigation">{navigation}</div>}
      {variant === "sidebar"
        ? <ScrollViewport ref={viewport} className="community-panel__viewport" role="region" aria-label={`${circleName} content`} tabIndex={0}>{children}</ScrollViewport>
        : <div className="community-panel__content">{children}</div>}
    </section>;
  }
  return (
    <section
      aria-label="Community"
      className={[
        "organism-card",
        "community-panel",
        variant !== "default" && `community-panel--${variant}`,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="community-panel__section community-panel__section--circle organism-card">
        <CircleShortcut
          count={circleMembers.length}
          detail={circleDetail}
          members={circleMembers}
          name={circleName}
        />
      </div>
      <div className="community-panel__section">
        <FriendRequests requests={requests} />
      </div>
      <div className="community-panel__section community-panel__section--wide">
        <FriendDiscovery friends={suggestions} />
      </div>
      <div className="community-panel__section community-panel__section--wide">
        <OnlineFriends groups={onlineGroups} />
      </div>
      <div className="community-panel__section community-panel__section--invite">
        <InviteCard />
      </div>
    </section>
  );
}
