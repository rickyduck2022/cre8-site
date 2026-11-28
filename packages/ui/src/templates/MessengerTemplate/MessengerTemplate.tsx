import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  AudioLines,
  Disc3,
  Download,
  Link,
  MessageCircle,
  MoreActions,
  Plus,
  Undo,
  Upload,
  Users,
  WindowMaximize,
} from "@craft/icons";
import { Avatar } from "../../atoms/Avatar/Avatar";
import { AListBadge } from "../../atoms/AListBadge/AListBadge";
import { Badge } from "../../atoms/Badge/Badge";
import { Button } from "../../atoms/Button/Button";
import { ChatComposer } from "../../molecules/ChatComposer/ChatComposer";
import { TrackMetadata } from "../../molecules/TrackMetadata/TrackMetadata";
import { TrackFileMetadata } from "../../molecules/TrackFileMetadata/TrackFileMetadata";
import { InfiniteScroll } from "../../molecules/InfiniteScroll/InfiniteScroll";
import { SearchField } from "../../molecules/SearchField/SearchField";
import { CollectionTabs } from "../../molecules/CollectionTabs/CollectionTabs";
import { AudioPlayer } from "../../organisms/AudioPlayer/AudioPlayer";
import { CompactDubCard } from "../../organisms/DubCard/DubCard";
import { DubPackCard, DubPackIdentity, packTypeLabel, type DubPack } from "../../organisms/DubPackCard/DubPackCard";
import { SharePackDialog } from "../../organisms/DubPackCard/SharePackDialog";
import type { PackQueueControls } from "../../organisms/DubPackCard/PackPlaylist";
import { Modal } from "../../organisms/Modal/Modal";
import { useMobileLayout } from "../../utils/useMobileLayout";
import { useAsyncSubmission } from "../../utils/useAsyncSubmission";
import { TrackArtwork } from "../shared/TrackArtwork";
import { PresenceIndicator } from "../shared/PresenceIndicator";
import { formatTime } from "../templateFormatters";
import type { Buddy, ChatConnectionStatus, Conversation, Dub, GroupConversation, GroupInvitation } from "../communityTypes";
import "../CommunityPageTemplates.css";
import "./MessengerTemplate.css";

function SharePickerContainer({ id, mobile, label, onClose, children }: { id: string; mobile: boolean; label: string; onClose: () => void; children: ReactNode }) {
  if (mobile) {
    return <Modal isOpen onClose={onClose} title="Share dubs and packs" className="share-a-dub__modal"><div id={id} className="share-a-dub__menu">{children}</div></Modal>;
  }
  return <div aria-label={label} className="share-a-dub__popover" id={id} role="region">{children}</div>;
}

function groupStatus(group: GroupConversation) {
  return group.archived ? "Archived" : `${group.members.length} joined${group.invitations.length ? ` · ${group.invitations.length} invited` : ""}`;
}

export function GroupInvitationCard({ invite, onRespond, compact = false }: { invite: GroupInvitation; onRespond?: MessengerTemplateProps["onRespondGroupInvitation"]; compact?: boolean }) {
  const submission = useAsyncSubmission("The invitation could not be updated. Try again.");
  return <article className="messenger__invitation">
    <Avatar name={invite.name} size="small" />
    <div><strong>{invite.name}</strong><p>Invited by {invite.inviter}</p></div>
    {!compact && <p>Accept to join and read the conversation history. Joining does not unlock other private media.</p>}
    <div className="messenger__invitation-actions">
      <Button size="small" loading={submission.pending} disabled={submission.pending || !onRespond} aria-label={`Accept invitation to ${invite.name}`}
        onClick={() => void submission.run(() => onRespond?.(invite, true) ?? false)}>Accept</Button>
      <Button size="small" variant="tertiary" disabled={submission.pending || !onRespond} aria-label={`Decline invitation to ${invite.name}`}
        onClick={() => void submission.run(() => onRespond?.(invite, false) ?? false)}>Decline</Button>
    </div>
    {submission.error && <p role="alert">{submission.error}</p>}
  </article>;
}

export interface MessengerTemplateProps extends PackQueueControls {
  groupConversations?: GroupConversation[];
  groupInvitations?: GroupInvitation[];
  onRespondGroupInvitation?: (invite: GroupInvitation, accept: boolean) => Promise<boolean>;
  onCreateGroup?: (buddyId?: string) => void;
  onGroupDetails?: (groupId: string) => void;
  buddies: Buddy[];
  conversations: Conversation[];
  dubs: Dub[];
  shareableDubs?: Dub[];
  packs?: DubPack[];
  shareablePacks?: DubPack[];
  likedDubIds?: Set<string>;
  onPlayPack?: (dubs: Dub[], packId?: string) => void;
  onOpenPack?: (pack: DubPack) => void;
  onDownloadPack?: (pack: DubPack) => Promise<void>;
  onSendPack?: (buddyId: string, pack: DubPack, confirmAccess: boolean) => Promise<boolean>;
  onUploadStemBundle?: (buddyId: string) => void;
  shareableStemBundles?: DubPack[];
  initialBuddyId: string;
  conversationOnly?: boolean;
  onOpenConversationWindow?: (buddyId: string) => void;
  onOpenSharedPack?: (buddyId: string, pack: DubPack) => void;
  onOpenSharedDub?: (buddyId: string, dub: Dub) => void;
  navigationKey?: number;
  chatConnectionStatus: ChatConnectionStatus;
  nowPlayingId: string | null;
  isPlaying: boolean;
  currentTimeSeconds?: number;
  durationSeconds?: number;
  onSeek?: (timeSeconds: number, dub: Dub) => void;
  onSeekProgress?: (progress: number, dub: Dub) => void;
  volume?: number;
  shuffle?: boolean;
  repeat?: boolean;
  playbackError?: string | null;
  onVolumeChange?: (volume: number) => void;
  onShuffleChange?: (enabled: boolean) => void;
  onRepeatChange?: (enabled: boolean) => void;
  onPrevious?: () => void;
  onNext?: () => void;
  onOpenProfile: (username: string) => void;
  onPlay: (dub: Dub) => void;
  onPlaySingle?: (dub: Dub) => void;
  onDownload?: (dub: Dub) => void;
  onStartConversation: () => void;
  onCreateAndShareDub?: (buddyId: string) => void;
  onSelectConversation: (buddyId: string) => void;
  onLoadOlderMessages: (buddyId: string, beforeId: string) => Promise<unknown>;
  onSendMessage: (
    buddyId: string,
    text: string,
    dubId?: string,
  ) => boolean | Promise<boolean>;
  onUnsendMessage?: (buddyId: string, messageId: string) => boolean | Promise<boolean>;
}

export function MessengerTemplate({
  groupConversations = [],
  groupInvitations = [],
  onRespondGroupInvitation,
  onCreateGroup,
  onGroupDetails,
  buddies,
  conversations,
  chatConnectionStatus,
  dubs,
  shareableDubs = [],
  packs = [],
  shareablePacks = [],
  likedDubIds = new Set<string>(),
  onPlayPack,
  onOpenPack,
  onDownloadPack,
  onSendPack,
  onUploadStemBundle,
  shareableStemBundles = [],
  onActivateQueue,
  activePackId,
  initialBuddyId,
  conversationOnly = false,
  onOpenConversationWindow,
  onOpenSharedPack,
  onOpenSharedDub,
  navigationKey = 0,
  nowPlayingId,
  isPlaying,
  currentTimeSeconds = 0,
  durationSeconds,
  onSeek,
  onSeekProgress,
  volume,
  shuffle,
  repeat,
  playbackError,
  onVolumeChange,
  onShuffleChange,
  onRepeatChange,
  onPrevious,
  onNext,
  onOpenProfile,
  onPlay,
  onPlaySingle,
  onDownload = () => undefined,
  onStartConversation,
  onCreateAndShareDub,
  onSelectConversation,
  onLoadOlderMessages,
  onSendMessage,
  onUnsendMessage,
}: MessengerTemplateProps) {
  const threadBuddyIds = new Set(conversations.filter((conversation) => conversation.messages.length > 0 || conversation.hasMoreMessages)
    .map((conversation) => conversation.buddyId));
  const threadBuddies = buddies.filter((buddy) => threadBuddyIds.has(buddy.id) || Boolean(buddy.unread));
  const defaultBuddyId = initialBuddyId || threadBuddies[0]?.id || (groupConversations[0] ? `group:${groupConversations[0].id}` : "");
  const [selectedBuddyId, setSelectedBuddyId] = useState(defaultBuddyId);
  const shareMenuId = useId();
  const listsId = useId();
  const [mobileThreadOpen, setMobileThreadOpen] = useState(Boolean(defaultBuddyId));
  const [listView, setListView] = useState<"friends" | "conversations">(defaultBuddyId ? "conversations" : "friends");
  const navigationRef = useRef({ initialBuddyId, navigationKey });
  const listsRef = useRef<HTMLDivElement>(null);
  const returnTargetRef = useRef<HTMLButtonElement | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [visibleBuddyCount, setVisibleBuddyCount] = useState(20);
  const [visibleConversationCount, setVisibleConversationCount] = useState(20);
  const [visibleDubCount, setVisibleDubCount] = useState(20);
  const [isShareMenuOpen, setIsShareMenuOpen] = useState(false);
  const [shareQuery, setShareQuery] = useState("");
  const [shareCategory, setShareCategory] = useState<"dubs" | "vocals" | "stems">("dubs");
  const [sharingPack, setSharingPack] = useState<{ pack: DubPack; buddy: Buddy } | null>(null);
  const [groupSharingPack, setGroupSharingPack] = useState<DubPack | null>(null);
  const [confirmGroupAccess, setConfirmGroupAccess] = useState(false);
  const groupSubmission = useAsyncSubmission("The group action failed. Try again.");
  const [sharing, setSharing] = useState(false);
  const [shareFailed, setShareFailed] = useState(false);
  const mobile = useMobileLayout();
  const shareMenuRef = useRef<HTMLDivElement>(null);
  const shareMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const conversationProfileRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (navigationRef.current.initialBuddyId === initialBuddyId && navigationRef.current.navigationKey === navigationKey) return;
    navigationRef.current = { initialBuddyId, navigationKey };
    setSelectedBuddyId(defaultBuddyId);
    setMobileThreadOpen(Boolean(defaultBuddyId));
    if (defaultBuddyId) setListView("conversations");
    const frame = requestAnimationFrame(() => conversationProfileRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [initialBuddyId, navigationKey, defaultBuddyId]);

  const selectedGroup = groupConversations.find((group) => `group:${group.id}` === selectedBuddyId);
  const selectedDirect = buddies.find((buddy) => buddy.id === selectedBuddyId)
    ?? (!selectedBuddyId.startsWith("group:") ? threadBuddies[0] : undefined);
  const selectedBuddy = selectedGroup ? {
    id: `group:${selectedGroup.id}`, displayName: selectedGroup.name, username: "", avatarUrl: undefined,
    presence: "offline" as const, aListApproved: selectedGroup.members.every((member) => member.aListApproved),
  } : selectedDirect;
  const conversationBuddies = buddies.filter((buddy) => threadBuddyIds.has(buddy.id) || Boolean(buddy.unread) || buddy.id === selectedBuddy?.id);
  const selectedConversation = selectedGroup ?? conversations.find(
    (conversation) => conversation.buddyId === selectedBuddy?.id,
  );
  const message = selectedBuddy ? drafts[selectedBuddy.id] ?? "" : "";
  const messageSubmission = useAsyncSubmission("Message could not be sent. Your draft is saved. Try again.");
  const [sendingTo, setSendingTo] = useState<{ id: string; name: string } | null>(null);
  const visibleBuddies = buddies.slice(0, visibleBuddyCount);
  const visibleConversations = conversationBuddies.slice(0, visibleConversationCount);
  const shareKind = shareCategory === "vocals" ? "vocal" : "dub";
  const shareNoun = shareCategory === "vocals" ? "vocals" : "dubs";
  const categoryTracks = shareableDubs.filter((dub) => (dub.mediaKind ?? "dub") === shareKind);
  const filteredDubs = categoryTracks.filter((dub) =>
    (dub.distribution !== "alist" || selectedBuddy?.aListApproved === true)
    && [dub.title, dub.artist].some((value) => value.toLocaleLowerCase().includes(shareQuery.trim().toLocaleLowerCase())),
  );
  const visibleDubs = filteredDubs.slice(0, visibleDubCount);
  const filteredPacks = (shareCategory === "stems" ? shareableStemBundles : shareablePacks.filter((pack) => pack.kind === shareKind)).filter((pack) => pack.status === "published"
    && (pack.distribution !== "alist" || selectedBuddy?.aListApproved)
    && [pack.title, pack.description].some((value) => value.toLocaleLowerCase().includes(shareQuery.trim().toLocaleLowerCase())));

  useEffect(() => {
    setLoadingOlder(false);
    setIsShareMenuOpen(false);
    setShareFailed(false);
    setShareQuery("");
    setGroupSharingPack(null);
  }, [selectedBuddy?.id, selectedGroup?.archived]);

  useEffect(() => {
    const accessible = new Set(groupConversations.map((group) => `group:${group.id}`));
    setDrafts((current) => {
      const stale = Object.keys(current).filter((id) => id.startsWith("group:") && !accessible.has(id));
      if (!stale.length) return current;
      return Object.fromEntries(Object.entries(current).filter(([id]) => !stale.includes(id)));
    });
  }, [groupConversations]);

  useEffect(() => {
    if (!isShareMenuOpen || mobile) return;
    function handleOutsidePointer(event: PointerEvent) {
      if (!shareMenuRef.current?.contains(event.target as Node)) setIsShareMenuOpen(false);
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setIsShareMenuOpen(false);
      shareMenuTriggerRef.current?.focus();
    }
    document.addEventListener("pointerdown", handleOutsidePointer);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointer);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isShareMenuOpen, mobile]);

  async function loadOlderMessages(): Promise<boolean> {
    const firstMessage = selectedConversation?.messages[0];
    if (!selectedBuddy || !firstMessage || loadingOlder) return false;
    setLoadingOlder(true);
    try {
      const result = await onLoadOlderMessages(selectedBuddy.id, firstMessage.id);
      return result !== null && result !== false;
    } finally {
      setLoadingOlder(false);
    }
  }

  function selectConversation(buddyId: string, trigger: HTMLButtonElement, source: "friends" | "conversations") {
    returnTargetRef.current = trigger;
    setListView(source);
    setSelectedBuddyId(buddyId);
    setMobileThreadOpen(true);
    onSelectConversation(buddyId);
    requestAnimationFrame(() => conversationProfileRef.current?.focus({ preventScroll: true }));
  }

  function returnToLists() {
    setMobileThreadOpen(false);
    requestAnimationFrame(() => {
      const target = returnTargetRef.current;
      if (target?.isConnected && target.getClientRects().length > 0) target.focus({ preventScroll: true });
      else listsRef.current?.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')?.focus({ preventScroll: true });
    });
  }

  async function submitMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = message.trim();
    if (!selectedBuddy || selectedGroup?.archived || !text || messageSubmission.pending) return;
    const buddyId = selectedBuddy.id;
    const sent = await messageSubmission.run(() => {
      setSendingTo({ id: buddyId, name: selectedBuddy.displayName });
      return onSendMessage(buddyId, text);
    });
    if (sent) {
      setDrafts((current) => current[buddyId] === message ? { ...current, [buddyId]: "" } : current);
    }
  }

  async function shareDub(dub: Dub) {
    if (!selectedBuddy || sharing) return;
    setSharing(true);
    setShareFailed(false);
    try {
      if (await onSendMessage(selectedBuddy.id, `Shared a dub: ${dub.title}`, dub.id)) {
        setIsShareMenuOpen(false);
        onOpenSharedDub?.(selectedBuddy.id, dub);
      } else {
        setShareFailed(true);
      }
    } finally {
      setSharing(false);
    }
  }

  const connectionBadge = (
    <Badge dot variant={chatConnectionStatus === "connected" ? "audio" : "default"}>
      {chatConnectionStatus === "connected"
        ? "Live"
        : chatConnectionStatus === "connecting"
          ? "Connecting"
          : chatConnectionStatus === "reconnecting"
            ? "Reconnecting"
            : "Offline"}
    </Badge>
  );

  return (
    <div className={`messenger-template${conversationOnly ? " messenger-template--window" : ""}`}>
      <section className={`messenger${mobileThreadOpen && selectedBuddy ? " messenger--thread-open" : ""}`} aria-label="Messenger">
        {!conversationOnly && <div className="messenger__lists" data-view={listView} ref={listsRef}>
          <CollectionTabs className="messenger__list-tabs" label="Messenger lists"
            selectedId={`${listsId}-${listView}-tab`} onSelect={(id) => setListView(id === `${listsId}-friends-tab` ? "friends" : "conversations")}
            tabs={[
              { id: `${listsId}-friends-tab`, label: "Friends", panelId: `${listsId}-friends` },
              { id: `${listsId}-conversations-tab`, label: groupInvitations.length ? `Conversations (${groupInvitations.length} ${groupInvitations.length === 1 ? "invitation" : "invitations"})` : "Conversations", panelId: `${listsId}-conversations` },
            ]} />
          <aside className="messenger__sidebar messenger__friends" id={`${listsId}-friends`} role="tabpanel" aria-labelledby={`${listsId}-friends-tab`}>
            <div className="messenger__sidebar-head"><h2>Friends</h2><Badge>{buddies.length}</Badge></div>
            <InfiniteScroll className="messenger__friend-list" contentClassName="messenger__conversation-list"
              hasMore={visibleBuddies.length < buddies.length} itemCount={visibleBuddies.length} label="Friends"
              loadDirection="end" loading={false}
              onLoadMore={() => setVisibleBuddyCount((count) => Math.min(count + 20, buddies.length))}>
              {visibleBuddies.map((buddy) => <button key={buddy.id} type="button"
                aria-label={`Chat with ${buddy.displayName}`} aria-current={selectedBuddy?.id === buddy.id ? "true" : undefined}
                className={`conversation-link messenger__friend${selectedBuddy?.id === buddy.id ? " is-selected" : ""}`}
                onClick={(event) => selectConversation(buddy.id, event.currentTarget, "friends")}>
                <span className={`buddy-row__avatar buddy-row__avatar--${buddy.presence}`}>
                  <Avatar name={buddy.displayName} size="small" src={buddy.avatarUrl} status={buddy.presence === "offline" ? "inactive" : "active"} />
                  <PresenceIndicator presence={buddy.presence} />
                </span>
                <span className="conversation-link__copy">
                  <strong>{buddy.displayName}{buddy.aListApproved && <AListBadge />}</strong>
                  <span>@{buddy.username}</span><span>{buddy.presence}</span>
                </span>
              </button>)}
              {buddies.length === 0 && <p className="messenger__empty">No friends yet. Add friends from Friend List to start chatting.</p>}
            </InfiniteScroll>
          </aside>
          <aside className="messenger__sidebar messenger__threads" id={`${listsId}-conversations`} role="tabpanel" aria-labelledby={`${listsId}-conversations-tab`}>
          <div className="messenger__sidebar-head">
            <h1>Messages</h1>
            {connectionBadge}
            <Button
              aria-label="Start a conversation"
              className="app-icon-button"
              leadingIcon={<Plus />}
              onClick={onStartConversation}
              size="small"
              variant="tertiary"
            >
              <span className="sr-only">Start conversation</span>
            </Button>
            {onCreateGroup && <Button size="small" variant="tertiary" aria-label="New group" title="New group"
              leadingIcon={<Users aria-hidden="true" />} onClick={() => onCreateGroup()} />}
          </div>
          <InfiniteScroll
            className="messenger__conversations"
            contentClassName="messenger__conversation-list"
            hasMore={visibleConversations.length < conversationBuddies.length}
            itemCount={visibleConversations.length + groupConversations.length + groupInvitations.length}
            label="Conversations"
            loadDirection="end"
            loading={false}
            onLoadMore={() => setVisibleConversationCount((count) => Math.min(count + 20, conversationBuddies.length))}
          >
            {groupInvitations.length > 0 && <section className="messenger__invitations" aria-label="Group invitations">
              <h2>Group invitations</h2>
              {groupInvitations.map((invite) => <GroupInvitationCard key={invite.id} invite={invite} onRespond={onRespondGroupInvitation} />)}
            </section>}
            {groupConversations.map((group) => <button type="button" className={`conversation-link${selectedGroup?.id === group.id ? " is-selected" : ""}`}
              key={`group:${group.id}`} aria-current={selectedGroup?.id === group.id ? "true" : undefined}
              aria-label={`Open group conversation ${group.name}`} onClick={(event) => selectConversation(`group:${group.id}`, event.currentTarget, "conversations")}>
              <Avatar name={group.name} size="medium" />
              <span className="conversation-link__copy"><strong>{group.name}</strong>
                <span>{groupStatus(group)}</span>
                <span>{group.messages.at(-1)?.unsent ? "This message was unsent." : group.messages.at(-1)?.text ?? (group.invitations.length ? "Waiting for friends to join" : "Start the conversation")}</span>
              </span>{group.unread > 0 && <Badge>{group.unread}</Badge>}
            </button>)}
            {visibleConversations.map((buddy) => {
              const conversation = conversations.find(
                (item) => item.buddyId === buddy.id,
              );
              const latest = conversation?.messages.at(-1);
              return (
                <button
                  aria-current={selectedBuddy?.id === buddy.id ? "true" : undefined}
                  aria-label={`Open conversation with ${buddy.displayName}`}
                  className={`conversation-link${selectedBuddy?.id === buddy.id ? " is-selected" : ""}`}
                  key={buddy.id}
                  onClick={(event) => selectConversation(buddy.id, event.currentTarget, "conversations")}
                  type="button"
                >
                  <span className={`buddy-row__avatar buddy-row__avatar--${buddy.presence}`}>
                    <Avatar
                      name={buddy.displayName}
                      size="medium"
                      src={buddy.avatarUrl}
                      status={buddy.presence === "offline" ? "inactive" : "active"}
                    />
                    <PresenceIndicator presence={buddy.presence} />
                  </span>
                  <span className="conversation-link__copy">
                    <strong>{buddy.displayName}{buddy.aListApproved && <AListBadge />}</strong>
                    <span>{latest?.unsent ? "This message was unsent." : latest?.text ?? "Start a conversation"}</span>
                  </span>
                  {buddy.unread && <Badge>{buddy.unread}</Badge>}
                </button>
              );
            })}
            {conversationBuddies.length === 0 && groupConversations.length === 0 && <p className="messenger__empty">No conversations yet. Choose someone from Friends to start chatting.</p>}
          </InfiniteScroll>
          </aside>
        </div>}

        {selectedBuddy ? (
          <div className="chat-panel">
            <header className="chat-panel__header">
              {!conversationOnly && <Button className="messenger__back" aria-label={`Back to ${listView === "friends" ? "Friends" : "Conversations"}`}
                leadingIcon={<Undo aria-hidden="true" />} size="small" variant="tertiary" onClick={returnToLists} />}
              <button aria-label={selectedGroup ? "Group details" : `View ${selectedBuddy.displayName}'s profile`} className="buddy-row__avatar" onClick={() => selectedGroup ? onGroupDetails?.(selectedGroup.id) : onOpenProfile(selectedBuddy.username)} type="button"><Avatar name={selectedBuddy.displayName} size="small" src={selectedBuddy.avatarUrl} /></button>
              <div>
                <button className="text-button conversation-link__profile" onClick={() => selectedGroup ? onGroupDetails?.(selectedGroup.id) : onOpenProfile(selectedBuddy.username)} ref={conversationProfileRef} type="button"><strong>{selectedBuddy.displayName}{!selectedGroup && selectedBuddy.aListApproved && <AListBadge />}</strong></button>
                <span>
                  {selectedGroup ? groupStatus(selectedGroup) : <><PresenceIndicator presence={selectedBuddy.presence} />{selectedBuddy.presence}</>}
                </span>
              </div>
              <span className="chat-panel__connection">{connectionBadge}</span>
              {onOpenConversationWindow && <Button variant="tertiary" size="small"
                aria-label={`Open conversation with ${selectedBuddy.displayName} in a window`}
                title="Open conversation window" leadingIcon={<WindowMaximize aria-hidden="true" />}
                onClick={() => onOpenConversationWindow(selectedBuddy.id)} />}
              <Button
                aria-label={selectedGroup ? "Manage group" : `View ${selectedBuddy.displayName}'s profile`}
                className="app-icon-button"
                leadingIcon={<MoreActions />}
                onClick={() => selectedGroup ? onGroupDetails?.(selectedGroup.id) : onOpenProfile(selectedBuddy.username)}
                size="small"
                variant="tertiary"
              >
                <span className="sr-only">{selectedGroup ? "Manage group" : "View profile"}</span>
              </Button>
              {!selectedGroup && onCreateGroup && <Button size="small" variant="secondary" aria-label="Create group" title="Create group"
                leadingIcon={<Plus aria-hidden="true" />} onClick={() => onCreateGroup(selectedBuddy.id)} />}
            </header>

            <InfiniteScroll
              key={`${selectedBuddy.id}-${mobileThreadOpen}`}
              className="chat-messages"
              contentClassName="chat-messages__content"
              firstItemKey={selectedConversation?.messages[0]?.id}
              hasMore={selectedConversation?.hasMoreMessages ?? false}
              initialPosition="end"
              itemCount={selectedConversation?.messages.length ?? 0}
              label="Conversation messages"
              loading={loadingOlder}
              onLoadMore={loadOlderMessages}
              role="log"
              scrollToBottomKey={selectedConversation?.messages.at(-1)?.id}
            >
              {selectedGroup && !selectedGroup.archived && (selectedGroup.members.length === 1 || selectedGroup.messages.length === 0) && <section className="messenger__group-welcome" aria-label="About this group">
                <Users aria-hidden="true" />
                <h2>{selectedGroup.members.length === 1 ? "Only you have joined" : "Start your conversation"}</h2>
                <p>{selectedGroup.invitations.length ? `${selectedGroup.invitations.length} invitations waiting for a response. Friends can read this conversation after accepting. Write a welcome while you wait.` : "Say hello, share a track, or invite more friends to join you."}</p>
                {onGroupDetails && <Button variant="secondary" size="small" onClick={() => onGroupDetails(selectedGroup.id)}>Manage invitations</Button>}
              </section>}
              {(selectedConversation?.messages ?? []).map((chatMessage) => {
                const sharedDub = chatMessage.dubId
                  ? dubs.find((dub) => dub.id === chatMessage.dubId)
                  : undefined;
                const sharedPack = chatMessage.packId
                  ? packs.find((pack) => pack.id === chatMessage.packId)
                  : undefined;
                return (
                  <div
                    className={`chat-message chat-message--${chatMessage.sender}`}
                    key={chatMessage.id}
                  >
                    <div className="chat-message__row">
                      {chatMessage.sender === "you" && (
                        <div className="chat-message__meta">
                          {!chatMessage.unsent && !selectedGroup?.archived && onUnsendMessage && (
                            <Button
                              aria-label="Unsend message"
                              className="chat-message__unsend"
                              leadingIcon={<Undo aria-hidden="true" />}
                              onClick={() => void onUnsendMessage(selectedBuddy.id, chatMessage.id)}
                              size="small"
                              variant="tertiary"
                            >
                              <span className="sr-only">Unsend message</span>
                            </Button>
                          )}
                          <time dateTime={chatMessage.sentAt}>
                            {formatTime(chatMessage.sentAt)}
                          </time>
                        </div>
                      )}
                      <div className="chat-message__content">
                        {selectedGroup && chatMessage.author && <button type="button" className="text-button"
                          onClick={() => { if (chatMessage.author) onOpenProfile(chatMessage.author.username); }}>{chatMessage.author.displayName}</button>}
                        {chatMessage.unsent ? (
                          <p className="chat-message__unsent">This message was unsent.</p>
                        ) : chatMessage.packId ? (
                          sharedPack && onPlayPack && onOpenPack ? <div className="shared-pack-message">
                            {![`Shared a ${packTypeLabel(sharedPack.kind)}: ${sharedPack.title}`,
                              ...(sharedPack.kind === "stems-presets" ? [`Shared a Stems/Presets Pack: ${sharedPack.title}`, `Shared a Stems/Presets bundle: ${sharedPack.title}`] : [])
                            ].includes(chatMessage.text) && <p>{chatMessage.text}</p>}
                            <DubPackCard pack={sharedPack} likedDubIds={likedDubIds}
                              nowPlayingId={nowPlayingId} isPlaying={isPlaying} onPlay={onPlay} onDownload={onDownload}
                              onPlayAll={onPlayPack} onOpenPack={onOpenSharedPack ? (pack) => onOpenSharedPack(selectedBuddy.id, pack) : onOpenPack} onDownloadPack={onDownloadPack}
                              activePackId={activePackId} onActivateQueue={onActivateQueue} onPrevious={onPrevious} onNext={onNext}
                              shuffle={shuffle} repeat={repeat} onShuffleChange={onShuffleChange} onRepeatChange={onRepeatChange}
                              currentTimeSeconds={currentTimeSeconds} durationSeconds={durationSeconds}
                              onSeek={onSeek} onSeekProgress={onSeekProgress} volume={volume} onVolumeChange={onVolumeChange}
                              playbackError={playbackError} />
                          </div> : <div className="shared-pack-message"><p>{chatMessage.text}</p>
                            <a href={`/#pack?id=${encodeURIComponent(chatMessage.packId)}`}>Open pack</a></div>
                        ) : sharedDub ? (
                          <div className="shared-dub-message">
                            {onOpenSharedDub && <Button variant="secondary" size="small"
                              leadingIcon={<WindowMaximize aria-hidden="true" />}
                              onClick={() => onOpenSharedDub(selectedBuddy.id, sharedDub)}>
                              Open {sharedDub.mediaKind === "vocal" ? "vocal" : sharedDub.mediaKind === "stems-presets" ? "stems-presets" : "track"}
                            </Button>}
                            {chatMessage.text !== `Shared a dub: ${sharedDub.title}` && <p>{chatMessage.text}</p>}
                            <AudioPlayer
                              mediaKind={sharedDub.mediaKind}
                              className="shared-dub__player"
                              currentTimeSeconds={nowPlayingId === sharedDub.id ? currentTimeSeconds : 0}
                              durationSeconds={nowPlayingId === sharedDub.id ? durationSeconds : undefined}
                              metadata={(
                                <div className="shared-dub__details">
                                  <TrackMetadata
                                    className="shared-dub__metadata"
                                    tags={sharedDub.tags?.length ? sharedDub.tags : [sharedDub.genre]}
                                    bpm={sharedDub.bpm > 0 ? String(sharedDub.bpm) : undefined}
                                    layout="inline"
                                    tagVariant="dark"
                                  >
                                    <TrackFileMetadata
                                      audioFileName={sharedDub.audioFileName}
                                      bitrateKbps={sharedDub.bitrateKbps}
                                      fileType={sharedDub.audioFormat}
                                      layout="inline"
                                      tagVariant="dark"
                                    />
                                  </TrackMetadata>
                                  <Button
                                    aria-label={`Download ${sharedDub.title}`}
                                    className="app-icon-button shared-dub__download"
                                    leadingIcon={<Download aria-hidden="true" />}
                                    onClick={() => onDownload(sharedDub)}
                                    size="small"
                                    variant="tertiary"
                                  />
                                </div>
                              )}
                              onPlayChange={() => (onPlaySingle ?? onPlay)(sharedDub)}
                              onSeek={onSeek ? (time) => onSeek(time, sharedDub) : undefined}
                              onSeekProgress={onSeekProgress ? (progress) => onSeekProgress(progress, sharedDub) : undefined}
                              volume={volume}
                              shuffle={shuffle}
                              repeat={repeat}
                              playbackError={nowPlayingId === sharedDub.id ? playbackError : undefined}
                              onVolumeChange={onVolumeChange}
                              onShuffleChange={onShuffleChange}
                              onRepeatChange={onRepeatChange}
                              onPrevious={onPrevious}
                              onNext={onNext}
                              playing={nowPlayingId === sharedDub.id && isPlaying}
                              track={{
                                artist: sharedDub.artist,
                                artistAListApproved: sharedDub.artistAListApproved,
                                onArtistClick: () => onOpenProfile(sharedDub.uploader),
                                artworkContent: <TrackArtwork dub={sharedDub} />,
                                duration: sharedDub.duration,
                                title: sharedDub.title,
                              }}
                              variant="inline"
                            />
                          </div>
                        ) : (
                          <p>{chatMessage.text}</p>
                        )}
                      </div>
                    </div>
                    {chatMessage.sender === "them" && (
                      <time dateTime={chatMessage.sentAt}>
                        {formatTime(chatMessage.sentAt)}
                      </time>
                    )}
                  </div>
                );
              })}
            </InfiniteScroll>

            <ChatComposer
              readOnly={selectedGroup?.archived}
              disabled={messageSubmission.pending || selectedGroup?.archived}
              onChange={(value) => setDrafts((current) => ({ ...current, [selectedBuddy.id]: value }))}
              onSubmit={submitMessage}
              recipientName={selectedBuddy.displayName}
              value={message}
            />

            <div className="share-a-dub" ref={shareMenuRef}>
              {selectedGroup?.archived && <p role="status">This group is archived. You can read its history, but cannot send messages.</p>}
              {messageSubmission.pending && <p className="chat-panel__submission" role="status">Sending to {sendingTo?.name}…</p>}
              {messageSubmission.error && sendingTo?.id === selectedBuddy.id && (
                <p className="chat-panel__submission chat-panel__submission--error" role="alert">{messageSubmission.error}</p>
              )}
              <Button
                disabled={selectedGroup?.archived}
                aria-label="Share one of My Dubs"
                aria-controls={shareMenuId}
                aria-expanded={isShareMenuOpen && shareCategory === "dubs"}
                aria-haspopup={mobile ? "dialog" : undefined}
                className="share-a-dub__trigger media-kind--dub"
                leadingIcon={<Disc3 />}
                onClick={(event) => {
                  shareMenuTriggerRef.current = event.currentTarget;
                  setShareCategory("dubs"); setShareQuery(""); setVisibleDubCount(20); setIsShareMenuOpen(!isShareMenuOpen || shareCategory !== "dubs");
                }}
                size="small"
                variant="audio"
              >
                <span className="share-a-dub__label">Share one of My Dubs</span>
                <span aria-hidden="true" className="share-a-dub__label-compact">Share dub</span>
              </Button>
              
              <Button aria-expanded={isShareMenuOpen && shareCategory === "vocals"}
                disabled={selectedGroup?.archived}
                aria-controls={shareMenuId} size="small" variant="audio" className="media-kind--vocal" leadingIcon={<Disc3 aria-hidden="true" />}
                onClick={(event) => {
                  shareMenuTriggerRef.current = event.currentTarget;
                  setShareCategory("vocals"); setShareQuery(""); setVisibleDubCount(20); setIsShareMenuOpen(!isShareMenuOpen || shareCategory !== "vocals");
                }}>Share Vocal</Button>
                {(onUploadStemBundle || shareableStemBundles.length > 0) && <Button size="small" variant="audio-muted" className="media-kind--stems-presets"
                disabled={selectedGroup?.archived} aria-controls={shareMenuId} aria-expanded={isShareMenuOpen && shareCategory === "stems"}
                leadingIcon={<AudioLines />} onClick={(event) => {
                  shareMenuTriggerRef.current = event.currentTarget;
                  setShareQuery(""); setShareCategory("stems"); setIsShareMenuOpen(!isShareMenuOpen || shareCategory !== "stems");
                }}>Share Stems/Presets</Button>}
              {isShareMenuOpen && (
                <SharePickerContainer id={shareMenuId} mobile={mobile} label={shareCategory === "stems" ? "Share Stems/Presets" : shareCategory === "vocals" ? "Vocals available to share" : "My Dubs available to share"} onClose={() => setIsShareMenuOpen(false)}>
                  {shareCategory === "stems" && onUploadStemBundle && <div className="share-a-dub__categories" role="group" aria-label="Bundle source">
                    <Button size="small" variant="audio-muted" className="media-kind--stems-presets" leadingIcon={<Upload />}
                      onClick={() => { setIsShareMenuOpen(false); onUploadStemBundle(selectedBuddy.id); }}>Upload new</Button>
                  </div>}
                  {shareCategory !== "stems" && <div className="share-a-dub__categories" role="group" aria-label="Share type">
                    <Button size="small" variant={shareCategory === "dubs" ? "primary" : "secondary"} aria-pressed={shareCategory === "dubs"}
                      onClick={() => { setShareCategory("dubs"); setVisibleDubCount(20); }}>Dubs</Button>
                    <Button size="small" variant={shareCategory === "vocals" ? "primary" : "secondary"} aria-pressed={shareCategory === "vocals"}
                      onClick={() => { setShareCategory("vocals"); setVisibleDubCount(20); }}>Vocals</Button>
                  </div>}
                  <div className="share-a-dub__popover-header">
                    <SearchField
                      aria-label={shareCategory === "stems" ? "Search bundles to share" : shareCategory === "vocals" ? "Search vocals to share" : "Search My Dubs to share"}
                      className="share-a-dub__search"
                      onChange={(event) => { setShareQuery(event.currentTarget.value); setVisibleDubCount(20); }}
                      placeholder={shareCategory === "stems" ? "Search bundles" : shareCategory === "vocals" ? "Search vocals" : "Search My Dubs"}
                      value={shareQuery}
                    />
                  </div>
                  {shareFailed && <p className="share-a-dub__empty" role="alert">Could not send this {shareKind}. Check the notification and try again.</p>}
                  {onSendPack && filteredPacks.length > 0 && <div className="share-a-dub__pack-results">
                    {filteredPacks.map((pack) => <div key={pack.id} className="share-a-dub__pack">
                      <DubPackIdentity pack={pack} compact />
                      <Button size="small" variant="secondary" aria-label={`Share ${pack.title}`} onClick={() => {
                        if (selectedGroup) { setGroupSharingPack(pack); setConfirmGroupAccess(false); }
                        else if (selectedDirect) setSharingPack({ pack, buddy: selectedDirect });
                        setIsShareMenuOpen(false);
                      }}>{shareCategory === "stems" ? "Share bundle" : "Share pack"}</Button>
                    </div>)}
                  </div>}
                  {shareCategory === "stems" && !filteredPacks.length && <p className="share-a-dub__empty">No saved bundles match.</p>}
                  {shareCategory !== "stems" && <InfiniteScroll
                    className="share-a-dub__list"
                    contentClassName="share-a-dub__results"
                    hasMore={visibleDubs.length < filteredDubs.length}
                    itemCount={visibleDubs.length}
                    label={shareCategory === "vocals" ? "Vocals" : "Dubs"}
                    loadDirection="end"
                    loading={false}
                    onLoadMore={() => setVisibleDubCount((count) => Math.min(count + 20, filteredDubs.length))}
                  >
                    {shareCategory === "dubs" && onCreateAndShareDub && (
                      <div className="share-a-dub__create">
                        <span>Have a new dub?</span>
                        <Button
                          aria-label="Upload and share a dub"
                          className="share-a-dub__upload"
                          leadingIcon={<Upload aria-hidden="true" />}
                          onClick={() => {
                            setIsShareMenuOpen(false);
                            onCreateAndShareDub(selectedBuddy.id);
                          }}
                          size="small"
                          variant="primary"
                        />
                      </div>
                    )}
                    {visibleDubs.map((dub) => {
                      const shared = dub.sharedBuddyIds?.includes(selectedBuddy.id) ?? false;
                      return (
                        <CompactDubCard
                          key={dub.id}
                          dub={dub}
                          onOpenProfile={onOpenProfile}
                          shared={shared}
                          action={<Button
                            aria-label={`Share ${dub.title}${shared ? " again" : ""} with ${selectedBuddy.displayName}`}
                            disabled={sharing}
                            leadingIcon={shared ? undefined : <Link />}
                            onClick={() => void shareDub(dub)}
                            size="small"
                            variant={shared ? "secondary" : "tertiary"}
                          >{shared ? "Share again" : "Share"}</Button>}
                        />
                      );
                    })}
                    {shareCategory === "dubs" && categoryTracks.length === 0 && filteredPacks.length === 0 && !shareQuery.trim() && (
                      <p className="share-a-dub__empty">You have not shared a dub yet. Upload one to send it here.</p>
                    )}
                    {(shareCategory === "vocals" || categoryTracks.length > 0 || shareQuery.trim()) && filteredDubs.length === 0 && filteredPacks.length === 0 && (
                      <p className="share-a-dub__empty">{shareCategory === "dubs" ? "No dubs match your search." : `No ${shareNoun} or Vocal Packs match.`}</p>
                    )}
                  </InfiniteScroll>}
                </SharePickerContainer>
              )}
            </div>

          </div>
        ) : (
          <div className="empty-state">
            <MessageCircle aria-hidden="true" />
            <strong>{buddies.length ? "Choose a friend" : "No conversations yet"}</strong>
            <span>{buddies.length ? "Select someone from Friends to start chatting." : "Add a friend to start a conversation."}</span>
          </div>
        )}
      </section>
      {sharingPack && onSendPack && <SharePackDialog key={`${sharingPack.pack.id}:${sharingPack.buddy.id}`} pack={sharingPack.pack}
        buddies={[sharingPack.buddy]} initialBuddyIds={[sharingPack.buddy.id]} onClose={() => setSharingPack(null)} onSend={async (buddyId, pack, confirm) => {
          const sent = await onSendPack(buddyId, pack, confirm);
          if (sent) onOpenSharedPack?.(buddyId, pack);
          return sent;
        }} />}
      {groupSharingPack && selectedGroup && onSendPack && <Modal isOpen className="group-conversation-dialog" title={`Share ${groupSharingPack.kind === "stems-presets" ? "bundle" : "pack"} with group`} onClose={() => groupSubmission.requestClose(() => setGroupSharingPack(null))}>
        <DubPackIdentity pack={groupSharingPack} compact />
        <p>Send to all {selectedGroup.members.length} current members of {selectedGroup.name}. Pending invitees are not recipients.</p>
        {groupSharingPack.distribution === "private" && <label><input type="checkbox" checked={confirmGroupAccess} disabled={groupSubmission.pending}
          onChange={(event) => setConfirmGroupAccess(event.currentTarget.checked)} />Grant all current group members access to all current files in this private {groupSharingPack.kind === "stems-presets" ? "bundle" : "pack"}.</label>}
        {groupSubmission.error && <p role="alert">{groupSubmission.error}</p>}
        <Button disabled={groupSubmission.pending} variant="secondary" onClick={() => setGroupSharingPack(null)}>Cancel</Button>
        <Button disabled={groupSubmission.pending || (groupSharingPack.distribution === "private" && !confirmGroupAccess)} onClick={() => void groupSubmission.run(async () => {
          const sent = await onSendPack(`group:${selectedGroup.id}`, groupSharingPack, confirmGroupAccess);
          if (sent) { onOpenSharedPack?.(`group:${selectedGroup.id}`, groupSharingPack); setGroupSharingPack(null); }
          return sent;
        })}>Send {groupSharingPack.kind === "stems-presets" ? "bundle" : "pack"} to group</Button>
      </Modal>}
    </div>
  );
}
