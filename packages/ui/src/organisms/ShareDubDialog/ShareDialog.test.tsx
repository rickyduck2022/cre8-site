import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
  const dubClose = vi.fn();
  const dubShared = vi.fn();
  const first = render(<ShareDialog subject={{ type: "dub", dub }} buddies={buddies} onClose={dubClose}
    onSendMessage={sendMessage} onShared={dubShared} onPlay={vi.fn()} />);
  expect(screen.getByRole("dialog", { name: "Share Night Drive" })).toBeVisible();
  expect(screen.getByRole("searchbox", { name: "Search friends" })).toBeVisible();
  fireEvent.click(screen.getByRole("checkbox", { name: /Meladee/ }));
  fireEvent.click(screen.getByRole("button", { name: "Send dub" }));
  await waitFor(() => expect(dubClose).toHaveBeenCalledOnce());
  expect(dubShared).toHaveBeenCalledWith(["friend-1"]);
  expect(screen.queryByText(/Sent to Meladee/)).not.toBeInTheDocument();
  first.unmount();

  const sendPack = vi.fn(async () => true);
  const packClose = vi.fn();
  const packShared = vi.fn();
  render(<ShareDialog subject={{ type: "pack", pack }} buddies={buddies} onClose={packClose} onSendPack={sendPack} onShared={packShared} />);
  expect(screen.getByRole("dialog", { name: "Share Dub Pack" })).toBeVisible();
  expect(screen.getByRole("searchbox", { name: "Search friends" })).toBeVisible();
  fireEvent.click(screen.getByRole("checkbox", { name: /Meladee/ }));
  fireEvent.click(screen.getByRole("button", { name: "Send pack" }));
  await waitFor(() => expect(packClose).toHaveBeenCalledOnce());
  expect(packShared).toHaveBeenCalledWith(["friend-1"]);
  expect(sendPack).toHaveBeenCalledWith("friend-1", pack, false);
});

it("closes without reporting success when the user cancels", () => {
  const onClose = vi.fn();
  const onShared = vi.fn();
  render(<ShareDialog subject={{ type: "dub", dub }} buddies={buddies} onClose={onClose}
    onSendMessage={vi.fn(async () => true)} onShared={onShared} onPlay={vi.fn()} />);
  fireEvent.click(screen.getByRole("checkbox", { name: /Meladee/ }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(onClose).toHaveBeenCalledOnce();
  expect(onShared).not.toHaveBeenCalled();
});

it("keeps the dialog open during a rate-limit wait, then allows retry", async () => {
  const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  try {
    const sendMessage = vi.fn()
      .mockRejectedValueOnce(new Error("Rate limited. Try again in 30 seconds."))
      .mockResolvedValueOnce(true);
    const onClose = vi.fn();
    render(<ShareDialog subject={{ type: "dub", dub }} buddies={buddies} onClose={onClose}
      onSendMessage={sendMessage} onPlay={vi.fn()} />);
    fireEvent.click(screen.getByRole("checkbox", { name: /Meladee/ }));
    fireEvent.click(screen.getByRole("button", { name: "Send dub" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Rate limited. Try again in 30 seconds.");
    expect(screen.getByRole("dialog")).toBeVisible();
    expect(screen.getByRole("button", { name: "Retry selected" })).toBeDisabled();
    expect(screen.getByText(/Rate limited\. Wait 30 seconds/)).toBeVisible();
    expect(onClose).not.toHaveBeenCalled();
  } finally {
    warning.mockRestore();
  }
});

it("uses the same failure and retry pattern for dub and pack payloads", async () => {
  const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  try {
    const sendPack = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const onClose = vi.fn();
    render(<ShareDialog subject={{ type: "pack", pack }} buddies={buddies} onClose={onClose} onSendPack={sendPack} />);
    fireEvent.click(screen.getByRole("checkbox", { name: /Meladee/ }));
    fireEvent.click(screen.getByRole("button", { name: "Send pack" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not send to Meladee");
    expect(screen.getByRole("dialog")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Retry selected" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(sendPack).toHaveBeenCalledTimes(2);
  } finally {
    warning.mockRestore();
  }
});
