import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { ShareDialog } from "./ShareDialog";
import type { Buddy, Dub, DubPack } from "../../types/domain";

const dub: Dub = {
  id: "dub-1", title: "Night Drive", artist: "Amber", uploader: "amber",
  uploaderDisplayName: "Amber", uploadedAt: "2026-11-01T12:00:00Z", bpm: 174,
  genre: "Jungle", duration: "03:30", likes: 0, downloads: 0, artwork: "whitelabel",
  message: "", distribution: "worldwide",
};
const pack: DubPack = {
  id: "pack", title: "Toolkit", description: "", kind: "dub", status: "published",
  distribution: "worldwide", aListPublic: false, licence: "", ownerUsername: "amber", ownerDisplayName: "Amber",
  items: [], totalBytes: 0, createdAt: "2026-11-10", updatedAt: "2026-11-10",
};
const buddies: Buddy[] = [
  { id: "friend-1", username: "meladee", displayName: "Meladee", presence: "online", genre: "Jungle", role: "DJ", bio: "", groups: [] },
];

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});
afterEach(cleanup);

it("gives a single dub and a pack the same share flow landmarks", async () => {
  const sendMessage = vi.fn(async () => true);
  const first = render(<ShareDialog subject={{ type: "dub", dub }} buddies={buddies} onClose={vi.fn()}
    onSendMessage={sendMessage} onPlay={vi.fn()} />);
  expect(screen.getByRole("dialog", { name: "Share Night Drive" })).toBeVisible();
  expect(screen.getByRole("searchbox", { name: "Search friends" })).toBeVisible();
  fireEvent.click(screen.getByRole("checkbox", { name: /Meladee/ }));
  fireEvent.click(screen.getByRole("button", { name: "Send dub" }));
  expect(await screen.findByText("Sent to Meladee")).toBeVisible();
  first.unmount();

  const sendPack = vi.fn(async () => true);
  render(<ShareDialog subject={{ type: "pack", pack }} buddies={buddies} onClose={vi.fn()} onSendPack={sendPack} />);
  expect(screen.getByRole("dialog", { name: "Share Dub Pack" })).toBeVisible();
  expect(screen.getByRole("searchbox", { name: "Search friends" })).toBeVisible();
  fireEvent.click(screen.getByRole("checkbox", { name: /Meladee/ }));
  fireEvent.click(screen.getByRole("button", { name: "Send pack" }));
  expect(await screen.findByText("Sent to Meladee")).toBeVisible();
  expect(screen.getByText(/Toolkit is in your conversation/)).toBeVisible();
  expect(sendPack).toHaveBeenCalledWith("friend-1", pack, false);
});

it("uses the same failure and retry pattern for dub and pack payloads", async () => {
  const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  try {
    const sendPack = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    render(<ShareDialog subject={{ type: "pack", pack }} buddies={buddies} onClose={vi.fn()} onSendPack={sendPack} />);
    fireEvent.click(screen.getByRole("checkbox", { name: /Meladee/ }));
    fireEvent.click(screen.getByRole("button", { name: "Send pack" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not send to Meladee");
    expect(screen.getByRole("dialog")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Retry selected" }));
    expect(await screen.findByText("Sent to Meladee")).toBeVisible();
    expect(sendPack).toHaveBeenCalledTimes(2);
  } finally {
    warning.mockRestore();
  }
});
