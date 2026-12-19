import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PackEditorActions } from "./PackEditorActions";

afterEach(cleanup);

function openMenu(title = "Night Sessions") {
  const trigger = screen.getByRole("button", { name: `More actions for ${title}` });
  fireEvent.click(trigger);
  return trigger;
}

it("keeps Edit pack and Delete pack inside a popout menu instead of on the card surface", () => {
  render(<PackEditorActions title="Night Sessions" onEdit={vi.fn()} onDelete={vi.fn()} />);
  expect(screen.queryByRole("button", { name: "Edit pack" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Delete pack", exact: true })).not.toBeInTheDocument();
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  const trigger = openMenu();
  expect(trigger).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByRole("menu", { name: "More actions for Night Sessions options" })).toBeVisible();
  expect(screen.getByRole("menuitem", { name: "Edit pack" })).toBeVisible();
  expect(screen.getByRole("menuitem", { name: "Delete pack" })).toBeVisible();
});

it("runs Edit pack from the menu, closes the menu, and does not delete", () => {
  const edit = vi.fn();
  const remove = vi.fn();
  render(<PackEditorActions title="Night Sessions" onEdit={edit} onDelete={remove} />);
  openMenu();
  fireEvent.click(screen.getByRole("menuitem", { name: "Edit pack" }));
  expect(edit).toHaveBeenCalledOnce();
  expect(remove).not.toHaveBeenCalled();
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
});

it("dismisses the menu on outside click and on Escape without running actions", () => {
  const edit = vi.fn();
  render(<PackEditorActions title="Night Sessions" onEdit={edit} onDelete={vi.fn()} />);
  const trigger = openMenu();
  fireEvent.pointerDown(document.body);
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  fireEvent.click(trigger);
  expect(screen.getByRole("menu")).toBeVisible();
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
  expect(edit).not.toHaveBeenCalled();
});

it("requires confirmation from the menu and supports cancelling without deleting", async () => {
  const remove = vi.fn().mockResolvedValue(undefined);
  render(<PackEditorActions title="Night Sessions" onEdit={vi.fn()} onDelete={remove} />);
  openMenu();
  fireEvent.click(screen.getByRole("menuitem", { name: "Delete pack" }));
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  expect(remove).not.toHaveBeenCalled();
  expect(screen.getByText(/Its files remain/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("group", { name: "Confirm pack deletion" })).not.toBeInTheDocument();
  openMenu();
  fireEvent.click(screen.getByRole("menuitem", { name: "Delete pack" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm delete pack" }));
  await waitFor(() => expect(remove).toHaveBeenCalledOnce());
  await waitFor(() => expect(screen.queryByRole("group", { name: "Confirm pack deletion" })).not.toBeInTheDocument());
});

it("shows deletion failures and permits a retry", async () => {
  const remove = vi.fn().mockRejectedValueOnce(new Error("Pack could not be deleted.")).mockResolvedValueOnce(undefined);
  render(<PackEditorActions title="Night Sessions" onDelete={remove} />);
  openMenu();
  fireEvent.click(screen.getByRole("menuitem", { name: "Delete pack" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm delete pack" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Pack could not be deleted.");
  fireEvent.click(screen.getByRole("button", { name: "Confirm delete pack" }));
  await waitFor(() => expect(remove).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
});

it("blocks duplicate submissions and menu actions until deletion completes", async () => {
  let resolve!: () => void;
  const remove = vi.fn(() => new Promise<void>((done) => { resolve = done; }));
  render(<PackEditorActions title="Night Sessions" onEdit={vi.fn()} onDelete={remove} />);
  openMenu();
  fireEvent.click(screen.getByRole("menuitem", { name: "Delete pack" }));
  const confirm = screen.getByRole("button", { name: "Confirm delete pack" });
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  expect(remove).toHaveBeenCalledOnce();
  expect(confirm).toBeDisabled();
  expect(screen.getByRole("button", { name: "More actions for Night Sessions" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  await act(async () => resolve());
});
