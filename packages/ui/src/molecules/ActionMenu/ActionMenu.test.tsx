import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ActionMenu } from "./ActionMenu";

afterEach(cleanup);

const items = [
  { id: "dubs", label: "Dubs", icon: <span />, mediaKind: "dub" as const },
  { id: "vocals", label: "Vocals", icon: <span />, mediaKind: "vocal" as const },
  { id: "stems", label: "Stems/Presets", icon: <span />, mediaKind: "stems-presets" as const },
];

it("supports keyboard navigation and Escape focus restoration", () => {
  render(<ActionMenu label="Share" icon={<span />} items={items} onSelect={vi.fn()} />);
  const trigger = screen.getByRole("button", { name: "Share" });
  expect(trigger).not.toHaveClass("action-menu__active-media");
  fireEvent.keyDown(trigger, { key: "ArrowUp" });
  expect(trigger).not.toHaveClass("action-menu__active-media");
  expect(screen.getByRole("menuitem", { name: "Stems/Presets" })).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
  expect(screen.getByRole("menuitem", { name: "Dubs" })).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
});

it("selects a media action with the original trigger and dismisses on outside touch", () => {
  const select = vi.fn();
  render(<ActionMenu label="Share" icon={<span />} items={items} onSelect={select} />);
  const trigger = screen.getByRole("button", { name: "Share" });
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole("menuitem", { name: "Vocals" }));
  expect(select).toHaveBeenCalledWith("vocals", trigger);
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  fireEvent.click(trigger);
  fireEvent.pointerDown(document.body, { pointerType: "touch" });
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
});

it("closes an open menu when sharing becomes disabled", () => {
  const props = { label: "Share", icon: <span />, items, onSelect: vi.fn() };
  const { rerender } = render(<ActionMenu {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "Share" }));
  rerender(<ActionMenu {...props} disabled />);
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Share" })).toBeDisabled();
});
