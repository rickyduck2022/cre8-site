import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { CreateGroupDialog, GroupDetailsDialog } from "./GroupConversationDialogs";
import type { Buddy, GroupConversation } from "../../types/domain";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(cleanup);
const buddies: Buddy[] = ["Amber", "Ben"].map((displayName) => ({ id: displayName, userId: `user-${displayName}`, displayName,
  username: displayName.toLowerCase(), presence: "online", genre: "", role: "", bio: "", groups: [] }));
const group: GroupConversation = { id: "studio", name: "Studio", creatorId: "owner", archived: false, unread: 0,
  members: [{ userId: "owner", displayName: "Owner", username: "owner" }, { userId: "user-Amber", displayName: "Amber", username: "amber" }],
  invitations: [], messages: [], hasMoreMessages: false };

it("preselects the direct-chat friend, validates selection and preserves failed creation input", async () => {
  const create = vi.fn(async () => false);
  render(<CreateGroupDialog buddies={buddies} initialBuddyIds={["Amber"]} onCreate={create} onClose={vi.fn()} />);
  fireEvent.change(screen.getByRole("textbox", { name: "Group name" }), { target: { value: "Studio" } });
  const submit = screen.getByRole("button", { name: "Create group & invite" });
  expect(screen.getByRole("checkbox", { name: /Amber/ })).toBeDisabled();
  expect(submit).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox", { name: /Ben/ }));
  fireEvent.click(submit);
  await waitFor(() => expect(create).toHaveBeenCalledWith("Studio", ["user-Amber", "user-Ben"], expect.any(String)));
  expect(await screen.findByRole("alert")).toHaveTextContent("could not be created");
  expect(screen.getByRole("textbox", { name: "Group name" })).toHaveValue("Studio");
  expect(screen.getByRole("checkbox", { name: /Amber/ })).toBeChecked();
});

it("gates creator controls and confirms archive-for-everyone before closing", async () => {
  const action = vi.fn(async () => true), close = vi.fn();
  const view = render(<GroupDetailsDialog group={group} currentUserId="owner" buddies={buddies}
    onAction={action} onClose={close} onOpenProfile={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Close group", exact: true }));
  expect(action).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Confirm close group" }));
  await waitFor(() => expect(action).toHaveBeenCalledWith("leave", { confirm: true }));
  view.unmount();
  render(<GroupDetailsDialog group={group} currentUserId="user-Amber" buddies={buddies}
    onAction={action} onClose={close} onOpenProfile={vi.fn()} />);
  expect(screen.queryByRole("button", { name: "Rename group" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Remove / })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Leave group" })).toBeVisible();
});

it("invites eligible friends from the thread without exposing unrelated group controls", async () => {
  const action = vi.fn(async () => true), close = vi.fn();
  render(<GroupDetailsDialog inviteOnly group={group} currentUserId="owner" buddies={buddies}
    onAction={action} onClose={close} onOpenProfile={vi.fn()} />);
  expect(screen.queryByRole("button", { name: "Rename group" })).toBeNull();
  expect(screen.queryByRole("checkbox", { name: /Amber/ })).toBeNull();
  fireEvent.click(screen.getByRole("checkbox", { name: /Ben/ }));
  fireEvent.click(screen.getByRole("button", { name: "Invite selected friends" }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(action).toHaveBeenCalledWith("invite", { userId: "user-Ben" });
});
