import { LikeContext } from "@craft/ui";
import { setReleaseLike } from "../services/packs";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from "react";
import {
  Friends,
  Download,
  Disc3,
  AudioLines,
  Microphone,
  Upload,
  Folder,
  FolderOpen,
  Bookmark,
  ListMusic,
  Queue,
  Search,
  Ticket,
  User,
  UserPlus,
  MessageCircle,
  Users,
} from "@craft/icons";
import {
  AppHeader,
  AppModeContext,
  type AppMode,
  type ModeChangeGuard,
  NotificationViewport,
  ThemeToggle,
  TutorialNavigationContext,
  TutorialActivityContext,
  useTutorialActivityChannel,
  type TutorialStep,
  type TutorialNavigationRequest,
  ArtistCard,
  AccountRegistrationForm,
  artistTypeDetails,
  type ArtistType,
  AccountRecoveryForm,
  AccountSettingsDialog,
  type AccountRecoveryMode,
  type AccountRecoveryValues,
  BuddyListTemplate,
  Button,
  DismissibleNotice,
  DashboardTemplate,
  DubManagementDialogs,
  DubUploadForm,
  EditProfileDialog,
  CreateGroupDialog,
  GroupDetailsDialog,
  PrivateDeliveryResult,
  FloatingWindow,
  WindowLayer,
  Workspace,
  workspaceWindows,
  ModalFooterOutlet,
  LatestDubsTemplate,
  HistoryNavigation,
  LibraryTemplate,
  MyDubsTemplate,
  MessengerTemplate,
  MobileNavigation,
  Modal,
  Navigation,
  ActivityWindows,
  ProfileTemplate,
  ShareDubDialog,
  SharePackDialog,
  canSharePack,
  SharedWithMeTemplate,
  shareDubToFriends,
  partitionDroppedFiles,
  AUDIO_ACCEPT,
  MAX_AUDIO_BYTES,
  createEmptyDubSearchFilters,
  getDubSearchFilterCount,
  DubSearch,
  DubSearchToolbar,
  useMobileLayout,
  trackFormat,
  type DubSearchFilters,
  type Dub,
  type DubPack,
  type NotificationMessage,
  type NavigationSection,
  type MediaKind,
  type ActiveWindowGroup,
  type PrivateDeliverySelection,
  type PublishedMedia,
  type GroupInvitation,
  type ConversationRecipient,
} from "@craft/ui";
import { DemoModeNotice } from "../components/DemoModeNotice";
import { Tutorials } from "../features/onboarding/Tutorials";
import { AListApplication } from "../components/AListApplication";
import { AppPlayer } from "../components/AppPlayer";
import { CommunityRail } from "../components/CommunityRail";
import { changeOnlineVisibility, railRequest } from "../hooks/useCommunityRail";
import { PackWorkspace } from "../components/PackWorkspace";
import { StemBundleUpload } from "../components/StemBundleUpload";
import { OwnedPackCard } from "../components/OwnedPackCard";
import { PackView } from "../components/PackView";
import { PackWindows, type PackWindowState } from "../components/PackWindows";
import { TrackWindow, type TrackWindowState } from "../components/TrackWindow";
import { useWindowWorkspace } from "../hooks/useWindowWorkspace";
import { downloadPack, packRequest, packTypeLabel } from "../services/packs";
import { PushSettings, removeDevicePushSubscription } from "../components/PushSettings";
import { useCommunity } from "../hooks/useCommunity";
import { useMemberSearch } from "../hooks/useMemberSearch";
import { useDubSearch } from "../hooks/useDubSearch";
import { usePlayerLayout } from "../hooks/usePlayerLayout";
import { useAppHistory } from "../hooks/useAppHistory";
import { useGlobalFileDropPrompt } from "../hooks/useGlobalFileDropPrompt";
import { externalDubUrl, returnToSharedDub, sharedReleaseReturnHash } from "../services/externalDubLinks";
import { downloadDubFile } from "../services/downloadDubFile";
import { useAccountLink } from "../hooks/useAccountLink";
import { requestPasswordReset, requestVerification, resetAccountPassword, verifyAccountEmail } from "../services/account";
import type { CommunitySection } from "../types/community";
import "./App.css";

const sectionLabels: Record<CommunitySection, string> = {
  dubs: "Dub Vault",
  "stems-presets-vault": "Stems/Presets Vault",
  vocals: "Vocal Vault",
  alist: "All A List Releases",
  "alist-dubs": "A List Dubs",
  "alist-stems-presets": "A List Stems/Presets",
  "alist-vocals": "A List Vocals",
  "my-dub-vault": "My Dub Vault",
  "my-stems-presets-vault": "My Stems/Presets Vault",
  "my-vocal-vault": "My Vocal Vault",
  "shared-with-me": "Dubs shared with you",
  "stems-presets": "Stems/Presets",
  "shared-vocals": "Vocals shared with you",
  "alist-application": "A-List Submission",
  buddies: "Friend List",
  "your-circle": "Your Circle",
  messenger: "Messenger",
  profile: "My Profile",
  library: "My Vaults",
  "my-dubs": "My Uploaded Dubs",
  "my-stems-presets": "My Uploaded Stems/Presets",
  "my-vocals": "My Uploaded Vocals",
  "all-uploads": "All Uploads",
  "full-library": "Full Library",
};

const sectionIcons: Record<CommunitySection, ReactNode> = {
  dubs: <Disc3 />,
  "stems-presets-vault": <AudioLines />,
  vocals: <Microphone />,
  alist: <Ticket />,
  "alist-dubs": <Ticket />,
  "alist-stems-presets": <Ticket />,
  "alist-vocals": <Ticket />,
  "my-dub-vault": <Bookmark />,
  "my-stems-presets-vault": <Bookmark />,
  "my-vocal-vault": <Bookmark />,
  "alist-application": <UserPlus />,
  buddies: <Friends />,
  "your-circle": <Users />,
  messenger: <MessageCircle />,
  profile: <User />,
  library: <Bookmark />,
  "shared-with-me": <Download />,
  "stems-presets": <AudioLines />,
  "shared-vocals": <Download />,
  "my-dubs": <ListMusic />,
  "my-stems-presets": <ListMusic />,
  "my-vocals": <ListMusic />,
  "all-uploads": <FolderOpen />,
  "full-library": <Queue />,
};

const sections = Object.keys(sectionLabels) as CommunitySection[];
const aListKinds: Partial<Record<CommunitySection, MediaKind>> = { "alist-dubs": "dub", "alist-stems-presets": "stems-presets", "alist-vocals": "vocal" };
const personalVaultKinds: Partial<Record<CommunitySection, MediaKind>> = { "my-dub-vault": "dub", "my-stems-presets-vault": "stems-presets", "my-vocal-vault": "vocal" };
const cre8LogoSrc = "/cre8-main-logo.png";

function isFeedDub(dub: Pick<Dub, "distribution" | "aListPublic">, aListFeed: boolean, approved: boolean, includePrivate = false): boolean {
  return aListFeed
    ? dub.distribution === "alist" && approved
    : dub.distribution === "worldwide" || (dub.distribution === "private" && includePrivate);
}

function getSectionFromHash(hash: string): CommunitySection {
  const section = hash.replace(/^#/, "").split("?")[0] as CommunitySection;
  const legacy: Partial<Record<string, CommunitySection>> = {
    "shared-samples": "stems-presets", samples: "stems-presets-vault", "my-samples": "my-stems-presets",
    "my-sample-vault": "my-stems-presets-vault", "alist-samples": "alist-stems-presets",
  };
  if (Object.hasOwn(legacy, section)) return legacy[section] ?? "dubs";
  if (section === "library") return "my-dub-vault";
  return sections.includes(section) ? section : "dubs";
}

function createNavigationSections(unreadCount: number, counts: Partial<Record<CommunitySection, number>>, approved: boolean, mobile: boolean): NavigationSection[] {
  const groups: (Pick<NavigationSection, "mediaKind"> & { label: string; sections: CommunitySection[] })[] = [
    { label: "Dubs", mediaKind: "dub", sections: ["dubs", "shared-with-me", "my-dub-vault", "my-dubs"] },
    { label: "Vocals", mediaKind: "vocal", sections: ["vocals", "shared-vocals", "my-vocal-vault", "my-vocals"] },
    { label: "Stems/Presets", mediaKind: "stems-presets", sections: ["stems-presets", "my-stems-presets"] },
  ];
  const grouped = new Set([...groups.flatMap((group) => group.sections), "stems-presets-vault", "stems-presets", "my-stems-presets-vault", "my-stems-presets"]);
  groups.push({ label: "Your space", sections: ["all-uploads", ...sections.filter((section) => !["library", "alist", "all-uploads", "messenger"].includes(section) && (mobile || section !== "your-circle") && !aListKinds[section] && !grouped.has(section))] });
  const navigation: NavigationSection[] = groups.map((group) => ({
      label: group.label,
      mediaKind: group.mediaKind,
      icon: sectionIcons[group.sections[0]],
      items: [...group.sections, ...(approved && group.mediaKind === "dub" ? ["alist-dubs" as const]
        : approved && group.mediaKind === "vocal" ? ["alist-vocals" as const] : [])].map((section) => ({
        label: sectionLabels[section],
        displayLabel: group.mediaKind && ["dubs", "vocals"].includes(section) ? "Explore vault" : (section.startsWith("shared-") || section === "stems-presets") ? "Shared with you" : undefined,
        icon: section === "dubs" || section === "vocals" ? <Search /> : sectionIcons[section],
        href: `#${section}`,
        mediaKind: aListKinds[section] ?? personalVaultKinds[section] ?? group.mediaKind,
        variant: section === "alist" || aListKinds[section] ? "alist" as const : personalVaultKinds[section] ? "vaults" as const : (section.startsWith("shared-") || section === "stems-presets") ? "private" as const : undefined,
        badge: counts[section] !== undefined ? String(counts[section]) : section === "messenger" && unreadCount > 0 ? String(unreadCount) : undefined,
      })),
    }));
  navigation.splice(3, 0,
    { label: "Communication", items: [{ label: sectionLabels.messenger, displayLabel: "MESSENGER", icon: sectionIcons.messenger, href: "#messenger",
      badge: unreadCount > 0 ? String(unreadCount) : undefined }] },
  );
  return navigation;
}

interface PrivateDeliveryJob {
  id: string;
  ownerId: string;
  media: PublishedMedia;
  selection: Exclude<PrivateDeliverySelection, { mode: "none" }>;
  userIds: string[];
  sent: string[];
  failed: number;
  pending: boolean;
  groupId?: string;
  conversation?: ConversationRecipient;
}

export function App({ appStatus }: { appStatus?: ReactNode } = {}) {
  const accountLink = useAccountLink();
  const tutorialActivity = useTutorialActivityChannel();
  const tutorialOwner = useRef<string | undefined>(undefined);
  const persistedTutorialWorkspaces = useRef(new Map<string, string>());
  const pendingTutorialWorkspaceSave = useRef<{ ownerId: string; id: string; checkpoint: string } | null>(null);
  useEffect(() => tutorialActivity.subscribe((event) => {
    if (event.type === "workspace-save-requested" && event.subjectId && event.value && tutorialOwner.current) {
      if (persistedTutorialWorkspaces.current.get(event.subjectId) === event.value) {
        tutorialActivity.report({ type: "workspace-saved", subjectId: event.subjectId });
      } else {
        pendingTutorialWorkspaceSave.current = { ownerId: tutorialOwner.current, id: event.subjectId, checkpoint: event.value };
      }
    }
  }), [tutorialActivity]);
  const {
    state,
    chatConnectionStatus,
    communityRail,
    loading,
    error,
    notifications,
    activeNotifications,
    unreadNotificationCount,
    uploadProgress,
    uploadResults,
    reportUpload,
    dismissUploadResult,
    uploadError,
    notify,
    saveWindowWorkspace,
    restoreWindowTrack,
    mainPlayer,
    selectPlayerContext,
    pausePlayback,
    windowPlayback,
    dismissNotification,
    clearNotifications,
    markNotificationsRead,
    login,
    retryConnection,
    registerAccount,
    refreshAccount,
    updateAccount,
    clearSession,
    logout,
    downloadDub,
    updateDubPreview,
    togglePlayback,
    toggleSinglePlayback = togglePlayback,
    closePlayer,
    seekPlayback,
    seekPlaybackProgress,
    setVolume,
    setShuffle,
    setRepeat,
    playNextDub,
    playPreviousDub,
    playPack,
    activatePackQueue,
    activateWindowQueue,
    setWindowSettings,
    refreshCommunity,
    addDub,
    updateDub,
    deleteDub,
    revokeDubGrant,
    submitAListApplication,
    addBuddy,
    removeBuddy,
    markConversationRead,
    createGroupConversation,
    changeGroupConversation,
    loadOlderMessages,
    searchMessages,
    sendMessage,
    sendPackMessage,
    shareDubWithAListMember,
    unsendMessage,
    updateProfile,
    unreadCount,
  } = useCommunity(tutorialActivity.report);
  const groups = state.groupConversations ?? [];
  const [modeChoice, setModeChoice] = useState<{ ownerId: string; mode: AppMode } | null>(null);
  const mode: AppMode = modeChoice && modeChoice.ownerId === state.member?.id ? modeChoice.mode
    : state.windowWorkspace?.mode ?? (state.windowWorkspace?.workspaces?.length ? "explorer" : "simple");
  const simple = mode === "simple";
  const modeGuards = useRef(new Map<string, { current: ModeChangeGuard }>());
  const registerGuard = useCallback((id: string, guard: { current: ModeChangeGuard }) => {
    modeGuards.current.set(id, guard);
    return () => { modeGuards.current.delete(id); };
  }, []);
  const modeContext = useMemo(() => ({ mode, registerGuard }), [mode, registerGuard]);
  const [explorerIntroduction, setExplorerIntroduction] = useState(false);
  const [simplePack, setSimplePack] = useState<DubPack | null>(null);
  const [simpleDub, setSimpleDub] = useState<Dub | null>(null);
  function requestMode(next: AppMode) {
    const guards = [...modeGuards.current.values()].map((guard) => guard.current);
    if (uploadProgress || isUploadSubmitting || packJourneyBusy || guards.some((guard) => guard.busy)) {
      notify("Finish the current save or upload before switching modes.", "info"); return;
    }
    if (guards.length && !window.confirm("Close open dialogs and editors to switch modes? Unsaved edits and files not yet uploaded will be discarded. Saved content stays available.")) return;
    guards.forEach((guard) => guard.close());
    if (!state.member) return;
    setSimplePack(null); setSimpleDub(null); setExplorerIntroduction(false);
    setModeChoice({ ownerId: state.member.id, mode: next });
  }
  const groupInvitations = state.groupInvitations ?? [];
  const [groupSeed, setGroupSeed] = useState<string[] | null>(null);
  const [inviteOnly, setInviteOnly] = useState(false);
  const [groupDetailsId, setGroupDetailsId] = useState<string | null>(null);
  tutorialOwner.current = state.member?.id;
  const [activeSection, setActiveSection] = useState<CommunitySection>(() =>
    getSectionFromHash(window.location.hash),
  );
  const accessibleTracks = useMemo(() => [...state.dubs, ...(state.draftDubs ?? [])], [state.dubs, state.draftDubs]);
  const currentSimplePack = simplePack && state.packs.find((pack) => pack.id === simplePack.id);
  const currentSimpleDub = simpleDub && accessibleTracks.find((dub) => dub.id === simpleDub.id);
  useEffect(() => {
    if (loading) return;
    if (simplePack && !currentSimplePack) {
      setSimplePack(null); notify("This pack is no longer available.", "error");
    }
    if (simpleDub && !currentSimpleDub) {
      setSimpleDub(null); notify("This file is no longer available.", "error");
    }
  }, [loading, simplePack, currentSimplePack, simpleDub, currentSimpleDub, notify]);
  const [profileUsername, setProfileUsername] = useState(() => new URLSearchParams(window.location.hash.split("?")[1]).get("user") ?? "");
  const [chatBuddyId, setChatBuddyId] = useState(() => {
    const params = new URLSearchParams(window.location.hash.split("?")[1]);
    return params.get("group") ? `group:${params.get("group")}` : params.get("buddy") ?? "";
  });
  const [chatNavigationKey, setChatNavigationKey] = useState(0);
  const [conversationWindows, setConversationWindows] = useState<{ buddyId: string; openRequest: number; groupWith?: { id: string; request: number } }[]>([]);
  const [windowUpload, setWindowUpload] = useState(false);
  const tutorialNavigationInProgress = useRef(false);
  const editorOriginRef = useRef<CommunitySection | null>(null);
  const history = useAppHistory(() => {
    const section = getSectionFromHash(window.location.hash);
    const params = new URLSearchParams(window.location.hash.split("?")[1]);
    // Clear the departing discovery search in the same update as navigation.
    if (section !== activeSection && (vaultKind || aListView)) {
      setSearchQuery("");
      setDubSearchFilters(createEmptyDubSearchFilters());
    }
    if (!tutorialNavigationInProgress.current && !windowUpload && (isUploadOpen || stemUpload)) {
      editorOriginRef.current = null;
      clearEditor();
    }
    setActiveSection(section);
    setProfileUsername(section === "profile" ? params.get("user") ?? "" : "");
    setChatBuddyId(section === "messenger" ? params.get("group") ? `group:${params.get("group")}` : params.get("buddy") ?? "" : "");
    setChatNavigationKey((key) => key + 1);
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [feedFilters, setFeedFilters] = useState<DubSearchFilters>(createEmptyDubSearchFilters);
  const [stemsPresetsFilters, setStemsPresetsFilters] = useState<DubSearchFilters>(createEmptyDubSearchFilters);
  const [vocalFilters, setVocalFilters] = useState<DubSearchFilters>(createEmptyDubSearchFilters);
  const [aListFilters, setAListFilters] = useState<DubSearchFilters>(createEmptyDubSearchFilters);
  const aListView = activeSection === "alist" || aListKinds[activeSection] !== undefined;
  const personalVaultKind = personalVaultKinds[activeSection];
  const vaultKind = aListKinds[activeSection] ?? (activeSection === "vocals" ? "vocal" : activeSection === "stems-presets-vault" ? "stems-presets" : activeSection === "dubs" ? "dub" : undefined);
  const dubSearchFilters = aListView ? aListFilters : activeSection === "vocals" ? vocalFilters : activeSection === "stems-presets-vault" ? stemsPresetsFilters : feedFilters;
  const setDubSearchFilters = aListView ? setAListFilters : activeSection === "vocals" ? setVocalFilters : activeSection === "stems-presets-vault" ? setStemsPresetsFilters : setFeedFilters;
  const dubSearch = useDubSearch(searchQuery, dubSearchFilters, (Boolean(vaultKind) || aListView) && (!aListView || state.member?.aListApproved === true), aListView ? "alist" : "worldwide", vaultKind);
  const isDubSearchActive = Boolean(searchQuery.trim() || getDubSearchFilterCount(dubSearchFilters));
  const [memberSearchQuery, setMemberSearchQuery] = useState("");
  const { members: memberSearchResults, isSearching: isSearchingMembers } = useMemberSearch(memberSearchQuery);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [uploadSeedFile, setUploadSeedFile] = useState<File | null>(null);
  const [uploadSeedFiles, setUploadSeedFiles] = useState<File[]>([]);
  const [packSeedFiles, setPackSeedFiles] = useState<File[]>([]);
  const [stemSeedFiles, setStemSeedFiles] = useState<File[]>([]);
  const [uploadPickerOpen, setUploadPickerOpen] = useState(false);
  const uploadPickerTrigger = useRef<HTMLElement | null>(null);
  const [stemUpload, setStemUpload] = useState<{ recipient: string; conversation?: ConversationRecipient } | null>(null);
  const [uploadFormDirty, setUploadFormDirty] = useState(false);
  const [ownedMediaResultCount, setOwnedMediaResultCount] = useState(0);
  const [ownedPackList, setOwnedPackList] = useState<{ username: string; packs: DubPack[] } | null>(null);
  const [ownedPacksLoading, setOwnedPacksLoading] = useState(true);
  const [ownedPacksError, setOwnedPacksError] = useState("");
  const [ownedPacksAttempt, setOwnedPacksAttempt] = useState(0);
  const refreshOwnedPacks = useCallback(() => setOwnedPacksAttempt((attempt) => attempt + 1), []);
  const isOwnedUploadsSection = activeSection === "my-dubs" || activeSection === "my-stems-presets"
    || activeSection === "my-vocals" || activeSection === "all-uploads";
  useEffect(() => {
    const username = state.member?.username;
    if (!username) {
      setOwnedPackList(null);
      setOwnedPacksLoading(false);
      setOwnedPacksError("");
      return;
    }
    if (!isOwnedUploadsSection) return;
    const controller = new AbortController();
    setOwnedPacksLoading(true);
    setOwnedPacksError("");
    void packRequest<{ packs: DubPack[] }>("/api/packs", "GET", undefined, controller.signal).then(({ packs }) => {
      if (!controller.signal.aborted) setOwnedPackList({ username, packs: packs.filter((pack) => pack.ownerUsername === username) });
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) {
        setOwnedPackList(null);
        setOwnedPacksError(failure instanceof Error ? failure.message : "Packs could not be loaded.");
      }
    }).finally(() => {
      if (!controller.signal.aborted) setOwnedPacksLoading(false);
    });
    return () => controller.abort();
  }, [state.member?.username, ownedPacksAttempt, isOwnedUploadsSection]);
  const uploadsUsername = state.member?.username;
  const ownedPacks = ownedPackList && ownedPackList.username === uploadsUsername
    ? ownedPackList.packs
    : uploadsUsername ? state.packs.filter((pack) => pack.status === "published" && pack.ownerUsername === uploadsUsername) : [];
  const [allUploadsFilters, setAllUploadsFilters] = useState<DubSearchFilters>(() => ({
    ...createEmptyDubSearchFilters(), distributions: ["worldwide", "private", "alist"],
  }));
  const [allUploadsQuery, setAllUploadsQuery] = useState("");
  const [ownedVaultQuery, setOwnedVaultQuery] = useState({ dub: "", vocal: "" });
  const [ownedVaultFilters, setOwnedVaultFilters] = useState(() => {
    const defaults: DubSearchFilters = { ...createEmptyDubSearchFilters(), distributions: ["worldwide", "private", "alist"] };
    return { dub: defaults, vocal: defaults };
  });
  const allUploadsKind = allUploadsFilters.mediaKind ?? "all";
  const isAllUploads = activeSection === "all-uploads";
  const isMyVocals = activeSection === "my-vocals";
  const isMyStemsPresets = activeSection === "my-stems-presets";
  const ownedMediaKind = isAllUploads ? allUploadsKind === "all" ? undefined : allUploadsKind : isMyVocals ? "vocal" : isMyStemsPresets ? "stems-presets" : "dub";
  const ownedMediaTitle = sectionLabels[isAllUploads ? "all-uploads" : isMyVocals ? "my-vocals" : isMyStemsPresets ? "my-stems-presets" : "my-dubs"];
  const [uploadMediaKind, setUploadMediaKind] = useState<"dub" | "vocal">("dub");
  const [createPack, setCreatePack] = useState(false);
  const [pendingPackDub, setPendingPackDub] = useState<Dub | null>(null);
  const [pendingEditPack, setPendingEditPack] = useState<DubPack | null>(null);
  const [uploadMode, setUploadMode] = useState<"dub" | "pack">("dub");
  const [packJourneyBusy, setPackJourneyBusy] = useState(false);
  const [packJourneyDirty,  setPackJourneyDirty] = useState(false);
  const [uploadPackMounted, setUploadPackMounted] = useState(false);
  const [packJourneyRequest, setPackJourneyRequest] = useState(0);
  const [packHeading, setPackHeading] = useState("");
  const [packJourneyKind, setPackJourneyKind] = useState<"dub" | "stems-presets" | "vocal" | undefined>(undefined);
  const [profileWindows, setProfileWindows] = useState<{ username: string; openRequest: number; groupWith?: { id: string; request: number } }[]>([]);
  const [packWindows, setPackWindows] = useState<PackWindowState[]>([]);
  const [trackWindows, setTrackWindows] = useState<TrackWindowState[]>([]);
  const [windowStack, setWindowStack] = useState<string[]>([]);
  const [activeWindowGroup, setActiveWindowGroup] = useState<ActiveWindowGroup | null>(null);
  const [groupTracklists, setGroupTracklists] = useState<Record<string, string>>({});
  const raiseWindow = useCallback((id: string) => setWindowStack((current) =>
    current[current.length - 1] === id ? current : [...current.filter((entry) => entry !== id), id]), []);
  const dropWindow = useCallback((id: string) => setWindowStack((current) =>
    current.includes(id) ? current.filter((entry) => entry !== id) : current), []);
  const [isUploadSubmitting, setIsUploadSubmitting] = useState(false);
  const [publishedDub, setPublishedDub] = useState<Dub | null>(null);
  const [deliveryJobs, setDeliveryJobs] = useState<PrivateDeliveryJob[]>([]);
  const runningDeliveries = useRef(new Set<string>());
  const deliveryOwner = useRef(state.member?.id);
  deliveryOwner.current = state.member?.id;
  useEffect(() => { setDeliveryJobs([]); }, [state.member?.id]);
  const [editingDub, setEditingDub] = useState<Dub | null>(null);
  const [deletingDub, setDeletingDub] = useState<Dub | null>(null);
  const [uploadConversation, setUploadConversation] = useState<ConversationRecipient | null>(null);
  const [sharingDub, setSharingDub] = useState<{ dub: Dub; failedIds?: string[]; sentIds?: string[] } | null>(null);
  const [sharingPack, setSharingPack] = useState<DubPack | null>(null);
  const [isProfileEditOpen, setIsProfileEditOpen] = useState(false);
  const [isAccountSettingsOpen, setIsAccountSettingsOpen] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState<AccountRecoveryMode | null>(null);
  const [tutorialsOwner, setTutorialsOwner] = useState<string | null>(null);
  const registrationArtist = useRef<ArtistType | null>(null);
  const [signupJourney, setSignupJourney] = useState<{
    ownerId: string; artistType: ArtistType; sharedHref: string | null; started: boolean; ended: boolean;
  } | null>(null);
  const [tutorialNavigation, setTutorialNavigation] = useState<(Omit<TutorialNavigationRequest, "ready"> & { destination: CommunitySection }) | null>(null);
  const tutorialUpload = useRef(false);
  const [uploadOpenRequest, setUploadOpenRequest] = useState(0);
  const [tutorialStep, setTutorialStep] = useState<TutorialStep | null>(null);
  const [isStartConversationOpen, setIsStartConversationOpen] = useState(false);
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginPending, setLoginPending] = useState(false);
  const loginBusy = useRef(false);
  const [inviteToken, setInviteToken] = useState(() => {
    const [route, query] = location.hash.split("?");
    return route === "#invite" ? new URLSearchParams(query).get("token") ?? "" : "";
  });
  const [isRegistering, setIsRegistering] = useState(() => location.hash.split("?")[0] === "#invite");
  const [inviteStatus, setInviteStatus] = useState<"checking" | "valid" | "invalid" | "error">("checking");
  const mobile = useMobileLayout();
  useEffect(() => {
    if (!inviteToken || state.member) return;
    const controller = new AbortController();
    void railRequest<{ valid: boolean }>(`/invite-status?token=${encodeURIComponent(inviteToken)}`, "GET", undefined, controller.signal)
      .then(({ valid }) => { if (!controller.signal.aborted) setInviteStatus(valid ? "valid" : "invalid"); },
        () => { if (!controller.signal.aborted) setInviteStatus("error"); });
    return () => controller.abort();
  }, [inviteToken, state.member?.id]);

  function clearSignupInvite() {
    setInviteToken("");
    if (location.hash.split("?")[0] === "#invite") window.history.replaceState(null, "", `${location.pathname}${location.search}`);
  }
  const [registrationError, setRegistrationError] = useState("");
  const [registrationPending, setRegistrationPending] = useState(false);
  const memberBuddyIds = useRef(new Map<string, string>());
  useEffect(() => { setPublishedDub(null); }, [state.member?.id]);
  useEffect(() => {
    setSignupJourney((current) => current && current.ownerId !== state.member?.id ? null : current);
    setPackWindows([]); setTrackWindows([]); setConversationWindows([]); setProfileWindows([]); setWindowStack([]);
    setSimplePack(null); setSimpleDub(null); setExplorerIntroduction(false);
    setActiveWindowGroup(null); setGroupTracklists({});
    setIsUploadOpen(false); setUploadPackMounted(false); setPackJourneyDirty(false); setPackJourneyBusy(false);
    setUploadFormDirty(false); setUploadPickerOpen(false); setStemUpload(null);
    setCreatePack(false); setPendingPackDub(null); setPendingEditPack(null); setUploadConversation(null);
    setIsAccountSettingsOpen(false); setIsProfileEditOpen(false);
    setTutorialNavigation(null); setTutorialStep(null); tutorialUpload.current = false;
    pendingTutorialWorkspaceSave.current = null;
    persistedTutorialWorkspaces.current = new Map((state.windowWorkspace?.workspaces ?? []).filter((entry) => entry.saved)
      .map((entry) => [entry.id, JSON.stringify({ title: entry.title, layout: entry.savedLayout })]));
  }, [state.member?.id]);

  const sharedDubs = state.dubs.filter((dub) => state.sharedDubIds.has(dub.id));
  const sharedDubCount = sharedDubs.filter((dub) => (dub.mediaKind ?? "dub") === "dub").length;
  const sharedVocalCount = sharedDubs.filter((dub) => dub.mediaKind === "vocal").length;
  const sharedMediaKind = activeSection === "shared-vocals" ? "vocal" : activeSection === "stems-presets" ? "stems-presets" : "dub";
  const approved = state.member?.aListApproved === true;
  const personalVaultTracks = useMemo(() => {
    const savedIds = new Set([...(state.library ?? []).map(({ dub }) => dub.id), ...state.likedDubIds]);
    return state.dubs.filter((dub) => savedIds.has(dub.id));
  }, [state.dubs, state.library, state.likedDubIds]);
  useEffect(() => {
    if (state.member && !registrationArtist.current) returnToSharedDub();
  }, [state.member?.id]);
  const vaultDubs = vaultKind ? state.dubs.filter((dub) => (dub.mediaKind ?? "dub") === vaultKind) : state.dubs;
  const vaultQuickTags = vaultKind ? [...new Set([
    ...vaultDubs.filter((dub) => isFeedDub(dub, aListView, approved, !aListView)),
    ...state.packs.filter((pack) => pack.kind === vaultKind && pack.status === "published" && isFeedDub(pack, aListView, approved, !aListView))
      .flatMap((pack) => pack.items.map(({ dub }) => dub)),
  ].flatMap((dub) => dub.tags ?? []).filter((tag) => tag.trim()))].sort((a, b) => a.localeCompare(b)) : undefined;
  const feedCount = state.dubs.filter((dub) => (dub.mediaKind ?? "dub") === "dub" && isFeedDub(dub, false, approved)).length;
  const vocalCount = state.dubs.filter((dub) => dub.mediaKind === "vocal" && isFeedDub(dub, false, approved)).length;
  const navigationSections = useMemo(
    () => createNavigationSections(unreadCount, {
      dubs: feedCount, vocals: vocalCount,
      "shared-with-me": sharedDubCount, "shared-vocals": sharedVocalCount,
      ...Object.fromEntries(Object.entries(aListKinds).map(([section, kind]) => [section, state.dubs.filter((dub) => (dub.mediaKind ?? "dub") === kind && isFeedDub(dub, true, approved)).length])),
      ...Object.fromEntries(Object.entries(personalVaultKinds).map(([section, kind]) => [section, personalVaultTracks.filter((dub) => (dub.mediaKind ?? "dub") === kind).length])),
    }, approved, mobile),
    [unreadCount, approved, mobile, sharedDubCount, feedCount, vocalCount, sharedVocalCount, state.dubs, personalVaultTracks],
  );
  const withNavigation = (item: NavigationSection["items"][number]) => ({ ...item, onClick: (event: MouseEvent<HTMLAnchorElement>) => {
    if (!item.href || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.navigate(item.href);
    tutorialActivity.report({ type: "navigate", value: item.href.slice(1) });
  } });
  const interactiveNavigationSections = navigationSections.map((section) => ({
    ...section,
    directLink: section.directLink && withNavigation(section.directLink),
    items: section.items.map(withNavigation),
  }));
  const groupSources = (simple ? [] : activeWindowGroup?.windows ?? []).flatMap<{ id: string; label: string; tracks: Dub[]; packId?: string }>((entry) => {
    const pack = entry.id.startsWith("pack:") ? state.packs.find((pack) => `pack:${pack.id}` === entry.id) : undefined;
    if (pack && (pack.status === "published" || pack.ownerUsername === state.member?.username) && pack.items.length) return [{ id: pack.id, label: entry.title, tracks: pack.items.map(({ dub }) => dub), packId: pack.id }];
    const track = entry.id.startsWith("track:") ? accessibleTracks.find((dub) => `track:${dub.id}` === entry.id) : undefined;
    return track ? [{ id: entry.id, label: entry.title, tracks: [track], packId: undefined }] : [];
  });
  const selectedSource = groupSources.find((source) => source.id === (activeWindowGroup && groupTracklists[activeWindowGroup.id]))
    ?? groupSources.find((source) => activeWindowGroup?.activeWindowId === `pack:${source.id}` || activeWindowGroup?.activeWindowId === source.id)
    ?? groupSources[0];

  const selectedSourceId = selectedSource?.id ?? null;
  const groupTracklistControl = selectedSource && activeWindowGroup ? {
    selectedId: selectedSource.id, tracklists: groupSources,
    onSelect: (id: string) => {
      setGroupTracklists((current) => ({ ...current, [activeWindowGroup.id]: id }));
      raiseWindow(id);
    },
  } : undefined;
  const selectedSourceTracks = selectedSource?.tracks.map((dub) => dub.id).join("|") ?? "";
  useEffect(() => {
    selectPlayerContext?.(selectedSourceId, selectedSource?.tracks, selectedSource?.packId);
  }, [selectedSourceId, selectedSourceTracks, selectPlayerContext]);
  useEffect(() => {
    if (!activeWindowGroup || !selectedSourceId) return;
    setGroupTracklists((current) => current[activeWindowGroup.id] === selectedSourceId ? current
      : { ...current, [activeWindowGroup.id]: selectedSourceId });
  }, [activeWindowGroup?.id, selectedSourceId]);
  useEffect(() => {
    const contextId = state.audibleContextId;
    if (!activeWindowGroup || !contextId || !groupSources.some((source) => source.id === contextId)) return;
    setGroupTracklists((current) => current[activeWindowGroup.id] === contextId ? current : { ...current, [activeWindowGroup.id]: contextId });
  }, [activeWindowGroup?.id, state.audibleContextId, state.nowPlayingId, state.isPlaying]);
  const controller = mainPlayer ?? { state, togglePlayback, closePlayer, seekPlayback, seekPlaybackProgress,
    setShuffle, setRepeat, playNextDub, playPreviousDub, activateQueue: activatePackQueue, playQueue: playPack };
  const mainState = controller.state;
  const [playlistContainer, setPlaylistContainer] = useState<HTMLDivElement | null>(null);
  const windowControls = windowPlayback ?? { togglePlayback, seekPlayback, seekPlaybackProgress, playPack, playNextDub, playPreviousDub };
  const previewTrack = accessibleTracks.find((dub) => dub.id === mainState.nowPlayingId) ?? null;
  const playerLayout = usePlayerLayout({
    simple,
    activeSection,
    hasTrack: Boolean(previewTrack),
    enabled: !loading && Boolean(state.member),
    packId: mainState.queuePackId?.startsWith("track:") ? null : mainState.queuePackId,
  });
  const openPackWindow = (pack: DubPack) => {
    if (simple) {
      if (pack.status === "draft") { beginPackEdit(pack); return; }
      setSimplePack(pack); return;
    }
    setPackWindows((current) => [...current.filter((item) => item.pack.id !== pack.id),
      { pack, openRequest: (current.find((item) => item.pack.id === pack.id)?.openRequest ?? 0) + 1 }]);
    raiseWindow(pack.id);
    tutorialActivity.report({ type: "window-opened", subjectId: `pack:${pack.id}` });
  };
  const saveTutorialWorkspace = useCallback(async (ownerId: string, layout: Parameters<typeof saveWindowWorkspace>[1]) => {
    await saveWindowWorkspace(ownerId, layout);
    if (tutorialOwner.current !== ownerId) return;
    persistedTutorialWorkspaces.current = new Map((layout.workspaces ?? []).filter((entry) => entry.saved)
      .map((entry) => [entry.id, JSON.stringify({ title: entry.title, layout: entry.savedLayout })]));
    const pending = pendingTutorialWorkspaceSave.current;
    const record = layout.workspaces?.find((entry) => entry.id === pending?.id);
    if (pending?.ownerId === ownerId && record?.saved && persistedTutorialWorkspaces.current.get(record.id) === pending.checkpoint) {
      pendingTutorialWorkspaceSave.current = null;
      tutorialActivity.report({ type: "workspace-saved", subjectId: record.id });
    }
  }, [saveWindowWorkspace, tutorialActivity]);
  const workspace = useWindowWorkspace(state.member?.id, state.windowWorkspace, loading, typeof saveWindowWorkspace === "function" ? saveTutorialWorkspace : undefined, notify);
  const [workspaceOwner, setWorkspaceOwner] = useState<string | null>(null);
  useEffect(() => {
    if (!state.member) { setWorkspaceOwner(null); return; }
    if (!workspace.ready || workspaceOwner === state.member.id) return;
    const saved = workspace.initial;
    const restoredTrack = accessibleTracks.find((dub) => dub.id === saved?.playerTrackId);
    const windows = workspaceWindows(saved).filter((entry) => {
      if (entry.id === "player") return false;
      if (entry.id.startsWith("workspace:")) return saved?.workspaces?.some((context) => context.id === entry.id.slice(10));
      if (entry.id.startsWith("pack:")) return state.packs.some((pack) => `pack:${pack.id}` === entry.id);
      if (entry.id.startsWith("track:")) return state.dubs.some((dub) => `track:${dub.id}` === entry.id);
      if (entry.id.startsWith("profile:")) return [state.member, ...state.buddies, ...state.suggestedMembers]
        .some((member) => member && `profile:${member.username}` === entry.id);
      return state.buddies.some((buddy) => `conversation:${buddy.id}` === entry.id) || groups.some((group) => `conversation:group:${group.id}` === entry.id);
    });
    setPackWindows(windows.filter((entry) => entry.id.startsWith("pack:")).flatMap((entry) => {
      const pack = state.packs.find((pack) => pack.id === entry.id.slice(5));
      return pack ? [{ pack, openRequest: 0 }] : [];
    }));
    setConversationWindows(windows.filter((entry) => entry.id.startsWith("conversation:")
      && (state.buddies.some((buddy) => `conversation:${buddy.id}` === entry.id) || groups.some((group) => `conversation:group:${group.id}` === entry.id)))
      .map((entry) => ({ buddyId: entry.id.slice(13), openRequest: 0 })));
    setTrackWindows(windows.filter((entry) => entry.id.startsWith("track:")
      && state.dubs.some((dub) => `track:${dub.id}` === entry.id))
      .map((entry) => ({ dubId: entry.id.slice(6), openRequest: 0 })));
    setProfileWindows(windows.filter((entry) => entry.id.startsWith("profile:")).map((entry) => ({ username: entry.id.slice(8), openRequest: 0 })));
    setWindowStack([...windows].sort((a, b) => a.order - b.order).map((entry) => entry.id.startsWith("pack:") ? entry.id.slice(5) : entry.id));
    if (!simple && restoredTrack && workspaceWindows(saved).some((entry) => entry.id === "player")) {
      if (state.nowPlayingId !== restoredTrack.id) restoreWindowTrack(restoredTrack);
    }
    setWorkspaceOwner(state.member.id);
  }, [state.member, state.packs, state.buddies, state.groupConversations, state.dubs, state.nowPlayingId, workspace.ready, workspace.initial, workspaceOwner, restoreWindowTrack]);
  useEffect(() => {
    const accessible = new Set((state.groupConversations ?? []).map((group) => `group:${group.id}`));
    setConversationWindows((current) => current.filter((entry) => !entry.buddyId.startsWith("group:") || accessible.has(entry.buddyId)));
    setWindowStack((current) => current.filter((id) => !id.startsWith("conversation:group:") || accessible.has(id.slice(13))));
    setGroupDetailsId((id) => id && !accessible.has(`group:${id}`) ? null : id);
    setChatBuddyId((id) => id.startsWith("group:") && !accessible.has(id) && !loading ? "" : id);
  }, [state.groupConversations, loading]);
  const openConversationWindow = (buddyId: string, username?: string, activate = true) => {
    if (simple) { openChat(buddyId); return; }
    if (buddyId.startsWith("group:")) void markConversationRead(buddyId);
    const buddy = state.buddies.find((entry) => entry.id === buddyId);
    const profileWindow = profileWindows.find((entry) => entry.username === (buddy?.username ?? username));
    const request = ++shareWindowSequence.current;
    setConversationWindows((current) => !activate && current.some((entry) => entry.buddyId === buddyId) ? current
      : [...current.filter((entry) => entry.buddyId !== buddyId),
        { buddyId, openRequest: request, ...(profileWindow ? { groupWith: { id: `profile:${profileWindow.username}`, request } } : {}) }]);
    if (activate) raiseWindow(`conversation:${buddyId}`);
  };
  const shareWindowSequence = useRef(0);
  const openDubWindow = (dub: Dub) => {
    if (simple) { setSimpleDub(dub); return; }
    setTrackWindows((current) => [...current.filter((entry) => entry.dubId !== dub.id),
      { dubId: dub.id, openRequest: ++shareWindowSequence.current }]);
    raiseWindow(`track:${dub.id}`);
    tutorialActivity.report({ type: "window-opened", subjectId: `track:${dub.id}` });
  };
  const openSharedPack = (buddyId: string, pack: DubPack) => {
    if (simple) { setSimplePack(pack); return; }
    openConversationWindow(buddyId, undefined, false);
    const request = ++shareWindowSequence.current;
    setPackWindows((current) => [...current.filter((entry) => entry.pack.id !== pack.id),
      { pack, openRequest: request, groupWith: { id: `conversation:${buddyId}`, request } }]);
    raiseWindow(pack.id);
  };
  const openSharedDub = (buddyId: string, dub: Dub) => {
    if (simple) { setSimpleDub(dub); return; }
    openConversationWindow(buddyId, undefined, false);
    const request = ++shareWindowSequence.current;
    setTrackWindows((current) => [...current.filter((entry) => entry.dubId !== dub.id),
      { dubId: dub.id, openRequest: request, groupWith: { id: `conversation:${buddyId}`, request } }]);
    raiseWindow(`track:${dub.id}`);
  };
  const dubsById = new Map(accessibleTracks.map((dub) => [dub.id, dub]));
  const suggestedByUsername = new Map(state.suggestedMembers.map((member) => [member.username, member]));
  const profile =
    profileUsername === state.member?.username || !profileUsername
      ? state.member
      : state.buddies.find((buddy) => buddy.username === profileUsername) ??
        state.suggestedMembers.find((member) => member.username === profileUsername) ??
        null;
  const myDubs = state.member
    ? state.dubs.filter((dub) => dub.uploader === state.member?.username)
    : [];
  const ownedMedia = isAllUploads ? myDubs : myDubs.filter((dub) => (dub.mediaKind ?? "dub") === ownedMediaKind);
  function clearAllUploadsFilters() {
    setAllUploadsQuery("");
    setAllUploadsFilters({ ...createEmptyDubSearchFilters(), distributions: ["worldwide", "private", "alist"] });
  }
  const packPlaybackControls = {
    activePackId: state.queuePackId,
    onActivateQueue: activatePackQueue, onPrevious: playPreviousDub, onNext: playNextDub,
    onShuffleChange: setShuffle, onRepeatChange: setRepeat, shuffle: state.shuffle, repeat: state.repeat,
  };
  const activePack = mainState.queuePackId ? state.packs.find((pack) => pack.id === mainState.queuePackId
    && pack.items.some(({ dub }) => dub.id === previewTrack?.id)) ?? null : null;
  const sharingUsername = state.member?.username;
  const sharePack = sharingUsername
    ? state.packs.find((pack) => pack.id === sharingPack?.id && canSharePack(pack, sharingUsername))
    : undefined;
  function beginSharingPack(pack: DubPack) {
    if (state.member && canSharePack(pack, state.member.username)) setSharingPack(pack);
    else notify("Only the uploader can share a private pack.", "error");
  }
  async function handleDownloadPack(pack: DubPack) {
    await downloadPack(pack.id);
    await refreshCommunity();
  }
  const aListMembers = [
    ...state.buddies.filter((buddy) => buddy.aListApproved === true && buddy.userId).map((buddy) => ({ ...buddy, id: `member:${buddy.userId}` })),
    ...state.suggestedMembers.filter((member) => member.aListApproved === true).map((member) => ({ ...member, id: `member:${member.id}` })),
  ];
  function shareDialogId(id: string, dub: Dub) {
    if (dub.distribution !== "alist" || id.startsWith("member:")) return id;
    const userId = state.buddies.find((buddy) => buddy.id === id)?.userId;
    return userId ? `member:${userId}` : id;
  }
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    function openPushConversation(event: MessageEvent) {
      if (event.data?.type !== "push.openConversation") return;
      if (typeof event.data.groupId === "string" && event.data.groupId) history.navigate(`#messenger?${new URLSearchParams({ group: event.data.groupId })}`);
      else if (typeof event.data.buddyId === "string" && event.data.buddyId) history.navigate(`#messenger?${new URLSearchParams({ buddy: event.data.buddyId })}`);
    }
    navigator.serviceWorker.addEventListener("message", openPushConversation);
    return () => navigator.serviceWorker.removeEventListener("message", openPushConversation);
  }, []);

  function navigateTo(section: CommunitySection) {
    history.navigate(`#${section}`);
  }
  function navigateTutorialStep(step: TutorialStep) {
    const journey = step.journey;
    const previousDestination = tutorialNavigation && journey?.destinations?.includes(tutorialNavigation.destination)
      ? tutorialNavigation.destination : journey?.destination;
    const requested = previousDestination === "alist" && !approved ? "alist-application" : previousDestination;
    const destination = journey?.destinations?.includes(activeSection) ? activeSection : sections.find((section) => section === requested);
    if (!journey || !destination) { notify("This tutorial destination is not available.", "error"); return; }
    if (journey.surface === "upload") {
      if (!isUploadOpen) tutorialUpload.current = openSingleUpload("dub");
      else if (uploadFormDirty || packJourneyDirty) notify("Your current upload has been kept. Continue with it, or close it yourself when ready.", "info");
      setUploadOpenRequest((request) => request + 1);
    } else if (tutorialUpload.current && isUploadOpen && !uploadFormDirty && !packJourneyDirty && !isUploadSubmitting && !packJourneyBusy && !uploadProgress) {
      setIsUploadOpen(false); setUploadPackMounted(false);
      tutorialUpload.current = false;
    }
    // Guide steps can navigate underneath an editor they are demonstrating.
    tutorialNavigationInProgress.current = true;
    try { navigateTo(destination); }
    finally { tutorialNavigationInProgress.current = false; }
    setTutorialNavigation((current) => ({ id: (current?.id ?? 0) + 1, destination, surface: journey.surface }));
  }
  useEffect(() => {
    if (!tutorialStep?.journey?.destinations?.includes(activeSection)) return;
    setTutorialNavigation((current) => current && current.destination !== activeSection
      ? { ...current, id: current.id + 1, destination: activeSection }
      : current);
  }, [activeSection, tutorialStep?.journey]);

  function openProfile(username: string) {
    const person = [state.member, ...state.buddies, ...state.suggestedMembers].find((member) => member?.username === username);
    if (!person) { notify("This profile is no longer available.", "error"); return; }
    if (simple) { history.navigate(`#profile?${new URLSearchParams({ user: username })}`); return; }
    const buddy = state.buddies.find((buddy) => buddy.username === username);
    const conversation = conversationWindows.find((entry) => entry.buddyId === buddy?.id);
    const request = ++shareWindowSequence.current;
    setProfileWindows((current) => [...current.filter((entry) => entry.username !== username),
      { username, openRequest: request, ...(conversation ? { groupWith: { id: `conversation:${conversation.buddyId}`, request } } : {}) }]);
    raiseWindow(`profile:${username}`);
  }

  function openChat(buddyId: string) {
    void markConversationRead(buddyId);
    history.navigate(`#messenger?${new URLSearchParams(buddyId.startsWith("group:") ? { group: buddyId.slice(6) } : { buddy: buddyId })}`);
  }

  function canSwitchUpload() {
    if (packJourneyBusy || isUploadSubmitting || uploadProgress) return false;
    const allowed = !(packJourneyDirty || uploadFormDirty) || window.confirm("Change upload type? Unsaved edits and files not yet uploaded will be lost. Saved files remain in their pack.");
    if (allowed) { setEditingDub(null); setStemUpload(null); setWindowUpload(false); }
    return allowed;
  }

  const editorTitle = editingDub ? `Edit ${editingDub.mediaKind === "vocal" ? "Vocal" : editingDub.mediaKind === "stems-presets" ? "Stems/Presets" : "Dub"}` : uploadMode === "pack" ? packHeading
    : `${uploadConversation ? "Send" : "Add"} ${uploadMediaKind === "vocal" ? "Vocal" : "Dub"}`;
  const editorOpen = Boolean(!windowUpload && (isUploadOpen || stemUpload) && state.account?.canUpload);

  function openAccountSettings() {
    setIsAccountSettingsOpen(true);
    void refreshAccount().catch((reason: unknown) => notify(reason instanceof Error ? reason.message : "Account details could not be loaded. Try again.", "error"));
  }

  function requireUploadAccess() {
    if (state.account?.canUpload === true) return true;
    notify("Enable artist access in Account settings to upload music.", "info");
    openAccountSettings();
    return false;
  }

  function showUploadPicker() {
    if (!requireUploadAccess()) return;
    uploadPickerTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setUploadPickerOpen(true);
  }

  function closeUploadPicker() {
    setUploadPickerOpen(false);
    uploadPickerTrigger.current?.focus();
  }

  function chooseUploadKind(kind: MediaKind, pack = false) {
    setUploadPickerOpen(false);
    const opened = pack ? openPackJourney(kind) : kind === "stems-presets" ? openStemUpload() : openSingleUpload(kind);
    if (opened) tutorialActivity.report({ type: "upload-chosen" });
  }

  function openSingleUpload(kind: "dub" | "vocal", conversation: ConversationRecipient | null = null, initialAudioFiles: File[] = []) {
    if (!requireUploadAccess()) return false;
    if (!canSwitchUpload()) return false;
    tutorialUpload.current = false;
    editorOriginRef.current = activeSection;
    setUploadMediaKind(kind);
    setUploadMode("dub"); setUploadFormDirty(initialAudioFiles.length > 0); setIsUploadOpen(true); setUploadConversation(conversation);
    setUploadSeedFiles(initialAudioFiles); setUploadSeedFile(initialAudioFiles[0] ?? null); setPackSeedFiles([]); setStemSeedFiles([]);
    setUploadOpenRequest((request) => request + 1);
    setUploadPackMounted(false); setPackJourneyDirty(false); setCreatePack(false); setPendingPackDub(null); setPendingEditPack(null);
    return true;
  }

  function openStemUpload(recipient = "", conversation?: ConversationRecipient) {
    if (!requireUploadAccess() || !canSwitchUpload()) return false;
    setIsUploadOpen(false); setUploadPackMounted(false); setUploadFormDirty(false); setPackJourneyDirty(false);
    setCreatePack(false); setPendingPackDub(null); setPendingEditPack(null); setUploadConversation(null);
    setUploadSeedFile(null); setUploadSeedFiles([]); setPackSeedFiles([]);
    setStemUpload({ recipient, conversation });
    return true;
  }

  function openPackJourney(kind?: "dub" | "stems-presets" | "vocal", pendingDub: Dub | null = null, editPack: DubPack | null = null, conversation: ConversationRecipient | null = null, initialFiles: File[] = []) {
    if (!requireUploadAccess()) return false;
    if (!canSwitchUpload()) return false;
    tutorialUpload.current = false;
    editorOriginRef.current = activeSection;
    const action = editPack ? "Edit" : pendingDub ? "Add to" : conversation ? "Send" : "Add";
    setPackHeading(editPack?.presets ? "Edit Stems/Presets" : `${action} ${packTypeLabel(kind ?? "dub")}`);
    setUploadFormDirty(false);
    setUploadPackMounted(true); setPackJourneyRequest((request) => request + 1); setPackJourneyDirty(false);
    setUploadOpenRequest((request) => request + 1);
    setPackJourneyKind(kind); setUploadMode("pack"); setIsUploadOpen(true);
    setUploadConversation(conversation); setPackSeedFiles(initialFiles);
    setUploadSeedFile(null); setUploadSeedFiles([]); setStemSeedFiles([]);
    setPendingPackDub(pendingDub); setPendingEditPack(editPack); setCreatePack(!editPack && !pendingDub);
    return true;
  }

  function clearEditor() {
    setStemUpload(null);
    setIsUploadOpen(false);
    setEditingDub(null);
    setUploadConversation(null);
    setUploadPackMounted(false);
    setPackJourneyDirty(false);
    setUploadFormDirty(false);
    setCreatePack(false);
    setPendingPackDub(null);
    setPendingEditPack(null);
    tutorialUpload.current = false;
  }

  function editorGoBack(confirmed = false) {
    if (!confirmed && (uploadProgress || isUploadSubmitting || packJourneyBusy)) return;
    if (!confirmed && (packJourneyDirty || uploadFormDirty) && !window.confirm("Leave the editor? Unsaved edits and files not yet uploaded will be lost. Saved files remain in the pack.")) return;
    clearEditor();
    const origin = editorOriginRef.current;
    if (origin && origin !== activeSection) navigateTo(origin);
    requestAnimationFrame(() => {
      const heading = document.querySelector(".vault-collection-heading h1, .page-intro h1, h1");
      if (heading instanceof HTMLElement && document.activeElement === document.body) {
        if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
        heading.focus({ preventScroll: true });
      }
    });
  }

  function conversationAvailable(id: string) {
    return id.startsWith("group:")
      ? groups.some((group) => group.id === id.slice(6) && !group.archived)
      : state.buddies.some((buddy) => buddy.id === id);
  }

  function openConversationUpload(id: string, kind: MediaKind, format: "single" | "pack") {
    if (!conversationAvailable(id)) {
      notify("This conversation is no longer available for sharing.", "error");
      return false;
    }
    const name = id.startsWith("group:") ? groups.find((group) => group.id === id.slice(6))?.name
      : state.buddies.find((buddy) => buddy.id === id)?.displayName;
    if (!name) {
      notify("The conversation details could not be loaded. Try again.", "error");
      return false;
    }
    const conversation = { id, name };
    return kind === "stems-presets" ? openStemUpload(id, conversation)
      : format === "pack" ? openPackJourney(kind, null, null, conversation)
      : openSingleUpload(kind, conversation);
  }

  function dropFilesToConversation(conversationId: string, files: File[]) {
    if (!conversationAvailable(conversationId)) {
      notify("This conversation is no longer available for sharing.", "error");
      return;
    }
    const name = conversationId.startsWith("group:") ? groups.find((group) => group.id === conversationId.slice(6))?.name
      : state.buddies.find((buddy) => buddy.id === conversationId)?.displayName;
    if (!name) {
      notify("The conversation details could not be loaded. Try again.", "error");
      return;
    }
    openSingleUpload("dub", { id: conversationId, name }, files);
  }

  function handleAppDrop(files: File[]) {
    const isStemsArea = activeSection.includes("stems");
    const isMessengerThread = activeSection === "messenger" && Boolean(chatBuddyId);
    const accept = isStemsArea ? [...AUDIO_ACCEPT.split(","), ".zip"] : AUDIO_ACCEPT.split(",");
    const { accepted, issues } = partitionDroppedFiles(files, {
      accept, maxFiles: isMessengerThread ? undefined : 50, maxSizeBytes: MAX_AUDIO_BYTES,
    });
    if (issues.length) notify(issues.map((issue) => issue.message).join(" "), "error");
    if (!accepted.length) return;
    if (isMessengerThread && chatBuddyId) {
      dropFilesToConversation(chatBuddyId, accepted);
    } else if (isStemsArea) {
      setStemSeedFiles(accepted);
      openStemUpload();
    } else {
      const kind = activeSection.includes("vocal") ? "vocal" : "dub";
      if (accepted.length > 1) openPackJourney(kind, null, null, null, accepted);
      else openSingleUpload(kind, null, accepted);
    }
  }

  const appDropActive = useGlobalFileDropPrompt(handleAppDrop);

  useEffect(() => {
    if (!isUploadOpen) { setUploadSeedFile(null); setUploadSeedFiles([]); setPackSeedFiles([]); }
    if (!stemUpload) setStemSeedFiles([]);
  }, [isUploadOpen, stemUpload]);

  function beginDubEdit(dub: Dub) {
    if (openSingleUpload(dub.mediaKind === "vocal" ? "vocal" : "dub")) setEditingDub(dub);
  }

  function beginPackEdit(pack: DubPack) {
    if (pack.ownerUsername !== state.member?.username) return;
    openPackJourney(pack.kind, null, pack);
  }

  async function handleDeletePack(pack: DubPack) {
    if (pack.ownerUsername !== state.member?.username) throw new Error("Only the pack owner can delete this release.");
    await packRequest(`/api/packs/${encodeURIComponent(pack.id)}`, "DELETE");
    setPackWindows((current) => current.filter((entry) => entry.pack.id !== pack.id));
    dropWindow(pack.id);
    await refreshCommunity();
    refreshOwnedPacks();
  }

  function beginDubDelete(dub: Dub) {
    setDeletingDub(dub);
  }

  function openNotification(notification: NotificationMessage) {
    if (notification.conversationId) openChat(notification.conversationId);
  }

  async function startConversation(username: string, windowed = false) {
    const buddyId = await addBuddy(username);
    if (!buddyId) return;
    setIsStartConversationOpen(false);
    if (windowed) openConversationWindow(buddyId, username);
    else openChat(buddyId);
  }

  async function handleShareDub(values: Parameters<typeof addDub>[0], { hasMoreQueuedFiles = false }: { hasMoreQueuedFiles?: boolean } = {}) {
    const conversation = uploadConversation;
    if (conversation && !conversationAvailable(conversation.id)) {
      notify("This conversation is no longer available. The upload has not been published.", "error");
      return false;
    }
    setIsUploadSubmitting(true);
    try {
      const dub = await addDub(conversation ? { ...values, distribution: "private", buddyIds: [], privateDelivery: undefined } : values);
      if (!dub) return false;
      if (conversation && dub.distribution !== "private") throw new Error("Conversation uploads must stay private. This upload was not sent.");
      setPublishedDub(dub);
      if (conversation) {
        setUploadFormDirty(hasMoreQueuedFiles);
        await handlePrivatePublished({ kind: "dub", id: dub.id, title: dub.title }, { mode: "none" }, conversation, hasMoreQueuedFiles);
        tutorialActivity.report({ type: "file-uploaded", subjectId: dub.id });
        return dub;
      }
      if (dub.distribution === "private" && values.privateDelivery) {
        setIsUploadOpen(false);
        setUploadFormDirty(false);
        setUploadConversation(null);
        navigateTo(dub.mediaKind === "vocal" ? "my-vocals" : "my-dubs");
        await handlePrivatePublished({ kind: "dub", id: dub.id, title: dub.title }, values.privateDelivery);
        tutorialActivity.report({ type: "file-uploaded", subjectId: dub.id });
        return dub;
      }
      const targetIds = dub.distribution === "private"
        ? values.buddyIds ?? []
        : [];
      const noun = dub.mediaKind === "vocal" ? "vocal" : "dub";
      const result = await shareDubToFriends(targetIds, dub.id, `Shared a ${noun}: ${dub.title}`, sendMessage);
      setIsUploadOpen(false);
      setUploadFormDirty(false);
      setUploadConversation(null);
      if (result.failed.length) {
        notify(`${dub.title} was uploaded, but could not be sent to every selected friend. Retry without uploading again.`, "error");
        setSharingDub({ dub, failedIds: result.failed, sentIds: result.sent });
        navigateTo(dub.mediaKind === "vocal" ? "my-vocals" : "my-dubs");
      } else if (targetIds.length === 1) {
        openChat(targetIds[0]);
      } else {
        if (targetIds.length > 1) notify(`${dub.title} was sent to ${targetIds.length} friends in Messenger.`);
        navigateTo(dub.distribution === "private" || (dub.distribution === "alist" && !approved) ? dub.mediaKind === "vocal" ? "my-vocals" : "my-dubs" : dub.distribution === "alist" ? "alist" : dub.mediaKind === "vocal" ? "vocals" : "dubs");
      }
      tutorialActivity.report({ type: "file-uploaded", subjectId: dub.id });
      return dub;
    } finally {
      setIsUploadSubmitting(false);
    }
  }

  async function runPrivateDelivery(job: PrivateDeliveryJob) {
    if (deliveryOwner.current !== job.ownerId || runningDeliveries.current.has(job.id)) return;
    runningDeliveries.current.add(job.id);
    const sent = [...job.sent];
    const update = (patch: Partial<PrivateDeliveryJob>) => {
      if (deliveryOwner.current === job.ownerId) setDeliveryJobs((current) => current.map((entry) => entry.id === job.id ? { ...entry, ...patch } : entry));
    };
    update({ pending: true, failed: 0 });
    try {
      if (job.selection.mode === "group") {
        if (job.userIds.length !== job.selection.buddyIds.length) throw new Error("Your friend list changed. Share this published release from its sharing controls to choose friends again.");
        const groupId = await createGroupConversation(job.selection.name.trim(), job.userIds, {
          requestId: job.id, initialShare: { ...(job.media.kind === "pack" ? { packId: job.media.id } : { dubId: job.media.id }), confirmAccess: true },
        });
        update({ pending: false, failed: groupId ? 0 : 1, ...(groupId ? { groupId } : {}) });
      } else {
        for (const buddyId of job.selection.buddyIds.filter((id) => !sent.includes(id))) {
          if (deliveryOwner.current !== job.ownerId) return;
          if (await sendMessage(buddyId, `Shared a ${job.media.kind === "pack" ? "pack" : "track"}: ${job.media.title}`,
            job.media.kind === "dub" ? job.media.id : undefined, job.media.kind === "pack" ? job.media.id : undefined,
            job.media.kind === "pack", `${job.id}:${buddyId}`)) {
            sent.push(buddyId);
            update({ sent: [...sent] });
          }
        }
        update({ pending: false, sent, failed: job.selection.buddyIds.length - sent.length });
        if (job.conversation && sent.length === job.selection.buddyIds.length && deliveryOwner.current === job.ownerId) {
          setDeliveryJobs((current) => current.filter((entry) => entry.id !== job.id));
        }
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : "The release is published, but delivery failed. Retry delivery.", "error");
      update({ pending: false, sent, failed: job.selection.buddyIds.length - sent.length || 1 });
    } finally {
      runningDeliveries.current.delete(job.id);
    }
  }

  async function handlePrivatePublished(media: PublishedMedia, selection: PrivateDeliverySelection, conversation?: ConversationRecipient, keepUploadOpen = false) {
    const ownerId = state.member?.id;
    if (conversation) selection = { mode: "individual", buddyIds: [conversation.id] };
    if (selection.mode === "none" || !ownerId || deliveryOwner.current !== ownerId) return;
    const job: PrivateDeliveryJob = { id: crypto.randomUUID(), ownerId, media, selection,
      userIds: state.buddies.filter((buddy) => selection.buddyIds.includes(buddy.id)).flatMap((buddy) => buddy.userId ? [buddy.userId] : []),
      pending: true, sent: [], failed: 0, conversation };
    setDeliveryJobs((current) => [...current, job]);
    if (conversation && !keepUploadOpen) {
      setIsUploadOpen(false); setUploadFormDirty(false); setPackJourneyDirty(false); setUploadConversation(null);
      openChat(conversation.id);
    }
    await runPrivateDelivery(job);
  }

  function renderDeliveryResults(packId?: string, conversationId?: string) {
    return deliveryJobs.filter((job) => job.ownerId === state.member?.id && (conversationId ? job.conversation?.id === conversationId
      : !job.conversation && (packId ? job.media.kind === "pack" && job.media.id === packId : job.media.kind === "dub"))).map((job) =>
      <PrivateDeliveryResult key={job.id} title={job.media.title} pending={job.pending} sent={job.sent.length} failed={job.failed}
        conversationName={job.conversation?.name}
        groupName={job.selection.mode === "group" ? job.selection.name : undefined} invited={job.userIds.length}
        onRetry={() => void runPrivateDelivery(job)}
        onOpen={job.conversation || job.groupId || job.sent.length ? () => {
          setDeliveryJobs((current) => current.filter((entry) => entry.id !== job.id));
          setIsUploadOpen(false); setUploadFormDirty(false); setPackJourneyDirty(false);
          if (job.conversation) openChat(job.conversation.id);
          else if (job.groupId) openChat(`group:${job.groupId}`);
          else if (job.sent.length === 1) openChat(job.sent[0]);
          else navigateTo("messenger");
        } : undefined}
        onDismiss={() => setDeliveryJobs((current) => current.filter((entry) => entry.id !== job.id))} />);
  }

  function beginSharingDub(dub: Dub) {
    setSharingDub({ dub });
  }

  async function sendToRecipient(recipientId: string, text: string, dubId: string): Promise<boolean> {
    if (!recipientId.startsWith("member:")) return sendMessage(recipientId, text, dubId);
    const userId = recipientId.slice("member:".length);
    const buddyId = await shareDubWithAListMember(userId, text, dubId);
    if (!buddyId) return false;
    memberBuddyIds.current.set(userId, buddyId);
    return true;
  }

  // Dialog-driven sends stay silent in the caller so ShareDialog owns the
  // single failure feedback; server errors are rethrown for its alert.
  async function sendShareToRecipient(recipientId: string, text: string, dubId: string): Promise<boolean> {
    const options = { notifyOnError: false, throwOnError: true } as const;
    if (!recipientId.startsWith("member:")) return sendMessage(recipientId, text, dubId, undefined, false, undefined, options);
    const userId = recipientId.slice("member:".length);
    const buddyId = await shareDubWithAListMember(userId, text, dubId, options);
    if (!buddyId) throw new Error("The dub could not be sent.");
    memberBuddyIds.current.set(userId, buddyId);
    return true;
  }

  async function handleUpdateDub(dubId: string, values: Parameters<typeof updateDub>[1]) {
    const dub = await updateDub(dubId, values);
    if (!dub) return null;
    refreshOwnedPacks();
    const targetIds = values.buddyIds ?? [];
    const result = await shareDubToFriends(targetIds, dub.id, `Shared a dub: ${dub.title}`, sendToRecipient);
    if (result.failed.length) {
      notify(`${dub.title} was saved, but could not be sent to every selected friend. Retry without saving again.`, "error");
      setSharingDub({ dub, failedIds: result.failed, sentIds: result.sent });
    } else if (targetIds.length) {
      notify(`${dub.title} was sent to ${targetIds.length} ${targetIds.length === 1 ? "friend" : "friends"} in Messenger.`);
    }
    return dub;
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loginBusy.current) return;
    loginBusy.current = true;
    setLoginPending(true);
    setLoginError("");
    try {
      await login(loginUsername, loginPassword);
      returnToSharedDub();
    } catch (loginRequestError) {
      setLoginError(
        loginRequestError instanceof Error
          ? loginRequestError.message
          : "Sign-in failed.",
      );
    } finally {
      loginBusy.current = false;
      setLoginPending(false);
    }
  }

  async function handleRegister(values: Parameters<typeof registerAccount>[0]) {
    setRegistrationError("");
    setRegistrationPending(true);
    registrationArtist.current = values.isArtist ? values.artistType ?? "producer" : null;
    const sharedHref = sharedReleaseReturnHash(location.hash);
    try {
      const ownerId = inviteToken ? await registerAccount(values, inviteToken) : await registerAccount(values);
      clearSignupInvite();
      setIsRegistering(false);
      if (registrationArtist.current) {
        const artistType = registrationArtist.current;
        setSignupJourney({ ownerId, artistType, sharedHref, started: false, ended: false });
        navigateTo(artistTypeDetails[artistType].mediaKind === "vocal" ? "vocals" : "dubs");
      } else returnToSharedDub();
    } catch (registrationRequestError) {
      setRegistrationError(
        registrationRequestError instanceof Error
          ? registrationRequestError.message
          : "Account registration failed.",
      );
    } finally {
      registrationArtist.current = null;
      setRegistrationPending(false);
    }
  }

  async function handleRecovery(values: AccountRecoveryValues) {
    const mode = accountLink.link?.mode ?? recoveryMode;
    if (mode === "forgot-password") await requestPasswordReset(values.email ?? "");
    else if (mode === "resend-verification") await requestVerification(values.email);
    else if (mode === "reset-password" && accountLink.link?.token) {
      await resetAccountPassword(accountLink.link.token, values.password ?? "");
      clearSession();
      setLoginPassword("");
      setIsRegistering(false);
    } else if (mode === "verify-email" && accountLink.link?.token) {
      await verifyAccountEmail(accountLink.link.token);
      if (state.member) {
        try { await refreshAccount(); }
        catch { notify("Email verified. Refresh the page to update your account details.", "info"); }
      }
    } else throw new Error("This link is unusable. Request a new email.");
  }

  if (accountLink.link || recoveryMode) {
    const mode = accountLink.link?.mode ?? recoveryMode!;
    return <main className="app-login app-login--auth"><section className="app-login__card">
      <ThemeToggle />
      {appStatus}
      <AccountRecoveryForm key={`${mode}:${accountLink.link?.token ?? ""}`} mode={mode} hasToken={Boolean(accountLink.link?.token)}
        onSubmit={handleRecovery} onBack={() => { if (accountLink.link) accountLink.clear(); setRecoveryMode(null); }}
        onRequestNew={() => {
          if (accountLink.link) accountLink.clear();
          setRecoveryMode(mode === "reset-password" ? "forgot-password" : "resend-verification");
        }} />
    </section></main>;
  }

  if (loading) {
    return <main className="app-login"><p>Connecting to cre8...</p></main>;
  }

  if (!state.member) {
    return (
      <main className="app-login app-login--auth">
        <section className="app-login__card">
          <ThemeToggle />
          {appStatus}
          <img className="app-login__logo" src={cre8LogoSrc} alt="Cre8 Messenger · Wear Cre8 DnB" />
          <span className="eyebrow">{isRegistering ? "JOIN THE COMMUNITY" : "WELCOME BACK"}</span>
          <h1>{isRegistering ? "Create your account" : "Sign in to cre8"}</h1>
          <p>
            {isRegistering
              ? "Discover music, connect with the community and share when you're ready."
              : "Pick up where your community left off."}
          </p>
          {isRegistering ? (
            <>
            {inviteToken && <div>
              <p>{inviteStatus === "checking" ? "Checking your invitation..." : inviteStatus === "valid"
                ? "You’ve been invited to cre8. Verify your email after signup to complete the invitation."
                : inviteStatus === "invalid" ? "This invitation is no longer available."
                : "We couldn't check this invitation."}</p>
              <Button variant="tertiary" onClick={() => { clearSignupInvite(); setRegistrationError(""); }}>Continue without invite</Button>
            </div>}
            <AccountRegistrationForm
              error={registrationError}
              isSubmitting={registrationPending}
              onSubmit={(values) => void handleRegister(values)}
              onSwitchToSignIn={() => {
                setIsRegistering(false);
                clearSignupInvite();
                setRegistrationError("");
              }}
            />
            </>
          ) : (
            <>
              {(loginError || error) && (
                <p className="app-login__error" role="alert">{loginError || error}</p>
              )}
              {error && <Button onClick={() => void retryConnection()} type="button" variant="secondary">Retry connection</Button>}
              <form className="app-login__form form-controls" onSubmit={handleLogin}>
                <label>
                  <span>Email or username</span>
                  <input
                    autoComplete="username"
                    disabled={loginPending}
                    onChange={(event) => setLoginUsername(event.currentTarget.value)}
                    required
                    value={loginUsername}
                  />
                </label>
                <label>
                  <span>Password</span>
                  <input
                    autoComplete="current-password"
                    disabled={loginPending}
                    onChange={(event) => setLoginPassword(event.currentTarget.value)}
                    required
                    type="password"
                    value={loginPassword}
                  />
                </label>
                <Button loading={loginPending} type="submit">Sign in</Button>
              </form>
              <Button disabled={loginPending} variant="tertiary" onClick={() => setRecoveryMode("forgot-password")}>Forgot password?</Button>
              <Button disabled={loginPending} variant="tertiary" onClick={() => setRecoveryMode("resend-verification")}>Resend verification email</Button>
              <div className="app-login__register">
                <span>New to cre8?</span>
                <Button
                  disabled={loginPending}
                  onClick={() => {
                    setIsRegistering(true);
                    setLoginError("");
                    setRegistrationError("");
                  }}
                  type="button"
                  variant="tertiary"
                >
                  Create account
                </Button>
              </div>
              <small>Starter accounts: meladee / meladee · holik / holik</small>
            </>
          )}
        </section>
      </main>
    );
  }
  const renderProfile = (person: NonNullable<typeof profile>) => <ProfileTemplate
    onAddFriend={async () => { await addBuddy(person.username); }}
    friendship={state.buddies.find((buddy) => buddy.username === person.username)?.mutual ? "Friends" : state.buddies.some((buddy) => buddy.username === person.username) ? "Added" : undefined}
    isOwnProfile={person.username === state.member?.username} profile={person}
    uploads={person.username === state.member?.username ? myDubs : state.dubs.filter((dub) => dub.uploader === person.username
      && (dub.distribution === "worldwide" || (approved && dub.distribution === "alist")))}
    packs={state.packs} likedDubIds={state.likedDubIds} {...packPlaybackControls} onPlayPack={playPack}
    onSharePack={beginSharingPack} onOpenPack={(pack) => {
      if (simple) { setSimplePack(pack); return; }
      const buddy = state.buddies.find((buddy) => buddy.username === person.username);
      if (buddy) openSharedPack(buddy.id, pack);
      else {
        const request = ++shareWindowSequence.current;
        setPackWindows((current) => [...current.filter((entry) => entry.pack.id !== pack.id),
          { pack, openRequest: request, groupWith: { id: `profile:${person.username}`, request } }]);
        raiseWindow(pack.id);
      }
    }} onEditPack={beginPackEdit} onDeletePack={handleDeletePack} onDownloadPack={handleDownloadPack}
    isPlaying={state.isPlaying} currentTimeSeconds={state.currentTime} durationSeconds={state.duration}
    volume={state.volume} shuffle={state.shuffle} repeat={state.repeat} playbackError={state.playbackError}
    onSeek={seekPlayback} onSeekProgress={seekPlaybackProgress} onVolumeChange={setVolume}
    onShuffleChange={setShuffle} onRepeatChange={setRepeat} onPrevious={playPreviousDub} onNext={playNextDub}
    onEditProfile={() => setIsProfileEditOpen(true)} onMessage={() => {
      const buddy = state.buddies.find((buddy) => buddy.username === person.username);
      if (buddy) openConversationWindow(buddy.id);
      else void startConversation(person.username, true);
    }} onPlay={togglePlayback} onPlaySingle={toggleSinglePlayback} playingDubId={state.nowPlayingId} onDownload={downloadDub}
    onOpenProfile={openProfile} onOpenDub={openDubWindow} onEditDub={beginDubEdit} onDeleteDub={beginDubDelete}
    currentUsername={state.member?.username} onShareWithFriend={beginSharingDub}
  />;
  async function respondGroupInvitation(invite: GroupInvitation, accept: boolean) {
    const result = await changeGroupConversation(invite.groupId, accept ? "accept" : "decline", { invitationId: invite.id });
    if (result && accept) openChat(`group:${invite.groupId}`);
    if (!result) await refreshCommunity().catch((error: unknown) => notify(
      error instanceof Error ? error.message : "Could not refresh group invitations.", "error",
    ));
    return result;
  }
  const renderMessenger = (buddyId: string, conversationOnly = false) => (
    <MessengerTemplate
      groupConversations={conversationOnly ? groups.filter((group) => `group:${group.id}` === buddyId) : groups}
      groupInvitations={conversationOnly ? [] : groupInvitations}
      onRespondGroupInvitation={respondGroupInvitation}
      onCreateGroup={(id) => setGroupSeed(id ? [id] : [])}
      currentUserId={state.member?.id}
      onGroupDetails={(id) => { setInviteOnly(false); setGroupDetailsId(id); }}
      onInviteGroup={(id) => { setInviteOnly(true); setGroupDetailsId(id); }}
      sharePresence={communityRail?.data?.sharePresence}
      onPresenceChange={communityRail?.data ? (visible) => changeOnlineVisibility(visible, communityRail.refresh) : undefined}
      buddies={conversationOnly ? state.buddies.filter((buddy) => buddy.id === buddyId) : state.buddies}
      conversations={state.conversations} dubs={state.dubs} shareableDubs={myDubs}
      packs={state.packs}
      shareablePacks={state.packs.filter((pack) => pack.kind !== "stems-presets" && state.member !== null && canSharePack(pack, state.member.username))}
      shareableStemBundles={state.packs.filter((pack) => pack.kind === "stems-presets" && pack.status === "published"
        && pack.distribution === "private" && pack.ownerUsername === state.member?.username)}
      likedDubIds={state.likedDubIds} onPlayPack={playPack} onOpenPack={openPackWindow}
      onDownloadPack={handleDownloadPack} onSendPack={sendPackMessage}
      onUploadNew={openConversationUpload}
      onDropFiles={dropFilesToConversation}
      onDropError={(message) => notify(message, "error")}
      conversationNotice={renderDeliveryResults(undefined, buddyId)}
      activePackId={state.queuePackId} onActivateQueue={activatePackQueue}
      initialBuddyId={buddyId} navigationKey={conversationOnly ? 0 : chatNavigationKey}
      conversationOnly={conversationOnly} onOpenConversationWindow={conversationOnly || simple ? undefined : openConversationWindow}
      onOpenSharedPack={openSharedPack} onOpenSharedDub={openSharedDub}
      chatConnectionStatus={chatConnectionStatus} nowPlayingId={state.nowPlayingId}
      isPlaying={state.isPlaying} currentTimeSeconds={state.currentTime} durationSeconds={state.duration}
      onSeek={seekPlayback} onSeekProgress={seekPlaybackProgress} volume={state.volume}
      shuffle={state.shuffle} repeat={state.repeat} playbackError={state.playbackError}
      onVolumeChange={setVolume} onShuffleChange={setShuffle} onRepeatChange={setRepeat}
      onPrevious={playPreviousDub} onNext={playNextDub} onOpenProfile={openProfile}
      onPlay={togglePlayback} onPlaySingle={toggleSinglePlayback} onDownload={downloadDub}
      onStartConversation={() => setIsStartConversationOpen(true)}
      onSelectConversation={openChat} onLoadOlderMessages={loadOlderMessages}
      onSearchMessages={searchMessages}
      onSendMessage={sendMessage} onUnsendMessage={unsendMessage}
    />
  );
  const appPlayer = (
        <AppPlayer
          track={previewTrack}
          pack={activePack}
          playlistContainer={playlistContainer}
          playlist={activePack ? {
            activePackId: mainState.queuePackId, onActivateQueue: controller.activateQueue,
            shuffle: mainState.shuffle, repeat: mainState.repeat, onShuffleChange: controller.setShuffle, onRepeatChange: controller.setRepeat,
            onPrevious: controller.playPreviousDub, onNext: controller.playNextDub,
            nowPlayingId: mainState.nowPlayingId, isPlaying: mainState.isPlaying,
            likedDubIds: state.likedDubIds, onPlay: controller.togglePlayback, onPlayAll: controller.playQueue, onDownload: downloadDub,
            onSeek: controller.seekPlayback, onSeekProgress: controller.seekPlaybackProgress, currentTimeSeconds: mainState.currentTime,
            durationSeconds: mainState.duration, volume: mainState.volume, onVolumeChange: setVolume,
            playbackError: mainState.playbackError, onOpenProfile: openProfile,
          } : undefined}
          layout={playerLayout}
          onOpenProfile={openProfile}
          playback={{
            playing: mainState.isPlaying,
            currentTimeSeconds: mainState.currentTime,
            durationSeconds: mainState.nowPlayingId === previewTrack?.id ? mainState.duration : undefined,
            volume: mainState.volume,
            shuffle: mainState.shuffle,
            repeat: mainState.repeat,
            playbackError: mainState.playbackError,
            onPlayChange: (playing) => {
              if (previewTrack && playing !== mainState.isPlaying) controller.togglePlayback(previewTrack);
            },
            onSeek: (time) => { if (previewTrack) controller.seekPlayback(time, previewTrack); },
            onSeekProgress: (progress) => { if (previewTrack) controller.seekPlaybackProgress(progress, previewTrack); },
            onVolumeChange: setVolume,
            onShuffleChange: controller.setShuffle,
            onRepeatChange: controller.setRepeat,
            onPrevious: controller.playPreviousDub,
            onNext: controller.playNextDub,
          }}
        />
  );
  const circle = communityRail && <CommunityRail
    key={state.member.id} variant={activeSection === "your-circle" ? "page" : "sidebar"}
    ownerId={state.member.id} username={state.member.username}
    rail={communityRail} connected={chatConnectionStatus === "connected"} approved={approved}
    buddies={state.buddies} suggestions={state.suggestedMembers} invitations={groupInvitations}
    dubs={state.dubs} packs={state.packs} playback={state}
    onRespond={respondGroupInvitation} onAdd={addBuddy} onProfile={openProfile} onMessage={openChat}
    onFriends={() => navigateTo("buddies")} onMessenger={() => navigateTo("messenger")}
    onDub={openDubWindow} onPack={openPackWindow}
    onSeekProgress={controller.seekPlaybackProgress}
    onReplay={(dub, pack) => {
      const sameTrack = state.nowPlayingId === dub.id;
      if (sameTrack && (!pack || pack.id === state.queuePackId)) controller.togglePlayback(dub);
      else if (!pack) toggleSinglePlayback(dub);
      else if (activatePackQueue(pack.items.map((entry) => entry.dub), pack.id)
        && !(sameTrack && state.isPlaying && state.audibleContextId === null)) togglePlayback(dub);
    }} />;

  return (
    <LikeContext.Provider value={async (...args) => {
      await setReleaseLike(...args);
      await refreshCommunity();
      refreshOwnedPacks();
    }}>
    <AppModeContext.Provider value={modeContext}>
    <TutorialActivityContext.Provider value={tutorialActivity}>
    <TutorialNavigationContext.Provider value={tutorialNavigation ? { ...tutorialNavigation, ready: Boolean(tutorialStep) && activeSection === tutorialNavigation.destination } : null}>
    <Workspace key={state.member.id} mode={mode} onModeChange={requestMode} childrenInPage className="vault-theme"
      restoreOnEntry restorationReady={workspace.ready && workspaceOwner === state.member.id}
      sidebarContent={playerLayout.desktop && activePack && previewTrack ? <div ref={setPlaylistContainer}
        className={`organism-card audio-player audio-player--playable audio-player--controller app-player-tracklist media-kind--${activePack.kind}${activePack.distribution === "alist" ? " audio-player--alist" : ""}`} /> : undefined}
      activityWindows={<ActivityWindows session notifications={simple ? [] : notifications} activeNotifications={simple ? [] : activeNotifications}
        onAdd={state.account?.canUpload && !editorOpen && !uploadProgress ? () => {
          uploadPickerTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          setUploadPickerOpen(true);
        } : undefined}
        unreadCount={unreadNotificationCount} onRead={markNotificationsRead} onDismiss={dismissNotification} onClear={clearNotifications}
        onActivate={openNotification} uploadProgress={simple ? undefined : uploadProgress} uploadResults={uploadResults} onDismissUpload={dismissUploadResult} />}
      initialWorkspace={workspace.initial} onWorkspaceChange={workspace.ready && workspaceOwner === state.member.id ? workspace.onChange : undefined}
      playerTrackId={null}
      onActiveGroupChange={setActiveWindowGroup} tracklistControl={groupTracklistControl}
      onSuspendPlayback={pausePlayback}
      activeWindowId={windowStack.at(-1) && (state.packs.some((pack) => pack.id === windowStack.at(-1)) ? `pack:${windowStack.at(-1)}` : windowStack.at(-1))}
      dependencies={[
        ...(!isUploadOpen ? [
          { id: "action:upload", title: "Add Dub", onOpen: () => { if (openSingleUpload("dub")) setWindowUpload(true); } },
          { id: "action:upload-vocal", title: "Add Vocal", onOpen: () => { if (openSingleUpload("vocal")) setWindowUpload(true); } },
          { id: "action:create-pack", title: "Create a Dub Pack, Stems/Presets Bundle or Vocal Pack", onOpen: () => { if (openPackJourney()) setWindowUpload(true); } },
        ] : []),
        ...(!isProfileEditOpen ? [{ id: "action:edit-profile", title: "Edit your profile", onOpen: () => setIsProfileEditOpen(true) }] : []),
        ...(!isStartConversationOpen ? [{ id: "action:start-conversation", title: "Start a conversation", onOpen: () => setIsStartConversationOpen(true) }] : []),
        ...state.packs.map((pack) => ({ id: `pack:${pack.id}`, title: `Pack: ${pack.title}`, onOpen: () => openPackWindow(pack) })),
        ...state.dubs.map((dub) => ({ id: `track:${dub.id}`, title: `${dub.mediaKind === "vocal" ? "Vocal" : dub.mediaKind === "stems-presets" ? "Stems/Presets" : "Dub"}: ${dub.title}`, onOpen: () => openDubWindow(dub) })),
        ...state.buddies.map((buddy) => ({ id: `conversation:${buddy.id}`, title: `Conversation: ${buddy.displayName}`, onOpen: () => openConversationWindow(buddy.id) })),
        ...groups.map((group) => ({ id: `conversation:group:${group.id}`, title: `Group: ${group.name}`, onOpen: () => openConversationWindow(`group:${group.id}`) })),
        ...[state.member, ...state.buddies, ...state.suggestedMembers].map((person) => ({
          id: `profile:${person.username}`, title: `Profile: ${person.displayName}`, onOpen: () => openProfile(person.username),
        })),
      ]}
      featureWindows={{ stack: windowStack, onActivate: raiseWindow, onRemove: dropWindow }}>
    <DashboardTemplate
      className={`community-dashboard-template vault-theme ${playerLayout.dashboardClassName}${activeSection === "messenger" ? " community-dashboard-template--messenger" : ""}`}
      scrollContent
      scrollResetKey={activeSection}
      community={!mobile && activeSection !== "messenger" && activeSection !== "your-circle" && circle}
      contentOverlay={<Tutorials key={state.member.id} ownerId={state.member.id} isOpen={tutorialsOwner === state.member.id}
        preferredGroupId={artistTypeDetails[state.account?.artistType ?? "producer"].mediaKind === "vocal" ? "vocals" : "dubs"}
        startRequest={signupJourney?.ownerId === state.member.id && !signupJourney.started
          ? { id: signupJourney.ownerId, lessonId: "media" } : undefined}
        onStartHandled={() => setSignupJourney((current) => current && current.ownerId === state.member?.id ? { ...current, started: true } : current)}
        onWalkthroughEnd={() => {
          if (!signupJourney || signupJourney.ownerId !== state.member?.id || signupJourney.ended) return;
          setSignupJourney((current) => current && current.ownerId === state.member?.id ? { ...current, ended: true } : current);
          setTutorialsOwner(null);
        }}
        onOpenChange={(open) => setTutorialsOwner(open ? state.member?.id ?? null : null)}
        onNavigateStep={navigateTutorialStep}
        onStepChange={setTutorialStep}
        onAction={(action) => {
          if (action === "enable-explorer") { setExplorerIntroduction(true); return; }
          if (action === "workspace" && tutorialStep?.journey) {
            navigateTutorialStep({ ...tutorialStep, journey: { ...tutorialStep.journey, surface: "workspace" } });
            tutorialActivity.report({ type: "workspace-opened" });
            return;
          }
          if (action === "upload") { showUploadPicker(); return; }
          if (action === "open-file") {
            const file = vaultDubs[0];
            if (file) openDubWindow(file);
            else { navigateTo("dubs"); notify("No accessible file is available yet. You can skip this step and return later.", "info"); }
            return;
          }
          const destination = sections.find((section) => section === (action === "alist" && !approved ? "alist-application" : action));
          if (destination) { navigateTo(destination); tutorialActivity.report({ type: "navigate", value: destination }); }
          else notify("This tutorial destination is not available.", "error");
        }} />}
      header={
        <div className="app-header-region">
        <AppHeader
          className="app-topbar"
          leading={<HistoryNavigation canGoBack={history.canGoBack} onBack={history.goBack} />}
          logoSrc={cre8LogoSrc}
          brandDescriptor="Dub Vault"
          createLabel="+ Upload"
          uploadIconOnly
          onCreate={() => {
            uploadPickerTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            if (!requireUploadAccess()) return;
            setUploadPickerOpen(true);
          }}
          onEditProfile={() => setIsProfileEditOpen(true)}
          onAccountSettings={openAccountSettings}
          onHelp={() => setTutorialsOwner(state.member?.id ?? null)}
          onExplorer={simple ? () => setExplorerIntroduction(true) : undefined}
          onLogout={() => {
            void workspace.flush().then(removeDevicePushSubscription).then(logout).catch((logoutError: unknown) => {
              notify(
                logoutError instanceof Error
                  ? logoutError.message
                  : "Sign out failed.",
                "error",
              );
            });
          }}
          notifications={notifications}
          pushSettings={<PushSettings />}
          onClearNotifications={clearNotifications}
          onDismissNotification={dismissNotification}
          onActivateNotification={openNotification}
          onMessages={() => {
            setChatBuddyId("");
            setChatNavigationKey((key) => key + 1);
            navigateTo("messenger");
          }}
          onNotifications={markNotificationsRead}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search tracks or members"
          searchValue={searchQuery}
          unreadNotificationCount={unreadNotificationCount}
          unreadMessageCount={unreadCount}
          userName={state.member.displayName}
          userAvatarUrl={state.member.avatarUrl}
          variant="compact"
        />
        {appStatus}
        {state.account && !state.account.emailVerified && <DismissibleNotice
          key={state.member.id}
          label="recovery email reminder"
          storageKey={`cre8:recovery-email-notice-dismissed:${state.member.id}`}>
          <span>{state.account.email ? "Verify your email to enable password recovery." : "Add and verify a recovery email to protect your account."}</span>{" "}
          <Button size="small" variant="tertiary" onClick={openAccountSettings}>Account settings</Button>
        </DismissibleNotice>}
        {previewTrack && playerLayout.isHeader && <div aria-hidden="true" className="app-header-player-slot" />}
        </div>
      }
      navigation={
        <Navigation
          domainActions
          activeItem={sectionLabels[activeSection]}
          className="app-sidebar"
          hideOnMobile
          logoSrc={cre8LogoSrc}
          brandDescriptor="Dub Vault"
          sections={interactiveNavigationSections}
          userDetail={state.member.role}
          userName={state.member.displayName}
          userAvatarUrl={state.member.avatarUrl}
          onUserProfile={() => { if (state.member) openProfile(state.member.username); }}
        />
      }
      footer={
        <footer className="app-sticky-footer" aria-label="Media and navigation">
        {appPlayer}
        <MobileNavigation activeItem={sectionLabels[activeSection]}
          primaryHrefs={["#dubs", "#vocals", "#stems-presets", "#messenger"]}
          sections={interactiveNavigationSections} />
        </footer>
      }
    >
      <div className="upload-workspace" hidden={!editorOpen}>
      {stemUpload && state.account?.canUpload && <StemBundleUpload onActivity={reportUpload} initialRecipient={stemUpload.recipient} conversation={stemUpload.conversation}
        initialFiles={stemSeedFiles.length ? stemSeedFiles : undefined}
        buddies={state.buddies} groups={groups.filter((group) => !group.archived).map((group) => ({ id: `group:${group.id}`, name: group.name }))}
        onSend={(recipient, pack, requestId) => sendMessage(recipient, `Shared a Stems/Presets bundle: ${pack.title}`, undefined, pack.id, true, requestId)}
        onCreateGroup={(name, userIds, pack, requestId) => createGroupConversation(name, userIds, {
          requestId, initialShare: { packId: pack.id, confirmAccess: true },
        })}
        onSaved={() => {
          refreshOwnedPacks();
          void refreshCommunity().catch((error: unknown) => notify(error instanceof Error ? error.message : "Could not refresh your bundles.", "error"));
        }}
        onClose={() => setStemUpload((current) => current === stemUpload ? null : current)} />}
      <Modal
        isOpen={isUploadOpen && state.account?.canUpload === true}
        onModeChangeClose={() => {
          setIsUploadOpen(false); setUploadPackMounted(false); setUploadFormDirty(false); setPackJourneyDirty(false);
          setCreatePack(false); setPendingPackDub(null); setPendingEditPack(null); setUploadConversation(null);
        }}
        presentation={windowUpload ? "feature" : "page"} openRequest={uploadOpenRequest}
        hidePageActions
        closeDisabled={Boolean(uploadProgress) || isUploadSubmitting || packJourneyBusy}
        onClose={() => {
          if (!uploadProgress && !isUploadSubmitting && !packJourneyBusy) {
            if ((packJourneyDirty || uploadFormDirty) && !window.confirm("Leave the editor? Unsaved edits and files not yet uploaded will be lost. Saved files remain in the pack.")) return;
            setIsUploadOpen(false);
            setUploadConversation(null);
            setUploadPackMounted(false); setPackJourneyDirty(false); setUploadFormDirty(false);
            setCreatePack(false); setPendingPackDub(null); setPendingEditPack(null);
          }
        }}
        title={editorTitle}
      >
        {isUploadOpen && state.account?.canUpload === true && <>
        {uploadMode === "dub" && <div className="single-upload-editor" onChangeCapture={() => setUploadFormDirty(true)} onClickCapture={(event) => {
          if (event.target instanceof Element && event.target.closest("button[aria-pressed]")) setUploadFormDirty(true);
        }}><ModalFooterOutlet><DubUploadForm
          initialDub={editingDub ?? undefined} key={editingDub?.id ?? `${uploadMediaKind}-${uploadConversation?.id ?? "standalone"}`} initialMediaKind={uploadMediaKind} lockMediaKind={!editingDub}
          artists={state.artists}
          buddies={state.buddies}
          aListMembers={aListMembers}
          conversation={uploadConversation ?? undefined}
          initialAudioFile={uploadSeedFile ?? undefined}
          onSubmit={editingDub ? async (values) => {
            setIsUploadSubmitting(true);
            try {
              const saved = await handleUpdateDub(editingDub.id, values);
              if (saved && editorOriginRef.current) editorGoBack(true);
              return Boolean(saved);
            } finally { setIsUploadSubmitting(false); }
          } : handleShareDub}
          submissionError={uploadError}
          uploadProgress={uploadProgress}
          onCancel={() => {
            if (uploadFormDirty && !window.confirm("Discard this upload? Unsaved details and selected files will be lost.")) return;
            editorGoBack(true);
          }}
        /></ModalFooterOutlet></div>}
        <div hidden={uploadMode !== "pack"}>
          {uploadPackMounted ? <PackWorkspace onActivity={reportUpload} key={packJourneyRequest} username={state.member.username}
            initialFiles={packSeedFiles.length ? packSeedFiles : undefined}
            conversation={uploadConversation ?? undefined}
            onPrivatePublished={(media, selection) => handlePrivatePublished(media, selection, uploadConversation ?? undefined)} renderDeliveryResult={renderDeliveryResults}
            onEditorExit={windowUpload ? undefined : () => editorGoBack(true)}
            mediaKind={packJourneyKind} onEditorHeadingChange={setPackHeading} {...packPlaybackControls}
            dubs={myDubs} artists={state.artists} buddies={state.buddies} playback={state} communityPacks={state.packs}
            onPlay={togglePlayback} onPlayAll={playPack} onSeek={seekPlaybackProgress} onVolume={setVolume}
            onDownloadDub={async (dub) => { await downloadDubFile(dub.id); await refreshCommunity(); }}
            onCommunityChange={async () => { await refreshCommunity(); refreshOwnedPacks(); }} create={createPack} pendingDub={pendingPackDub} editPack={pendingEditPack}
            onOpenPack={openPackWindow} onDeletePack={handleDeletePack} onBusyChange={setPackJourneyBusy} onDirtyChange={setPackJourneyDirty}
            onOpened={() => { setCreatePack(false); setPendingPackDub(null); setPendingEditPack(null); refreshOwnedPacks(); }} /> : null}
          {uploadMode === "pack" && !windowUpload && (
            <Button variant="tertiary" disabled={packJourneyBusy || isUploadSubmitting || Boolean(uploadProgress)} onClick={() => editorGoBack()}>
              Leave pack editor
            </Button>
          )}
        </div></>}
      </Modal>
      </div>
      <div hidden={editorOpen} className={`app-content${activeSection === "messenger" ? " app-content--messenger" : ""}`}>
        {signupJourney?.ownerId === state.member.id && signupJourney.ended && signupJourney.sharedHref && <section aria-label="Shared release">
          <p>The release you came to hear is ready when you are.</p>
          <a className="button button--primary" data-action-domain="general" href={signupJourney.sharedHref}
            onClick={() => setSignupJourney(null)}>Open shared release</a>
        </section>}
        {!isUploadOpen && renderDeliveryResults()}
        {activeSection !== "messenger" && <DemoModeNotice />}
        {activeSection === "your-circle" && circle}
        {publishedDub && activeSection !== "my-dubs" && activeSection !== "my-stems-presets" && activeSection !== "my-vocals" && activeSection !== "messenger" && (
          <section className="app-published-dub" aria-label="Published dub">
            <p><strong>{publishedDub.title}</strong> is published. Manage its details and access in Your {publishedDub.mediaKind === "vocal" ? "Vocals" : "Dubs"}.</p>
            <Button actionDomain={publishedDub.mediaKind ?? "dub"} onClick={() => { navigateTo(publishedDub.mediaKind === "vocal" ? "my-vocals" : "my-dubs"); setPublishedDub(null); }} size="small">View in Your {publishedDub.mediaKind === "vocal" ? "Vocals" : "Dubs"}</Button>
            <Button onClick={() => setPublishedDub(null)} size="small" variant="tertiary" aria-label="Dismiss published dub shortcut">Dismiss</Button>
          </section>
        )}
        {(Boolean(vaultKind) || aListView) && (!aListView || approved) && (
          <>
            <LatestDubsTemplate
              key={activeSection}
              packs={state.packs.filter((pack) => (!vaultKind || pack.kind === vaultKind)
                && isFeedDub(pack, aListView, approved, dubSearchFilters.distributions.includes("private")))}
              mediaKind={vaultKind}
              activePackId={state.queuePackId} onActivateQueue={activatePackQueue}
              onPlayPack={playPack}
              onSharePack={beginSharingPack}
              onOpenPack={openPackWindow}
              onEditPack={beginPackEdit}
              onDeletePack={handleDeletePack}
              onDownloadPack={async (pack) => { await downloadPack(pack.id); await refreshCommunity(); }}
              dubs={isDubSearchActive ? (dubSearch.results ?? []).map((dub) => {
                const current = dubsById.get(dub.id);
                return current && (!vaultKind || (current.mediaKind ?? "dub") === vaultKind) && isFeedDub(current, aListView, approved, dubSearchFilters.distributions.includes("private")) ? current : null;
              }).filter((dub): dub is Dub => dub !== null) : vaultDubs.filter((dub) => isFeedDub(dub, aListView, approved))}
              aListOnly={aListView}
              queryAlreadyFiltered={isDubSearchActive}
              likedDubIds={state.likedDubIds}
              nowPlayingId={state.nowPlayingId}
              isPlaying={state.isPlaying}
              currentTimeSeconds={state.currentTime}
              durationSeconds={state.duration}
              volume={state.volume}
              shuffle={state.shuffle}
              repeat={state.repeat}
              playbackError={state.playbackError}
              onSeek={seekPlayback}
              onSeekProgress={seekPlaybackProgress}
              onPrevious={playPreviousDub}
              onNext={playNextDub}
              onVolumeChange={setVolume}
              onShuffleChange={setShuffle}
              onRepeatChange={setRepeat}
              onDownload={downloadDub}
              currentUsername={state.member.username}
              onEditDub={beginDubEdit}
              onDeleteDub={beginDubDelete}
              onShareWithFriend={beginSharingDub}
              showIntro={false}
              onUpload={(activeSection === "dubs" || activeSection === "vocals") && state.account?.canUpload
                ? () => openSingleUpload(activeSection === "vocals" ? "vocal" : "dub") : undefined}
              onUploadPack={(activeSection === "dubs" || activeSection === "vocals") && state.account?.canUpload
                ? () => openPackJourney(activeSection === "vocals" ? "vocal" : "dub") : undefined}
              compactHeader={Boolean(vaultKind)}
              showDistributionFilter={false}
              feedName={sectionLabels[activeSection]}
              onOpenProfile={openProfile}
              onOpenDub={openDubWindow}
              onPlay={togglePlayback} onPlaySingle={toggleSinglePlayback}
              onQueryChange={setSearchQuery}
              query={searchQuery}
              filters={dubSearchFilters}
              quickTags={vaultQuickTags}
              onFiltersChange={setDubSearchFilters}
              fileTypes={[...new Set(vaultDubs.filter((dub) => isFeedDub(dub, aListView, approved, !aListView)).map((dub) => dub.audioFormat ?? dub.audioFileName?.split(".").pop()?.toUpperCase()).filter((value): value is string => Boolean(value)))].sort()}
              isSearching={dubSearch.isSearching}
              searchError={dubSearch.error}
            />
          </>
        )}
        {aListView && !approved && <section className="empty-state" aria-label="A List access">
          <h1>{sectionLabels[activeSection]}</h1>
          <p>A-List approval is required to view these releases.</p>
          <Button onClick={() => navigateTo("alist-application")}>Apply for A-List</Button>
        </section>}
        {activeSection === "alist-application" && <AListApplication
          key={`${state.member.id}-${state.aListApplication?.id ?? "new"}`}
          application={state.aListApplication}
          artistName={state.member.displayName}
          approved={state.member.aListApproved}
          onSubmit={submitAListApplication}
        />}
        {activeSection === "buddies" && (
          <BuddyListTemplate
            buddies={state.buddies}
            suggestedMembers={state.suggestedMembers}
            onAddFriend={(buddy) => void addBuddy(buddy.username)}
            memberSearchQuery={memberSearchQuery}
            memberSearchResults={memberSearchResults.map((member) => {
              const current = suggestedByUsername.get(member.username);
              return current ? { ...member, avatarUrl: current.avatarUrl } : member;
            })}
            isSearchingMembers={isSearchingMembers}
            onMemberSearchQueryChange={setMemberSearchQuery}
            onAddMatchedMember={(member) => void addBuddy(member.username)}
            onOpenChat={openChat}
            onQueryChange={setSearchQuery}
            onRemoveFriend={(buddyId) => void removeBuddy(buddyId)}
            onSelectProfile={openProfile}
            query={searchQuery}
          />
        )}
        {(personalVaultKind || activeSection === "full-library") && (
          <LibraryTemplate key={activeSection}
            downloads={state.library}
            tracks={personalVaultKind ? personalVaultTracks.filter((dub) => (dub.mediaKind ?? "dub") === personalVaultKind) : accessibleTracks}
            packs={state.packs.filter((pack) => pack.status === "published" && isFeedDub(pack, false, approved, true))}
            activePackId={state.queuePackId}
            onActivateQueue={activatePackQueue}
            onPlayPack={playPack}
            onOpenPack={openPackWindow}
            onDownloadPack={handleDownloadPack}
            onSharePack={beginSharingPack}
            vaultKind={personalVaultKind}
            onDownload={downloadDub}
            onPlay={toggleSinglePlayback}
            likedDubIds={state.likedDubIds}
            nowPlayingId={state.nowPlayingId}
            isPlaying={state.isPlaying}
            currentTimeSeconds={state.currentTime}
            durationSeconds={state.duration}
            volume={state.volume}
            shuffle={state.shuffle}
            repeat={state.repeat}
            playbackError={state.playbackError}
            onSeek={seekPlayback}
            onSeekProgress={seekPlaybackProgress}
            onPrevious={playPreviousDub}
            onNext={playNextDub}
            onVolumeChange={setVolume}
            onShuffleChange={setShuffle}
            onRepeatChange={setRepeat}
            onOpenProfile={openProfile}
            onOpenDub={openDubWindow}
            currentUsername={state.member.username}
            onEditDub={beginDubEdit}
            onDeleteDub={beginDubDelete}
            onShareWithFriend={beginSharingDub}
          />
        )}
        {(activeSection === "shared-with-me" || activeSection === "stems-presets" || activeSection === "shared-vocals") && (
          <SharedWithMeTemplate key={sharedMediaKind} mediaKind={sharedMediaKind}
            dubs={sharedDubs.filter((dub) => (dub.mediaKind ?? "dub") === sharedMediaKind && (sharedMediaKind !== "stems-presets" || dub.distribution === "private"))}
            packs={state.packs.filter((pack) => pack.kind === sharedMediaKind && state.sharedPackIds?.has(pack.id) && (sharedMediaKind !== "stems-presets" || pack.distribution === "private"))}
            onUploadStems={sharedMediaKind === "stems-presets" && state.account?.canUpload ? () => openStemUpload() : undefined}
            activePackId={state.queuePackId} onActivateQueue={activatePackQueue} onPlayPack={playPack}
            onOpenPack={openPackWindow}
            onDownloadPack={handleDownloadPack} onSharePack={beginSharingPack}
            currentUsername={state.member.username}
            likedDubIds={state.likedDubIds}
            nowPlayingId={state.nowPlayingId}
            isPlaying={state.isPlaying}
            currentTimeSeconds={state.currentTime}
            durationSeconds={state.duration}
            volume={state.volume}
            shuffle={state.shuffle}
            repeat={state.repeat}
            playbackError={state.playbackError}
            onSeek={seekPlayback}
            onSeekProgress={seekPlaybackProgress}
            onPrevious={playPreviousDub}
            onNext={playNextDub}
            onVolumeChange={setVolume}
            onShuffleChange={setShuffle}
            onRepeatChange={setRepeat}
            onDownload={downloadDub}
            onPlay={togglePlayback} onPlaySingle={toggleSinglePlayback}
            onOpenProfile={openProfile}
            onOpenDub={openDubWindow}
            onShareWithFriend={beginSharingDub}
            onEdit={beginDubEdit}
            onDelete={beginDubDelete}
          />
        )}
        {(activeSection === "my-dubs" || isMyVocals) && (() => {
          const kind = isMyVocals ? "vocal" : "dub";
          const packs = ownedPacks.filter((pack) => pack.kind === kind);
          const files = [...ownedMedia, ...packs.flatMap((pack) => pack.items.map(({ dub }) => dub))];
          return <LatestDubsTemplate key={activeSection} mediaKind={kind} compactHeader feedName={ownedMediaTitle}
            dubs={ownedMedia} packs={packs} activePackId={state.queuePackId} onActivateQueue={activatePackQueue}
            likedDubIds={state.likedDubIds} nowPlayingId={state.nowPlayingId} isPlaying={state.isPlaying}
            currentTimeSeconds={state.currentTime} durationSeconds={state.duration} volume={state.volume}
            shuffle={state.shuffle} repeat={state.repeat} playbackError={state.playbackError}
            onSeek={seekPlayback} onSeekProgress={seekPlaybackProgress} onPrevious={playPreviousDub} onNext={playNextDub}
            onVolumeChange={setVolume} onShuffleChange={setShuffle} onRepeatChange={setRepeat}
            onDownload={downloadDub} onOpenProfile={openProfile} onOpenDub={openDubWindow}
            onPlay={togglePlayback} onPlaySingle={toggleSinglePlayback} onPlayPack={playPack} onOpenPack={openPackWindow}
            onSharePack={beginSharingPack} onEditPack={beginPackEdit} onDeletePack={handleDeletePack}
            onDownloadPack={handleDownloadPack} currentUsername={state.member.username}
            onEditDub={beginDubEdit} onDeleteDub={beginDubDelete} onShareWithFriend={beginSharingDub}
            query={ownedVaultQuery[kind]} onQueryChange={(query) => setOwnedVaultQuery((current) => ({ ...current, [kind]: query }))}
            filters={ownedVaultFilters[kind]} onFiltersChange={(filters) => setOwnedVaultFilters((current) => ({ ...current, [kind]: filters }))}
            quickTags={[...new Set(files.flatMap((dub) => dub.tags ?? []))]}
            fileTypes={[...new Set(files.map(trackFormat).filter(Boolean))].sort()}
            ownedCollection={{
              loading: ownedPacksLoading, error: ownedPacksError, onRetry: refreshOwnedPacks,
              onAddToPack: (dub) => openPackJourney(kind, dub), onRevokeGrant: revokeDubGrant,
              actions: <div className="owned-media__actions" role="group" aria-label={`${ownedMediaTitle} actions`}>
                <Button actionDomain="general" leadingIcon={<Upload />} onClick={() => openSingleUpload(kind)}>Add {isMyVocals ? "Vocal" : "Dub"}</Button>
                <Button actionDomain="general" variant="primary" leadingIcon={<Folder />} onClick={() => openPackJourney(kind)}>Add Pack</Button>
              </div>,
            }} />;
        })()}
        {(isMyStemsPresets || isAllUploads) && <div className="owned-media">
          <section className="owned-media__create" aria-label={`Add to ${ownedMediaTitle}`}>
          <div className="owned-media__create-copy"><strong>{ownedMediaTitle}</strong><p>{isAllUploads ? "Your files, packs and drafts. Add music by choosing a media type and a single file or pack." : isMyStemsPresets ? "Upload stems and preset ZIPs together in a private bundle." : "Upload a single file or bring a release together as a pack."}</p></div>
          <div className="owned-media__actions" role="group" aria-label={`${ownedMediaTitle} actions`}>
            <Button actionDomain="general" leadingIcon={<Upload />} onClick={() => {
              if (isAllUploads) { showUploadPicker(); return; }
              if (isMyStemsPresets) openStemUpload();
              else openSingleUpload(isMyVocals ? "vocal" : "dub");
            }}>{isAllUploads ? "Start an upload" : `Add ${isMyVocals ? "Vocal" : isMyStemsPresets ? "Stems/Presets" : "Dub"}`}</Button>
            <Button actionDomain="general" variant="primary" leadingIcon={<Folder />} onClick={() => openPackJourney(ownedMediaKind)}>Add Pack</Button>
          </div>
          {isMyStemsPresets && <p className="owned-media__hint">Private only. Only you and people you explicitly share with can access the pack.</p>}
          </section>
          <MyDubsTemplate key={ownedMediaKind ?? "all"} mediaKind={isAllUploads ? "all" : ownedMediaKind} title={ownedMediaTitle}
            searchControls={isAllUploads ? <DubSearchToolbar query={allUploadsQuery}
              activeCount={getDubSearchFilterCount(allUploadsFilters, ["worldwide", "private", "alist"]) + (allUploadsQuery.trim() ? 1 : 0)}>
            {(onSearch) => <DubSearch mediaKind={ownedMediaKind ?? "all"} showMediaKindFilter
              query={allUploadsQuery} onQueryChange={setAllUploadsQuery}
              filters={allUploadsFilters} onFiltersChange={setAllUploadsFilters} onSearch={onSearch}
              defaultDistributions={["worldwide", "private", "alist"]}
              distributionHint="All your audiences are included by default, including private uploads. Pack audience applies to the release; file details must match the same file within a pack."
              fileTypes={[...new Set(myDubs.map(trackFormat).filter(Boolean))].sort()}
              resultLabel="releases"
              isSearching={ownedPacksLoading}
              resultCount={ownedMediaResultCount} />}
          </DubSearchToolbar> : undefined}
            collectionSearch={isAllUploads ? { query: allUploadsQuery, filters: allUploadsFilters, onClear: clearAllUploadsFilters } : undefined}
            dubs={ownedMedia}
            packs={ownedPacks.filter((pack) => !ownedMediaKind || pack.kind === ownedMediaKind)}
            onCollectionCountChange={setOwnedMediaResultCount}
            collectionLoading={ownedPacksLoading}
            collectionError={ownedPacksError}
            onRetryCollection={refreshOwnedPacks}
            renderPack={(pack) => <OwnedPackCard pack={pack} username={state.member?.username ?? ""}
              playback={state} {...packPlaybackControls} onPlay={togglePlayback} onPlayAll={playPack}
              onOpenPack={openPackWindow} onEditPack={beginPackEdit} onDeletePack={handleDeletePack} />}
            likedDubIds={state.likedDubIds}
            nowPlayingId={state.nowPlayingId}
            isPlaying={state.isPlaying}
            currentTimeSeconds={state.currentTime}
            durationSeconds={state.duration}
            volume={state.volume}
            shuffle={state.shuffle}
            repeat={state.repeat}
            playbackError={state.playbackError}
            onSeek={seekPlayback}
            onSeekProgress={seekPlaybackProgress}
            onPrevious={playPreviousDub}
            onNext={playNextDub}
            onVolumeChange={setVolume}
            onShuffleChange={setShuffle}
            onRepeatChange={setRepeat}
            onDownload={downloadDub}
            onPlay={toggleSinglePlayback}
            onEditDub={beginDubEdit}
            onDeleteDub={beginDubDelete}
            onRevokeGrant={revokeDubGrant}
            onOpenProfile={openProfile}
            onOpenDub={openDubWindow}
            onShareWithFriend={beginSharingDub}
            onAddToPack={(dub) => openPackJourney(dub.mediaKind ?? "dub", dub)}
          />
          </div>}
        {activeSection === "messenger" && renderMessenger(chatBuddyId)}
        {activeSection === "profile" && profile && renderProfile(profile)}
        {activeSection === "profile" && !profile && <p role="status">This profile is no longer available.</p>}
      </div>
      {workspace.ready && workspaceOwner === state.member.id && <PackWindows key={state.member.id} withinLayer
        audibleContextId={state.audibleContextId}
        windows={packWindows.map((entry) => ({ ...entry, pack: state.packs.find((current) => current.id === entry.pack.id) ?? entry.pack }))}
        stack={windowStack}
        contexts={state.packContexts} onActivateWindowQueue={activateWindowQueue}
        onWindowSettingsChange={setWindowSettings}
        username={state.member.username} authenticated buddies={state.buddies} playback={state}
        onPrivatePublished={handlePrivatePublished} renderDeliveryResult={renderDeliveryResults}
        {...packPlaybackControls} onPlay={windowControls.togglePlayback} onPlayAll={windowControls.playPack}
        onPrevious={windowControls.playPreviousDub} onNext={windowControls.playNextDub}
        onSeek={windowControls.seekPlaybackProgress} onVolume={setVolume}
        onDownloadDub={async (dub) => { await downloadDubFile(dub.id); await refreshCommunity(); }}
        onCommunityChange={async () => { await refreshCommunity(); refreshOwnedPacks(); }}
        onActivate={raiseWindow}
        onClose={(id) => { setPackWindows((current) => current.filter(({ pack }) => pack.id !== id)); dropWindow(id); }}
        onEdit={beginPackEdit}>
        {profileWindows.map(({ username, openRequest, groupWith }) => {
          const person = [state.member, ...state.buddies, ...state.suggestedMembers].find((member) => member?.username === username);
          const id = `profile:${username}`;
          return <FloatingWindow key={id} windowId={id} title={`Profile: ${person?.displayName ?? username}`} kind="profile"
            className="profile-window" openRequest={openRequest} groupWith={groupWith}
            active={windowStack.at(-1) === id} order={Math.max(0, windowStack.indexOf(id))} onActivate={() => raiseWindow(id)}
            onClose={() => { setProfileWindows((current) => current.filter((entry) => entry.username !== username)); dropWindow(id); }}>
            {person ? renderProfile(person) : <p role="alert">This profile is no longer available.</p>}
          </FloatingWindow>;
        })}
        {conversationWindows.map(({ buddyId, openRequest, groupWith }) => {
          const buddy = state.buddies.find((entry) => entry.id === buddyId);
          const group = groups.find((entry) => `group:${entry.id}` === buddyId);
          if (!buddy && !group) return null;
          const id = `conversation:${buddyId}`;
          const messages = group?.messages ?? state.conversations.find((entry) => entry.buddyId === buddyId)?.messages ?? [];
          const track = messages.some((message) => !message.unsent && (message.dubId === state.nowPlayingId
            || Boolean(message.packId && message.packId === state.queuePackId))) ? state.dubs.find((dub) => dub.id === state.nowPlayingId) : null;
          return <FloatingWindow key={buddyId} windowId={id} title={group ? `Group: ${group.name}` : `Chat: ${buddy?.displayName}`} kind="conversation"
            openRequest={openRequest} groupWith={groupWith} active={windowStack[windowStack.length - 1] === id}
            order={Math.max(0, windowStack.indexOf(id))} onActivate={() => raiseWindow(id)}
            onClose={() => { setConversationWindows((current) => current.filter((entry) => entry.buddyId !== buddyId)); dropWindow(id); }}
            playback={track ? { isPlaying: state.isPlaying, onToggle: () => togglePlayback(track), trackTitle: track.title } : undefined}
            className="conversation-window">
            {renderMessenger(buddyId, true)}
          </FloatingWindow>;
        })}
        {trackWindows.map((entry) => {
          const dub = accessibleTracks.find((dub) => dub.id === entry.dubId);
          return dub && <TrackWindow key={dub.id} dub={dub} entry={entry} stack={windowStack} state={state}
            onActivate={raiseWindow} onClose={() => {
              setTrackWindows((current) => current.filter((item) => item.dubId !== dub.id)); dropWindow(`track:${dub.id}`);
            }} onActivateQueue={activateWindowQueue} onPlay={windowControls.togglePlayback} onSeek={windowControls.seekPlaybackProgress}
            onVolume={setVolume} onSettings={setWindowSettings} onDownload={downloadDub} />;
        })}
      </PackWindows>}
      {sharePack && <SharePackDialog key={sharePack.id} pack={sharePack}
        buddies={state.buddies} onClose={() => setSharingPack(null)}
        onSend={(buddyId, pack, confirmAccess) => sendPackMessage(buddyId, pack, confirmAccess, { notifyOnError: false, throwOnError: true })}
        onOpenChat={(buddyId) => { setSharingPack(null); openChat(buddyId); }}
        onShared={(sentIds) => {
          const names = sentIds.map((id) => state.buddies.find((buddy) => buddy.id === id)?.displayName ?? id);
          notify(`${sharePack.title} was sent to ${names.join(", ")} in Messenger.`);
        }} />}
      {sharingDub && (
        <ShareDubDialog
          buddies={(dubsById.get(sharingDub.dub.id) ?? sharingDub.dub).distribution === "alist" ? aListMembers : state.buddies}
          friends={state.buddies}
          dub={dubsById.get(sharingDub.dub.id) ?? sharingDub.dub}
          key={`${sharingDub.dub.id}-${(dubsById.get(sharingDub.dub.id) ?? sharingDub.dub).aListPublic === true}`}
          initialBuddyIds={sharingDub.failedIds?.map((id) => shareDialogId(id, dubsById.get(sharingDub.dub.id) ?? sharingDub.dub))}
          initiallySentIds={sharingDub.sentIds?.map((id) => shareDialogId(id, dubsById.get(sharingDub.dub.id) ?? sharingDub.dub))}
          initialFailure={Boolean(sharingDub.failedIds?.length)}
          externalShareUrl={externalDubUrl(sharingDub.dub.id)}
          onUpdatePreview={sharingDub.dub.uploader === state.member.username
            ? (seconds) => updateDubPreview(sharingDub.dub.id, seconds)
            : undefined}
          onClose={() => setSharingDub(null)}
          onOpenProfile={(username) => { setSharingDub(null); openProfile(username); }}
          onPlay={togglePlayback}
          onSeekProgress={(progress, dub) => seekPlaybackProgress(progress, dub)}
          isCurrentTrack={state.nowPlayingId === sharingDub.dub.id}
          isPlaying={state.isPlaying}
          currentTimeSeconds={state.currentTime}
          durationSeconds={state.duration}
          playbackError={state.playbackError}
          onFindFriends={() => {
            setSharingDub(null);
            navigateTo("buddies");
          }}
          onOpenChat={(buddyId) => {
            setSharingDub(null);
            if (buddyId.startsWith("member:")) {
              const userId = buddyId.slice("member:".length);
              const resolvedId = memberBuddyIds.current.get(userId) ?? state.buddies.find((buddy) => buddy.userId === userId)?.id;
              if (!resolvedId) {
                notify("The conversation could not be opened.", "error");
                return;
              }
              openChat(resolvedId);
            } else openChat(buddyId);
          }}
          onSendMessage={sendShareToRecipient}
          onShared={(sentIds) => {
            const names = sentIds.map((id) => state.buddies.find((buddy) => buddy.id === id)?.displayName ?? id);
            notify(`${(dubsById.get(sharingDub.dub.id) ?? sharingDub.dub).title} was sent to ${names.join(", ")} in Messenger.`);
          }}
        />
      )}
      <Modal
        isOpen={uploadPickerOpen}
        presentation="modal"
        onClose={closeUploadPicker}
        title="Upload"
      >
        <div className="upload-picker" role="group" aria-label="Upload options">
          <Button actionDomain="dub" leadingIcon={<Disc3 aria-hidden="true" />} onClick={() => chooseUploadKind("dub")}>Dubs</Button>
          <Button actionDomain="dub" leadingIcon={<Folder />} onClick={() => chooseUploadKind("dub", true)}>Dub Pack</Button>
          <Button actionDomain="vocal" leadingIcon={<Microphone aria-hidden="true" />} onClick={() => chooseUploadKind("vocal")}>Vocals</Button>
          <Button actionDomain="vocal" leadingIcon={<Folder />} onClick={() => chooseUploadKind("vocal", true)}>Vocal Pack</Button>
          <Button actionDomain="stems-presets" leadingIcon={<AudioLines aria-hidden="true" />} onClick={() => chooseUploadKind("stems-presets")}>Stems/Presets</Button>
          <Button variant="tertiary" onClick={closeUploadPicker}>Cancel</Button>
        </div>
      </Modal>
      {isProfileEditOpen && state.member && <EditProfileDialog
        profile={state.member}
        onClose={() => setIsProfileEditOpen(false)}
        onSubmit={updateProfile}
      />}
      {isAccountSettingsOpen && (state.account ? <AccountSettingsDialog
        account={state.account} onUpdate={updateAccount} onResend={() => requestVerification()}
        onClose={() => setIsAccountSettingsOpen(false)}
      /> : <Modal isOpen title="Account settings" onClose={() => setIsAccountSettingsOpen(false)}>
        <p role="status">Account details are not available yet.</p><Button onClick={openAccountSettings}>Retry account details</Button>
      </Modal>)}
      <Modal
        isOpen={isStartConversationOpen}
        onClose={() => setIsStartConversationOpen(false)}
        title="Start a conversation"
      >
        <Button variant="primary" onClick={() => { setIsStartConversationOpen(false); setGroupSeed([]); }}>New group conversation</Button>
        <div className="start-conversation-list">
          {state.suggestedMembers.length > 0 ? (
            state.suggestedMembers.map((member) => (
              <ArtistCard
                key={member.username}
                name={member.displayName}
                username={member.username}
                avatarUrl={member.avatarUrl}
                aListApproved={member.aListApproved}
                detail={member.genre}
                onOpenProfile={(username) => { setIsStartConversationOpen(false); openProfile(username); }}
                action={<Button social actionDomain="general" onClick={() => void startConversation(member.username)} size="small" variant="primary">Message</Button>}
              />
            ))
          ) : (
            <p className="empty-state">You’re already connected with everyone.</p>
          )}
        </div>
      </Modal>
      {groupSeed && <CreateGroupDialog buddies={state.buddies} initialBuddyIds={groupSeed} onClose={() => setGroupSeed(null)}
        onCreate={async (name, userIds, requestId) => {
          const id = await createGroupConversation(name, userIds, { requestId });
          if (!id) return false;
          setGroupSeed(null);
          openChat(`group:${id}`);
          return true;
        }} />}
      {groups.filter((group) => group.id === groupDetailsId).map((group) => <GroupDetailsDialog key={group.id} group={group} inviteOnly={inviteOnly}
        currentUserId={state.member!.id} buddies={state.buddies} onClose={() => setGroupDetailsId(null)}
        onOpenProfile={openProfile} onAction={(action, input) => changeGroupConversation(group.id, action, input)} />)}
      <DubManagementDialogs
        artists={state.artists}
        buddies={state.buddies}
        aListMembers={aListMembers}
        deletingDub={deletingDub}
        editingDub={null}
        onCloseDelete={() => setDeletingDub(null)}
        onCloseEdit={() => setEditingDub(null)}
        onDeleteDub={async (dubId) => {
          const deleted = await deleteDub(dubId);
          if (deleted) refreshOwnedPacks();
          return deleted;
        }}
        onUpdateDub={handleUpdateDub}
        uploadError={uploadError}
        uploadProgress={uploadProgress}
      />
    </DashboardTemplate>
    </Workspace>
    {appDropActive && <div className={`dropzone__overlay dropzone__overlay--global media-kind--${activeSection.includes("stems") ? "stems-presets" : activeSection.includes("vocal") ? "vocal" : "dub"}`} role="status">
      <Upload aria-hidden="true" />
      <strong>{activeSection === "messenger" && chatBuddyId ? "Drop files to send to this conversation" : "Drop files to upload"}</strong>
    </div>}
    </TutorialNavigationContext.Provider>
    </TutorialActivityContext.Provider>
    <NotificationViewport
      notifications={simple ? activeNotifications : []}
      onDismiss={dismissNotification}
      uploadProgress={simple ? uploadProgress : undefined}
    />
    <Modal isOpen={explorerIntroduction} presentation="modal" guardModeChange={false} title="Choose how you work" onClose={() => setExplorerIntroduction(false)}>
      <p>Simple mode keeps music, uploads and conversations in pages and dialogs. Explorer adds workspaces, grouped windows and custom arrangements.</p>
      <p>Your previous Explorer session is preserved. Enabling it will not start audio.</p>
      <Button onClick={() => requestMode("explorer")}>Enable Explorer</Button>
      <Button variant="tertiary" onClick={() => setExplorerIntroduction(false)}>Stay in Simple mode</Button>
    </Modal>
    {simple && currentSimplePack && <Modal isOpen title={currentSimplePack.title} onClose={() => setSimplePack(null)}>
      {renderDeliveryResults(currentSimplePack.id)}
      <PackView pack={currentSimplePack} authenticated
        owner={currentSimplePack.ownerUsername === state.member.username} buddies={state.buddies} showPlayer
        playback={state} {...packPlaybackControls} onPlay={togglePlayback} onPlayAll={playPack}
        onSeek={seekPlaybackProgress} onVolume={setVolume} onDownloadDub={async (dub) => { await downloadDubFile(dub.id); await refreshCommunity(); }}
        onEdit={() => { setSimplePack(null); beginPackEdit(currentSimplePack); }}
        onDelete={() => setSimplePack(null)} onRefresh={async () => { await refreshCommunity(); }} />
    </Modal>}
    {simple && currentSimpleDub && <TrackWindow presentation="dialog" dub={currentSimpleDub} entry={{ dubId: currentSimpleDub.id, openRequest: 1 }} stack={[]}
      state={state} onActivate={() => undefined} onClose={() => setSimpleDub(null)}
      onActivateQueue={(tracks) => activatePackQueue(tracks)} onPlay={toggleSinglePlayback} onSeek={seekPlaybackProgress}
      onVolume={setVolume} onSettings={(_id, settings) => {
        if (settings.shuffle !== undefined) setShuffle(settings.shuffle);
        if (settings.repeat !== undefined) setRepeat(settings.repeat);
      }} onDownload={downloadDub} />}
    </AppModeContext.Provider>
    </LikeContext.Provider>
  );
}
