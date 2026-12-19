import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { SharePackDialog, canSharePack } from "./SharePackDialog";
import type { DubPack, Buddy } from "../../types/domain";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(cleanup);
const pack: DubPack = { id: "pack", title: "Toolkit", description: "", kind: "stems-presets", status: "published",
  distribution: "private", aListPublic: false, licence: "Original works", ownerUsername: "you", ownerDisplayName: "You",
  items: [], totalBytes: 0, createdAt: "2026-11-10", updatedAt: "2026-11-10" };
const buddies: Buddy[] = ["Amber", "Ben"].map((displayName) => ({ id: displayName.toLowerCase(), username: displayName.toLowerCase(),
  displayName, presence: "online", genre: "Jungle", role: "DJ", bio: "", groups: [] }));

it.each(["dub", "stems-presets", "vocal"] as const)("requires private %s pack access confirmation and prevents duplicate sends", async (kind) => {
  let finish!: (value: boolean) => void;
  const onSend = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
  const onClose = vi.fn();
  render(<SharePackDialog pack={{ ...pack, kind }} buddies={buddies} onClose={onClose} onSend={onSend} initialBuddyIds={["amber"]} />);
  const send = screen.getByRole("button", { name: kind === "stems-presets" ? "Send bundle" : "Send pack" });
  expect(send).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox", { name: /Grant selected friends access/ }));
  fireEvent.click(send); fireEvent.click(send);
  expect(onSend).toHaveBeenCalledOnce();
  expect(onSend).toHaveBeenCalledWith("amber", expect.objectContaining({ kind }), true);
  finish(true);
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  expect(screen.queryByText(/Sent to Amber/)).not.toBeInTheDocument();
});

it("retries only failed recipients and gates private forwarding", async () => {
  const onSend = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false).mockResolvedValue(true);
  render(<SharePackDialog pack={{ ...pack, distribution: "worldwide" }} buddies={buddies} onClose={vi.fn()} onSend={onSend}
    initialBuddyIds={["amber", "ben"]} />);
  fireEvent.click(screen.getByRole("button", { name: "Send bundle" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not send to Ben");
  fireEvent.click(screen.getByRole("button", { name: "Retry selected" }));
  await waitFor(() => expect(onSend).toHaveBeenCalledTimes(3));
  expect(onSend.mock.calls.map(([id]) => id)).toEqual(["amber", "ben", "ben"]);
  expect(canSharePack(pack, "other")).toBe(false);
  expect(canSharePack({ ...pack, distribution: "worldwide" }, "other")).toBe(false);
  expect(canSharePack({ ...pack, distribution: "worldwide", items: [{ dub: { id: "one" } }] as DubPack["items"] }, "other")).toBe(true);
  expect(canSharePack({ ...pack, status: "draft" }, "you")).toBe(false);
});

it("reports a successful pack share through onShared and closes for the caller's notification", async () => {
  const onSend = vi.fn().mockResolvedValue(true);
  const onShared = vi.fn();
  const onClose = vi.fn();
  render(<SharePackDialog pack={{ ...pack, distribution: "worldwide" }} buddies={buddies} onClose={onClose} onSend={onSend}
    onShared={onShared} initialBuddyIds={["amber"]} />);
  fireEvent.click(screen.getByRole("button", { name: "Send bundle" }));
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  expect(onShared).toHaveBeenCalledWith(["amber"]);
  expect(onSend).toHaveBeenCalledOnce();
});

it("keeps the pack share flow open and retryable when sending throws a network error", async () => {
  const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  try {
    const onSend = vi.fn().mockRejectedValueOnce(new Error("Network down")).mockResolvedValueOnce(true);
    const onShared = vi.fn();
    const onClose = vi.fn();
    render(<SharePackDialog pack={{ ...pack, distribution: "worldwide" }} buddies={buddies} onClose={onClose} onSend={onSend}
      onShared={onShared} initialBuddyIds={["amber"]} />);
    fireEvent.click(screen.getByRole("button", { name: "Send bundle" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not send to Amber");
    expect(screen.getByRole("alert")).toHaveTextContent("Network down");
    expect(screen.getByRole("dialog")).toBeVisible();
    expect(screen.getByRole("checkbox", { name: /Amber/ })).toBeChecked();
    expect(onShared).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Retry selected" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(onSend).toHaveBeenCalledTimes(2);
    expect(onShared).toHaveBeenCalledWith(["amber"]);
  } finally {
    warning.mockRestore();
  }
});

it("offers only approved friends for restricted A-List packs", () => {
  render(<SharePackDialog pack={{ ...pack, distribution: "alist" }}
    buddies={buddies.map((buddy) => ({ ...buddy, aListApproved: buddy.id === "amber" }))}
    onClose={vi.fn()} onSend={vi.fn()} />);
  expect(screen.getByRole("checkbox", { name: /Amber.*@amber/ })).toBeVisible();
  expect(screen.queryByRole("checkbox", { name: "Ben @ben" })).not.toBeInTheDocument();
});
