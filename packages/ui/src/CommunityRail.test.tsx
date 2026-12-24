import { DubUploadForm, Modal, ReleaseRailProvider } from "@craft/ui";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { CommunityRail } from "../../../apps/web/src/components/CommunityRail";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
beforeAll(() => {
  HTMLDialogElement.prototype.show = function () { this.open = true; };
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});

const friend = { id: "buddy", username: "amber", displayName: "Amber" };
const track = { id: "track", title: "Roller", artist: "Amber", uploader: "amber", uploaderDisplayName: "Amber",
  uploadedAt: "2026-11-18", bpm: 174, genre: "Jungle", duration: "03:00", likes: 0, downloads: 0, artwork: "", message: "",
  distribution: "worldwide" as const, audioUrl: "/audio/roller.wav" };

function props(): ComponentProps<typeof CommunityRail> {
  return {
    ownerId: "me", username: "me", connected: true, approved: false, buddies: [friend],
    rail: { data: { onlineFriendIds: ["buddy"], mutualFriendUsernames: ["amber"], sharePresence: true,
      invite: { expiresAt: null, verifiedSignups: 0 }, history: { revision: 0, entries: [{ dubId: "track", playedAt: "2026-11-18" }] },
    }, error: undefined, refresh: vi.fn().mockResolvedValue(undefined), record: vi.fn() },
    suggestions: [friend, { id: "visitor", username: "visitor", displayName: "Visitor", genre: "Jungle" }],
    invitations: [{ id: "invite", groupId: "group", name: "Mix Room", inviter: "Amber" }],
    dubs: [track, { ...track, id: "exclusive", title: "Exclusive", distribution: "alist" },
      { ...track, id: "private", title: "Private", distribution: "private" },
      { ...track, id: "other", title: "Other", uploader: "visitor" }],
    packs: [], onRespond: vi.fn().mockResolvedValue(true), onAdd: vi.fn().mockResolvedValue("added"), onProfile: vi.fn(),
    playback: { queuePackId: null, nowPlayingId: null, isPlaying: false, currentTime: 0, duration: 0, playbackError: null },
    onMessage: vi.fn(), onFriends: vi.fn(), onMessenger: vi.fn(), onDub: vi.fn(), onReplay: vi.fn(), onSeekProgress: vi.fn(), onPack: vi.fn(),
  };
}

it("uses working invitation, suggested friend, online friend and listening actions", async () => {
  const options = props();
  render(<CommunityRail {...options} />);
  expect(screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)).toEqual(["Group Invitations", "Online friends", "Suggested friends", "Grow your circle"]);
  for (const name of ["Group Invitations", "Online friends", "Suggested friends", "Grow your circle"]) {
    const section = screen.getByRole("region", { name });
    expect(section).toHaveClass("sidebar-section");
    expect(section).not.toHaveClass("sidebar-section--card");
  }
  fireEvent.click(screen.getByRole("button", { name: "Accept invitation to Mix Room" }));
  expect(options.onRespond).toHaveBeenCalledWith(options.invitations[0], true);
  const suggestions = within(screen.getByRole("region", { name: "Suggested friends" }));
  expect(suggestions.queryByText("Amber")).not.toBeInTheDocument();
  expect(suggestions.queryByRole("button", { name: "Invite a friend" })).not.toBeInTheDocument();
  const addFriend = suggestions.getByRole("button", { name: "Add Visitor as a friend" });
  for (const action of [addFriend, screen.getByRole("button", { name: "Message Amber" })]) {
    expect(action.closest(".artist-card")).toHaveClass("artist-card--compact");
    expect(action.closest(".artist-card")).not.toHaveClass("artist-card--card");
  }
  expect(addFriend).toHaveClass("button--primary");
  fireEvent.click(addFriend);
  expect(options.onAdd).toHaveBeenCalledWith("visitor");
  fireEvent.click(screen.getByRole("button", { name: "Message Amber" }));
  expect(options.onMessage).toHaveBeenCalledWith("buddy");
  await waitFor(() => expect(suggestions.getByRole("button", { name: "Add Visitor as a friend" })).toBeEnabled());
  fireEvent.click(screen.getByRole("tab", { name: "Music", exact: true }));
  expect(screen.getByRole("region", { name: "Recently Played" })).not.toHaveClass("sidebar-section--card");
  const player = within(screen.getByRole("region", { name: "Audio player: Roller" }));
  fireEvent.click(player.getByRole("button", { name: "Play" }));
  expect(options.onReplay).toHaveBeenCalledWith(track, undefined);
  fireEvent.click(screen.getByRole("tab", { name: "Social", exact: true }));
  const inviteFriend = screen.getByRole("button", { name: "Invite a friend" });
  expect(inviteFriend).toHaveClass("button--primary");
  fireEvent.click(inviteFriend);
  expect(screen.getByRole("dialog", { name: "Invite a friend" })).toHaveTextContent("valid for seven days");
});

it("retains invitation and friend errors in the shared mobile page", async () => {
  const options = props();
  options.onRespond = vi.fn().mockResolvedValue(false);
  options.onAdd = vi.fn().mockResolvedValue(null);
  render(<CommunityRail {...options} variant="page" />);
  expect(screen.queryByRole("region", { name: "Your Circle content" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Decline invitation to Mix Room" }));
  await screen.findByText("The invitation could not be updated. Try again.");
  expect(options.onRespond).toHaveBeenCalledWith(options.invitations[0], false);
  fireEvent.click(screen.getByRole("button", { name: "Add Visitor as a friend" }));
  expect(await screen.findByText("That friend could not be added. Try again.")).toHaveAttribute("role", "alert");
  expect(screen.getByRole("button", { name: "Add Visitor as a friend" })).toBeEnabled();
});

it("disables the shared presence checkbox while saving and restores visibility on failure", async () => {
  let reject!: (error: Error) => void;
  const request = new Promise<Response>((_, fail) => { reject = fail; });
  vi.stubGlobal("fetch", vi.fn(() => request));
  render(<CommunityRail {...props()} variant="page" />);
  const visibility = screen.getByRole("checkbox", { name: "Show me online to mutual friends" });
  expect(visibility).toHaveClass("checkbox");
  fireEvent.click(visibility);
  expect(visibility).not.toBeChecked();
  expect(visibility).toBeDisabled();
  expect(fetch).toHaveBeenCalledWith("/api/community-rail/presence", expect.objectContaining({
    method: "PATCH", body: JSON.stringify({ visible: false }),
  }));
  reject(new Error("Presence could not be saved."));
  expect(await screen.findByRole("alert")).toHaveTextContent("Presence could not be saved.");
  expect(visibility).toBeChecked();
  expect(visibility).toBeEnabled();
});

it("only clears listening history after confirmation, keeping playback untouched", async () => {
  const options = props();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 204 }));
  render(<CommunityRail {...options} variant="page" />);
  fireEvent.click(screen.getByRole("tab", { name: "Music", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Clear history" }));
  const confirmation = within(screen.getByRole("dialog", { name: "Clear listening history?" }));
  fireEvent.click(confirmation.getByRole("button", { name: "Cancel" }));
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Clear history" }));
  fireEvent.click(within(screen.getByRole("dialog", { name: "Clear listening history?" })).getByRole("button", { name: "Clear history" }));
  await waitFor(() => expect(options.rail.refresh).toHaveBeenCalled());
  expect(fetch).toHaveBeenCalledWith("/api/community-rail/history", expect.objectContaining({ method: "DELETE" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Clear listening history?" })).not.toBeInTheDocument());
  expect(options.onReplay).not.toHaveBeenCalled();
});

it("follows shared playback and seeks only the active history track", () => {
  const options = props();
  const app = render(<CommunityRail {...options} />);
  fireEvent.click(screen.getByRole("tab", { name: "Music", exact: true }));
  const player = within(screen.getByRole("region", { name: "Audio player: Roller" }));
  expect(player.queryByRole("slider", { name: "Roller playback progress" })).not.toBeInTheDocument();

  app.rerender(<CommunityRail {...options} playback={{
    queuePackId: null, nowPlayingId: "track", isPlaying: true, currentTime: 45, duration: 180, playbackError: null,
  }} />);
  const waveform = player.getByRole("slider", { name: "Roller playback progress" });
  fireEvent.keyDown(waveform, { key: "Home" });
  expect(options.onSeekProgress).toHaveBeenCalledWith(0, track);
  fireEvent.click(player.getByRole("button", { name: "Pause" }));
  expect(options.onReplay).toHaveBeenCalledWith(track, undefined);
});

it("separates approved and private releases and avoids duplicating pack tracks", () => {
  const options = props();
  const pack = { id: "pack", title: "Night Sessions", ownerUsername: "amber", ownerDisplayName: "Amber",
    createdAt: track.uploadedAt, updatedAt: track.uploadedAt, status: "published" as const, distribution: "worldwide" as const,
    kind: "dub" as const, aListPublic: false, description: "", licence: "", totalBytes: 0, items: [{ dub: track }] };
  const app = render(<CommunityRail {...options} packs={[pack]} />);
  fireEvent.click(screen.getByRole("tab", { name: "Music", exact: true }));
  const recentTab = screen.getByRole("tab", { name: "Recently Played" });
  fireEvent.keyDown(recentTab, { key: "ArrowRight" });
  expect(screen.getByRole("tab", { name: "Latest Releases" })).toHaveFocus();
  expect(screen.queryByRole("tabpanel", { name: "Recently Played" })).not.toBeInTheDocument();
  const releases = within(screen.getByRole("tabpanel", { name: "Latest Releases" }));
  fireEvent.click(releases.getByRole("button", { name: "Open Night Sessions" }));
  expect(options.onPack).toHaveBeenCalledWith(pack);
  fireEvent.click(within(releases.getByRole("region", { name: "Audio player: Roller" })).getByRole("button", { name: "Play" }));
  expect(options.onReplay).toHaveBeenCalledWith(track, pack);
  for (const title of ["Roller", "Exclusive", "Private", "Other"]) {
    expect(releases.queryByRole("button", { name: `Open ${title}` })).not.toBeInTheDocument();
  }
  app.rerender(<CommunityRail {...options} packs={[pack]} approved connected={false} />);
  fireEvent.click(within(releases.getByRole("region", { name: "Audio player: Exclusive" })).getByRole("button", { name: "Play" }));
  expect(options.onReplay).toHaveBeenLastCalledWith(expect.objectContaining({ id: "exclusive" }), undefined);
  fireEvent.click(screen.getByRole("tab", { name: "Social", exact: true }));
  expect(screen.getByText("Live status is unavailable.")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Message Amber" })).not.toBeInTheDocument();
});

it("switches external Social/Music tabs by keyboard and preserves inner selection and social errors", async () => {
  const options = props();
  let completeAdd!: (result: string | null) => void;
  options.onAdd = vi.fn(() => new Promise<string | null>((resolve) => { completeAdd = resolve; }));
  render(<CommunityRail {...options} />);
  const social = screen.getByRole("tab", { name: "Social", exact: true, selected: true });
  const viewport = screen.getByRole("region", { name: "Your Circle content" });
  expect(viewport).not.toContainElement(screen.getByRole("tablist", { name: "Your Circle sections" }));
  fireEvent.click(screen.getByRole("button", { name: "Add Visitor as a friend" }));
  viewport.scrollTop = 200;
  fireEvent.keyDown(social, { key: "ArrowRight" });
  expect(screen.getByRole("tab", { name: "Music", exact: true, selected: true })).toHaveFocus();
  expect(viewport.scrollTop).toBe(0);
  expect(screen.queryByRole("tabpanel", { name: "Social", exact: true })).not.toBeInTheDocument();
  expect(viewport).not.toContainElement(screen.getByRole("tablist", { name: "Circle music" }));
  expect(screen.getByRole("tablist", { name: "Circle music" })).toHaveClass("collection-tabs--pills");
  viewport.scrollTop = 200;
  fireEvent.click(screen.getByRole("tab", { name: "Latest Releases" }));
  expect(viewport.scrollTop).toBe(0);
  completeAdd(null);
  await screen.findByText("That friend could not be added. Try again.");
  fireEvent.click(social);
  expect(screen.getByRole("alert")).toHaveTextContent("That friend could not be added. Try again.");
  fireEvent.click(screen.getByRole("tab", { name: "Music", exact: true }));
  expect(screen.getByRole("tab", { name: "Latest Releases", selected: true })).toBeVisible();
  expect(options.onAdd).toHaveBeenCalledOnce();
});

it("distinguishes initial loading from empty results on both tabs", () => {
  const options = props();
  render(<CommunityRail {...options} rail={{ ...options.rail, data: undefined }} />);
  expect(screen.getByText("Loading online friends…")).toBeVisible();
  fireEvent.click(screen.getByRole("tab", { name: "Music", exact: true }));
  expect(screen.getByText("Loading music…")).toBeVisible();
});

it("keeps the release draft and selected artwork across rail tabs and mobile review", async () => {
  const submit = vi.fn().mockResolvedValue(false);
  const options = props();
  const page = (desktop: boolean) => <ReleaseRailProvider>
    <Modal isOpen presentation="page" hidePageActions title="Add Dub" onClose={vi.fn()}>
      <DubUploadForm lockMediaKind artists={[{ id: "one", name: "Amber" }]} onSubmit={submit} onCancel={vi.fn()} />
    </Modal>
    {desktop && <CommunityRail {...options} />}
  </ReleaseRailProvider>;
  const { rerender } = render(page(true));
  expect(screen.getByRole("tab", { name: "Release" })).toHaveAttribute("aria-selected", "true");
  const rail = screen.getByRole("tabpanel", { name: "Release" });
  const audio = new File(["audio"], "Sunrise.wav", { type: "audio/wav" });
  const art = new File(["cover"], "Sunrise.png", { type: "image/png" });
  fireEvent.change(screen.getByLabelText("Audio file"), { target: { files: [audio] } });
  fireEvent.change(within(rail).getByLabelText("Track artwork"), { target: { files: [art] } });
  expect(rail).toHaveTextContent("Sunrise");
  fireEvent.click(screen.getByRole("tab", { name: "Social" }));
  expect(rail).not.toBeVisible();
  fireEvent.click(screen.getByRole("tab", { name: "Music" }));
  expect(screen.getByRole("tab", { name: "Recently Played" })).toBeVisible();
  fireEvent.click(screen.getByRole("tab", { name: "Release" }));
  expect(rail).toHaveTextContent("Sunrise.png");
  rerender(page(false));
  fireEvent.click(screen.getByRole("button", { name: "Review" }));
  expect(screen.getByRole("region", { name: "Release checks" })).toHaveTextContent("Ready");
  fireEvent.keyDown(screen.getByRole("button", { name: "Back" }), { key: "Escape" });
  expect(screen.getByLabelText("Track title")).toHaveValue("Sunrise");
  fireEvent.click(screen.getByRole("button", { name: "Add Dub" }));
  await waitFor(() => expect(submit).toHaveBeenCalledWith(expect.objectContaining({ audioFile: audio, artworkFile: art })));
});
