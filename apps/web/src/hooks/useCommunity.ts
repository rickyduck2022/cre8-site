import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  ArtistOption,
  Buddy,
  ChatMessage,
  ChatMessagePage,
  Conversation,
  Dub,
  DubPack,
  DubUploadFormValues,
  MemberProfile,
  UploadProgressState,
  AccountRegistrationValues,
  AccountDetails,
  AccountUpdate,
  LibraryDownload,
  AListApplication,
  AListApplicationFields,
  NotificationMessage,
  WindowWorkspace,
  TutorialActivity,
  GroupConversation,
  GroupInvitation,
  GroupAction,
  ConversationTarget,
  ConversationSearchMatch,
} from "@craft/ui";
import { uploadFile } from "../services/uploadFile";
import { readAudioDurationSeconds } from "../services/readAudioDuration";
import { useAudioPlayback, type PlaybackPosition } from "./useAudioPlayback";
import { useChatConnection } from "./useChatConnection";
import { useCommunityRail } from "./useCommunityRail";
import { useNotifications } from "./useNotifications";
import { useUploadResults } from "./useUploadResults";
import { downloadDubFile } from "../services/downloadDubFile";
import { getAccount, patchAccount } from "../services/account";

export interface Crate {
  id: string;
  name: string;
  dubIds: string[];
}

interface CommunitySnapshot {
  groupRevision?: number;
  groupConversations?: GroupConversation[];
  groupInvitations?: GroupInvitation[];
  windowWorkspace?: WindowWorkspace | null;
  member: MemberProfile;
  account: AccountDetails;
  lastPlayback: PlaybackPosition | null;
  artists: ArtistOption[];
  dubs: Dub[];
  draftDubs?: Dub[];
  packs?: DubPack[];
  sharedDubIds: string[];
  sharedPackIds?: string[];
  buddies: Buddy[];
  conversations: Conversation[];
  likedDubIds: string[];
  suggestedMembers: MemberProfile[];
  crates: Crate[];
  library: LibraryDownload[];
  aListApplication: AListApplication | null;
  notifications: NotificationMessage[];
}

interface CommunityState {
  groupConversations: GroupConversation[];
  groupInvitations: GroupInvitation[];
  windowWorkspace: WindowWorkspace | null;
  member: MemberProfile | null;
  account: AccountDetails | null;
  lastPlayback: PlaybackPosition | null;
  artists: ArtistOption[];
  dubs: Dub[];
  draftDubs: Dub[];
  packs: DubPack[];
  sharedDubIds: Set<string>;
  sharedPackIds: Set<string>;
  buddies: Buddy[];
  conversations: Conversation[];
  likedDubIds: Set<string>;
  suggestedMembers: CommunitySnapshot["suggestedMembers"];
  crates: Crate[];
  library: LibraryDownload[];
  aListApplication: AListApplication | null;
  serverNotifications: NotificationMessage[];
}

interface ApiError {
  error?: string;
}

const initialState: CommunityState = {
  groupConversations: [],
  groupInvitations: [],
  windowWorkspace: null,
  member: null,
  account: null,
  lastPlayback: null,
  artists: [],
  dubs: [],
  draftDubs: [],
  packs: [],
  sharedDubIds: new Set(),
  sharedPackIds: new Set(),
  buddies: [],
  conversations: [],
  likedDubIds: new Set(),
  suggestedMembers: [],
  crates: [],
  library: [],
  aListApplication: null,
  serverNotifications: [],
};

async function requestApi<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { "content-type": "application/json" }),
      ...options.headers,
    },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as ApiError;
    throw new Error(body.error ?? `Request failed (${response.status}).`);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

function jsonBody(value: unknown) {
  return JSON.stringify(value);
}

function conversationPath(id: string) {
  const target: ConversationTarget = id.startsWith("group:") ? { kind: "group", groupId: id.slice(6) } : { kind: "direct", buddyId: id };
  return target.kind === "group" ? `/api/group-conversations/${encodeURIComponent(target.groupId)}`
    : `/api/conversations/${encodeURIComponent(target.buddyId)}`;
}

function mergeMessages(...groups: ChatMessage[][]) {
  const byId = new Map<string, ChatMessage>();
  for (const message of groups.flat()) byId.set(message.id, message);
  return [...byId.values()].sort((left, right) => Date.parse(left.sentAt) - Date.parse(right.sentAt));
}

export function useCommunity(onTutorialActivity?: (activity: TutorialActivity) => void) {
  const tutorialActivity = useRef(onTutorialActivity);
  tutorialActivity.current = onTutorialActivity;
  const [state, setState] = useState(initialState);
  const tutorialOwner = useRef(state.member?.id);
  tutorialOwner.current = state.member?.id;
  function reportTutorialActivity(activity: TutorialActivity) {
    if (state.member?.id && tutorialOwner.current === state.member.id) tutorialActivity.current?.(activity);
  }
  const [loading, setLoading] = useState(true);
  const [uploadProgress, setUploadProgress] = useState<UploadProgressState | null>(null);
  const [uploadError, setUploadError] = useState("");
  const [error, setError] = useState("");
  const seenMessageIds = useRef(new Set<string>());
  const groupSnapshotRevision = useRef<{ ownerId: string; revision: number } | null>(null);
  const initialLoadFailed = useRef(false);
  const notificationState = useNotifications();
  const { notify } = notificationState;
  const { uploadResults, reportUpload, finishUpload, dismissUploadResult } = useUploadResults(notify, state.member?.id, true);
  const playbackTracks = useMemo(() => [...state.dubs, ...state.draftDubs], [state.dubs, state.draftDubs]);
  const communityRail = useCommunityRail(state.member?.id);
  const playback = useAudioPlayback(playbackTracks, notify, state.member?.id, state.lastPlayback, async (position) => {
    await requestApi("/api/playback", { method: "PUT", body: jsonBody(position), keepalive: true });
  }, {
    onTutorialActivity: reportTutorialActivity,
    onPlaybackStart: (dubId, packId) => {
      if (state.dubs.some((dub) => dub.id === dubId)) communityRail.record(dubId, packId);
    },
  });

  function applySnapshot(
    snapshot: CommunitySnapshot,
    announceIncomingMessages = false,
  ) {
    const revision = snapshot.groupRevision ?? 0;
    if (groupSnapshotRevision.current?.ownerId === snapshot.member.id && revision < groupSnapshotRevision.current.revision) return;
    groupSnapshotRevision.current = { ownerId: snapshot.member.id, revision };
    const newMessages: Array<{ conversationId: string; message: string }> = [];
    for (const conversation of snapshot.conversations) {
      for (const message of conversation.messages) {
        if (
          announceIncomingMessages &&
          message.sender === "them" &&
          !seenMessageIds.current.has(message.id)
        ) {
          newMessages.push({
            conversationId: conversation.buddyId,
            message: message.text,
          });
        }
        seenMessageIds.current.add(message.id);
      }
    }
    for (const group of snapshot.groupConversations ?? []) {
      for (const message of group.messages) {
        if (announceIncomingMessages && state.groupConversations.some((known) => known.id === group.id)
          && message.sender === "them" && !seenMessageIds.current.has(message.id)) {
          newMessages.push({ conversationId: `group:${group.id}`, message: `${message.author?.displayName ?? "A member"} in ${group.name}: ${message.text}` });
        }
        seenMessageIds.current.add(message.id);
      }
    }
    setState((current) => ({
      ...current,
      member: snapshot.member,
      account: snapshot.account,
      windowWorkspace: snapshot.windowWorkspace ?? null,
      lastPlayback: snapshot.lastPlayback,
      artists: snapshot.artists,
      dubs: snapshot.dubs,
      draftDubs: snapshot.draftDubs ?? [],
      packs: snapshot.packs ?? [],
      groupInvitations: snapshot.groupInvitations ?? [],
      groupConversations: (snapshot.groupConversations ?? []).map((group) => {
        const existing = current.groupConversations.find((entry) => entry.id === group.id);
        return { ...group, messages: mergeMessages(
          (existing?.messages ?? []).map((message) =>
            group.unsentMessageIds?.includes(message.id)
              ? { ...message, text: "", dubId: undefined, packId: undefined, unsent: true }
              : message.dubId && !snapshot.dubs.some((dub) => dub.id === message.dubId)
              ? { ...message, dubId: undefined, text: "This dub is no longer available." }
              : message.packId && !snapshot.packs?.some((pack) => pack.id === message.packId)
                ? { ...message, packId: undefined, text: "This pack is no longer available." } : message),
          group.messages) };
      }),
      sharedDubIds: new Set(snapshot.sharedDubIds),
      sharedPackIds: new Set(snapshot.sharedPackIds ?? []),
      buddies: snapshot.buddies,
      conversations: snapshot.conversations.map((conversation) => {
        const existing = current.conversations.find((item) => item.buddyId === conversation.buddyId);
        return {
          ...conversation,
          messages: mergeMessages(
            (existing?.messages ?? []).map((message) =>
              message.dubId && !snapshot.dubs.some((dub) => dub.id === message.dubId)
                ? { ...message, dubId: undefined, text: "This dub is no longer available." }
                : message.packId && !snapshot.packs?.some((pack) => pack.id === message.packId)
                  ? { ...message, packId: undefined, text: "This pack is no longer available." }
                : message,
            ),
            conversation.messages,
          ),
        };
      }),
      likedDubIds: new Set(snapshot.likedDubIds),
      suggestedMembers: snapshot.suggestedMembers,
      crates: snapshot.crates,
      library: snapshot.library ?? [],
      aListApplication: snapshot.aListApplication,
      serverNotifications: snapshot.notifications,
    }));
    for (const incoming of newMessages) {
      const buddyName = incoming.conversationId.startsWith("group:") ? "Group" : snapshot.buddies.find(
        (buddy) => buddy.id === incoming.conversationId,
      )?.displayName ?? "A friend";
      const excerpt = incoming.message.length > 100
        ? `${incoming.message.slice(0, 100)}...`
        : incoming.message;
      notify(`${buddyName} sent you a message: ${excerpt}`, "info", incoming.conversationId);
    }
  }

  async function refreshCommunity() {
    const ownerId = tutorialOwner.current;
    const snapshot = await requestApi<CommunitySnapshot>("/api/community");
    if (tutorialOwner.current === ownerId) applySnapshot(snapshot);
    return snapshot;
  }

  async function submitAListApplication(fields: AListApplicationFields) {
    try {
      await requestApi("/api/alist/application", { method: "POST", body: jsonBody(fields) });
      await refreshCommunity();
      notify("Your A-List application has been submitted.");
      return true;
    } catch (requestError) {
      notify(requestError instanceof Error ? requestError.message : "Application could not be submitted.", "error");
      return false;
    }
  }

  async function updateServerNotifications(path: string, method: "POST" | "DELETE") {
    try {
      applySnapshot(await requestApi<CommunitySnapshot>(path, { method }));
    } catch (requestError) {
      notify(requestError instanceof Error ? requestError.message : "Notifications could not be updated.", "error");
    }
  }

  const chatConnectionStatus = useChatConnection(
    state.member?.id,
    refreshCommunity,
    applySnapshot,
    (connectionError) => setError(connectionError.message),
    () => { playback.reset(); setState(initialState); },
    communityRail.refresh,
  );

  async function retryConnection() {
    try {
      await refreshCommunity();
      initialLoadFailed.current = false;
      setError("");
    } catch (loadError: unknown) {
      if (loadError instanceof Error && loadError.message.includes("Sign in")) {
        initialLoadFailed.current = false;
        setError("");
      } else {
        initialLoadFailed.current = true;
        setError(loadError instanceof TypeError
          ? "Unable to connect. Check your connection and try again. Your messages and dubs require a connection."
          : loadError instanceof Error ? loadError.message : "Unable to connect.");
      }
    }
  }

  useEffect(() => {
    void retryConnection().finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    function reconnect() {
      if (!initialLoadFailed.current) return;
      void retryConnection();
    }
    window.addEventListener("online", reconnect);
    return () => window.removeEventListener("online", reconnect);
  }, []);

  async function login(username: string, password: string) {
    setError("");
    await requestApi("/api/login", { method: "POST", body: jsonBody({ username, password }) });
    await refreshCommunity();
  }

  async function registerAccount(values: AccountRegistrationValues, inviteToken?: string) {
    setError("");
    const result = await requestApi<{ user: { id: string } }>("/api/register", {
      method: "POST",
      body: jsonBody({ ...values, inviteToken }),
    });
    const snapshot = await refreshCommunity();
    if (snapshot.member?.id !== result.user.id) throw new Error("The registered account could not be loaded. Sign in again.");
    return result.user.id;
  }

  async function logout() {
    await playback.flushPosition();
    await requestApi("/api/logout", { method: "POST" });
    clearSession();
  }

  function clearSession() {
    playback.reset();
    seenMessageIds.current.clear();
    groupSnapshotRevision.current = null;
    notificationState.clearNotifications();
    setState(initialState);
  }

  async function refreshAccount() {
    const ownerId = state.member?.id;
    const account = await getAccount();
    if (tutorialOwner.current === ownerId) setState((current) => ({ ...current, account }));
    return account;
  }

  async function updateAccount(values: AccountUpdate) {
    const ownerId = state.member?.id;
    const account = await patchAccount(values);
    if (tutorialOwner.current !== ownerId) return account;
    setState((current) => ({ ...current, account }));
    try { await refreshCommunity(); }
    catch { notify("Account saved. Refresh the page to update community details.", "info"); }
    return account;
  }

  async function downloadDub(dub: Dub) {
    try {
      await downloadDubFile(dub.id);
      await refreshCommunity();
      notify(`Downloaded and liked ${dub.title}. Saved in My Library; your like is counted once.`);
    } catch (requestError) {
      notify(requestError instanceof Error ? requestError.message : "The download failed.", "error");
    }
  }

  async function updateDubPreview(dubId: string, previewSeconds: number): Promise<void> {
    await requestApi(`/api/dubs/${encodeURIComponent(dubId)}/preview`, {
      method: "PATCH", body: jsonBody({ previewSeconds }),
    });
    setState((current) => ({
      ...current,
      dubs: current.dubs.map((dub) => dub.id === dubId ? { ...dub, previewSeconds } : dub),
    }));
  }

  async function addDub(values: DubUploadFormValues): Promise<Dub | null> {
    const ownerId = state.member?.id;
    if (!values.audioFile) {
      setUploadError("Choose an audio file before sharing your dub.");
      return null;
    }
    let temporaryUploadIds: string[] = [];
    setUploadError("");
    try {
      const media = await uploadDubMedia(values.audioFile, values.artworkFile);
      temporaryUploadIds = media.uploadIds;
      setUploadProgress({ phase: "publishing", fileName: "", progress: 100 });
      const dub = await requestApi<Dub>("/api/dubs", {
        method: "POST",
        body: jsonBody({
          title: values.title.trim(),
          allowDownloads: values.allowDownloads,
          mediaKind: values.mediaKind,
          artistId: values.artistId,
          tags: values.tags,
          bpm: values.bpm,
          message: values.message.trim(),
          distribution: values.distribution ?? "worldwide",
          aListPublic: values.aListPublic,
          uploadId: media.audioUploadId,
          artworkUploadId: media.artworkUploadId,
          durationSeconds: media.durationSeconds,
        }),
      });
      temporaryUploadIds = [];
      if (tutorialOwner.current !== ownerId) return null;
      try { await refreshCommunity(); }
      catch (refreshError) {
        if (tutorialOwner.current !== ownerId) return null;
        notify(`${dub.title} is published, but the community could not be refreshed. ${refreshError instanceof Error ? refreshError.message : "Refresh the page to try again."}`, "error");
        setState((current) => ({ ...current, dubs: [...current.dubs.filter((item) => item.id !== dub.id), dub] }));
      }
      if (tutorialOwner.current !== ownerId) return null;
      finishUpload(`${values.title.trim()} was uploaded${dub.distribution === "private" ? " privately" : dub.distribution === "alist" ? " to A-List" : dub.mediaKind === "vocal" ? " to the Vocal Vault" : " to the Dub Vault"}.`, "success", { domain: dub.mediaKind ?? "dub", destination: dub.distribution });
      return dub;
    } catch (requestError) {
      if (tutorialOwner.current !== ownerId) return null;
      const message = requestError instanceof Error
        ? requestError.message
        : `The ${values.mediaKind === "vocal" ? "vocal" : "dub"} could not be uploaded.`;
      setUploadError(message);
      await cleanupDubUploads(temporaryUploadIds);
      finishUpload(message, "error");
      return null;
    } finally {
      if (tutorialOwner.current === ownerId) setUploadProgress(null);
    }
  }

  async function uploadDubMedia(audioFile?: File, artworkFile?: File, showProgress = true) {
    if (state.account?.canUpload !== true) throw new Error("Open Account settings to enable artist access before uploading music.");
    const durationSeconds = audioFile
      ? await readAudioDurationSeconds(audioFile)
      : undefined;
    const files = [
      audioFile ? { file: audioFile, type: "audio" as const } : null,
      artworkFile ? { file: artworkFile, type: "artwork" as const } : null,
    ].filter((item): item is { file: File; type: "audio" | "artwork" } => Boolean(item));
    const totalBytes = files.reduce((total, item) => total + item.file.size, 0);
    let completedBytes = 0;
    const uploadIds: string[] = [];
    let audioUploadId: string | undefined;
    let artworkUploadId: string | undefined;

    try {
      for (const { file, type } of files) {
        if (showProgress) setUploadProgress({ phase: "uploading", fileName: file.name, progress: 0 });
        const uploaded = await uploadFile(file, type, (loaded, total) => {
          const fileProgress = total > 0 ? Math.min(1, loaded / total) : 0;
          const progress = totalBytes > 0
            ? Math.floor(((completedBytes + file.size * fileProgress) / totalBytes) * 100)
            : 0;
          if (showProgress) setUploadProgress({ phase: "uploading", fileName: file.name, progress });
        });
        uploadIds.push(uploaded.uploadId);
        if (type === "audio") audioUploadId = uploaded.uploadId;
        else artworkUploadId = uploaded.uploadId;
        completedBytes += file.size;
      }
    } catch (uploadError) {
      await cleanupDubUploads(uploadIds);
      throw uploadError;
    }
    return { audioUploadId, artworkUploadId, durationSeconds, uploadIds };
  }

  async function cleanupDubUploads(uploadIds: string[]) {
    await Promise.all(uploadIds.map((uploadId) =>
      requestApi(`/api/uploads/${encodeURIComponent(uploadId)}`, { method: "DELETE" })
        .catch((cleanupError: unknown) => {
          notify(cleanupError instanceof Error ? cleanupError.message : "An unfinished upload could not be removed.", "error");
        }),
    ));
  }

  async function updateDub(dubId: string, values: DubUploadFormValues): Promise<Dub | null> {
    let temporaryUploadIds: string[] = [];
    setUploadError("");
    try {
      const media = values.audioFile || values.artworkFile
        ? await uploadDubMedia(values.audioFile, values.artworkFile, false)
        : undefined;
      temporaryUploadIds = media?.uploadIds ?? [];
      const dub = await requestApi<Dub>(`/api/dubs/${encodeURIComponent(dubId)}`, {
        method: "PATCH",
        body: jsonBody({
          title: values.title.trim(),
          allowDownloads: values.allowDownloads,
          mediaKind: values.mediaKind,
          artistId: values.artistId,
          tags: values.tags,
          bpm: values.bpm,
          message: values.message.trim(),
          aListPublic: values.aListPublic,
          uploadId: media?.audioUploadId,
          artworkUploadId: media?.artworkUploadId,
          durationSeconds: media?.durationSeconds,
        }),
      });
      temporaryUploadIds = [];
      if (values.audioFile && playback.state.nowPlayingId === dubId) playback.reset();
      await refreshCommunity();
      notify(`${dub.title} was updated.`);
      return dub;
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : "The dub could not be updated.";
      setUploadError(message);
      await cleanupDubUploads(temporaryUploadIds);
      notify(message, "error");
      return null;
    }
  }

  async function deleteDub(dubId: string): Promise<boolean> {
    const kind = state.dubs.find((dub) => dub.id === dubId)?.mediaKind;
    const label = kind === "vocal" ? "Vocal" : kind === "stems-presets" ? "Stems/Presets" : "Dub";
    try {
      await requestApi(`/api/dubs/${encodeURIComponent(dubId)}`, { method: "DELETE" });
      if (playback.state.nowPlayingId === dubId) playback.reset();
      await refreshCommunity();
      notify(`${label} deleted.`);
      return true;
    } catch (requestError) {
      notify(requestError instanceof Error ? requestError.message : `The ${label.toLowerCase()} could not be deleted.`, "error");
      return false;
    }
  }

  async function revokeDubGrant(dubId: string, userId: string) {
    try {
      const snapshot = await requestApi<CommunitySnapshot>(
        `/api/dubs/${encodeURIComponent(dubId)}/grants/${encodeURIComponent(userId)}`,
        { method: "DELETE" },
      );
      applySnapshot(snapshot);
      notify("Private dub access revoked. Previously downloaded files cannot be recalled.");
    } catch (requestError) {
      notify(requestError instanceof Error ? requestError.message : "Access could not be revoked.", "error");
    }
  }

  async function addBuddy(username: string): Promise<string | null> {
    try {
      const snapshot = await requestApi<CommunitySnapshot>("/api/buddies", {
        method: "POST",
        body: jsonBody({ username }),
      });
      applySnapshot(snapshot);
      notify(`${username} added to your Friend List.`);
      reportTutorialActivity({ type: "friend-added" });
      return snapshot.buddies.find((buddy) => buddy.username === username)?.id ?? null;
    } catch (requestError) {
      notify(requestError instanceof Error ? requestError.message : "The friend could not be added.", "error");
      return null;
    }
  }

  async function removeBuddy(buddyId: string) {
    try {
      const snapshot = await requestApi<CommunitySnapshot>(`/api/buddies/${encodeURIComponent(buddyId)}`, {
        method: "DELETE",
      });
      applySnapshot(snapshot);
      notify("Friend removed from your Friend List.");
    } catch (requestError) {
      notify(requestError instanceof Error ? requestError.message : "The friend could not be removed.", "error");
    }
  }

  async function markConversationRead(buddyId: string) {
    const ownerId = state.member?.id;
    try {
      const snapshot = await requestApi<CommunitySnapshot>(
        `${conversationPath(buddyId)}/read`,
        { method: "POST" },
      );
      if (tutorialOwner.current === ownerId) applySnapshot(snapshot);
    } catch (requestError) {
      notify(requestError instanceof Error ? requestError.message : "Conversation could not be marked read.", "error");
    }
  }

  async function createGroupConversation(name: string, userIds: string[], options?: {
    requestId: string; initialShare?: { dubId?: string; packId?: string; confirmAccess: true };
  }): Promise<string | null> {
    const ownerId = state.member?.id;
    try {
      const result = await requestApi<{ groupId: string; snapshot: CommunitySnapshot }>("/api/group-conversations", {
        method: "POST", body: jsonBody({ name, userIds, ...options }),
      });
      if (tutorialOwner.current !== ownerId) return null;
      applySnapshot(result.snapshot);
      return result.groupId;
    } catch (requestError) {
      if (tutorialOwner.current === ownerId) notify(requestError instanceof Error ? requestError.message : "Group could not be created.", "error");
      return null;
    }
  }

  async function changeGroupConversation(groupId: string, action: GroupAction, input: { userId?: string; invitationId?: string; name?: string; confirm?: boolean } = {}): Promise<boolean> {
    const ownerId = state.member?.id;
    try {
      const snapshot = await requestApi<CommunitySnapshot>(`/api/group-conversations/${encodeURIComponent(groupId)}/${action}`, {
        method: "POST", body: jsonBody(input),
      });
      if (tutorialOwner.current !== ownerId) return false;
      applySnapshot(snapshot);
      return true;
    } catch (requestError) {
      notify(requestError instanceof Error ? requestError.message : "Group could not be updated.", "error");
      return false;
    }
  }

  const searchMessages = useCallback(async (query: string, signal: AbortSignal): Promise<ConversationSearchMatch[]> => {
    const result = await requestApi<{ matches: ConversationSearchMatch[] }>(
      `/api/conversations/search?q=${encodeURIComponent(query)}`, { signal },
    );
    return result.matches;
  }, []);

  async function loadOlderMessages(buddyId: string, beforeId: string): Promise<ChatMessagePage | null> {
    const ownerId = state.member?.id;
    try {
      const page = await requestApi<ChatMessagePage>(
        `${conversationPath(buddyId)}/messages?before=${encodeURIComponent(beforeId)}`,
      );
      if (tutorialOwner.current !== ownerId) return null;
      setState((current) => ({
        ...current,
        groupConversations: current.groupConversations.map((group) => `group:${group.id}` === buddyId
          ? { ...group, messages: mergeMessages(page.messages.map((message) =>
            group.unsentMessageIds?.includes(message.id) ? { ...message, text: "", dubId: undefined, packId: undefined, unsent: true }
              : message.dubId && !current.dubs.some((dub) => dub.id === message.dubId)
                ? { ...message, dubId: undefined, text: "This dub is no longer available." }
                : message.packId && !current.packs.some((pack) => pack.id === message.packId)
                  ? { ...message, packId: undefined, text: "This pack is no longer available." } : message),
          group.messages), hasMoreMessages: page.hasMoreMessages } : group),
        conversations: current.conversations.map((conversation) =>
          conversation.buddyId === buddyId
            ? {
                ...conversation,
                messages: mergeMessages(
                  page.messages.map((message) =>
                    message.dubId && !current.dubs.some((dub) => dub.id === message.dubId)
                      ? { ...message, dubId: undefined, text: "This dub is no longer available." }
                      : message.packId && !current.packs.some((pack) => pack.id === message.packId)
                        ? { ...message, packId: undefined, text: "This pack is no longer available." }
                      : message,
                  ),
                  conversation.messages,
                ),
                hasMoreMessages: page.hasMoreMessages,
              }
            : conversation,
        ),
      }));
      return page;
    } catch (requestError) {
      notify(requestError instanceof Error ? requestError.message : "Earlier messages could not be loaded.", "error");
      return null;
    }
  }

  async function sendMessage(buddyId: string, text: string, dubId?: string, packId?: string, confirmPackAccess = false, requestId?: string, options?: { notifyOnError?: boolean; throwOnError?: boolean }): Promise<boolean> {
    const ownerId = state.member?.id;
    try {
      const snapshot = await requestApi<CommunitySnapshot>(
        `${conversationPath(buddyId)}/messages`,
        { method: "POST", body: jsonBody({ text, dubId, packId, confirmPackAccess, requestId }) },
      );
      if (tutorialOwner.current !== ownerId) return false;
      applySnapshot(snapshot);
      reportTutorialActivity({ type: "message-sent" });
      if (dubId || packId) reportTutorialActivity({ type: "media-shared" });
      return true;
    } catch (requestError) {
      if (options?.throwOnError) throw requestError;
      if (options?.notifyOnError !== false && tutorialOwner.current === ownerId) notify(requestError instanceof Error ? requestError.message : "Message could not be sent.", "error");
      return false;
    }
  }

  async function shareDubWithAListMember(userId: string, text: string, dubId: string, options?: { notifyOnError?: boolean; throwOnError?: boolean }): Promise<string | null> {
    try {
      const result = await requestApi<{ buddyId: string; snapshot: CommunitySnapshot }>(
        `/api/dubs/${encodeURIComponent(dubId)}/share-member`,
        { method: "POST", body: jsonBody({ userId, text }) },
      );
      applySnapshot(result.snapshot);
      reportTutorialActivity({ type: "media-shared" });
      return result.buddyId;
    } catch (requestError) {
      if (options?.throwOnError) throw requestError;
      if (options?.notifyOnError !== false) notify(requestError instanceof Error ? requestError.message : "The dub could not be sent.", "error");
      return null;
    }
  }

  async function unsendMessage(buddyId: string, messageId: string): Promise<boolean> {
    const ownerId = state.member?.id;
    try {
      const snapshot = await requestApi<CommunitySnapshot>(
        `${conversationPath(buddyId)}/messages/${encodeURIComponent(messageId)}`,
        { method: "DELETE" },
      );
      if (tutorialOwner.current !== ownerId) return false;
      applySnapshot(snapshot);
      notify("Message unsent.");
      return true;
    } catch (requestError) {
      notify(requestError instanceof Error ? requestError.message : "Message could not be unsent.", "error");
      return false;
    }
  }

  async function createCrate(name: string): Promise<boolean> {
    try {
      const crate = await requestApi<Crate>("/api/crates", {
        method: "POST",
        body: jsonBody({ name }),
      });
      setState((current) => ({ ...current, crates: [...current.crates, crate] }));
      notify(`${crate.name} crate created.`);
      return true;
    } catch (requestError) {
      notify(requestError instanceof Error ? requestError.message : "Crate could not be created.", "error");
      return false;
    }
  }

  async function renameCrate(crateId: string, name: string): Promise<boolean> {
    try {
      const crate = await requestApi<Crate>(`/api/crates/${encodeURIComponent(crateId)}`, {
        method: "PATCH",
        body: jsonBody({ name }),
      });
      setState((current) => ({
        ...current,
        crates: current.crates.map((item) => item.id === crate.id ? crate : item),
      }));
      notify(`${crate.name} crate updated.`);
      return true;
    } catch (requestError) {
      notify(requestError instanceof Error ? requestError.message : "Crate could not be renamed.", "error");
      return false;
    }
  }

  async function deleteCrate(crateId: string): Promise<boolean> {
    try {
      await requestApi<{ id: string }>(`/api/crates/${encodeURIComponent(crateId)}`, {
        method: "DELETE",
      });
      setState((current) => ({
        ...current,
        crates: current.crates.filter((item) => item.id !== crateId),
      }));
      notify("Crate deleted. Its tracks remain in the Dub Vault.");
      return true;
    } catch (requestError) {
      notify(requestError instanceof Error ? requestError.message : "Crate could not be deleted.", "error");
      return false;
    }
  }

  async function updateCrateDub(crateId: string, dubId: string, add: boolean): Promise<boolean> {
    try {
      const crate = await requestApi<Crate>(
        `/api/crates/${encodeURIComponent(crateId)}/dubs/${encodeURIComponent(dubId)}`,
        { method: add ? "PUT" : "DELETE" },
      );
      setState((current) => ({
        ...current,
        crates: current.crates.map((item) => item.id === crate.id ? crate : item),
      }));
      notify(add ? "Dub saved to crate." : "Dub removed from crate.");
      return true;
    } catch (requestError) {
      notify(requestError instanceof Error ? requestError.message : "Crate could not be updated.", "error");
      return false;
    }
  }

  async function updateProfile(profile: Partial<Pick<MemberProfile, "displayName" | "bio" | "genre" | "role" | "links">> & { avatarFile?: File; bannerFile?: File }): Promise<boolean> {
    const uploadIds: string[] = [];
    try {
      const { avatarFile, bannerFile, ...profileFields } = profile;
      const uploadReferences: { avatarUploadId?: string; bannerUploadId?: string } = {};
      for (const [file, type, field] of [
        [avatarFile, "avatar", "avatarUploadId"],
        [bannerFile, "banner", "bannerUploadId"],
      ] as const) {
        if (!file) continue;
        const upload = await uploadFile(file, type, () => undefined);
        uploadReferences[field] = upload.uploadId;
        uploadIds.push(upload.uploadId);
      }
      applySnapshot(await requestApi<CommunitySnapshot>("/api/profile", {
        method: "PATCH",
        body: jsonBody({ ...profileFields, ...uploadReferences }),
      }));
      notify("Profile updated.");
      return true;
    } catch (requestError) {
      await Promise.all(uploadIds.map((uploadId) => requestApi(`/api/uploads/${encodeURIComponent(uploadId)}`, { method: "DELETE" }).catch(() => undefined)));
      notify(requestError instanceof Error ? requestError.message : "Profile could not be updated.", "error");
      return false;
    }
  }

  const unreadCount = state.buddies.reduce((total, buddy) => total + (buddy.unread ?? 0), 0)
    + state.groupConversations.reduce((total, group) => total + group.unread, 0) + state.groupInvitations.length;
  const saveWindowWorkspace = useCallback(async (ownerId: string, workspace: WindowWorkspace) => {
    await requestApi("/api/workspace", { method: "PUT", body: jsonBody({ ownerId, workspace }), keepalive: true });
  }, []);
  return {
    state: { ...state, ...playback.state },
    loading,
    error,
    ...notificationState,
    notifications: [...state.serverNotifications, ...notificationState.notifications].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    unreadNotificationCount: state.serverNotifications.filter((item) => !item.read).length + notificationState.unreadNotificationCount,
    dismissNotification: (id: string) => {
      if (state.serverNotifications.some((item) => item.id === id)) void updateServerNotifications(`/api/notifications/${encodeURIComponent(id)}`, "DELETE");
      else notificationState.dismissNotification(id);
    },
    clearNotifications: () => {
      notificationState.clearNotifications();
      if (state.serverNotifications.length) void updateServerNotifications("/api/notifications", "DELETE");
    },
    markNotificationsRead: () => {
      notificationState.markNotificationsRead();
      if (state.serverNotifications.some((item) => !item.read)) void updateServerNotifications("/api/notifications/read", "POST");
    },
    uploadProgress,
    uploadResults,
    reportUpload,
    dismissUploadResult,
    uploadError,
    notify,
    saveWindowWorkspace,
    submitAListApplication,
    login,
    registerAccount,
    refreshAccount,
    updateAccount,
    clearSession,
    logout,
    retryConnection,
    refreshCommunity,
    downloadDub,
    updateDubPreview,
    mainPlayer: playback.mainPlayer,
    selectPlayerContext: playback.selectPlayerContext,
    pausePlayback: playback.pausePlayback,
    windowPlayback: {
      togglePlayback: playback.togglePlayback,
      seekPlayback: playback.seekPlayback,
      seekPlaybackProgress: playback.seekPlaybackProgress,
      playPack: playback.playQueue,
      playNextDub: playback.playNextDub,
      playPreviousDub: playback.playPreviousDub,
    },
    togglePlayback: (dub: Dub) => { playback.activateGlobalContext(); playback.togglePlayback(dub); },
    toggleSinglePlayback: playback.toggleSinglePlayback,
    closePlayer: playback.closePlayer,
    restoreWindowTrack: playback.restoreWindowTrack,
    seekPlayback: (time: number, dub?: Dub) => { playback.activateGlobalContext(); playback.seekPlayback(time, dub); },
    seekPlaybackProgress: (progress: number, dub: Dub) => { playback.activateGlobalContext(); playback.seekPlaybackProgress(progress, dub); },
    setVolume: playback.setVolume,
    setShuffle: playback.setGlobalShuffle,
    setRepeat: playback.setGlobalRepeat,
    playNextDub: () => { playback.activateGlobalContext(); playback.playNextDub(); },
    playPreviousDub: () => { playback.activateGlobalContext(); playback.playPreviousDub(); },
    playPack: (tracks: Dub[], packId?: string) => { playback.activateGlobalContext(); playback.playQueue(tracks, packId); },
    activatePackQueue: (tracks: Dub[], packId?: string) => { playback.activateGlobalContext(); return playback.activateQueue(tracks, packId); },
    activateWindowQueue: playback.activateWindowQueue,
    setWindowSettings: playback.setWindowSettings,
    addDub,
    updateDub,
    deleteDub,
    revokeDubGrant,
    addBuddy,
    removeBuddy,
    markConversationRead,
    createGroupConversation,
    changeGroupConversation,
    loadOlderMessages,
    searchMessages,
    sendMessage,
    sendPackMessage: (buddyId: string, pack: DubPack, confirmAccess: boolean, options?: { notifyOnError?: boolean; throwOnError?: boolean }) =>
      sendMessage(buddyId, `Shared a ${pack.kind === "vocal" ? "Vocal" : pack.kind === "stems-presets" ? "Stems/Presets" : "Dub"} Pack: ${pack.title}`, undefined, pack.id, confirmAccess, undefined, options),
    shareDubWithAListMember,
    unsendMessage,
    createCrate,
    renameCrate,
    deleteCrate,
    updateCrateDub,
    updateProfile,
    unreadCount,
    chatConnectionStatus,
    communityRail,
  };
}
