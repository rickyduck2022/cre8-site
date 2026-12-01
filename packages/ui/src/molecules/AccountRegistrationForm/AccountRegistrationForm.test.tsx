import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountRegistrationForm } from "./AccountRegistrationForm";

afterEach(cleanup);

describe("AccountRegistrationForm", () => {
  it("puts the reusable artist checkbox first and associates its changing access description", () => {
    const { container } = render(<AccountRegistrationForm onSubmit={vi.fn()} onSwitchToSignIn={vi.fn()} />);
    const hero = screen.getByRole("region", { name: "Artist access" });
    const checkbox = screen.getByRole("checkbox", { name: "I'm an artist" });
    expect(container.querySelector("form")?.firstElementChild).toBe(hero);
    expect(checkbox).toHaveClass("checkbox");
    expect(checkbox).toHaveAccessibleDescription("Listen, discover and message. You can become an artist later in Account settings.");
    fireEvent.click(screen.getByText("I'm an artist"));
    expect(checkbox).toBeChecked();
    expect(checkbox).toHaveAccessibleDescription("Upload music, listen and message immediately. Email verification is only needed for password recovery.");
  });

  it("registers an ordinary member by default, with private email", () => {
    const onSubmit = vi.fn();
    const { container } = render(<AccountRegistrationForm onSubmit={onSubmit} onSwitchToSignIn={vi.fn()} />);
    expect(screen.getByRole("checkbox", { name: "I'm an artist" })).not.toBeChecked();
    expect(screen.queryByRole("textbox", { name: "Username" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Display name"), { target: { value: "Amber" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "amber@example.test" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "long-enough-password" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "long-enough-password" } });
    fireEvent.submit(container.querySelector("form")!);
    expect(onSubmit).toHaveBeenCalledWith({ displayName: "Amber", email: "amber@example.test", isArtist: false, artistType: null, password: "long-enough-password" });
  });

  it("registers without email while retaining validation of a supplied address", () => {
    const onSubmit = vi.fn();
    const { container } = render(<AccountRegistrationForm onSubmit={onSubmit} onSwitchToSignIn={vi.fn()} />);
    const email = screen.getByLabelText("Email");
    expect(email).not.toBeRequired();
    fireEvent.change(screen.getByLabelText("Display name"), { target: { value: "Amber" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "long-enough-password" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "long-enough-password" } });
    expect(container.querySelector("form")!.checkValidity()).toBe(true);
    fireEvent.submit(container.querySelector("form")!);
    expect(onSubmit).toHaveBeenCalledWith({ displayName: "Amber", email: "", isArtist: false, artistType: null, password: "long-enough-password" });
    fireEvent.change(email, { target: { value: "not-an-email" } });
    expect(container.querySelector("form")!.checkValidity()).toBe(false);
  });

  it("requires matching passwords and allows artist access without email verification", () => {
    const onSubmit = vi.fn();
    const { container } = render(<AccountRegistrationForm onSubmit={onSubmit} onSwitchToSignIn={vi.fn()} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "I'm an artist" }));
    expect(screen.getByText(/Upload music, listen and message immediately/)).toBeVisible();
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "long-enough-password" } });
    fireEvent.submit(container.querySelector("form")!);
    expect(screen.getByRole("alert")).toHaveTextContent("Passwords do not match");
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "long-enough-password" } });
    fireEvent.submit(container.querySelector("form")!);
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ isArtist: true, artistType: "producer", email: "" }));
  });

  it("offers artist-only colour-owned types and submits the chosen journey without changing listener access", () => {
    const onSubmit = vi.fn();
    const { container } = render(<AccountRegistrationForm onSubmit={onSubmit} onSwitchToSignIn={vi.fn()} />);
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "I'm an artist" }));
    const producer = screen.getByRole("radio", { name: "Producer" });
    const vocalist = screen.getByRole("radio", { name: "Vocalist" });
    expect(producer).toBeChecked();
    expect(producer.closest("label")).toHaveAttribute("data-action-domain", "dub");
    expect(vocalist.closest("label")).toHaveAttribute("data-action-domain", "vocal");
    fireEvent.click(vocalist);
    fireEvent.submit(container.querySelector("form")!);
    expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ artistType: "vocalist", isArtist: true }));
    fireEvent.click(screen.getByRole("checkbox", { name: "I'm an artist" }));
    fireEvent.submit(container.querySelector("form")!);
    expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ artistType: null, isArtist: false }));
  });

  it("disables editing and navigation while submitting and shows server errors", () => {
    render(<AccountRegistrationForm error="Email unavailable" isSubmitting onSubmit={vi.fn()} onSwitchToSignIn={vi.fn()} />);
    expect(screen.getByLabelText("Email")).toBeDisabled();
    expect(screen.getByRole("checkbox")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Back to sign in" })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("Email unavailable");
  });
});
