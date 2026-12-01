import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { RadioCard } from "./RadioCard";

afterEach(cleanup);

it("owns domain metadata on the card while keeping native input props and descriptions", () => {
  const change = vi.fn();
  render(<RadioCard label="Vocalist" description="Share your vocals" actionDomain="vocal"
    name="artist-type" value="vocalist" onChange={change} />);
  const radio = screen.getByRole("radio", { name: "Vocalist" });
  expect(radio.closest("label")).toHaveAttribute("data-action-domain", "vocal");
  expect(radio).not.toHaveAttribute("actionDomain");
  expect(radio).toHaveAttribute("name", "artist-type");
  expect(radio).toHaveAccessibleDescription("Share your vocals");
  fireEvent.click(screen.getByText("Vocalist"));
  expect(change).toHaveBeenCalledOnce();
});

it("preserves the unowned audience control contract", () => {
  render(<RadioCard label="Keep private" description="No messages" disabled defaultChecked />);
  const radio = screen.getByRole("radio", { name: "Keep private" });
  expect(radio.closest("label")).not.toHaveAttribute("data-action-domain");
  expect(radio).toBeChecked();
  expect(radio).toBeDisabled();
});
