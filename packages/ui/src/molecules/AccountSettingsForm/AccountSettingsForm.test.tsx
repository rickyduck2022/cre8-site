import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AccountSettingsForm } from "./AccountSettingsForm";
import type { AccountDetails } from "../../types/domain";

afterEach(cleanup);
const account: AccountDetails = { email: "old@example.test", pendingEmail: null, emailVerified: true, isArtist: false, artistType: null, canUpload: false, canOptOut: true };

it("keeps a verified recovery address while password-confirming a private email change", async () => {
  const update = vi.fn(async () => undefined);
  const { rerender } = render(<AccountSettingsForm account={account} onUpdate={update} onResend={vi.fn()} />);
  fireEvent.change(screen.getByLabelText("New email"), { target: { value: "new@example.test" } });
  fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "current-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Save email" }));
  await waitFor(() => expect(update).toHaveBeenCalledWith({ email: "new@example.test", password: "current-password" }));
  await screen.findByText(/Email change requested/);
  expect(screen.getByLabelText("Current password")).toHaveValue("");
  rerender(<AccountSettingsForm account={{ ...account, pendingEmail: "new@example.test" }} onUpdate={update} onResend={vi.fn()} />);
  expect(screen.getByText("old@example.test · Verified")).toBeVisible();
  expect(screen.getByText(/Awaiting verification: new@example.test/)).toBeVisible();
});

it("resends to the owner's current or pending email without submitting an email override", async () => {
  const resend = vi.fn(async () => undefined);
  render(<AccountSettingsForm account={{ ...account, emailVerified: false, isArtist: true, canUpload: true }} onUpdate={vi.fn()} onResend={resend} />);
  expect(screen.getByText("You can upload music.")).toBeVisible();
  expect(screen.getByText(/Without a verified email, you cannot recover/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Resend verification email" }));
  await waitFor(() => expect(resend).toHaveBeenCalledWith());
  expect(await screen.findByRole("status")).toHaveTextContent("If eligible");
});

it("opts into artist access separately from role copy and preserves a rejected preference", async () => {
  const update = vi.fn().mockRejectedValueOnce(new Error("Cannot change artist access")).mockResolvedValueOnce(undefined);
  render(<AccountSettingsForm account={{ ...account, email: null, emailVerified: false }} onUpdate={update} onResend={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "I'm an artist" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Cannot change artist access");
  expect(screen.getByRole("button", { name: "I'm an artist" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "I'm an artist" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Artist access enabled.");
  expect(update).toHaveBeenLastCalledWith({ isArtist: true, artistType: "producer" });
});

it("blocks opting out while owning tracks or packs, including drafts", () => {
  render(<AccountSettingsForm account={{ ...account, isArtist: true, canUpload: true, canOptOut: false }} onUpdate={vi.fn()} onResend={vi.fn()} />);
  expect(screen.getByRole("button", { name: "Stop being an artist" })).toBeDisabled();
  expect(screen.getByText(/including drafts/)).toBeVisible();
  expect(screen.getByText("You can upload music.")).toBeVisible();
});

it("keeps artist status visible if the server rejects an outdated opt-out", async () => {
  const update = vi.fn(async () => { throw new Error("You still own tracks or packs."); });
  render(<AccountSettingsForm account={{ ...account, isArtist: true, canUpload: true }} onUpdate={update} onResend={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Stop being an artist" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("You still own tracks or packs.");
  expect(update).toHaveBeenCalledWith({ isArtist: false });
  expect(screen.getByRole("button", { name: "Stop being an artist" })).toBeVisible();
});

it("serializes account actions and disables editing while a request is pending", async () => {
  let resolve!: () => void;
  const update = vi.fn(() => new Promise<void>((done) => { resolve = done; }));
  const busy = vi.fn();
  render(<AccountSettingsForm account={account} onUpdate={update} onResend={vi.fn()} onBusyChange={busy} />);
  fireEvent.click(screen.getByRole("button", { name: "I'm an artist" }));
  expect(screen.getByLabelText("New email")).toBeDisabled();
  expect(busy).toHaveBeenLastCalledWith(true);
  fireEvent.click(screen.getByRole("button", { name: "I'm an artist" }));
  expect(update).toHaveBeenCalledTimes(1);
  resolve();
  await waitFor(() => expect(busy).toHaveBeenLastCalledWith(false));
});

it("saves a selected type explicitly, retains a failed choice and leaves onboarding restart to the caller", async () => {
  const update = vi.fn().mockRejectedValueOnce(new Error("Type could not be saved")).mockResolvedValueOnce(undefined);
  render(<AccountSettingsForm account={{ ...account, isArtist: true, artistType: "producer", canUpload: true }} onUpdate={update} onResend={vi.fn()} />);
  expect(screen.getByRole("radio", { name: "Producer" })).toBeChecked();
  fireEvent.click(screen.getByRole("radio", { name: "Vocalist" }));
  fireEvent.click(screen.getByRole("button", { name: "Save artist type" }));
  expect(screen.getByRole("radio", { name: "Vocalist" })).toBeDisabled();
  expect(await screen.findByRole("alert")).toHaveTextContent("Type could not be saved");
  expect(screen.getByRole("radio", { name: "Vocalist" })).toBeChecked();
  fireEvent.click(screen.getByRole("button", { name: "Save artist type" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Your public role is now Vocalist");
  expect(update).toHaveBeenLastCalledWith({ artistType: "vocalist" });
});
