import { Fragment, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  AudioLines,
  Disc3,
  FolderOpen,
  ListMusic,
  Link,
  MessageCircle,
  Microphone,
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
import { Dropzone } from "../../molecules/Dropzone/Dropzone";
import { AUDIO_ACCEPT, MAX_AUDIO_BYTES } from "../../molecules/Dropzone/dropzoneFiles";
import { ActionMenu } from "../../molecules/ActionMenu/ActionMenu";
import { InfiniteScroll } from "../../molecules/InfiniteScroll/InfiniteScroll";
import { SearchField } from "../../molecules/SearchField/SearchField";
import { CollectionTabs } from "../../molecules/CollectionTabs/CollectionTabs";
import { CompactDubCard, CompactDubPackCard, DubCard } from "../../organisms/DubCard/DubCard";
import { DubPackCard, packTypeLabel, type DubPack } from "../../organisms/DubPackCard/DubPackCard";
import { SharePackDialog } from "../../organisms/DubPackCard/SharePackDialog";
import type { PackQueueControls } from "../../organisms/DubPackCard/PackPlaylist";
import { Modal } from "../../organisms/Modal/Modal";
import { GroupInvitationCard } from "../../organisms/GroupInvitationCard/GroupInvitationCard";
import { useMobileLayout } from "../../utils/useMobileLayout";
import { useAsyncSubmission } from "../../utils/useAsyncSubmission";
import { PresenceIndicator } from "../shared/PresenceIndicator";
import { formatLocalTimestamp } from "../templateFormatters";
import type { Buddy, ChatConnectionStatus, Conversation, Dub, GroupConversation, GroupInvitation } from "../communityTypes";
import type { ConversationSearchMatch } from "../../types/domain";
import "../CommunityPageTemplates.css";
import "./MessengerTemplate.css";

const EMPTY_GROUP_CONVERSATIONS: GroupConversation[] = [];

function SharePickerContainer({ id, mobile, label, onClose, children }: { id: string; mobile: boolean; label: string; onClose: () => void; children: ReactNode }) {
  if (mobile) {
    return <Modal isOpen onClose={onClose} title={label} className="chat-composer-section__modal"><div id={id} className="chat-composer-section__menu">{children}</div></Modal>;
  }
  return <div aria-label={label} className="chat-composer-section__popover" id={id} role="region">{children}</div>;
}

function groupStatus(group: GroupConversation) {
  return group.archived ? "Archived" : `${group.members.length} joined${group.invitations.length ? ` · ${group.invitations.length} invited` : ""}`;
}

export { GroupInvitationCard } from "../../organisms/GroupInvitationCard/GroupInvitationCard";

export interface MessengerTemplateProps extends PackQueueControls {
  groupConversations?: GroupConversation[];
  groupInvitations?: GroupInvitation[];
  onRespondGroupInvitation?: (invite: GroupInvitation, accept: boolean) => Promise<boolean>;
  onCreateGroup?: (buddyId?: string) => void;
  currentUserId?: string;
  onInviteGroup?: (groupId: string) => void;
  sharePresence?: boolean;
  onPresenceChange?: (visible: boolean) => Promise<void>;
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
  onUploadNew?: (conversationId: string, mediaKind: "dub" | "vocal" | "stems-presets", format: "single" | "pack") => boolean | void;
  onDropFiles?: (conversationId: string, files: File[]) => boolean | void;
  onDropError?: (message: string) => void;
  conversationNotice?: ReactNode;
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
  onSelectConversation: (buddyId: string) => void;
  onLoadOlderMessages: (buddyId: string, beforeId: string) => Promise<unknown>;
  onSearchMessages?: (query: string, signal: AbortSignal) => Promise<ConversationSearchMatch[]>;
  onSendMessage: (
    buddyId: string,
    text: string,
    dubId?: string,
  ) => boolean | Promise<boolean>;
  onUnsendMessage?: (buddyId: string, messageId: string) => boolean | Promise<boolean>;
}

export function MessengerTemplate({
  groupConversations = EMPTY_GROUP_CONVERSATIONS,
  groupInvitations = [],
  onRespondGroupInvitation,
  onCreateGroup,
  currentUserId, onInviteGroup, sharePresence, onPresenceChange,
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
  onUploadNew,
  onDropFiles,
  onDropError,
  conversationNotice,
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
  onSelectConversation,
  onLoadOlderMessages,
  onSearchMessages,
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
  const pendingSelection = useRef<string | null>(null);
  const returnTargetRef = useRef<HTMLButtonElement | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [visibleBuddyCount, setVisibleBuddyCount] = useState(20);
  const [visibleConversationCount, setVisibleConversationCount] = useState(20);
  const [friendQuery, setFriendQuery] = useState("");
  const [conversationQuery, setConversationQuery] = useState("");
  const [searchState, setSearchState] = useState<{ query: string; matches: ConversationSearchMatch[]; error: string | null }>({
    query: "", matches: [], error: null,
  });
  const normalizedConversationQuery = conversationQuery.trim().toLocaleLowerCase();
  const searching = Boolean(normalizedConversationQuery && searchState.query !== normalizedConversationQuery);

  useEffect(() => {
    setVisibleConversationCount(20);
    if (!normalizedConversationQuery) {
      setSearchState({ query: "", matches: [], error: null });
      return;
    }
    if (!onSearchMessages) {
      setSearchState({ query: normalizedConversationQuery, matches: [], error: "Message history search is unavailable." });
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const matches = await onSearchMessages(normalizedConversationQuery, controller.signal);
        if (!controller.signal.aborted) setSearchState({ query: normalizedConversationQuery, matches, error: null });
      } catch (error) {
        if (!controller.signal.aborted) setSearchState({
          query: normalizedConversationQuery, matches: [],
          error: error instanceof Error ? error.message : "Unable to search messages.",
        });
      }
    }, 200);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [normalizedConversationQuery, onSearchMessages, conversations, groupConversations]);
  const [visibleDubCount, setVisibleDubCount] = useState(20);
  const [isShareMenuOpen, setIsShareMenuOpen] = useState(false);
  const [shareQuery, setShareQuery] = useState("");
  const [shareCategory, setShareCategory] = useState<"dubs" | "vocals" | "stems">("dubs");
  const [shareFormat, setShareFormat] = useState<"single" | "pack">("single");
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
    // A route update from our own row must retain its tab and focus target.
    if (pendingSelection.current !== initialBuddyId) {
      returnTargetRef.current = null;
      if (defaultBuddyId) setListView("conversations");
    }
    pendingSelection.current = null;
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
  const matchesFriend = (buddy: Buddy, query: string) =>
    `${buddy.displayName} ${buddy.username}`.toLocaleLowerCase().includes(query);
  const filteredBuddies = buddies.filter((buddy) => matchesFriend(buddy, friendQuery.trim().toLocaleLowerCase()))
    .sort((left, right) => Number(Boolean(right.unread)) - Number(Boolean(left.unread)));
  const messageMatches = new Map(searchState.query === normalizedConversationQuery
    ? searchState.matches.map((match) => [match.buddyId, match]) : []);
  const filteredGroups = groupConversations.filter((group) => !normalizedConversationQuery
    || messageMatches.has(`group:${group.id}`)
    || `${group.name} ${group.members.map((member) => `${member.displayName} ${member.username}`).join(" ")}`
      .toLocaleLowerCase().includes(normalizedConversationQuery));
  const filteredConversations = conversationBuddies.filter((buddy) => !normalizedConversationQuery
    || matchesFriend(buddy, normalizedConversationQuery) || messageMatches.has(buddy.id));
  const visibleBuddies = filteredBuddies.slice(0, visibleBuddyCount);
  const orderedConversations = [
    ...filteredGroups.map((group) => ({
      kind: "group" as const, group, unread: group.unread > 0,
      sentAt: group.messages.at(-1)?.sentAt,
    })),
    ...filteredConversations.map((buddy) => ({
      kind: "direct" as const, buddy, unread: Boolean(buddy.unread),
      sentAt: conversations.find((conversation) => conversation.buddyId === buddy.id)?.messages.at(-1)?.sentAt,
    })),
  ].sort((left, right) => Number(right.unread) - Number(left.unread)
    || (right.sentAt ? Date.parse(right.sentAt) : 0) - (left.sentAt ? Date.parse(left.sentAt) : 0));
  const visibleThreads = orderedConversations.slice(0, visibleConversationCount);
  const conversationCount = orderedConversations.length;
  const shareKind = shareCategory === "vocals" ? "vocal" : "dub";
  const shareNoun = shareCategory === "vocals" ? "vocals" : "dubs";
  const sharingPacks = shareCategory === "stems" || shareFormat === "pack";
  const categoryTracks = shareableDubs.filter((dub) => (dub.mediaKind ?? "dub") === shareKind);
  const filteredDubs = categoryTracks.filter((dub) =>
    (dub.distribution !== "alist" || selectedBuddy?.aListApproved === true)
    && [dub.title, dub.artist].some((value) => value.toLocaleLowerCase().includes(shareQuery.trim().toLocaleLowerCase())),
  );
  const visibleDubs = filteredDubs.slice(0, visibleDubCount);
  const filteredPacks = (shareCategory === "stems" ? shareableStemBundles : shareablePacks.filter((pack) => pack.kind === shareKind)).filter((pack) => pack.status === "published"
    && (pack.distribution !== "alist" || selectedBuddy?.aListApproved)
    && [pack.title, pack.description].some((value) => value.toLocaleLowerCase().includes(shareQuery.trim().toLocaleLowerCase())));
  const visiblePacks = filteredPacks.slice(0, visibleDubCount);
  const pickerLabel = shareCategory === "stems" ? "Share Stems/Presets" : shareCategory === "vocals" ? "Vocals available to share" : "My Dubs available to share";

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
    pendingSelection.current = buddyId;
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
      if (target?.isConnected && target.getClientRects().length > 0) {
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: "nearest" });
      } else listsRef.current?.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')?.focus({ preventScroll: true });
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
      } else {
        setShareFailed(true);
      }
    } finally {
      setSharing(false);
    }
  }

  const visibility = useAsyncSubmission("Could not change your online visibility.");
  const connectionBadge = chatConnectionStatus === "connected" && onPresenceChange && sharePresence !== undefined ? (
    <Button className="messenger__presence" size="small" variant="tertiary"
      aria-label="Show me online to mutual friends" aria-pressed={sharePresence}
      title={sharePresence ? "Appear offline to mutual friends" : "Show me online to mutual friends"}
      disabled={visibility.pending} aria-busy={visibility.pending}
      onClick={() => void visibility.run(() => onPresenceChange(!sharePresence))}>
      <Badge dot variant={sharePresence ? "audio" : "default"}>{sharePresence ? "Live" : "Hidden"}</Badge>
    </Button>
  ) : (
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
            <div className="messenger__sidebar-header">
            <div className="messenger__sidebar-head"><h2>Friends</h2><Badge>{buddies.length}</Badge></div>
            <div className="messenger__list-search"><SearchField aria-label="Search friends" placeholder="Search friends"
              value={friendQuery} maxLength={200} onChange={(event) => { setFriendQuery(event.currentTarget.value); setVisibleBuddyCount(20); }} /></div>
            </div>
            <InfiniteScroll key={friendQuery.trim().toLocaleLowerCase()} className="messenger__friend-list" contentClassName="messenger__conversation-list"
              hasMore={visibleBuddies.length < filteredBuddies.length} itemCount={visibleBuddies.length} label="Friends"
              loadDirection="end" loading={false}
              onLoadMore={() => setVisibleBuddyCount((count) => Math.min(count + 20, filteredBuddies.length))}>
              {visibleBuddies.map((buddy) => <button key={buddy.id} type="button"
                aria-label={`Chat with ${buddy.displayName}`} aria-current={selectedBuddy?.id === buddy.id ? "true" : undefined}
                aria-describedby={buddy.unread ? `${listsId}-friend-${buddy.id}-unread` : undefined}
                className={`conversation-link messenger__friend${buddy.unread ? " conversation-link--unread" : ""}${selectedBuddy?.id === buddy.id ? " is-selected" : ""}`}
                onClick={(event) => selectConversation(buddy.id, event.currentTarget, "friends")}>
                <span className={`buddy-row__avatar buddy-row__avatar--${buddy.presence}`}>
                  <Avatar name={buddy.displayName} size="medium" src={buddy.avatarUrl} status={buddy.presence === "offline" ? "inactive" : "active"} />
                  <PresenceIndicator presence={buddy.presence} />
                </span>
                <span className="conversation-link__copy">
                  <strong title={buddy.displayName}>{buddy.displayName}{buddy.aListApproved && <AListBadge />}</strong>
                  <span>@{buddy.username}</span><span>{buddy.presence}</span>
                </span>
                {Boolean(buddy.unread) && <Badge variant="solid" className="messenger__unread" id={`${listsId}-friend-${buddy.id}-unread`}
                  aria-label={`${buddy.unread} unread messages`}>{buddy.unread}<span className="sr-only"> unread</span></Badge>}
              </button>)}
              {buddies.length === 0 && <p className="messenger__empty">No friends yet. Add friends from Friend List to start chatting.</p>}
              {buddies.length > 0 && filteredBuddies.length === 0 && <p className="messenger__empty">No matching friends.</p>}
            </InfiniteScroll>
            {onCreateGroup && <div className="messenger__friend-actions">
              <Button social variant="primary" leadingIcon={<Users aria-hidden="true" />} onClick={() => onCreateGroup()}>
                Create group
              </Button>
            </div>}
          </aside>
          <aside className="messenger__sidebar messenger__threads" id={`${listsId}-conversations`} role="tabpanel" aria-labelledby={`${listsId}-conversations-tab`}>
          <div className="messenger__sidebar-header">
          <div className="messenger__sidebar-head">
            {connectionBadge}
            <div className="messenger__tools" role="toolbar" aria-label="Messaging tools"><Button social
              aria-label="Start a conversation"
              className="app-icon-button"
              leadingIcon={<Plus />}
              onClick={onStartConversation}
              size="small"
              variant="tertiary"
            >
              <span className="sr-only">Start conversation</span>
            </Button>
            {onCreateGroup && <Button social className="messenger__new-group" size="small" variant="tertiary" aria-label="New group" title="New group"
              leadingIcon={<Users aria-hidden="true" />} onClick={() => onCreateGroup()} />}
            </div>
          </div>
          {visibility.error && <p role="alert">{visibility.error}</p>}
          <div className="messenger__list-search"><SearchField aria-label="Search messages" placeholder="Search messages"
            value={conversationQuery} maxLength={200} onChange={(event) => setConversationQuery(event.currentTarget.value)} /></div>
          </div>
          {searching && <p className="messenger__search-status" role="status">Searching message history…</p>}
          {!searching && normalizedConversationQuery && searchState.error
            && <p className="messenger__search-status" role="alert">{searchState.error}</p>}
          <InfiniteScroll
            key={normalizedConversationQuery}
            className="messenger__conversations"
            contentClassName="messenger__conversation-list"
            hasMore={visibleThreads.length < conversationCount}
            itemCount={visibleThreads.length + (normalizedConversationQuery ? 0 : groupInvitations.length)}
            label="Conversations"
            loadDirection="end"
            loading={false}
            onLoadMore={() => setVisibleConversationCount((count) => Math.min(count + 20, conversationCount))}
          >
            {!normalizedConversationQuery && groupInvitations.length > 0 && <section className="messenger__invitations" aria-label="Group invitations">
              <h2>Group invitations</h2>
              {groupInvitations.map((invite) => <GroupInvitationCard key={invite.id} invite={invite} onRespond={onRespondGroupInvitation} />)}
            </section>}
            {visibleThreads.map((thread) => {
              if (thread.kind === "group") {
                const { group } = thread;
                const match = messageMatches.get(`group:${group.id}`);
                const latest = match ? { ...match, unsent: false } : group.messages.at(-1);
                return <button type="button" className={`conversation-link conversation-link--group${thread.unread ? " conversation-link--unread" : ""}${selectedGroup?.id === group.id ? " is-selected" : ""}`}
                  key={`group:${group.id}`} aria-current={selectedGroup?.id === group.id ? "true" : undefined}
                  aria-describedby={thread.unread ? `${listsId}-group-${group.id}-unread` : undefined}
                  aria-label={`Open group conversation ${group.name}`} onClick={(event) => selectConversation(`group:${group.id}`, event.currentTarget, "conversations")}>
                  <span className="messenger__group-avatar" aria-hidden="true"><Users /></span>
                  <span className="conversation-link__copy"><span className="messenger__thread-title"><strong title={group.name}>{group.name}</strong><Badge variant={thread.unread ? "solid" : "accent"}>Group</Badge></span>
                    <span>{groupStatus(group)}</span>
                    <span>{latest?.unsent ? "This message was unsent." : latest?.text ?? (group.invitations.length ? "Waiting for friends to join" : "Start the conversation")}</span>
                    {latest && <time dateTime={latest.sentAt}>{formatLocalTimestamp(latest.sentAt)}</time>}
                  </span>{thread.unread && <Badge variant="solid" className="messenger__unread" id={`${listsId}-group-${group.id}-unread`}
                    aria-label={`${group.unread} unread messages`}>{group.unread}<span className="sr-only"> unread</span></Badge>}
                </button>;
              }
              const { buddy } = thread;
              const conversation = conversations.find(
                (item) => item.buddyId === buddy.id,
              );
              const match = messageMatches.get(buddy.id);
              const latest = match ? { ...match, unsent: false } : conversation?.messages.at(-1);
              return (
                <button
                  aria-current={selectedBuddy?.id === buddy.id ? "true" : undefined}
                  aria-label={`Open conversation with ${buddy.displayName}`}
                  aria-describedby={thread.unread ? `${listsId}-direct-${buddy.id}-unread` : undefined}
                  className={`conversation-link${thread.unread ? " conversation-link--unread" : ""}${selectedBuddy?.id === buddy.id ? " is-selected" : ""}`}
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
                    <strong title={buddy.displayName}>{buddy.displayName}{buddy.aListApproved && <AListBadge />}</strong>
                    <span>{latest?.unsent ? "This message was unsent." : latest?.text ?? "Start a conversation"}</span>
                    {latest && <time dateTime={latest.sentAt}>{formatLocalTimestamp(latest.sentAt)}</time>}
                  </span>
                  {thread.unread && <Badge variant="solid" className="messenger__unread" id={`${listsId}-direct-${buddy.id}-unread`}
                    aria-label={`${buddy.unread} unread messages`}>{buddy.unread}<span className="sr-only"> unread</span></Badge>}
                </button>
              );
            })}
            {normalizedConversationQuery && !searching && !searchState.error && conversationCount === 0
              && <p className="messenger__empty">No matching conversations or messages.</p>}
            {!normalizedConversationQuery && conversationBuddies.length === 0 && groupConversations.length === 0 && <p className="messenger__empty">No conversations yet. Choose someone from Friends to start chatting.</p>}
          </InfiniteScroll>
          </aside>
        </div>}

        {selectedBuddy ? (
          <Dropzone label={`Drop audio files to send to ${selectedBuddy.displayName}`}
            accept={AUDIO_ACCEPT.split(",")} maxSizeBytes={MAX_AUDIO_BYTES} disabled={!onDropFiles || selectedGroup?.archived}
            onFiles={(files) => onDropFiles?.(selectedBuddy.id, files)}
            showError={false} onIssues={(issues) => onDropError?.(issues.map((issue) => issue.message).join(" "))}>
          <div className="chat-panel">
            <header className="chat-panel__header">
              {!conversationOnly && <Button className="messenger__back" aria-label={`Back to ${listView === "friends" ? "Friends" : "Conversations"}`}
                leadingIcon={<Undo aria-hidden="true" />} size="small" variant="tertiary" onClick={returnToLists} />}
              <button aria-label={selectedGroup ? "Group details" : `View ${selectedBuddy.displayName}'s profile`} className="buddy-row__avatar" onClick={() => selectedGroup ? onGroupDetails?.(selectedGroup.id) : onOpenProfile(selectedBuddy.username)} type="button">
                {selectedGroup ? <span className="messenger__group-avatar" aria-hidden="true"><Users /></span>
                  : <Avatar name={selectedBuddy.displayName} size="small" src={selectedBuddy.avatarUrl} />}
              </button>
              <div>
                <button className="text-button conversation-link__profile" onClick={() => selectedGroup ? onGroupDetails?.(selectedGroup.id) : onOpenProfile(selectedBuddy.username)} ref={conversationProfileRef} type="button"><strong>{selectedBuddy.displayName}{!selectedGroup && selectedBuddy.aListApproved && <AListBadge />}</strong></button>
                <span>
                  {selectedGroup ? <><Badge>Group</Badge>{groupStatus(selectedGroup)}</> : <><PresenceIndicator presence={selectedBuddy.presence} />{selectedBuddy.presence}</>}
                </span>
              </div>
              <span className="chat-panel__connection">{connectionBadge}</span>
              <div className="messenger__tools" role="toolbar" aria-label="Conversation tools">{onOpenConversationWindow && <Button variant="tertiary" size="small"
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
              {!selectedGroup && onCreateGroup && <Button social size="small" variant="secondary" aria-label={`Add people to conversation with ${selectedBuddy.displayName}`} title={`Add people to conversation with ${selectedBuddy.displayName}`}
                leadingIcon={<Plus aria-hidden="true" />} onClick={() => onCreateGroup(selectedBuddy.id)} />}
              {selectedGroup && !selectedGroup.archived && selectedGroup.creatorId === currentUserId && onInviteGroup &&
                <Button social size="small" variant="secondary" aria-label="Add people to this conversation" title="Add people"
                  leadingIcon={<Plus aria-hidden="true" />} onClick={() => onInviteGroup(selectedGroup.id)} />}
              </div>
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
              loadDirection="start"
              loading={loadingOlder}
              onLoadMore={loadOlderMessages}
              role="log"
              scrollToBottomKey={selectedConversation?.messages.at(-1)?.id}
            >
              {selectedGroup && !selectedGroup.archived && (selectedGroup.members.length === 1 || selectedGroup.messages.length === 0) && <section className="messenger__group-welcome" aria-label="About this group">
                <Users aria-hidden="true" />
                <h2>{selectedGroup.members.length === 1 ? "Only you have joined" : "Start your conversation"}</h2>
                <p>{selectedGroup.invitations.length ? `${selectedGroup.invitations.length} invitations waiting for a response. Friends can read this conversation after accepting. Write a welcome while you wait.` : "Say hello, share a track, or invite more friends to join you."}</p>
                {onGroupDetails && <Button social variant="secondary" size="small" onClick={() => onGroupDetails(selectedGroup.id)}>Manage invitations</Button>}
              </section>}
              {(selectedConversation?.messages ?? []).map((chatMessage, index, messages) => {
                const day = new Date(chatMessage.sentAt);
                const previous = messages[index - 1];
                const startsDay = !previous || new Date(previous.sentAt).toDateString() !== day.toDateString();
                const sharedDub = chatMessage.dubId
                  ? dubs.find((dub) => dub.id === chatMessage.dubId)
                  : undefined;
                const sharedPack = chatMessage.packId
                  ? packs.find((pack) => pack.id === chatMessage.packId)
                  : undefined;
                return (
                  <Fragment key={chatMessage.id}>
                  {startsDay && Number.isFinite(day.getTime()) && <time className="chat-day" dateTime={chatMessage.sentAt}>
                    {day.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}
                  </time>}
                  <div className={`chat-message chat-message--${chatMessage.sender}`}>
                    <div className="chat-message__row">
                      {chatMessage.sender === "you" && (
                        <div className="chat-message__meta">
                          {!chatMessage.unsent && !selectedGroup?.archived && onUnsendMessage && (
                            <Button
                              aria-label="Unsend message" title="Unsend message"
                              className="chat-message__unsend"
                              leadingIcon={<Undo aria-hidden="true" />}
                              onClick={() => void onUnsendMessage(selectedBuddy.id, chatMessage.id)}
                              size="small"
                              variant="tertiary"
                            />
                          )}
                          <time dateTime={chatMessage.sentAt}>
                            {formatLocalTimestamp(chatMessage.sentAt)}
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
                            <DubPackCard pack={sharedPack} variant="message" likedDubIds={likedDubIds} autoScrollPlaylist={false}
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
                            {![`Shared a dub: ${sharedDub.title}`, `Shared a vocal: ${sharedDub.title}`, `Shared a track: ${sharedDub.title}`].includes(chatMessage.text) && <p>{chatMessage.text}</p>}
                            <DubCard dub={sharedDub} variant="message" onPlay={onPlaySingle ?? onPlay} onDownload={onDownload}
                              onOpenProfile={onOpenProfile} onOpenDub={onOpenSharedDub ? (dub) => onOpenSharedDub(selectedBuddy.id, dub) : undefined}
                              isCurrentTrack={nowPlayingId === sharedDub.id} isPlaying={nowPlayingId === sharedDub.id && isPlaying}
                              currentTimeSeconds={currentTimeSeconds} durationSeconds={durationSeconds} playbackError={playbackError}
                              onSeek={onSeek} onSeekProgress={onSeekProgress} volume={volume} onVolumeChange={onVolumeChange}
                              shuffle={shuffle} repeat={repeat} onPrevious={onPrevious} onNext={onNext}
                              onShuffleChange={onShuffleChange} onRepeatChange={onRepeatChange} />
                          </div>
                        ) : (
                          <p>{chatMessage.text}</p>
                        )}
                      </div>
                    </div>
                    {chatMessage.sender === "them" && (
                      <time dateTime={chatMessage.sentAt}>
                        {formatLocalTimestamp(chatMessage.sentAt)}
                      </time>
                    )}
                  </div>
                  </Fragment>
                );
              })}
            </InfiniteScroll>

            <div className="chat-composer-section" ref={shareMenuRef}>
              {conversationNotice}
              {selectedGroup?.archived && <p role="status">This group is archived. You can read its history, but cannot send messages.</p>}
              {messageSubmission.pending && <p className="chat-panel__submission" role="status">Sending to {sendingTo?.name}…</p>}
              {messageSubmission.error && sendingTo?.id === selectedBuddy.id && (
                <p className="chat-panel__submission chat-panel__submission--error" role="alert">{messageSubmission.error}</p>
              )}
              <ChatComposer
              readOnly={selectedGroup?.archived}
              disabled={messageSubmission.pending || selectedGroup?.archived}
              onChange={(value) => setDrafts((current) => ({ ...current, [selectedBuddy.id]: value }))}
              onSubmit={submitMessage}
              recipientName={selectedBuddy.displayName}
              value={message}
              actions={<ActionMenu social={!isShareMenuOpen} key={selectedBuddy.id} label="Share media" icon={<Link />} disabled={selectedGroup?.archived}
                activeMediaKind={isShareMenuOpen ? (shareCategory === "stems" ? "stems-presets" : shareKind) : undefined}
                items={[
                  { id: "dubs", label: "Dubs", mediaKind: "dub", icon: <Disc3 /> },
                  { id: "vocals", label: "Vocals", mediaKind: "vocal", icon: <Microphone /> },
                  { id: "stems", label: "Stems/Presets", mediaKind: "stems-presets", icon: <AudioLines /> },
                ]} onSelect={(id, trigger) => {
                  shareMenuTriggerRef.current = trigger;
                  setShareCategory(id === "vocals" ? "vocals" : id === "stems" ? "stems" : "dubs");
                  setShareFormat("single"); setShareQuery(""); setVisibleDubCount(20); setIsShareMenuOpen(true);
                  if (!mobile) requestAnimationFrame(() => shareMenuRef.current?.querySelector<HTMLInputElement>(".chat-composer-section__search input")?.focus({ preventScroll: true }));
                }} />}
            />
              {isShareMenuOpen && (
                <SharePickerContainer id={shareMenuId} mobile={mobile} label={pickerLabel} onClose={() => setIsShareMenuOpen(false)}>
                  <div className="chat-composer-section__toolbar">
                    <strong>{shareCategory === "stems" ? "Stems/Presets" : shareCategory === "vocals" ? "Your Vocals" : "Your Dubs"}</strong>
                    {onUploadNew && <Button actionDomain="general" size="small" variant="primary" leadingIcon={<Upload />}
                      onClick={() => {
                        if (onUploadNew(selectedBuddy.id, shareCategory === "stems" ? "stems-presets" : shareKind, sharingPacks ? "pack" : "single") !== false) setIsShareMenuOpen(false);
                      }}>Upload New</Button>}
                  </div>
                  {shareCategory !== "stems" && <CollectionTabs actionDomain={shareKind} className="chat-composer-section__tabs" label="Files or packs"
                    selectedId={`${shareMenuId}-${shareFormat}`} onSelect={(id) => { setShareFormat(id === `${shareMenuId}-pack` ? "pack" : "single"); setVisibleDubCount(20); }}
                    tabs={[
                      { id: `${shareMenuId}-single`, label: shareCategory === "vocals" ? "Vocals" : "Dubs", icon: <ListMusic />, panelId: `${shareMenuId}-results` },
                      { id: `${shareMenuId}-pack`, label: "Packs", icon: <FolderOpen />, panelId: `${shareMenuId}-results` },
                    ]} />}
                  <div className="chat-composer-section__popover-header">
                    <SearchField
                      aria-label={sharingPacks ? shareCategory === "stems" ? "Search bundles to share" : "Search packs to share" : shareCategory === "vocals" ? "Search vocals to share" : "Search My Dubs to share"}
                      className="chat-composer-section__search"
                      onChange={(event) => { setShareQuery(event.currentTarget.value); setVisibleDubCount(20); }}
                      placeholder={sharingPacks ? shareCategory === "stems" ? "Search bundles" : "Search packs" : `Search ${shareNoun}`}
                      value={shareQuery}
                    />
                  </div>
                  {shareFailed && <p className="chat-composer-section__empty" role="alert">Could not send this {shareKind}. Check the notification and try again.</p>}
                  <div id={`${shareMenuId}-results`} role={shareCategory === "stems" ? undefined : "tabpanel"}
                    aria-labelledby={shareCategory === "stems" ? undefined : `${shareMenuId}-${shareFormat}`}>
                  <InfiniteScroll key={`${shareCategory}-${shareFormat}`}
                    className="chat-composer-section__list"
                    contentClassName="chat-composer-section__results"
                    hasMore={sharingPacks ? visiblePacks.length < filteredPacks.length : visibleDubs.length < filteredDubs.length}
                    itemCount={sharingPacks ? visiblePacks.length : visibleDubs.length}
                    label={sharingPacks ? "Packs and bundles" : shareCategory === "vocals" ? "Vocals" : "Dubs"}
                    loadDirection="end"
                    loading={false}
                    onLoadMore={() => setVisibleDubCount((count) => Math.min(count + 20, sharingPacks ? filteredPacks.length : filteredDubs.length))}
                  >
                    {sharingPacks ? visiblePacks.map((pack) => <CompactDubPackCard key={pack.id} pack={pack} onOpenProfile={onOpenProfile}
                      action={onSendPack && <Button social actionDomain="general" size="small" variant="primary" aria-label={`Share ${pack.title}`} leadingIcon={<Link />} onClick={() => {
                        if (selectedGroup) { setGroupSharingPack(pack); setConfirmGroupAccess(false); }
                        else if (selectedDirect) setSharingPack({ pack, buddy: selectedDirect });
                        setIsShareMenuOpen(false);
                      }}>{shareCategory === "stems" ? "Share bundle" : "Share pack"}</Button>} />) : visibleDubs.map((dub) => {
                      const shared = dub.sharedBuddyIds?.includes(selectedBuddy.id) ?? false;
                      return (
                        <CompactDubCard
                          key={dub.id}
                          dub={dub}
                          onOpenProfile={onOpenProfile}
                          shared={shared}
                          action={<Button social
                            actionDomain="general"
                            aria-label={`Share ${dub.title}${shared ? " again" : ""} with ${selectedBuddy.displayName}`}
                            disabled={sharing}
                            leadingIcon={shared ? undefined : <Link />}
                            onClick={() => void shareDub(dub)}
                            size="small"
                            variant="primary"
                          >{shared ? "Share again" : "Share"}</Button>}
                        />
                      );
                    })}
                    {(sharingPacks ? filteredPacks.length === 0 : filteredDubs.length === 0) && (
                      <p className="chat-composer-section__empty">{sharingPacks ? shareCategory === "stems" ? "No saved bundles match." : "No packs match your search." : `No ${shareNoun} match your search.`} {onUploadNew && "Upload New to send something privately to this conversation."}</p>
                    )}
                  </InfiniteScroll>
                  </div>
                </SharePickerContainer>
              )}
            </div>

          </div>
          </Dropzone>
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
          return sent;
        }} />}
      {groupSharingPack && selectedGroup && onSendPack && <Modal isOpen className="group-conversation-dialog" title={`Share ${groupSharingPack.kind === "stems-presets" ? "bundle" : "pack"} with group`} onClose={() => groupSubmission.requestClose(() => setGroupSharingPack(null))}>
        <CompactDubPackCard pack={groupSharingPack} />
        <p>Send to all {selectedGroup.members.length} current members of {selectedGroup.name}. Pending invitees are not recipients.</p>
        {groupSharingPack.distribution === "private" && <label><input type="checkbox" checked={confirmGroupAccess} disabled={groupSubmission.pending}
          onChange={(event) => setConfirmGroupAccess(event.currentTarget.checked)} />Grant all current group members access to all current files in this private {groupSharingPack.kind === "stems-presets" ? "bundle" : "pack"}.</label>}
        {groupSubmission.error && <p role="alert">{groupSubmission.error}</p>}
        <Button disabled={groupSubmission.pending} variant="secondary" onClick={() => setGroupSharingPack(null)}>Cancel</Button>
        <Button social actionDomain="general" disabled={groupSubmission.pending || (groupSharingPack.distribution === "private" && !confirmGroupAccess)} onClick={() => void groupSubmission.run(async () => {
          const sent = await onSendPack(`group:${selectedGroup.id}`, groupSharingPack, confirmGroupAccess);
          if (sent) setGroupSharingPack(null);
          return sent;
        })}>Send {groupSharingPack.kind === "stems-presets" ? "bundle" : "pack"} to group</Button>
      </Modal>}
    </div>
  );
}
