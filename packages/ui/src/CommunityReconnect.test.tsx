import { uploadFile } from "../../../apps/web/src/services/uploadFile";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useCommunity } from "../../../apps/web/src/hooks/useCommunity";

vi.mock("../../../apps/web/src/hooks/useChatConnection", () => ({ useChatConnection: () => "disconnected" }));
vi.mock("../../../apps/web/src/hooks/useAudioPlayback", () => ({
  useAudioPlayback: () => ({ state: {}, reset: vi.fn(), flushPosition: vi.fn(async () => {}) }),
}));
vi.mock("../../../apps/web/src/services/uploadFile", () => ({ uploadFile: vi.fn(async () => ({ uploadId: "uploaded-audio" })) }));
vi.mock("../../../apps/web/src/services/readAudioDuration", () => ({ readAudioDurationSeconds: vi.fn(async () => 60) }));

const snapshot = {
  member: { id: "one", username: "amber", displayName: "Amber" },
  account: { email: "amber@example.test", pendingEmail: null, emailVerified: true, isArtist: true, canUpload: true, canOptOut: true },
  lastPlayback: null, artists: [], dubs: [], sharedDubIds: [], buddies: [],
  conversations: [], likedDubIds: [], suggestedMembers: [], crates: [],
  library: [], aListApplication: null, notifications: [],
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("community connection recovery", () => {
  it("uses the owner account capability instead of public role text when uploading", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({
      ...snapshot,
      member: { ...snapshot.member, role: "DJ & Producer" },
      account: { ...snapshot.account, isArtist: true, canUpload: false, emailVerified: false },
    })));
    vi.stubGlobal("fetch", fetch);
    const { result } = renderHook(() => useCommunity());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      expect(await result.current.addDub({ title: "Blocked", artistId: "artist", tags: [], message: "",
        audioFile: new File(["audio"], "release.wav", { type: "audio/wav" }) })).toBeNull();
    });
    expect(result.current.uploadError).toMatch(/Account settings/);
    expect(fetch.mock.calls.map(([url]) => url)).not.toContain("/api/dubs");
    expect(result.current.state.member).not.toHaveProperty("email");
    expect(result.current.state.account?.email).toBe("amber@example.test");
  });

  it("returns the published track when only snapshot refresh fails, without uploading or publishing twice", async () => {
    let communityRequests = 0;
    const dub = { id: "published", title: "Private release", artist: "Amber", artistId: "artist", uploader: "amber",
      uploaderDisplayName: "Amber", uploadedAt: "", bpm: 0, genre: "", duration: "1:00", likes: 0, downloads: 0,
      artwork: "", message: "", distribution: "private" };
    const fetch = vi.fn(async (url: string) => {
      if (url === "/api/dubs") return new Response(JSON.stringify(dub), { status: 201 });
      communityRequests++;
      return new Response(JSON.stringify(communityRequests === 1 ? snapshot : { error: "Refresh offline" }), { status: communityRequests === 1 ? 200 : 503 });
    });
    vi.stubGlobal("fetch", fetch);
    const { result } = renderHook(() => useCommunity());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      expect(await result.current.addDub({ title: "Private release", artistId: "artist", tags: [], message: "",
        distribution: "private", audioFile: new File(["audio"], "release.wav", { type: "audio/wav" }) })).toEqual(dub);
    });
    expect(result.current.state.dubs).toEqual([dub]);
    expect(fetch.mock.calls.filter(([url]) => url === "/api/dubs")).toHaveLength(1);
    expect(result.current.uploadError).toBe("");
  });

  it("explains an initial network failure and retries when connectivity returns", async () => {
    const fetch = vi.fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValue({ ok: true, status: 200, json: async () => snapshot });
    vi.stubGlobal("fetch", fetch);
    const { result } = renderHook(() => useCommunity());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toMatch(/messages and dubs require a connection/);
    act(() => window.dispatchEvent(new Event("online")));
    await waitFor(() => expect(result.current.state.member?.username).toBe("amber"));
    expect(result.current.error).toBe("");
  });

  describe("tutorial action acknowledgements", () => {
    it("reports messages, media sharing and adding friends only after successful requests", async () => {
      let succeeds = false;
      vi.stubGlobal("fetch", vi.fn(async (_url: string, options?: RequestInit) => new Response(JSON.stringify(
        options?.method === "POST" && !succeeds ? { error: "Request failed." }
          : { ...snapshot, buddies: [{ id: "friend", username: "friend", displayName: "Friend" }] },
      ), { status: options?.method === "POST" && !succeeds ? 500 : 200 })));
      const report = vi.fn();
      const { result } = renderHook(() => useCommunity(report));
      await waitFor(() => expect(result.current.loading).toBe(false));
      expect(report).not.toHaveBeenCalled();
      await act(async () => {
        expect(await result.current.sendMessage("friend", "Hello", "track")).toBe(false);
        expect(await result.current.addBuddy("friend")).toBeNull();
      });
      expect(report).not.toHaveBeenCalled();
      succeeds = true;
      await act(async () => { expect(await result.current.sendMessage("friend", "Hello")).toBe(true); });
      expect(report.mock.calls.map(([event]) => event.type)).toEqual(["message-sent"]);
      report.mockClear();
      await act(async () => { expect(await result.current.sendMessage("friend", "Listen", "track")).toBe(true); });
      expect(report.mock.calls.map(([event]) => event.type)).toEqual(["message-sent", "media-shared"]);
      report.mockClear();
      await act(async () => { expect(await result.current.addBuddy("friend")).toBe("friend"); });
      expect(report).toHaveBeenCalledWith({ type: "friend-added" });
    });
  });

  it("allows manual retry when the browser reports online but the server was unavailable", async () => {
    const fetch = vi.fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValue({ ok: true, status: 200, json: async () => snapshot });
    vi.stubGlobal("fetch", fetch);
    const { result } = renderHook(() => useCommunity());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => { await result.current.retryConnection(); });
    expect(result.current.state.member?.username).toBe("amber");
    expect(result.current.error).toBe("");
  });

  it("uses group routes, merges older history and removes inaccessible groups on refresh", async () => {
    let active = true;
    let unsent = false;
    let revision = 1;
    const message = { id: "latest", sender: "them", text: "Hello group", sentAt: "2026-11-17T12:00:00Z" };
    const state = () => ({ ...snapshot, groupRevision: revision, groupInvitations: [], groupConversations: active ? [{
      id: "studio", name: "Studio", creatorId: "one", archived: false, members: [], invitations: [], unread: 2,
      messages: [message], hasMoreMessages: true, unsentMessageIds: unsent ? ["old"] : [],
    }] : [] });
    const fetch = vi.fn(async (url: string, options?: RequestInit) => new Response(JSON.stringify(
      url.endsWith("/api/group-conversations") ? { groupId: "studio", snapshot: state() }
        : url.includes("?before=") ? { buddyId: "group:studio", messages: [{ ...message, id: "old", text: "Old draft", sentAt: "2026-11-16T12:00:00Z" }], hasMoreMessages: false }
          : state(),
    )));
    vi.stubGlobal("fetch", fetch);
    const { result } = renderHook(() => useCommunity());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => { expect(await result.current.createGroupConversation("Studio", ["two", "three"])).toBe("studio"); });
    expect(fetch).toHaveBeenCalledWith("/api/group-conversations", expect.objectContaining({ method: "POST", body: JSON.stringify({ name: "Studio", userIds: ["two", "three"] }) }));
    await act(async () => { await result.current.loadOlderMessages("group:studio", "latest"); });
    expect(result.current.state.groupConversations[0].messages).toHaveLength(2);
    unsent = true;
    await act(async () => { await result.current.refreshCommunity(); });
    expect(result.current.state.groupConversations[0].messages[0]).toMatchObject({ id: "old", unsent: true, text: "" });
    await act(async () => { await result.current.sendMessage("group:studio", "Reply"); });
    expect(fetch).toHaveBeenCalledWith("/api/group-conversations/studio/messages", expect.objectContaining({ method: "POST" }));
    active = false;
    revision = 2;
    await act(async () => { await result.current.refreshCommunity(); });
    expect(result.current.state.groupConversations).toEqual([]);
    active = true;
    revision = 1;
    await act(async () => { await result.current.refreshCommunity(); });
    expect(result.current.state.groupConversations).toEqual([]);
  });

  it("discards a delayed group-creation response after sign-out", async () => {
    let finish: ((response: Response) => void) | undefined;
    vi.stubGlobal("fetch", vi.fn((url: string) => url.endsWith("/api/group-conversations")
      ? new Promise<Response>((resolve) => { finish = resolve; })
      : Promise.resolve(new Response(JSON.stringify(snapshot)))));
    const { result } = renderHook(() => useCommunity());
    await waitFor(() => expect(result.current.loading).toBe(false));
    let pending: Promise<string | null> | undefined;
    act(() => { pending = result.current.createGroupConversation("Studio", ["two", "three"]); });
    await act(async () => { await result.current.logout(); });
    await act(async () => {
      finish?.(new Response(JSON.stringify({ groupId: "studio", snapshot })));
      expect(await pending).toBeNull();
    });
    expect(result.current.state.member).toBeNull();
    expect(result.current.state.groupConversations).toEqual([]);
  });
});

it.each([false, true])("saves edits outside the upload manager (replacement=%s)", async (replacement) => {
  vi.mocked(uploadFile).mockClear();
  const fetch = vi.fn(async (url: string) => new Response(JSON.stringify(url === "/api/dubs/one" ? { id: "one", title: "Revised" } : snapshot)));
  vi.stubGlobal("fetch", fetch);
  const { result } = renderHook(() => useCommunity());
  await waitFor(() => expect(result.current.loading).toBe(false));
  const before = result.current.uploadResults;
  await act(async () => {
    const saved = await result.current.updateDub("one", { title: "Revised", artistId: "artist", message: "", tags: [],
      audioFile: replacement ? new File(["take"], "new.wav") : undefined });
    expect(saved?.title).toBe("Revised");
  });
  expect(uploadFile).toHaveBeenCalledTimes(replacement ? 1 : 0);
  expect(fetch).toHaveBeenCalledWith("/api/dubs/one", expect.objectContaining({ method: "PATCH" }));
  expect(result.current.uploadResults).toEqual(before);
  expect(result.current.uploadProgress).toBeNull();
});
