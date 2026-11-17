import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AccountRecoveryForm } from "./AccountRecoveryForm";

afterEach(cleanup);

it("validates reset confirmation before sending a new password", async () => {
  const submit = vi.fn(async () => undefined);
  render(<AccountRecoveryForm mode="reset-password" hasToken onSubmit={submit} onBack={vi.fn()} />);
  fireEvent.change(screen.getByLabelText("New password"), { target: { value: "new-password" } });
  fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "different-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Reset password", exact: true }));
  expect(screen.getByRole("alert")).toHaveTextContent("Passwords do not match");
  expect(submit).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "new-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Reset password", exact: true }));
  expect(await screen.findByRole("status")).toHaveTextContent("Sign in with your new password");
  expect(submit).toHaveBeenCalledWith({ password: "new-password" });
  expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
});

it("never submits missing tokens and provides unusable-link guidance", () => {
  const submit = vi.fn();
  render(<AccountRecoveryForm mode="verify-email" onSubmit={submit} onBack={vi.fn()} />);
  expect(screen.getByRole("alert")).toHaveTextContent("Request a new email");
  expect(screen.queryByRole("button", { name: "Verify email" })).not.toBeInTheDocument();
  expect(submit).not.toHaveBeenCalled();
});

it("shows expired-link errors and supports requesting a replacement", async () => {
  const request = vi.fn();
  render(<AccountRecoveryForm mode="verify-email" hasToken onSubmit={vi.fn(async () => { throw new Error("Link expired"); })} onBack={vi.fn()} onRequestNew={request} />);
  fireEvent.click(screen.getByRole("button", { name: "Verify email", exact: true }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Link expired");
  fireEvent.click(screen.getByRole("button", { name: "Request a new verification email" }));
  expect(request).toHaveBeenCalledOnce();
});

it("disables duplicate submissions and navigation, then permits retry after a service error", async () => {
  let reject!: (reason: Error) => void;
  const submit = vi.fn(() => new Promise<void>((_done, fail) => { reject = fail; }));
  render(<AccountRecoveryForm mode="forgot-password" onSubmit={submit} onBack={vi.fn()} />);
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "member@example.test" } });
  fireEvent.click(screen.getByRole("button", { name: "Send email" }));
  expect(screen.getByLabelText("Email")).toBeDisabled();
  expect(screen.getByRole("button", { name: "Back to sign in" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Send email" }));
  expect(submit).toHaveBeenCalledOnce();
  reject(new Error("Email service unavailable"));
  expect(await screen.findByRole("alert")).toHaveTextContent("Email service unavailable");
  await waitFor(() => expect(screen.getByRole("button", { name: "Send email" })).toBeEnabled());
});
