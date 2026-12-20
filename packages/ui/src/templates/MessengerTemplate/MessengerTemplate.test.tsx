import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { MessengerTemplate, type MessengerTemplateProps } from "./MessengerTemplate";
import type { Dub } from "../communityTypes";
import type { DubPack, GroupConversation } from "../../types/domain";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { formatLocalTimestamp } from "../templateFormatters";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function openSharePicker(kind: "dub" | "vocal" | "stems-presets" = "dub") {
  const trigger = screen.getByRole("button", { name: "Share media" });
  fireEvent.click(trigger);
  const option = screen.getByRole("menuitem", { name: kind === "dub" ? "Dubs" : kind === "vocal" ? "Vocals" : "Stems/Presets" });
  expect(option).toHaveClass("button--audio-muted", `media-kind--${kind}`);
  fireEvent.click(option);
  return trigger;
}

describe("Messenger friends and threads", () => {
  function props(): MessengerTemplateProps {
    return {
      buddies: [
        { id: "amber", username: "amber", displayName: "Amber", presence: "online", genre: "Jungle", role: "DJ", bio: "", groups: [] },
        { id: "ben", username: "ben", displayName: "Ben", presence: "offline", genre: "Liquid", role: "DJ", bio: "", groups: [] },
        { id: "clara", username: "clara", displayName: "Clara", presence: "away", genre: "Jungle", role: "DJ", bio: "", groups: [] },
      ],
      conversations: [{ buddyId: "amber", messages: [] }, { buddyId: "ben", messages: [
        { id: "hello", sender: "them", text: "Hello from Ben", sentAt: "2026-11-17T12:00:00Z" },
      ] }],
      dubs: [], initialBuddyId: "", chatConnectionStatus: "connected", nowPlayingId: null, isPlaying: false,
      onOpenProfile: vi.fn(), onPlay: vi.fn(), onStartConversation: vi.fn(), onSelectConversation: vi.fn(),
      onLoadOlderMessages: vi.fn(async () => null), onSendMessage: vi.fn(async () => true),
    };
  }

  it("tints Share media only for the open library and clears it on a thread change", () => {
    const data = props();
    const { rerender } = render(<MessengerTemplate {...data} initialBuddyId="amber" />);
    const share = () => screen.getByRole("button", { name: "Share media" });
    expect(share()).not.toHaveClass("action-menu__active-media");
    for (const kind of ["dub", "vocal", "stems-presets"] as const) {
      const trigger = openSharePicker(kind);
      expect(trigger).toHaveClass("action-menu__active-media", `media-kind--${kind}`);
      expect(trigger).toHaveAttribute("aria-expanded", "false");
      fireEvent.keyDown(document, { key: "Escape" });
      expect(trigger).not.toHaveClass("action-menu__active-media");
      expect(trigger).toHaveFocus();
    }
    openSharePicker("vocal");
    rerender(<MessengerTemplate {...data} initialBuddyId="ben" />);
    expect(screen.getByRole("textbox", { name: "Message Ben" })).toBeInTheDocument();
    expect(share()).not.toHaveClass("action-menu__active-media");
    expect(data.onSendMessage).not.toHaveBeenCalled();
  });

  it("routes files dropped on a thread to the conversation upload and reports invalid drops", () => {
    const data = props();
    const onDropFiles = vi.fn();
    const onDropError = vi.fn();
    render(<MessengerTemplate {...data} initialBuddyId="ben" onDropFiles={onDropFiles} onDropError={onDropError} />);
    const panel = screen.getByRole("textbox", { name: "Message Ben" }).closest(".chat-panel")!;
    const zone = panel.closest(".dropzone")!;
    const transfer = (files: File[]) => ({
      dataTransfer: { files, types: ["Files"], dropEffect: "", effectAllowed: "", setData: vi.fn(), getData: vi.fn(() => "") },
    });
    fireEvent.dragEnter(zone, transfer([]));
    expect(zone).toHaveClass("dropzone--active");
    expect(screen.getByText(/Drop audio files to send to Ben/)).toBeVisible();
    fireEvent.drop(zone, transfer([new File(["x"], "notes.txt", { type: "text/plain" })]));
    expect(onDropFiles).not.toHaveBeenCalled();
    expect(onDropError).toHaveBeenCalledWith(expect.stringMatching(/not a supported file type/));
    const audio = new File(["audio"], "Thread Drop.wav", { type: "audio/wav" });
    fireEvent.drop(zone, transfer([audio]));
    expect(onDropFiles).toHaveBeenCalledWith("ben", [audio]);
  });

  it("separates saved friends from history and opens a new thread without sending", () => {
    const data = props();
    render(<MessengerTemplate {...data} />);
    const friends = within(screen.getByRole("region", { name: "Friends", exact: true }));
    const threads = within(screen.getByRole("region", { name: "Conversations", exact: true }));
    expect(friends.getAllByRole("button")).toHaveLength(3);
    expect(threads.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("textbox", { name: "Message Ben" })).toBeVisible();
    fireEvent.click(friends.getByRole("button", { name: "Chat with Amber" }));
    expect(screen.getByRole("tab", { name: "Friends", exact: true })).toHaveAttribute("aria-selected", "true");
    expect(data.onSelectConversation).toHaveBeenCalledOnce();
    expect(data.onSelectConversation).toHaveBeenCalledWith("amber");
    expect(data.onSendMessage).not.toHaveBeenCalled();
    expect(threads.getAllByRole("button")).toHaveLength(2);
    expect(threads.getByRole("button", { name: "Open conversation with Amber" })).toHaveAttribute("aria-current", "true");
    fireEvent.change(screen.getByRole("textbox", { name: "Message Amber" }), { target: { value: "Unsent draft" } });
    fireEvent.click(friends.getByRole("button", { name: "Chat with Clara" }));
    expect(threads.queryByRole("button", { name: "Open conversation with Amber" })).not.toBeInTheDocument();
    fireEvent.click(friends.getByRole("button", { name: "Chat with Amber" }));
    expect(screen.getByRole("textbox", { name: "Message Amber" })).toHaveValue("Unsent draft");
  });

  it("prompts instead of opening a random friend and accepts a subsequent deep link", () => {
    const data = { ...props(), conversations: [{ buddyId: "amber", messages: [] }] };
    const { rerender } = render(<MessengerTemplate {...data} />);
    expect(screen.getByText("Choose a friend")).toBeVisible();
    expect(screen.queryByRole("textbox", { name: /^Message / })).not.toBeInTheDocument();
    expect(screen.getByText(/No conversations yet. Choose someone/)).toBeVisible();
    rerender(<MessengerTemplate {...data} initialBuddyId="clara" navigationKey={1} />);
    expect(screen.getByRole("textbox", { name: "Message Clara" })).toBeVisible();
    rerender(<MessengerTemplate {...data} initialBuddyId="missing" navigationKey={2} />);
    expect(screen.getByText("Choose a friend")).toBeVisible();
    expect(screen.queryByRole("textbox", { name: /^Message / })).not.toBeInTheDocument();
    rerender(<MessengerTemplate {...data} buddies={[]} navigationKey={3} />);
    expect(screen.getByText(/No friends yet/)).toBeVisible();
  });

  it("updates previews and unread state without switching the selected recipient", () => {
    const data = props();
    const { rerender } = render(<MessengerTemplate {...data} initialBuddyId="clara" />);
    rerender(<MessengerTemplate {...data} initialBuddyId="clara"
      buddies={data.buddies.map((buddy) => buddy.id === "amber" ? { ...buddy, unread: 2 } : buddy)}
      conversations={[...data.conversations.filter((conversation) => conversation.buddyId !== "amber"), { buddyId: "amber", messages: [
        { id: "new", sender: "them", text: "New message", sentAt: "2026-11-17T13:00:00Z" },
      ] }]} />);
    expect(screen.getByRole("textbox", { name: "Message Clara" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Open conversation with Amber" })).toHaveTextContent("2");
    expect(screen.getByRole("button", { name: "Open conversation with Amber" })).toHaveTextContent("New message");
    rerender(<MessengerTemplate {...data} initialBuddyId="clara" buddies={data.buddies.filter((buddy) => buddy.id !== "clara")} />);
    expect(screen.queryByRole("textbox", { name: "Message Clara" })).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Message Ben" })).toBeVisible();
  });

  it("retains a requested recipient while their friend record arrives", () => {
    const data = props();
    const { rerender } = render(<MessengerTemplate {...data} initialBuddyId="new-friend" />);
    rerender(<MessengerTemplate {...data} initialBuddyId="new-friend"
      buddies={[...data.buddies, { ...data.buddies[0], id: "new-friend", displayName: "New Friend" }]} />);
    expect(screen.getByRole("textbox", { name: "Message New Friend" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Open conversation with New Friend" })).toHaveAttribute("aria-current", "true");
  });

  it("keeps friends and conversation list expansion independent", async () => {
    const data = props();
    data.buddies = Array.from({ length: 25 }, (_, index) => ({ ...data.buddies[0], id: `friend-${index}`, displayName: `Friend ${index}` }));
    data.conversations = data.buddies.map((buddy) => ({ buddyId: buddy.id, messages: [], hasMoreMessages: true }));
    render(<MessengerTemplate {...data} />);
    const friends = screen.getByRole("region", { name: "Friends", exact: true });
    const threads = screen.getByRole("region", { name: "Conversations", exact: true });
    expect(within(friends).getAllByRole("button")).toHaveLength(20);
    expect(within(threads).getAllByRole("button")).toHaveLength(20);
    fireEvent.scroll(friends);
    await waitFor(() => expect(within(friends).getAllByRole("button")).toHaveLength(25));
    expect(within(threads).getAllByRole("button")).toHaveLength(20);
    fireEvent.scroll(threads);
    await waitFor(() => expect(within(threads).getAllByRole("button")).toHaveLength(25));
  });

  it("provides keyboard list tabs and preserves the originating tab when returning from chat", () => {
    const data = { ...props(), conversations: [] };
    const { container } = render(<MessengerTemplate {...data} />);
    const friendsTab = screen.getByRole("tab", { name: "Friends" });
    const threadsTab = screen.getByRole("tab", { name: "Conversations" });
    expect(friendsTab).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(friendsTab, { key: "ArrowRight" });
    expect(threadsTab).toHaveAttribute("aria-selected", "true");
    expect(threadsTab).toHaveFocus();
    fireEvent.keyDown(threadsTab, { key: "ArrowLeft" });
    fireEvent.click(screen.getByRole("button", { name: "Chat with Clara" }));
    expect(container.querySelector(".messenger")).toHaveClass("messenger--thread-open");
    fireEvent.click(screen.getByRole("button", { name: "Back to Friends" }));
    expect(container.querySelector(".messenger")).not.toHaveClass("messenger--thread-open");
    expect(friendsTab).toHaveAttribute("aria-selected", "true");
  });

  it("keeps the filtered Friends list when the route acknowledges a row selection", () => {
    const data = props();
    const view = render(<MessengerTemplate {...data} />);
    fireEvent.click(screen.getByRole("tab", { name: "Friends" }));
    const search = screen.getByRole("searchbox", { name: "Search friends" });
    fireEvent.change(search, { target: { value: "Clara" } });
    const row = screen.getByRole("button", { name: "Chat with Clara" });
    fireEvent.click(row);
    view.rerender(<MessengerTemplate {...data} initialBuddyId="clara" navigationKey={1} />);
    fireEvent.click(screen.getByRole("button", { name: "Back to Friends" }));
    expect(screen.getByRole("tab", { name: "Friends" })).toHaveAttribute("aria-selected", "true");
    expect(search).toHaveValue("Clara");
    expect(row).toHaveAttribute("aria-current", "true");
    view.rerender(<MessengerTemplate {...data} initialBuddyId="ben" navigationKey={2} />);
    expect(screen.getByRole("tab", { name: "Conversations" })).toHaveAttribute("aria-selected", "true");
  });

  it("keeps floating conversations chat-only", () => {
    render(<MessengerTemplate {...props()} conversationOnly initialBuddyId="amber" />);
    expect(screen.getByRole("textbox", { name: "Message Amber" })).toBeVisible();
    expect(screen.queryByRole("tablist", { name: "Messenger lists" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Back to/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Friends", exact: true })).not.toBeInTheDocument();
  });

  const group = (): GroupConversation => ({
    id: "studio", name: "Studio", creatorId: "you", archived: false, unread: 2, invitations: [],
    members: [{ userId: "you", username: "you", displayName: "You" }, { userId: "ben", username: "ben", displayName: "Ben" }],
    messages: [{ id: "group-message", sender: "them", text: "Group hello", sentAt: "2026-11-17T12:00:00Z",
      author: { userId: "ben", username: "ben", displayName: "Ben" } }], hasMoreMessages: false,
  });

  it("filters friends by name or username before pagination and keeps the active draft", () => {
    const data = props();
    const friends = Array.from({ length: 30 }, (_, index) => ({
      ...data.buddies[0], id: `friend-${index}`, displayName: `Friend ${index}`, username: `handle${index}`,
    }));
    render(<MessengerTemplate {...data} buddies={[...data.buddies, ...friends]} initialBuddyId="ben" />);
    fireEvent.change(screen.getByRole("textbox", { name: "Message Ben" }), { target: { value: "Saved draft" } });
    const input = screen.getByRole("searchbox", { name: "Search friends" });
    fireEvent.change(input, { target: { value: " HANDLE29 " } });
    const list = () => within(screen.getByRole("region", { name: "Friends", exact: true }));
    expect(list().getAllByRole("button")).toHaveLength(1);
    expect(list().getByRole("button", { name: "Chat with Friend 29" })).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Message Ben" })).toHaveValue("Saved draft");
    fireEvent.change(input, { target: { value: "no match" } });
    expect(list().getByText("No matching friends.")).toBeVisible();
    fireEvent.change(input, { target: { value: "" } });
    expect(list().getAllByRole("button")).toHaveLength(20);
  });

  it("puts unread friends before pagination with the shared styling and clears it when read", () => {
    const data = props();
    const buddies = Array.from({ length: 27 }, (_, index) => ({
      ...data.buddies[0], id: `friend-${index}`, displayName: `Friend ${index}`, username: `handle${index}`,
      unread: index >= 25 ? index - 24 : 0,
    }));
    const { rerender } = render(<MessengerTemplate {...data} buddies={buddies} />);
    const friends = () => within(screen.getByRole("region", { name: "Friends", exact: true }));
    const rows = friends().getAllByRole("button");
    expect(rows).toHaveLength(20);
    expect(rows.slice(0, 3).map((row) => row.getAttribute("aria-label"))).toEqual([
      "Chat with Friend 25", "Chat with Friend 26", "Chat with Friend 0",
    ]);
    expect(rows[0]).toHaveClass("conversation-link--unread");
    expect(rows[1]).toHaveAccessibleDescription("2 unread");
    expect(within(rows[1]).getByLabelText("2 unread messages")).toHaveClass("badge--solid", "messenger__unread");
    const search = screen.getByRole("searchbox", { name: "Search friends" });
    fireEvent.change(search, { target: { value: "handle26" } });
    rerender(<MessengerTemplate {...data} buddies={buddies.map((buddy) => ({ ...buddy, unread: 0 }))} />);
    const read = friends().getByRole("button", { name: "Chat with Friend 26" });
    expect(read).not.toHaveClass("conversation-link--unread");
    expect(read).not.toHaveAttribute("aria-describedby");
    expect(within(read).queryByLabelText("2 unread messages")).not.toBeInTheDocument();
    fireEvent.change(search, { target: { value: "" } });
    expect(friends().getAllByRole("button")[0]).toHaveAccessibleName("Chat with Friend 0");
  });

  it("shows older matching message previews without changing the selected conversation", async () => {
    const onSearchMessages = vi.fn(async () => [{ buddyId: "ben", text: "Needle in older history", sentAt: "2026-01-01T12:00:00Z" }]);
    render(<MessengerTemplate {...props()} initialBuddyId="clara" onSearchMessages={onSearchMessages} />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search messages" }), { target: { value: " Needle " } });
    expect(screen.getByRole("status")).toHaveTextContent("Searching message history");
    const threads = within(screen.getByRole("region", { name: "Conversations", exact: true }));
    await waitFor(() => expect(threads.getByText("Needle in older history")).toBeVisible());
    expect(onSearchMessages).toHaveBeenCalledWith("needle", expect.any(AbortSignal));
    expect(threads.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("textbox", { name: "Message Clara" })).toBeVisible();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search messages" }), { target: { value: "" } });
    expect(within(screen.getByRole("region", { name: "Conversations", exact: true })).getByText("Hello from Ben")).toBeVisible();
  });

  it("ignores stale history results and surfaces search errors", async () => {
    let finishOld: ((matches: { buddyId: string; text: string; sentAt: string }[]) => void) | undefined;
    const onSearchMessages = vi.fn((query: string) => query === "old"
      ? new Promise<{ buddyId: string; text: string; sentAt: string }[]>((resolve) => { finishOld = resolve; })
      : Promise.reject(new Error("History search unavailable")));
    render(<MessengerTemplate {...props()} onSearchMessages={onSearchMessages} />);
    const input = screen.getByRole("searchbox", { name: "Search messages" });
    fireEvent.change(input, { target: { value: "old" } });
    await waitFor(() => expect(onSearchMessages).toHaveBeenCalledOnce());
    fireEvent.change(input, { target: { value: "new" } });
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("History search unavailable"));
    await act(async () => finishOld?.([{ buddyId: "ben", text: "Stale history result", sentAt: "2026-01-01T12:00:00Z" }]));
    expect(screen.queryByText("Stale history result")).not.toBeInTheDocument();
    expect(screen.queryByText("No matching conversations or messages.")).not.toBeInTheDocument();
  });

  it("mixes groups and direct threads in unread/newest order and labels unread counts", () => {
    const data = props();
    data.buddies = data.buddies.map((buddy) => ({ ...buddy, unread: buddy.id === "clara" ? 3 : buddy.id === "amber" ? 1 : 0 }));
    data.conversations = data.buddies.map((buddy, index) => ({
      buddyId: buddy.id, messages: [{ id: buddy.id, sender: "them" as const, text: buddy.displayName,
        sentAt: `2026-11-17T${[10, 13, 14][index]}:00:00Z` }],
    }));
    const groups = [group(), { ...group(), id: "read-group", name: "Read group", unread: 0,
      messages: [{ ...group().messages[0], sentAt: "2026-11-17T15:00:00Z" }] }];
    const { rerender } = render(<MessengerTemplate {...data} groupConversations={groups} />);
    const threads = within(screen.getByRole("region", { name: "Conversations", exact: true }));
    const names = () => threads.getAllByRole("button").map((button) => button.getAttribute("aria-label"));
    expect(names()).toEqual([
      "Open conversation with Clara", "Open group conversation Studio", "Open conversation with Amber",
      "Open group conversation Read group", "Open conversation with Ben",
    ]);
    const unread = threads.getByRole("button", { name: "Open conversation with Clara" });
    expect(unread).toHaveClass("conversation-link--unread");
    expect(unread).toHaveAccessibleDescription("3 unread");
    expect(within(unread).getByLabelText("3 unread messages")).toHaveTextContent("3 unread");
    expect(within(unread).getByLabelText("3 unread messages")).toHaveClass("badge--solid");
    expect(within(threads.getByRole("button", { name: "Open group conversation Studio" }))
      .getByLabelText("2 unread messages")).toHaveClass("badge--solid");
    rerender(<MessengerTemplate {...data} buddies={data.buddies.map((buddy) => ({ ...buddy, unread: 0 }))} groupConversations={groups} />);
    expect(names()[0]).toBe("Open group conversation Studio");
    expect(threads.getByRole("button", { name: "Open conversation with Clara" })).not.toHaveClass("conversation-link--unread");
  });

  it("paginates groups and direct conversations together without truncating either list", async () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const groups = Array.from({ length: 23 }, (_, index) => ({ ...group(), id: `studio-${index}`, name: `Studio ${index}` }));
    render(<MessengerTemplate {...props()} groupConversations={groups} />);
    const threads = screen.getByRole("region", { name: "Conversations", exact: true });
    expect(within(threads).getAllByRole("button")).toHaveLength(20);
    fireEvent.scroll(threads);
    await waitFor(() => expect(within(threads).getAllByRole("button")).toHaveLength(24));
    expect(within(threads).getByRole("button", { name: "Open group conversation Studio 22" })).toBeVisible();
    expect(within(threads).getByRole("button", { name: "Open conversation with Ben" })).toBeVisible();
  });

  it.each(["ben", "group:studio"])("loads older messages for %s and retains full message and preview timestamps", async (id) => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const data = props();
    const load = vi.fn(async () => ({ messages: [], hasMoreMessages: false }));
    const groups = [{ ...group(), hasMoreMessages: true }];
    const reply = { id: "reply", sender: "you" as const, text: "Reply", sentAt: "2026-11-17T13:00:00Z" };
    groups[0].messages.push(reply);
    data.conversations[1].messages.push(reply);
    data.conversations[1].hasMoreMessages = true;
    render(<MessengerTemplate {...data} groupConversations={groups} initialBuddyId={id} onLoadOlderMessages={load} />);
    const messages = screen.getByRole("log", { name: "Conversation messages" });
    fireEvent.scroll(messages);
    await waitFor(() => expect(load).toHaveBeenCalledWith(id, id === "ben" ? "hello" : "group-message"));
    const timestamp = "2026-11-17T12:00:00Z";
    expect(messages.querySelector(".chat-message time")).toHaveAttribute("datetime", timestamp);
    expect(messages.querySelector(".chat-message time")).toHaveTextContent(formatLocalTimestamp(timestamp));
    const preview = screen.getByRole("button", { name: id === "ben" ? "Open conversation with Ben" : "Open group conversation Studio" });
    expect(preview.querySelector("time")).toHaveTextContent(formatLocalTimestamp(reply.sentAt));
    expect(messages.querySelectorAll(".chat-message time")[1]).toHaveTextContent(formatLocalTimestamp(reply.sentAt));
  });

  it("selects Conversations after creation and explains the creator's pending, empty thread", () => {
    const data = { ...props(), initialBuddyId: "", conversations: [] };
    const view = render(<MessengerTemplate {...data} />);
    const pending = { ...group(), members: group().members.slice(0, 1), messages: [], invitations: [
      { id: "invite-one", userId: "ben", username: "ben", displayName: "Ben" },
      { id: "invite-two", userId: "amber", username: "amber", displayName: "Amber" },
    ] };
    view.rerender(<MessengerTemplate {...data} initialBuddyId="group:studio" navigationKey={1} groupConversations={[pending]} />);
    expect(screen.getByRole("tab", { name: "Conversations", exact: true })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: "Open group conversation Studio" })).toHaveTextContent("1 joined · 2 invited");
    expect(screen.getByRole("heading", { name: "Only you have joined" })).toBeVisible();
    expect(screen.getByText(/2 invitations waiting for a response/)).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Message Studio" })).not.toHaveAttribute("readonly");
  });

  it("keeps group identity, attribution and drafts separate from direct conversations", async () => {
    const data = props();
    const details = vi.fn();
    render(<MessengerTemplate {...data} groupConversations={[group()]} initialBuddyId="group:studio" onGroupDetails={details} />);
    expect(within(screen.getByRole("log")).getByText("Group hello")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Group details" }));
    expect(details).toHaveBeenCalledWith("studio");
    fireEvent.change(screen.getByRole("textbox", { name: "Message Studio" }), { target: { value: "Group draft" } });
    fireEvent.click(screen.getByRole("button", { name: "Open conversation with Ben" }));
    expect(screen.getByRole("textbox", { name: "Message Ben" })).toHaveValue("");
    fireEvent.click(screen.getByRole("button", { name: "Open group conversation Studio" }));
    expect(data.onSelectConversation).toHaveBeenLastCalledWith("group:studio");
    expect(screen.getByRole("textbox", { name: "Message Studio" })).toHaveValue("Group draft");
    fireEvent.submit(screen.getByRole("textbox", { name: "Message Studio" }).closest("form")!);
    await waitFor(() => expect(data.onSendMessage).toHaveBeenCalledWith("group:studio", "Group draft"));
  });

  it("toggles visibility to mutual friends without changing connection state", async () => {
    const data = { ...props(), onPresenceChange: vi.fn(async () => {}), chatConnectionStatus: "connected" as const };
    const view = render(<MessengerTemplate {...data} sharePresence />);
    const toggle = () => within(screen.getByRole("tabpanel", { name: "Conversations" })).getByRole("button", { name: "Show me online to mutual friends" });
    expect(toggle()).toHaveTextContent("Live");
    fireEvent.click(toggle());
    await waitFor(() => expect(data.onPresenceChange).toHaveBeenCalledWith(false));
    view.rerender(<MessengerTemplate {...data} sharePresence={false} />);
    expect(toggle()).toHaveAttribute("aria-pressed", "false");
    expect(toggle()).toHaveTextContent("Hidden");
    fireEvent.click(toggle());
    await waitFor(() => expect(data.onPresenceChange).toHaveBeenLastCalledWith(true));
  });

  it("opens invitations only for the creator of an active group", () => {
    const data = { ...props(), initialBuddyId: "group:studio", groupConversations: [group()], onInviteGroup: vi.fn() };
    const view = render(<MessengerTemplate {...data} currentUserId="you" />);
    const action = { name: "Add people to this conversation" };
    fireEvent.click(screen.getByRole("button", action));
    expect(data.onInviteGroup).toHaveBeenCalledWith("studio");
    view.rerender(<MessengerTemplate {...data} currentUserId="ben" />);
    expect(screen.queryByRole("button", action)).toBeNull();
    view.rerender(<MessengerTemplate {...data} currentUserId="you" groupConversations={[{ ...group(), archived: true }]} />);
    expect(screen.queryByRole("button", action)).toBeNull();
  });

  it("shows invitations without exposing group history and supports both creation entry points", async () => {
    const create = vi.fn(), respond = vi.fn(async () => true);
    const invite = { id: "invite", groupId: "studio", name: "Studio", inviter: "Amber" };
    render(<MessengerTemplate {...props()} groupInvitations={[invite]} onCreateGroup={create} onRespondGroupInvitation={respond} />);
    expect(screen.queryByText("Group hello")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Accept invitation to Studio" }));
    await waitFor(() => expect(respond).toHaveBeenCalledWith(invite, true));
    fireEvent.click(screen.getByRole("button", { name: "New group", exact: true }));
    expect(create).toHaveBeenCalledWith();
    const friends = screen.getByRole("tabpanel", { name: "Friends", exact: true });
    const createButton = within(friends).getByRole("button", { name: "Create group", exact: true });
    expect(createButton.closest(".messenger__friend-list")).toBeNull();
    fireEvent.click(createButton);
    expect(create).toHaveBeenLastCalledWith();
    fireEvent.click(screen.getByRole("button", { name: "Add people to conversation with Ben", exact: true }));
    expect(create).toHaveBeenCalledWith("ben");
  });

  it("retains archived history but disables messages and sharing", () => {
    render(<MessengerTemplate {...props()} groupConversations={[{ ...group(), archived: true }]} initialBuddyId="group:studio" onUnsendMessage={vi.fn()} />);
    expect(within(screen.getByRole("log")).getByText("Group hello")).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Message Studio" })).toHaveAttribute("readonly");
    expect(screen.getByRole("button", { name: "Share media" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Unsend message" })).not.toBeInTheDocument();
  });

  it("offers a legacy private bundle in the Stems/Presets picker and confirms group access", async () => {
    const pack: DubPack = { id: "toolkit", title: "Toolkit", description: "", kind: "stems-presets", status: "published",
      distribution: "private", aListPublic: false, licence: "Original works", ownerUsername: "you", ownerDisplayName: "You",
      items: [], totalBytes: 0, createdAt: "2026-11-10", updatedAt: "2026-11-10" };
    const send = vi.fn(async () => true);
    const upload = vi.fn();
    const open = vi.fn();
    render(<MessengerTemplate {...props()} groupConversations={[group()]} initialBuddyId="group:studio"
      shareableStemBundles={[pack]} onSendPack={send} onUploadNew={upload} onOpenSharedPack={open} />);
    openSharePicker("stems-presets");
    fireEvent.click(screen.getByRole("button", { name: "Upload New" }));
    expect(upload).toHaveBeenCalledWith("group:studio", "stems-presets", "pack");
    openSharePicker("stems-presets");
    expect(screen.queryByRole("button", { name: "Choose existing" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search bundles to share" }), { target: { value: "toolkit" } });
    fireEvent.click(screen.getByRole("button", { name: "Share Toolkit", exact: true }));
    const dialog = within(screen.getByRole("dialog", { name: "Share bundle with group" }));
    const submit = dialog.getByRole("button", { name: "Send bundle to group" });
    expect(submit).toBeDisabled();
    fireEvent.click(dialog.getByRole("checkbox", { name: /Grant all current group members/ }));
    fireEvent.click(submit);
    await waitFor(() => expect(send).toHaveBeenCalledWith("group:studio", pack, true));
    expect(open).not.toHaveBeenCalled();
  });
});

it.each(["dub", "vocal", "stems-presets"] as const)("shares and renders a %s pack without opening it automatically", async (kind) => {
  const pack: DubPack = { id: "pack", title: "Toolkit", description: "", kind, status: "published",
    distribution: "private", aListPublic: false, licence: "Original works", ownerUsername: "you", ownerDisplayName: "You",
    items: [], totalBytes: 0, createdAt: "2026-11-10", updatedAt: "2026-11-10" };
  const onSendPack = vi.fn(async () => true);
  const onOpenSharedPack = vi.fn();
  const singles: Dub[] = (["dub", "vocal"] as const).map((mediaKind) => ({
    id: mediaKind, title: mediaKind === "vocal" ? "Solo vocal" : "Solo dub",
    artist: "You", uploader: "you", uploaderDisplayName: "You", uploadedAt: "2026-11-10",
    duration: "03:00", bpm: 174, genre: "Jungle", likes: 0, downloads: 0, artwork: "", message: "", mediaKind,
  }));
  render(<MessengerTemplate
    buddies={[{ id: "friend", username: "amber", displayName: "Amber", presence: "online", genre: "Jungle", role: "DJ", bio: "", groups: [] }]}
    conversations={[{ buddyId: "friend", messages: [{ id: "message", sender: "them", text: "Shared pack", packId: "pack", sentAt: "2026-11-10T12:00:00Z" }] }]}
    dubs={singles} shareableDubs={singles} packs={[pack]} shareablePacks={[pack]} initialBuddyId="friend"
    chatConnectionStatus="connected" nowPlayingId={null} isPlaying={false}
    onOpenProfile={vi.fn()} onPlay={vi.fn()} onStartConversation={vi.fn()}
    onSelectConversation={vi.fn()} onLoadOlderMessages={vi.fn(async () => null)} onSendMessage={vi.fn(async () => true)}
    shareableStemBundles={kind === "stems-presets" ? [pack] : []}
    onSendPack={onSendPack} onPlayPack={vi.fn()} onOpenPack={vi.fn()} onOpenSharedPack={onOpenSharedPack} />);
  const label = kind === "vocal" ? "Vocal" : kind === "dub" ? "Dub" : "Stems/Presets";
  expect(screen.getByRole("article", { name: `${label} ${kind === "stems-presets" ? "Bundle" : "Pack"}: Toolkit` }))
    .toHaveClass("dub-card--message", `media-kind--${kind}`);
  expect(within(screen.getByRole("log", { name: "Conversation messages" })).getByText("Shared pack")).toBeVisible();
  openSharePicker(kind);
  const picker = screen.getByRole("region", { name: kind === "vocal" ? "Vocals available to share" : kind === "dub" ? "My Dubs available to share" : "Share Stems/Presets" });
  if (kind !== "stems-presets") {
    expect(within(picker).getByText(kind === "vocal" ? "Solo vocal" : "Solo dub")).toBeVisible();
    expect(within(picker).queryByText(kind === "vocal" ? "Solo dub" : "Solo vocal")).not.toBeInTheDocument();
    expect(within(picker).queryByRole("button", { name: "Share Toolkit" })).not.toBeInTheDocument();
    expect(within(picker).queryByRole("tab", { name: kind === "vocal" ? "Dubs" : "Vocals" })).not.toBeInTheDocument();
    fireEvent.click(within(picker).getByRole("tab", { name: "Packs" }));
    expect(within(picker).queryByText(kind === "vocal" ? "Solo vocal" : "Solo dub")).not.toBeInTheDocument();
  }
  expect(within(picker).getByRole("article")).toHaveClass("dub-card--compact", `media-kind--${kind}`);
  fireEvent.click(within(picker).getByRole("button", { name: "Share Toolkit" }));
  const dialog = screen.getByRole("dialog", { name: `Share ${label} ${kind === "stems-presets" ? "Bundle" : "Pack"}` });
  expect(within(dialog).getByRole("article")).toHaveClass("dub-card--compact");
  const sendLabel = kind === "stems-presets" ? "Send bundle" : "Send pack";
  expect(within(dialog).getByRole("button", { name: sendLabel })).toBeDisabled();
  fireEvent.click(within(dialog).getByRole("checkbox", { name: /Grant selected friends access/ }));
  fireEvent.click(within(dialog).getByRole("button", { name: sendLabel }));
  await waitFor(() => expect(onSendPack).toHaveBeenCalledWith("friend", pack, true));
  expect(onOpenSharedPack).not.toHaveBeenCalled();
  fireEvent.click(within(screen.getByRole("log")).getByRole("button", { name: kind === "stems-presets" ? /^Open bundle: .+$/ : /^Open pack: .+$/ }));
  expect(onOpenSharedPack).toHaveBeenCalledWith("friend", pack);
});

it.each(["dub", "vocal", "stems-presets"] as const)("opens a conversation upload for %s in its selected format and keeps a rejected upload entry open", (kind) => {
  const upload = vi.fn().mockReturnValue(false);
  render(<MessengerTemplate buddies={[{ id: "friend", username: "ben", displayName: "Ben", presence: "online", genre: "", role: "", bio: "", groups: [] }]}
    conversations={[]} dubs={[]} initialBuddyId="friend" chatConnectionStatus="connected" nowPlayingId={null} isPlaying={false}
    onOpenProfile={vi.fn()} onPlay={vi.fn()} onStartConversation={vi.fn()} onSelectConversation={vi.fn()}
    onLoadOlderMessages={vi.fn(async () => null)} onSendMessage={vi.fn(async () => true)} onUploadNew={upload} />);
  openSharePicker(kind);
  fireEvent.click(screen.getByRole("button", { name: "Upload New" }));
  expect(upload).toHaveBeenLastCalledWith("friend", kind, kind === "stems-presets" ? "pack" : "single");
  expect(screen.getByRole("button", { name: "Upload New" })).toBeVisible();
  if (kind !== "stems-presets") {
    fireEvent.click(screen.getByRole("tab", { name: "Packs", exact: true }));
    fireEvent.click(screen.getByRole("button", { name: "Upload New" }));
    expect(upload).toHaveBeenLastCalledWith("friend", kind, "pack");
  }
});

describe("MessengerTemplate message submission", () => {
  function setup(onSendMessage: MessengerTemplateProps["onSendMessage"]) {
    render(<MessengerTemplate
      buddies={[
        { id: "amber", username: "amber", displayName: "Amber", presence: "online", genre: "Jungle", role: "DJ", bio: "", groups: [] },
        { id: "ben", username: "ben", displayName: "Ben", presence: "offline", genre: "Jungle", role: "DJ", bio: "", groups: [] },
      ]}
      conversations={[]} dubs={[]} initialBuddyId="amber"
      chatConnectionStatus="connected" nowPlayingId={null} isPlaying={false}
      onOpenProfile={vi.fn()} onPlay={vi.fn()} onStartConversation={vi.fn()} onSelectConversation={vi.fn()}
      onLoadOlderMessages={vi.fn(async () => null)} onSendMessage={onSendMessage}
    />);
    fireEvent.change(screen.getByLabelText("Message Amber"), { target: { value: "  Hello Amber  " } });
    return screen.getByRole("button", { name: "Send message" }).closest("form")!;
  }

  it("guards duplicate form submissions, shows sending progress and clears only after success", async () => {
    let finish!: (value: boolean) => void;
    const send = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
    const form = setup(send);
    act(() => { fireEvent.submit(form); fireEvent.submit(form); });
    expect(send).toHaveBeenCalledOnce();
    expect(send).toHaveBeenCalledWith("amber", "Hello Amber");
    expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Sending to Amber…");
    expect(screen.getByLabelText("Message Amber")).toHaveValue("  Hello Amber  ");
    await act(async () => { finish(true); });
    expect(screen.getByLabelText("Message Amber")).toHaveValue("");
    expect(screen.queryByText("Sending to Amber…")).not.toBeInTheDocument();
  });

  it("keeps Share media secondary, preserves the draft on cancel and then sends exactly once", async () => {
    const send = vi.fn(async () => true);
    setup(send);
    const share = screen.getByRole("button", { name: "Share media" });
    expect(share).toHaveClass("button--secondary");
    expect(screen.getByRole("button", { name: "Send message" })).toHaveClass("button--primary");
    fireEvent.click(share);
    fireEvent.click(screen.getByRole("menuitem", { name: "Dubs" }));
    expect(screen.getByRole("region", { name: "My Dubs available to share" })).toBeVisible();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("region", { name: "My Dubs available to share" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Message Amber")).toHaveValue("  Hello Amber  ");
    expect(send).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await waitFor(() => expect(send).toHaveBeenCalledOnce());
    expect(send).toHaveBeenCalledWith("amber", "Hello Amber");
  });

  it.each(["false", "rejection"])("keeps the draft and allows retry after %s", async (failure) => {
    const send = vi.fn<MessengerTemplateProps["onSendMessage"]>()
      .mockImplementationOnce(async () => {
        if (failure === "rejection") throw new Error("You are offline. Try again.");
        return false;
      })
      .mockResolvedValueOnce(true);
    setup(send);
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(failure === "rejection" ? "You are offline. Try again." : "Message could not be sent.");
    expect(screen.getByLabelText("Message Amber")).toHaveValue("  Hello Amber  ");
    expect(screen.getByRole("button", { name: "Send message" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await waitFor(() => expect(screen.getByLabelText("Message Amber")).toHaveValue(""));
    expect(send).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it.each([true, false])("does not erase another conversation's draft when a pending send resolves %s", async (success) => {
    let finish!: (value: boolean) => void;
    setup(() => new Promise<boolean>((resolve) => { finish = resolve; }));
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    fireEvent.click(screen.getByRole("button", { name: "Chat with Ben" }));
    fireEvent.change(screen.getByLabelText("Message Ben"), { target: { value: "Ben's unsent draft" } });
    await act(async () => { finish(success); });
    expect(screen.getByLabelText("Message Ben")).toHaveValue("Ben's unsent draft");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Chat with Amber" }));
    expect(screen.getByLabelText("Message Amber")).toHaveValue(success ? "" : "  Hello Amber  ");
    if (!success) expect(screen.getByRole("alert")).toHaveTextContent("Message could not be sent.");
  });

  it("preserves edits to the same conversation made while sending", async () => {
    let finish!: (value: boolean) => void;
    setup(() => new Promise<boolean>((resolve) => { finish = resolve; }));
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    fireEvent.change(screen.getByLabelText("Message Amber"), { target: { value: "My next message" } });
    await act(async () => { finish(true); });
    expect(screen.getByLabelText("Message Amber")).toHaveValue("My next message");
    expect(screen.getByRole("button", { name: "Send message" })).toBeEnabled();
  });
});

describe("MessengerTemplate shared dubs", () => {
  it.each(["dub", "vocal"] as const)("shares a %s without opening it and retains explicit playback and Open", async (mediaKind) => {
    const dub: Dub = { id: "audio", title: "Shared audio", artist: "You", uploader: "you", uploaderDisplayName: "You",
      uploadedAt: "2026-11-01", bpm: 174, genre: "Jungle", duration: "03:30", likes: 0, downloads: 0,
      artwork: "", message: "", mediaKind, distribution: "worldwide" };
    const send = vi.fn(async () => true), open = vi.fn(), play = vi.fn(), single = vi.fn();
    render(<MessengerTemplate
      buddies={[{ id: "friend", username: "amber", displayName: "Amber", presence: "online", genre: "", role: "", bio: "", groups: [] }]}
      conversations={[{ buddyId: "friend", messages: [{ id: "message", sender: "them", text: `Shared a dub: ${dub.title}`, dubId: dub.id, sentAt: "2026-11-01" }] }]}
      dubs={[dub]} shareableDubs={[dub]} initialBuddyId="friend" chatConnectionStatus="connected" nowPlayingId={null} isPlaying={false}
      onOpenProfile={vi.fn()} onPlay={play} onPlaySingle={single} onOpenSharedDub={open} onStartConversation={vi.fn()}
      onSelectConversation={vi.fn()} onLoadOlderMessages={vi.fn(async () => null)} onSendMessage={send} />);
    const card = within(screen.getByRole("log")).getByRole("article", { name: dub.title });
    expect(card).toHaveClass("dub-card--message", `media-kind--${mediaKind}`);
    expect(open).not.toHaveBeenCalled();
    openSharePicker(mediaKind);
    fireEvent.click(screen.getByRole("button", { name: "Share Shared audio with Amber" }));
    await waitFor(() => expect(screen.queryByRole("region", { name: /available to share/ })).not.toBeInTheDocument());
    expect(send).toHaveBeenCalledWith("friend", "Shared a dub: Shared audio", dub.id);
    expect(open).not.toHaveBeenCalled();
    fireEvent.click(within(card).getByRole("button", { name: `Open ${mediaKind}: ${dub.title}` }));
    expect(open).toHaveBeenCalledWith("friend", dub);
    fireEvent.click(within(card).getByRole("button", { name: "Play" }));
    expect(single).toHaveBeenCalledWith(dub);
    expect(play).not.toHaveBeenCalled();
  });

  it("reserves the playback column and shrinks the waveform between timestamps", () => {
    const style = document.createElement("style");
    style.textContent = readFileSync(resolve("src", "organisms", "Organisms.css"), "utf8");
    document.head.append(style);
    try {
      const findRule = (selector: string) => {
        const rule = Array.from(style.sheet?.cssRules ?? []).find(
          (candidate) => candidate instanceof CSSStyleRule && candidate.selectorText === selector,
        ) as CSSStyleRule;
        return rule.style;
      };
      const player = ".organism-card.audio-player--inline";
      expect(findRule(player).getPropertyValue("grid-template-columns")).toBe("auto minmax(0, 1fr) auto");
      expect(findRule(".audio-player--inline .transport-controls").getPropertyValue("width")).toBe("2rem");
      const timeline = findRule(".audio-player--inline .audio-player__timeline");
      expect(timeline.getPropertyValue("display")).toBe("grid");
      expect(timeline.getPropertyValue("grid-column")).toBe("2");
      expect(timeline.getPropertyValue("grid-template-columns")).toBe("auto minmax(0, 1fr) auto");
    } finally {
      style.remove();
    }
  });

  it("keeps unread styling distinct during hover and selection", () => {
    const style = document.createElement("style");
    style.textContent = readFileSync(resolve("src", "templates", "MessengerTemplate", "MessengerTemplate.css"), "utf8");
    document.head.append(style);
    try {
      const findRule = (selector: string) => (Array.from(style.sheet?.cssRules ?? []).find(
        (rule) => rule instanceof CSSStyleRule && rule.selectorText.replace(/\s+/g, " ") === selector,
      ) as CSSStyleRule).style;
      expect(findRule(".messenger .conversation-link--unread").getPropertyValue("background")).toBe("var(--unread-surface)");
      expect(findRule(".messenger .conversation-link--unread:hover, .messenger .conversation-link--unread.is-selected")
        .getPropertyValue("background")).toBe("var(--unread-surface-hover)");
      expect(findRule(".messenger .conversation-link--unread.is-selected").getPropertyValue("border-color")).toBe("var(--action-primary-pressed)");
      expect(findRule(".messenger .conversation-link--group.conversation-link--unread").getPropertyValue("border-inline-start-width")).toBe("3px");
    } finally {
      style.remove();
    }
  });

  it("combines search and tools on short mobile screens without duplicate headings", () => {
    const style = document.createElement("style");
    style.textContent = readFileSync(resolve("src", "templates", "MessengerTemplate", "MessengerTemplate.css"), "utf8");
    document.head.append(style);
    try {
      const mobile = Array.from(style.sheet?.cssRules ?? []).find(
        (rule) => rule instanceof CSSMediaRule && rule.conditionText === "(max-width: 760px) and (max-height: 600px)",
      ) as CSSMediaRule;
      const findRule = (selector: string) => (Array.from(mobile.cssRules).find(
        (rule) => rule instanceof CSSStyleRule && rule.selectorText === selector,
      ) as CSSStyleRule).style;
      expect(findRule(".messenger__friends .messenger__sidebar-head").getPropertyValue("display")).toBe("none");
      expect(findRule(".messenger__threads .messenger__sidebar-header").getPropertyValue("display")).toBe("grid");
      expect(findRule(".messenger__threads .messenger__sidebar-head").getPropertyValue("grid-row")).toBe("1");
      expect(findRule(".messenger__threads .messenger__list-search").getPropertyValue("grid-row")).toBe("1");
    } finally {
      style.remove();
    }
  });

  it("aligns desktop headers with shared spacing and directional shadows", () => {
    const style = document.createElement("style");
    style.textContent = readFileSync(resolve("src", "templates", "MessengerTemplate", "MessengerTemplate.css"), "utf8");
    document.head.append(style);
    try {
      const desktop = Array.from(style.sheet?.cssRules ?? []).find(
        (rule) => rule instanceof CSSMediaRule && rule.conditionText === "(min-width: 761px)",
      ) as CSSMediaRule;
      const findRule = (selector: string) => {
        const rule = Array.from(desktop.cssRules).find(
          (candidate) => candidate instanceof CSSStyleRule && candidate.selectorText.replace(/\s+/g, " ") === selector,
        ) as CSSStyleRule;
        return rule.style;
      };
      const headers = findRule(".messenger__list-tabs.collection-tabs, .chat-panel__header");
      expect(headers.getPropertyValue("height")).toBe("4.5rem");
      expect(headers.getPropertyValue("box-sizing")).toBe("border-box");
      expect(headers.getPropertyValue("box-shadow")).toBe("none");
      expect(headers.getPropertyValue("margin")).toBe("0");
      expect(headers.getPropertyValue("padding")).toBe("var(--inset-toolbar-block) var(--inset-toolbar-inline)");
      expect(headers.getPropertyValue("border-bottom")).toBe("1px solid var(--border-default)");
      expect(findRule(".messenger__sidebar").getPropertyValue("padding")).toBe("0");
      expect(findRule(".messenger__conversation-list").getPropertyValue("padding")).toBe("var(--inset-compact)");
      expect(findRule(".messenger__conversation-list").getPropertyValue("gap")).toBe("var(--spacing-2)");
      expect(findRule(".conversation-link").getPropertyValue("background")).toBe("var(--surface-raised)");
      expect(findRule(".conversation-link").getPropertyValue("box-shadow")).toBe("none");
      expect(findRule(".conversation-link.is-selected").getPropertyValue("border-color")).toBe("var(--action-primary-pressed)");
      expect(findRule(".chat-panel__header .conversation-link__profile").getPropertyValue("text-overflow")).toBe("ellipsis");
    } finally {
      style.remove();
    }
  });

  it.each([false, true])("uses compact dub cards in the share picker (mobile: %s)", (mobile) => {
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({
      matches: mobile, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    const dub: Dub = {
      id: "dub", title: "My Release", artist: "You", uploader: "you", uploaderDisplayName: "You",
      uploadedAt: "2026-11-01T12:00:00Z", bpm: 174, genre: "Jungle", duration: "03:30",
      likes: 0, downloads: 0, artwork: "whitelabel", message: "", distribution: "private",
      sharedBuddyIds: ["friend"],
    };
    const open = vi.fn();
    render(<MessengerTemplate
      buddies={[{ id: "friend", username: "amber", displayName: "Amber", presence: "online", genre: "Jungle", role: "DJ", bio: "", groups: [] }]}
      conversations={[]} dubs={[dub]} shareableDubs={[dub]} initialBuddyId="friend"
      chatConnectionStatus="connected" nowPlayingId={null} isPlaying={false}
      onOpenProfile={open} onPlay={vi.fn()} onStartConversation={vi.fn()}
      onSelectConversation={vi.fn()} onLoadOlderMessages={vi.fn(async () => null)} onSendMessage={vi.fn(async () => true)}
    />);
    openSharePicker();
    const picker = mobile
      ? screen.getByRole("dialog", { name: "My Dubs available to share" })
      : screen.getByRole("region", { name: "My Dubs available to share" });
    const card = within(picker).getByRole("article");
    expect(card).toHaveClass("dub-card", "dub-card--compact", "dub-card--private");
    expect(within(card).getByLabelText("Distribution: Private")).toHaveClass("dub-card__distribution--private");
    expect(within(card).getByText("Shared")).toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "Share My Release again with Amber" })).toBeEnabled();
    expect(within(card).queryByRole("button", { name: "Play" })).not.toBeInTheDocument();
    fireEvent.click(within(card).getByRole("button", { name: "You" }));
    expect(open).toHaveBeenCalledWith("you");
  });

  it("uses the mobile modal and preserves its search when switching layout", () => {
    let mobile = true;
    let listener: (() => void) | undefined;
    vi.stubGlobal("matchMedia", vi.fn(() => ({
      matches: mobile,
      addEventListener: (_event: string, callback: () => void) => { listener = callback; },
      removeEventListener: vi.fn(),
    })));
    render(<MessengerTemplate
      buddies={[{ id: "friend", username: "amber", displayName: "Amber", presence: "online", genre: "Jungle", role: "DJ", bio: "", groups: [] }]}
      conversations={[]} dubs={[]} initialBuddyId="friend" chatConnectionStatus="connected" nowPlayingId={null} isPlaying={false}
      onOpenProfile={vi.fn()} onPlay={vi.fn()} onStartConversation={vi.fn()} onSelectConversation={vi.fn()}
      onLoadOlderMessages={vi.fn(async () => null)} onSendMessage={vi.fn(async () => true)}
    />);
    expect(screen.getByRole("button", { name: "Share media" })).toHaveAttribute("data-social", "true");
    const trigger = openSharePicker();
    expect(trigger).toHaveClass("button", "button--secondary", "button--small");
    expect(trigger).not.toHaveAttribute("data-action-domain");
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    const dialog = screen.getByRole("dialog", { name: "My Dubs available to share" });
    fireEvent.change(within(dialog).getByRole("searchbox", { name: "Search My Dubs to share" }), { target: { value: "jungle" } });
    act(() => { mobile = false; listener?.(); });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "My Dubs available to share" })).toBeVisible();
    expect(screen.getByRole("searchbox", { name: "Search My Dubs to share" })).toHaveValue("jungle");
    act(() => { mobile = true; listener?.(); });
    const reopened = screen.getByRole("dialog", { name: "My Dubs available to share" });
    expect(within(reopened).getByRole("searchbox")).toHaveValue("jungle");
    fireEvent(reopened, new Event("cancel", { bubbles: false, cancelable: true }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    openSharePicker();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("navigates between the mobile list and thread, preserving drafts per conversation", async () => {
    const select = vi.fn();
    const start = vi.fn();
    const send = vi.fn(async () => true);
    const buddies = [
      { id: "friend", username: "amber", displayName: "Amber", presence: "online" as const, genre: "Jungle", role: "DJ", bio: "", groups: [] },
      { id: "other", username: "ben", displayName: "Ben", presence: "offline" as const, genre: "Jungle", role: "DJ", bio: "", groups: [] },
    ];
    const props = {
      buddies, conversations: [], dubs: [], initialBuddyId: "", chatConnectionStatus: "connected" as const,
      nowPlayingId: null, isPlaying: false, onOpenProfile: vi.fn(), onPlay: vi.fn(),
      onStartConversation: start, onSelectConversation: select, onLoadOlderMessages: vi.fn(async () => null), onSendMessage: send,
    };
    const { container, rerender } = render(<MessengerTemplate {...props} />);
    const messenger = container.querySelector(".messenger");
    expect(screen.queryByRole("heading", { name: "Messages" })).toBeNull();
    expect(screen.getByRole("toolbar", { name: "Messaging tools" })).toBeVisible();
    expect(screen.queryByText("PRIVATE CONVERSATIONS")).not.toBeInTheDocument();
    expect(messenger).not.toHaveClass("messenger--thread-open");
    fireEvent.click(screen.getByRole("button", { name: "Start a conversation" }));
    expect(start).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Chat with Amber" }));
    expect(messenger).toHaveClass("messenger--thread-open");
    expect(select).toHaveBeenCalledWith("friend");
    fireEvent.change(screen.getByLabelText("Message Amber"), { target: { value: "Amber draft" } });
    fireEvent.click(screen.getByRole("button", { name: "Back to Friends" }));
    expect(messenger).not.toHaveClass("messenger--thread-open");
    rerender(<MessengerTemplate {...props} navigationKey={1} />);
    expect(messenger).not.toHaveClass("messenger--thread-open");
    fireEvent.click(screen.getByRole("button", { name: "Chat with Ben" }));
    expect(screen.getByLabelText("Message Ben")).toHaveValue("");
    fireEvent.change(screen.getByLabelText("Message Ben"), { target: { value: "Hello Ben" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await waitFor(() => expect(send).toHaveBeenCalledWith("other", "Hello Ben"));
    await waitFor(() => expect(screen.getByLabelText("Message Ben")).toHaveValue(""));
    rerender(<MessengerTemplate {...props} navigationKey={2} />);
    fireEvent.click(screen.getByRole("button", { name: "Chat with Amber" }));
    expect(screen.getByLabelText("Message Amber")).toHaveValue("Amber draft");
    rerender(<MessengerTemplate {...props} initialBuddyId="other" navigationKey={3} />);
    expect(messenger).toHaveClass("messenger--thread-open");
    expect(screen.getByLabelText("Message Ben")).toBeInTheDocument();
    rerender(<MessengerTemplate {...props} navigationKey={4} />);
    expect(messenger).not.toHaveClass("messenger--thread-open");
    rerender(<MessengerTemplate {...props} initialBuddyId="other" navigationKey={5} />);
    expect(messenger).toHaveClass("messenger--thread-open");
  });

  it("only offers A-List dubs to approved recipients, ignoring legacy public flags", () => {
    const dub: Dub = { id: "restricted", title: "Restricted", artist: "You", uploader: "you", uploaderDisplayName: "You", uploadedAt: "", bpm: 0, genre: "Jungle", duration: "1:00", likes: 0, downloads: 0, artwork: "", message: "", distribution: "alist" };
    const publicDub = { ...dub, id: "public", title: "Public", aListPublic: true };
    render(<MessengerTemplate
      buddies={[
        { id: "friend", username: "amber", displayName: "Amber", presence: "online", genre: "Jungle", role: "DJ", bio: "", groups: [] },
        { id: "approved", username: "ben", displayName: "Ben", presence: "offline", genre: "Jungle", role: "DJ", bio: "", groups: [], aListApproved: true },
      ]}
      conversations={[]} dubs={[dub, publicDub]} shareableDubs={[dub, publicDub]} initialBuddyId="friend" chatConnectionStatus="connected" nowPlayingId={null} isPlaying={false}
      onOpenProfile={vi.fn()} onPlay={vi.fn()} onStartConversation={vi.fn()} onSelectConversation={vi.fn()} onLoadOlderMessages={vi.fn(async () => null)} onSendMessage={vi.fn(async () => true)}
    />);
    openSharePicker();
    expect(screen.queryByRole("button", { name: "Share Restricted with Amber" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Share Public with Amber" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Chat with Ben" }));
    openSharePicker();
    expect(screen.getByRole("button", { name: "Share Restricted with Ben" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Share Public with Ben" })).toBeVisible();
  });
  it("selects conversations from the entire row and keeps profile access in the header", () => {
    const open = vi.fn();
    const select = vi.fn();
    render(<MessengerTemplate
      buddies={[
        { id: "friend", username: "amber", displayName: "Amber", presence: "online", genre: "Jungle", role: "DJ", bio: "", groups: [] },
        { id: "other", username: "ben", displayName: "Ben", presence: "offline", genre: "Jungle", role: "DJ", bio: "", groups: [], unread: 2 },
      ]}
      conversations={[{ buddyId: "other", messages: [{ id: "msg", sender: "them", text: "Hello", sentAt: "2026-11-01T12:00:00Z" }] }]} dubs={[]} initialBuddyId="friend" chatConnectionStatus="connected" nowPlayingId={null} isPlaying={false}
      onOpenProfile={open} onPlay={vi.fn()} onStartConversation={vi.fn()} onSelectConversation={select} onLoadOlderMessages={vi.fn(async () => null)} onSendMessage={vi.fn(async () => true)}
    />);
    const row = screen.getByRole("button", { name: "Open conversation with Ben" });
    expect(row).not.toHaveAttribute("aria-current");
    fireEvent.click(within(row).getByRole("img", { name: "Ben" }));
    expect(select).toHaveBeenCalledWith("other");
    expect(row).toHaveAttribute("aria-current", "true");
    fireEvent.click(within(row).getByText("Ben"));
    fireEvent.click(within(row).getByText("Hello"));
    fireEvent.click(within(row).getByLabelText("2 unread messages"));
    expect(select).toHaveBeenCalledTimes(4);
    expect(open).not.toHaveBeenCalled();
    expect(within(row).queryByRole("button")).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "View Ben's profile" })[0]);
    expect(open).toHaveBeenCalledWith("ben");
  });
  it("offers an explicit share again action for dubs already sent to the selected friend", async () => {
    const dub: Dub = {
      id: "dub", title: "My Release", artist: "You", uploader: "you", uploaderDisplayName: "You",
      uploadedAt: "2026-11-01T12:00:00Z", bpm: 0, genre: "Jungle", duration: "03:30",
      likes: 0, downloads: 0, artwork: "whitelabel", message: "", sharedBuddyIds: ["friend-1"],
    };
    const send = vi.fn(async () => true);
    render(<MessengerTemplate
      buddies={[{ id: "friend-1", username: "amber", displayName: "Amber", presence: "online", genre: "Jungle", role: "DJ", bio: "", groups: [] }]}
      conversations={[]} dubs={[dub]} shareableDubs={[dub]} initialBuddyId="friend-1"
      chatConnectionStatus="connected" nowPlayingId={null} isPlaying={false}
      onOpenProfile={vi.fn()} onPlay={vi.fn()} onStartConversation={vi.fn()}
      onSelectConversation={vi.fn()} onLoadOlderMessages={vi.fn(async () => null)} onSendMessage={send}
    />);
    openSharePicker();
    expect(screen.queryByRole("button", { name: "Share My Release with Amber" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Share My Release again with Amber" }));
    await waitFor(() => expect(send).toHaveBeenCalledWith("friend-1", "Shared a dub: My Release", "dub"));
  });

  it("offers only owned dubs and can open the existing upload flow", async () => {
    const ownDub: Dub = {
      id: "my-dub", title: "My Release", artist: "You", uploader: "you",
      uploaderDisplayName: "You", uploadedAt: "2026-11-01T12:00:00.000Z", bpm: 174,
      genre: "Jungle", duration: "03:30", likes: 0, downloads: 0,
      artwork: "whitelabel", message: "Ready to send",
    };
    const foreignDub: Dub = { ...ownDub, id: "foreign", title: "Someone Else's", uploader: "other" };
    const onUploadNew = vi.fn();
    const onSendMessage = vi.fn(async () => true);
    render(<MessengerTemplate
      buddies={[{ id: "friend-1", username: "amber", displayName: "Amber", presence: "online", genre: "Jungle", role: "DJ", bio: "", groups: [], avatarUrl: "/amber.png" }]}
      conversations={[]}
      dubs={[ownDub, foreignDub]}
      shareableDubs={[ownDub]}
      initialBuddyId="friend-1"
      chatConnectionStatus="connected"
      nowPlayingId={null}
      isPlaying={false}
      onOpenProfile={vi.fn()}
      onPlay={vi.fn()}
      onStartConversation={vi.fn()}
      onUploadNew={onUploadNew}
      onSelectConversation={vi.fn()}
      onLoadOlderMessages={vi.fn(async () => null)}
      onSendMessage={onSendMessage}
    />);
    expect(screen.getAllByRole("img", { name: "Amber" })).toHaveLength(3);
    for (const avatar of screen.getAllByRole("img", { name: "Amber" })) {
      expect(avatar.querySelector("img")).toHaveAttribute("src", "/amber.png");
    }
    const trigger = openSharePicker();
    expect(screen.getByText("My Release")).toBeInTheDocument();
    expect(screen.queryByText("Someone Else's")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit My Release" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete My Release" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Share Dub" })).not.toBeInTheDocument();
    const uploadButton = screen.getByRole("button", { name: "Upload New" });
    expect(uploadButton).toHaveClass("button--primary");
    expect(uploadButton).toHaveAttribute("data-action-domain", "general");
    expect(uploadButton.querySelector("svg")).toBeInTheDocument();
    fireEvent.click(uploadButton);
    expect(onUploadNew).toHaveBeenCalledWith("friend-1", "dub", "single");
    await waitFor(() => expect(screen.queryByRole("region", { name: "My Dubs available to share" })).not.toBeInTheDocument());

    openSharePicker();
    fireEvent.click(screen.getByRole("button", { name: "Share My Release with Amber" }));
    expect(onSendMessage).toHaveBeenCalledWith("friend-1", "Shared a dub: My Release", "my-dub");
    await waitFor(() => expect(screen.queryByRole("region", { name: "My Dubs available to share" })).not.toBeInTheDocument());
    expect(trigger).not.toHaveClass("action-menu__active-media");

    fireEvent.click(trigger);
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    openSharePicker();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("region", { name: "My Dubs available to share" })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();

    openSharePicker();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("region", { name: "My Dubs available to share" })).not.toBeInTheDocument();
  });

  it("plays and downloads a shared dub inside its conversation", () => {
    const dub: Dub = {
      id: "dub-1", title: "Jungle Drop", artist: "Amber", uploader: "amber",
      uploaderDisplayName: "Amber", uploadedAt: "2026-11-01T12:00:00.000Z", bpm: 174,
      genre: "Jungle", tags: ["Jungle", "Rollers"], duration: "03:30", likes: 1,
      downloads: 1, artwork: "whitelabel", message: "Fresh dub", audioUrl: "/audio.wav",
      audioFormat: "WAV", bitrateKbps: 320,
    };
    const onPlay = vi.fn();
    const onDownload = vi.fn();
    render(<MessengerTemplate
      buddies={[{ id: "friend-1", username: "amber", displayName: "Amber", presence: "online", genre: "Jungle", role: "DJ", bio: "", groups: [] }]}
      conversations={[{ buddyId: "friend-1", messages: [{ id: "message-1", sender: "them", text: "Have a listen", sentAt: "2026-11-01T12:00:00.000Z", dubId: dub.id }] }]}
      dubs={[dub]}
      initialBuddyId="friend-1"
      chatConnectionStatus="connected"
      nowPlayingId={dub.id}
      isPlaying
      currentTimeSeconds={35}
      durationSeconds={210}
      onSeek={vi.fn()}
      onOpenProfile={vi.fn()}
      onPlay={onPlay}
      onDownload={onDownload}
      onStartConversation={vi.fn()}
      onSelectConversation={vi.fn()}
      onLoadOlderMessages={vi.fn(async () => null)}
      onSendMessage={vi.fn(async () => true)}
    />);
    expect(screen.getByRole("region", { name: "Audio player: Jungle Drop" })).toBeInTheDocument();
    expect(within(screen.getByRole("log", { name: "Conversation messages" })).getByText("Have a listen")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Edit Jungle Drop" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete Jungle Drop" })).not.toBeInTheDocument();
    expect(screen.getByText("WAV")).toBeInTheDocument();
    expect(screen.getAllByText("320 kbps avg").length).toBeGreaterThan(0);
    const player = screen.getByRole("region", { name: "Audio player: Jungle Drop" });
    expect(player).not.toHaveClass("audio-player--playable");
    const card = screen.getByRole("article", { name: "Jungle Drop" });
    expect(card).toHaveClass("dub-card--message", "media-kind--dub");
    const details = card.querySelector<HTMLElement>(".dub-card__metadata-tags")!;
    for (const tag of ["Jungle", "Rollers", "174 BPM", "WAV", "320 kbps avg"]) {
      expect(within(details).getByText(tag)).toHaveClass("track-tag");
    }
    expect(within(card).getByLabelText("Audio file details")).toBeVisible();
    const download = within(card).getByRole("button", { name: "Download Jungle Drop" });
    expect(download.closest(".dub-card__playlist-footer")).toContainElement(details);
    expect(player.querySelector(".audio-player__end-action")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    fireEvent.click(screen.getByRole("button", { name: "Download Jungle Drop" }));
    const inlineControls = card.querySelectorAll(".transport-controls__play, .audio-player__timeline, .dub-card__download");
    expect(inlineControls).toHaveLength(3);
    expect(inlineControls[0]).toHaveClass("transport-controls__play");
    expect(inlineControls[1]).toHaveClass("audio-player__timeline");
    expect(inlineControls[2]).toHaveClass("dub-card__download");
    expect(onPlay).toHaveBeenCalledWith(dub);
    expect(onDownload).toHaveBeenCalledWith(dub);
  });

  it("keeps the share menu open if sending fails and supports searching", async () => {
    const dub: Dub = {
      id: "my-dub", title: "My Release", artist: "You", uploader: "you",
      uploaderDisplayName: "You", uploadedAt: "2026-11-01T12:00:00Z", bpm: 174,
      genre: "Jungle", duration: "03:30", likes: 0, downloads: 0, artwork: "whitelabel", message: "",
    };
    render(<MessengerTemplate
      buddies={[{ id: "friend", username: "amber", displayName: "Amber", presence: "online", genre: "Jungle", role: "DJ", bio: "", groups: [] }]}
      conversations={[]} dubs={[dub]} shareableDubs={[dub]} initialBuddyId="friend"
      chatConnectionStatus="connected" nowPlayingId={null} isPlaying={false}
      onOpenProfile={vi.fn()} onPlay={vi.fn()} onStartConversation={vi.fn()}
      onSelectConversation={vi.fn()} onLoadOlderMessages={vi.fn(async () => null)}
      onSendMessage={vi.fn(async () => false)}
    />);
    openSharePicker();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search My Dubs to share" }), { target: { value: "missing" } });
    expect(screen.getByText("No dubs match your search.")).toBeVisible();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search My Dubs to share" }), { target: { value: "release" } });
    fireEvent.click(screen.getByRole("button", { name: "Share My Release with Amber" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not send this dub");
    expect(screen.getByRole("region", { name: "My Dubs available to share" })).toBeVisible();
  });
});
