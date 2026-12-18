import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { MobileNavigation } from "./MobileNavigation";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});
afterEach(cleanup);

describe("MobileNavigation", () => {
  it.each(["Dubs", "Vocals"])("opens the relevant %s submenu without following its primary href", (label) => {
    const select = vi.fn((event) => event.preventDefault());
    const sections = ([
      ["Dubs", "dub", "#dubs", "Dub Vault"], ["Vocals", "vocal", "#vocals", "Vocal Vault"],
    ] as const).map(([label, mediaKind, href, destination]) => ({
      label, mediaKind, icon: <span />, items: [
        { label: destination, displayLabel: "Explore vault", href, icon: <span />, badge: "12", onClick: select },
        { label: `${label} shared with you`, href: `#shared-${mediaKind}`, icon: <span />, onClick: select },
      ],
    }));
    render(<MobileNavigation activeItem="My Profile" primaryHrefs={["#dubs", "#vocals", "#stems-presets", "#messenger"]} sections={[
      ...sections, { items: [], directLink: { label: "Stems/Presets", href: "#stems-presets", icon: <span />, mediaKind: "stems-presets", onClick: select } },
      { label: "Your space", items: [
        { label: "My Profile", href: "#profile", icon: <span />, onClick: select },
        { label: "Messenger", href: "#messenger", icon: <span /> },
      ] },
    ]} />);
    const primary = within(screen.getByRole("navigation", { name: "Main sections" }));
    expect(primary.queryByRole("link", { name: "My Profile" })).not.toBeInTheDocument();
    expect(primary.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["#stems-presets", "#messenger"]);
    expect(primary.getByRole("button", { name: "More" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(primary.getByRole("button", { name: `${label} menu` }));
    expect(select).not.toHaveBeenCalled();
    const menu = within(screen.getByRole("dialog", { name: label }));
    expect(menu.queryByRole("button", { name: `${label} menu` })).not.toBeInTheDocument();
    expect(menu.getAllByRole("heading", { name: label })).toHaveLength(1);
    expect(menu.getAllByRole("link").filter((link) => link.closest(".navigation__items"))).toHaveLength(2);
    expect(menu.queryByRole("link", { name: "My Profile" })).not.toBeInTheDocument();
    fireEvent.click(menu.getByRole("link", { name: label === "Dubs" ? "Dub Vault" : "Vocal Vault" }));
    expect(select).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows the current destination without an accordion and closes before invoking Upload", () => {
    const upload = vi.fn();
    render(<MobileNavigation activeItem="My Dub Vault" primaryHrefs={["#dubs"]} sections={[
      { label: "Dubs", mediaKind: "dub", items: [
        { label: "Dub Vault", href: "#dubs", icon: <span /> },
        { label: "My Dub Vault", href: "#my-dub-vault", icon: <span />, badge: "4" },
      ], action: { label: "Upload dub", displayLabel: "Upload", actionDomain: "general", icon: <span />, onClick: upload } },
    ]} />);
    fireEvent.click(screen.getByRole("button", { name: "Dubs menu" }));
    const dialog = within(screen.getByRole("dialog", { name: "Dubs" }));
    expect(dialog.getByRole("link", { name: "My Dub Vault", current: "page" })).toHaveTextContent("4");
    const uploadButton = dialog.getByRole("button", { name: "Upload dub" });
    expect(uploadButton).toHaveAttribute("data-action-domain", "general");
    expect(uploadButton).toHaveClass("button--primary");
    fireEvent.click(uploadButton);
    expect(upload).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Dubs menu" }));
    fireEvent(screen.getByRole("dialog", { name: "Dubs" }), new Event("cancel", { cancelable: true }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("marks a nested media destination in its primary menu and keeps Profile available in More", () => {
    const profile = vi.fn((event) => event.preventDefault());
    render(<MobileNavigation activeItem="My Vocal Vault" primaryHrefs={["#vocals", "#stems-presets"]} sections={[
      { label: "Vocals", mediaKind: "vocal", items: [
        { label: "Vocal Vault", href: "#vocals", icon: <span /> },
        { label: "My Vocal Vault", href: "#my-vocal-vault", icon: <span /> },
      ] },
      { items: [], directLink: { label: "Stems/Presets", href: "#stems-presets", icon: <span /> } },
      { items: [{ label: "My Profile", href: "#profile", icon: <span />, onClick: profile }] },
    ]} />);
    const primary = within(screen.getByRole("navigation", { name: "Main sections" }));
    expect(primary.getByRole("button", { name: "Vocals menu" })).toHaveAttribute("aria-current", "page");
    expect(primary.getByRole("button", { name: "More" })).not.toHaveAttribute("aria-current");
    fireEvent.click(primary.getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("link", { name: "My Profile" }));
    expect(profile).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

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
    expect(screen.getByRole("button", { name: "Stems/Presets menu" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "My Stems/Presets Vault", current: "page" })).toBeVisible();
    fireEvent.click(screen.getByRole("link", { name: "All Uploads" }));
    expect(select).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog", { name: "Navigation" })).not.toBeInTheDocument();
  });
  it("closes the previous submenu when another is opened in More", () => {
    const sections = (["dub", "stems-presets", "vocal"] as const).map((mediaKind) => ({
      label: mediaKind === "stems-presets" ? "Stems/Presets" : mediaKind === "dub" ? "Dubs" : "Vocals",
      mediaKind, items: [{ label: `${mediaKind} vault`, href: `#${mediaKind}`, icon: <span /> }],
    }));
    render(<MobileNavigation sections={sections} activeItem="dub vault" primaryHrefs={["#dub"]} />);
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    const menu = within(screen.getByRole("dialog", { name: "Navigation" }));
    fireEvent.click(menu.getByRole("button", { name: "Stems/Presets menu" }));
    expect(menu.getByRole("link", { name: "stems-presets vault" })).toBeVisible();
    expect(menu.queryByRole("link", { name: "dub vault" })).not.toBeInTheDocument();
    fireEvent.click(menu.getByRole("button", { name: "Vocals menu" }));
    expect(menu.getByRole("link", { name: "vocal vault" })).toBeVisible();
    expect(menu.queryByRole("link", { name: "stems-presets vault" })).not.toBeInTheDocument();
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
