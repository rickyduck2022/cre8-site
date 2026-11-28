import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { CommunityRail } from "../../../apps/web/src/components/CommunityRail";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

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
  fireEvent.click(screen.getByRole("button", { name: "Accept invitation to Mix Room" }));
  expect(options.onRespond).toHaveBeenCalledWith(options.invitations[0], true);
  const suggestions = within(screen.getByRole("region", { name: "On Your Frequency" }));
  expect(suggestions.queryByText("Amber")).not.toBeInTheDocument();
  const addFriend = suggestions.getByRole("button", { name: "Add Visitor as a friend" });
  expect(addFriend).toHaveClass("button--primary");
  fireEvent.click(addFriend);
  expect(options.onAdd).toHaveBeenCalledWith("visitor");
  fireEvent.click(screen.getByRole("button", { name: "Message Amber" }));
  expect(options.onMessage).toHaveBeenCalledWith("buddy");
  const player = within(screen.getByRole("region", { name: "Audio player: Roller" }));
  fireEvent.click(player.getByRole("button", { name: "Play" }));
  expect(options.onReplay).toHaveBeenCalledWith(track, undefined);
  await waitFor(() => expect(suggestions.getByRole("button", { name: "Add Visitor as a friend" })).toBeEnabled());
  const inviteFriend = screen.getByRole("button", { name: "Invite a friend" });
  expect(inviteFriend).toHaveClass("button--primary");
});

it("follows shared playback and seeks only the active history track", () => {
  const options = props();
  const app = render(<CommunityRail {...options} />);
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
  const recentTab = screen.getByRole("tab", { name: "Recently Played" });
  fireEvent.keyDown(recentTab, { key: "ArrowRight" });
  expect(screen.getByRole("tab", { name: "New From Your Circle" })).toHaveFocus();
  expect(screen.queryByRole("tabpanel", { name: "Recently Played" })).not.toBeInTheDocument();
  const releases = within(screen.getByRole("tabpanel", { name: "New From Your Circle" }));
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
  expect(screen.getByText("Live status is unavailable.")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Message Amber" })).not.toBeInTheDocument();
});
