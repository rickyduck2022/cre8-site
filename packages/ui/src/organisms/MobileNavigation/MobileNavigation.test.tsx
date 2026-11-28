import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { MobileNavigation } from "./MobileNavigation";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});
afterEach(cleanup);

describe("MobileNavigation", () => {
  it("keeps personal vaults under media and All Uploads separate, closing More after selection", () => {
    const select = vi.fn((event) => event.preventDefault());
    render(<MobileNavigation primaryHrefs={[]} activeItem="My Stems/Presets Vault" sections={[{
      label: "Stems/Presets", mediaKind: "stems-presets", items: [
        { label: "My Stems/Presets Vault", href: "#my-stems-presets-vault", variant: "vaults", icon: <span /> },
      ],
    }, {
      label: "Your space", items: [{ label: "All Uploads", href: "#all-uploads", icon: <span />, onClick: select }],
    }]} />);
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    expect(screen.getByRole("button", { name: "Samples menu" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "My Stems/Presets Vault", current: "page" })).toBeVisible();
    fireEvent.click(screen.getByRole("link", { name: "All Uploads" }));
    expect(select).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog", { name: "Navigation" })).not.toBeInTheDocument();
  });
  it("closes the previous submenu when another is opened in More", () => {
    const sections = (["dub", "stems-presets", "vocal"] as const).map((mediaKind) => ({
      label: `${mediaKind}s`, mediaKind, items: [{ label: `${mediaKind} vault`, href: `#${mediaKind}`, icon: <span /> }],
    }));
    render(<MobileNavigation sections={sections} activeItem="dub vault" primaryHrefs={["#dub"]} />);
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    const menu = within(screen.getByRole("dialog", { name: "Navigation" }));
    fireEvent.click(menu.getByRole("button", { name: "samples menu" }));
    expect(menu.getByRole("link", { name: "sample vault" })).toBeVisible();
    expect(menu.queryByRole("link", { name: "dub vault" })).not.toBeInTheDocument();
    fireEvent.click(menu.getByRole("button", { name: "vocals menu" }));
    expect(menu.getByRole("link", { name: "vocal vault" })).toBeVisible();
    expect(menu.queryByRole("link", { name: "sample vault" })).not.toBeInTheDocument();
  });
  it("opens A List below Vocals in More and dismisses More after selection", () => {
    const select = vi.fn((event) => event.preventDefault());
    render(<MobileNavigation primaryHrefs={[]} activeItem="Vocal Vault" sections={[{
      label: "Vocals", mediaKind: "vocal", items: [{ label: "Vocal Vault", href: "#vocals", icon: <span /> }],
    }, {
      label: "A List", variant: "alist", items: [
        { label: "All A List Releases", href: "#alist", icon: <span />, variant: "alist", onClick: select },
      ],
    }]} />);
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    const dialog = within(screen.getByRole("dialog", { name: "Navigation" }));
    const vocals = dialog.getByRole("button", { name: "Vocals menu" });
    const aList = dialog.getByRole("button", { name: "A List menu" });
    expect(vocals.parentElement?.nextElementSibling).toContainElement(aList);
    expect(dialog.queryByRole("link", { name: "All A List Releases" })).not.toBeInTheDocument();
    fireEvent.click(aList);
    expect(vocals).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(dialog.getByRole("link", { name: "All A List Releases" }));
    expect(select).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog", { name: "Navigation" })).not.toBeInTheDocument();
  });
  it("shows primary links and opens the complete menu with badges and active state", () => {
    const openProfile = vi.fn();
    render(<MobileNavigation activeItem="A-List" primaryHrefs={["#dubs", "#library", "#profile", "#messenger"]} sections={[{ items: [
      { label: "Dub Vault", href: "#dubs", icon: <span />, badge: "12" },
      { label: "A-List", href: "#alist", icon: <span />, badge: "2", variant: "alist" },
      { label: "Shared With Me", href: "#shared", icon: <span />, badge: "3", variant: "private" },
      { label: "Messenger", href: "#messenger", icon: <span /> },
      { label: "My Library", href: "#library", icon: <span /> },
      { label: "My Profile", href: "#profile", icon: <span />, onClick: openProfile },
    ] }]} />);
    expect(screen.getByRole("link", { name: /Dub Vault/ })).toHaveTextContent("12");
    expect(screen.getByRole("link", { name: "My Library" })).toBeVisible();
    expect(screen.getByRole("link", { name: "My Profile" })).toBeVisible();
    expect(screen.queryByRole("link", { name: /A-List/ })).not.toBeInTheDocument();
    const more = screen.getByRole("button", { name: "More" });
    expect(more).toHaveAttribute("aria-current", "page");
    fireEvent.click(more);
    expect(screen.getByRole("dialog", { name: "Navigation" })).toBeVisible();
    expect(screen.getByRole("link", { name: /A-List/, current: "page" })).toBeVisible();
    expect(screen.getByRole("link", { name: /Shared With Me/ })).toBeVisible();
    fireEvent.click(screen.getAllByRole("link", { name: "My Profile" })[1]);
    expect(openProfile).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog", { name: "Navigation" })).not.toBeInTheDocument();
  });
});
