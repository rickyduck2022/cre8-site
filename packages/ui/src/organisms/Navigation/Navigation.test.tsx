import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Navigation } from "./Navigation";

afterEach(cleanup);

describe("Navigation", () => {
  it("owns destination colours without treating an expanded noncurrent menu as selected", () => {
    render(<Navigation domainActions activeItem="Saved Dubs" sections={[
      { label: "Dubs", mediaKind: "dub", items: [{ label: "Saved Dubs", mediaKind: "dub", variant: "vaults", icon: <span /> }] },
      { label: "Vocals", mediaKind: "vocal", items: [{ label: "Vocals", mediaKind: "vocal", icon: <span /> }] },
      { items: [{ label: "Messenger", icon: <span /> }] },
    ]} />);
    const dubs = screen.getByRole("button", { name: "Dubs menu" });
    const vocals = screen.getByRole("button", { name: "Vocals menu" });
    expect(screen.getByRole("link", { name: "Saved Dubs" })).toHaveAttribute("data-action-domain", "dub");
    expect(screen.getByRole("link", { name: "Messenger" })).toHaveAttribute("data-action-domain", "general");
    fireEvent.click(vocals);
    expect(vocals).toHaveAttribute("aria-expanded", "true");
    expect(vocals).not.toHaveAttribute("data-current");
    expect(dubs).toHaveAttribute("data-current", "true");
    expect(dubs).toHaveAttribute("aria-expanded", "false");
  });
  it("keeps the current media header identified when collapsed, without marking other headers or nested links", () => {
    const sections = [
      { label: "Dubs", mediaKind: "dub" as const, items: [{ label: "Dub Vault", href: "#dubs", icon: <span /> }] },
      { label: "Vocals", mediaKind: "vocal" as const, items: [{ label: "Vocal Vault", href: "#vocals", icon: <span /> }] },
      { items: [], directLink: { label: "Stems/Presets", href: "#stems-presets", mediaKind: "stems-presets" as const, icon: <span /> } },
      { items: [{ label: "Messenger", href: "#messenger", variant: "primary" as const, icon: <span /> }] },
    ];
    const view = render(<Navigation sections={sections} activeItem="Dub Vault" />);
    const dubs = screen.getByRole("button", { name: "Dubs menu" });
    const vocals = screen.getByRole("button", { name: "Vocals menu" });
    for (const control of [dubs, vocals, screen.getByRole("link", { name: "Stems/Presets" }), screen.getByRole("link", { name: "Messenger" })]) {
      expect(control).toHaveClass("navigation__top-item");
    }
    expect(dubs).toHaveAttribute("data-current", "true");
    expect(vocals).not.toHaveAttribute("data-current");
    expect(screen.getByRole("link", { name: "Dub Vault" })).not.toHaveClass("navigation__top-item");
    fireEvent.click(dubs);
    expect(dubs).toHaveAttribute("aria-expanded", "false");
    expect(dubs).toHaveAttribute("data-current", "true");
    view.rerender(<Navigation sections={sections} activeItem="Messenger" />);
    expect(dubs).not.toHaveAttribute("data-current");
    expect(screen.getByRole("link", { name: "Messenger" })).toHaveAttribute("aria-current", "page");
  });
  it("keeps primary links available with their unread badge and current-page state", () => {
    const sections = [{ items: [{ label: "Messenger", href: "#messenger", icon: <span />, variant: "primary" as const, badge: "3" }] }];
    const view = render(<Navigation sections={sections} activeItem="Dub Vault" />);
    const link = screen.getByRole("link", { name: "Messenger" });
    expect(link).toHaveClass("navigation__item--primary");
    expect(link).toHaveTextContent("3");
    expect(link).toHaveAttribute("href", "#messenger");
    expect(link).not.toHaveAttribute("aria-current");
    view.rerender(<Navigation sections={sections} activeItem="Messenger" />);
    expect(screen.getByRole("link", { name: "Messenger", current: "page" })).toBe(link);
  });
  it("retains accessible names and hover labels for compact media, upload and direct-link controls", () => {
    render(<Navigation activeItem="Dub Vault" sections={[
      { label: "Dubs", mediaKind: "dub", icon: <span />, items: [
        { label: "Dub Vault", displayLabel: "Explore vault", href: "#dubs", icon: <span />, badge: "12" },
      ], action: { label: "Upload dub", displayLabel: "Upload", icon: <span />, onClick: () => {} } },
      { items: [], directLink: { label: "Stems/Presets", icon: <span />, href: "#stems-presets", mediaKind: "stems-presets" } },
      { items: [{ label: "Messenger", href: "#messenger", icon: <span />, badge: "3" }] },
    ]} />);
    expect(screen.getByRole("button", { name: "Dubs menu" })).toHaveAttribute("title", "Dubs menu");
    expect(screen.getByRole("button", { name: "Upload dub" })).toHaveAttribute("title", "Upload dub");
    expect(screen.getByRole("link", { name: "Dub Vault", current: "page" })).toHaveAttribute("title", "Dub Vault");
    expect(screen.getByRole("link", { name: "Stems/Presets" })).toHaveAttribute("title", "Stems/Presets");
    expect(screen.getByRole("link", { name: "Messenger" })).toHaveAttribute("title", "Messenger");
    fireEvent.click(screen.getByRole("button", { name: "Dubs menu" }));
    expect(screen.queryByRole("button", { name: "Upload dub" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Dub Vault" })).not.toBeInTheDocument();
  });
  it("auto-opens the media parent for uploaded and personal-vault destinations without extra parent groups", () => {
    const sections = [
      { label: "Dubs", mediaKind: "dub" as const, items: [{ label: "My Uploaded Dubs", href: "#my-dubs", icon: <span />, mediaKind: "dub" as const }] },
      { label: "Stems/Presets", mediaKind: "stems-presets" as const, items: [{ label: "My Stems/Presets Vault", href: "#my-stems-presets-vault", icon: <span />, variant: "vaults" as const }] },
    ];
    const app = render(<Navigation sections={sections} activeItem="My Uploaded Dubs" />);
    expect(screen.getByRole("button", { name: "Dubs menu" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "My Uploaded Dubs", current: "page" })).toBeVisible();
    app.rerender(<Navigation sections={sections} activeItem="My Stems/Presets Vault" />);
    expect(screen.getByRole("button", { name: "Dubs menu" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: "Stems/Presets menu" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "My Stems/Presets Vault", current: "page" })).toHaveClass("navigation__item--vaults");
  });
  it("opens only one media menu at a time and reveals a newly active destination", () => {
    const sections = (["dub", "stems-presets", "vocal"] as const).map((mediaKind) => ({
      label: mediaKind === "stems-presets" ? "Stems/Presets" : `${mediaKind}s`,
      mediaKind, items: [{ label: `${mediaKind} vault`, href: `#${mediaKind}`, icon: <span /> }],
    }));
    const app = render(<Navigation sections={sections} activeItem="dub vault" />);
    expect(screen.getByRole("button", { name: "dubs menu" })).toHaveAttribute("aria-expanded", "true");
    const samples = screen.getByRole("button", { name: "Stems/Presets menu" });
    expect(samples).toHaveAttribute("aria-expanded", "false");
    expect(samples).toHaveClass("button--audio", "media-kind--stems-presets");
    expect(screen.queryByRole("link", { name: "stems-presets vault" })).not.toBeInTheDocument();
    fireEvent.click(samples);
    expect(screen.getByRole("link", { name: "stems-presets vault" })).toBeVisible();
    expect(screen.getByRole("button", { name: "dubs menu" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: "dub vault" })).not.toBeInTheDocument();
    const vocals = screen.getByRole("button", { name: "vocals menu" });
    fireEvent.click(vocals);
    expect(samples).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("link", { name: "vocal vault" })).toBeVisible();
    fireEvent.click(vocals);
    expect(screen.queryByRole("link", { name: "vocal vault" })).not.toBeInTheDocument();
    fireEvent.click(samples);
    fireEvent.click(screen.getByRole("button", { name: "dubs menu" }));
    app.rerender(<Navigation sections={sections} activeItem="stems-presets vault" />);
    expect(screen.getByRole("link", { name: "stems-presets vault", current: "page" })).toBeVisible();
    expect(screen.getByRole("button", { name: "dubs menu" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: "vocals menu" })).toHaveAttribute("aria-expanded", "false");
  });
  it("keeps the brand and navigation labels when opting into a vault descriptor", () => {
    render(<Navigation brandDescriptor="Dub Vault" activeItem="Stems/Presets Vault" sections={[{ items: [
      { label: "Stems/Presets Vault", href: "#samples", icon: <span />, mediaKind: "stems-presets" },
    ] }]} />);
    expect(screen.getByText("Dub Vault")).toBeVisible();
    expect(screen.getByRole("link", { name: "Stems/Presets Vault", current: "page" })).toHaveAttribute("href", "#samples");
  });
  it("shows every navigation link without a pagination control", () => {
    const items = ["Dub Vault", "Friend List", "Messenger", "My Profile", "My Library", "My Dubs"]
      .map((label) => ({ label, icon: <span aria-hidden="true" />, href: `#${label}` }));
    render(<Navigation sections={[{ label: "Your space", items }]} />);

    for (const item of items) expect(screen.getByRole("link", { name: item.label })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: /pagination/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/page \d+ of \d+/i)).not.toBeInTheDocument();
  });

  it("shows the current member's profile picture", () => {
    render(<Navigation sections={[]} userName="Amber" userAvatarUrl="/amber.png" />);
    expect(screen.getByRole("img", { name: "Amber" }).querySelector("img")).toHaveAttribute("src", "/amber.png");
  });

  it("applies the A-List variant while preserving navigation and current-page semantics", () => {
    render(<Navigation activeItem="A-List" sections={[{ items: [
      { label: "A-List", href: "#alist", icon: <span />, variant: "alist" },
      { label: "A-List Submission", href: "#alist-application", icon: <span /> },
    ] }]} />);
    const link = screen.getByRole("link", { name: "A-List", current: "page" });
    expect(link).toHaveClass("navigation__item--alist");
    expect(link).toHaveAttribute("href", "#alist");
    expect(screen.getByRole("link", { name: "A-List Submission" })).not.toHaveClass("navigation__item--alist");
  });

  it("renders a private navigation item with its count, including zero", () => {
    render(<Navigation sections={[{ items: [{ label: "Shared With Me", href: "#shared-with-me", icon: <span />, variant: "private", badge: "0" }] }]} />);
    const link = screen.getByRole("link", { name: /Shared With Me/ });
    expect(link).toHaveClass("navigation__item--private");
    expect(link).toHaveAttribute("href", "#shared-with-me");
    expect(link).toHaveTextContent("0");
  });
});

it("reveals the destination within the sidebar without moving keyboard focus", () => {
  const sections = [{ items: ["First", "Last"].map(label => ({ label, icon: <span /> })) }];
  const { container, rerender } = render(<Navigation sections={sections} activeItem="First" />);
  const list = container.querySelector<HTMLElement>(".navigation__sections")!;
  const first = screen.getByRole("link", { name: "First" });
  const last = screen.getByRole("link", { name: "Last" });
  list.getBoundingClientRect = () => new DOMRect(0, 20, 200, 100);
  last.getBoundingClientRect = () => new DOMRect(0, 120, 200, 44);
  first.focus();
  rerender(<Navigation sections={sections} activeItem="Last" />);
  expect(list.scrollTop).toBe(44);
  expect(first).toHaveFocus();
});
