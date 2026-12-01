import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./Button";
import { Action } from "../Action/Action";

describe("Button", () => {
  it("keeps media and messaging action ownership independent, including native form props", () => {
    const onClick = vi.fn();
    const view = render(<div className="media-kind--vocal dub-card--alist">
      <Button actionDomain="vocal" form="upload" type="submit" onClick={onClick}>Publish and send</Button>
      <Action actionDomain="general" variant="primary">Send message</Action>
    </div>);
    const publish = screen.getByRole("button", { name: "Publish and send" });
    expect(publish).toHaveAttribute("data-action-domain", "vocal");
    expect(publish).toHaveAttribute("form", "upload");
    expect(publish).toHaveAttribute("type", "submit");
    expect(publish).not.toHaveAttribute("actionDomain");
    expect(screen.getByRole("button", { name: "Send message" })).toHaveAttribute("data-action-domain", "general");
    fireEvent.click(publish);
    expect(onClick).toHaveBeenCalledOnce();
    view.rerender(<Button variant="audio">Legacy transport</Button>);
    expect(screen.getByRole("button", { name: "Legacy transport" })).not.toHaveAttribute("data-action-domain");
  });
  it("renders its content and defaults to a primary button", () => {
    render(<Button>Share a dub</Button>);

    const button = screen.getByRole("button", { name: "Share a dub" });
    expect(button).toHaveClass("button--primary", "button--medium");
    expect(button).toHaveAttribute("type", "button");
  });

  it("supports variants, native props, and click handlers", () => {
    const onClick = vi.fn();
    render(
      <Button
        aria-label="Add friend"
        className="custom-button"
        onClick={onClick}
        size="large"
        variant="secondary"
      >
        Add
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Add friend" });
    expect(button).toHaveClass(
      "button--secondary",
      "button--large",
      "custom-button",
    );
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("supports the disabled state", () => {
    render(<Button disabled>Unavailable</Button>);

    expect(screen.getByRole("button", { name: "Unavailable" })).toBeDisabled();
  });
});
