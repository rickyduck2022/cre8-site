import { render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ScrollViewport } from "./ScrollViewport";

describe("ScrollViewport", () => {
  it("defaults to a contained vertical viewport", () => {
    render(<ScrollViewport aria-label="Feed">Items</ScrollViewport>);
    const viewport = screen.getByLabelText("Feed");
    expect(viewport).toHaveClass("scroll-viewport");
    expect(viewport).toHaveAttribute("data-axis", "y");
    expect(viewport).toHaveAttribute("data-contained", "true");
    expect(viewport).not.toHaveAttribute("data-smooth");
  });

  it("exposes axis, chaining and smooth opt-ins as data attributes", () => {
    render(<ScrollViewport axis="x" contained={false} smooth aria-label="Tabs">Tabs</ScrollViewport>);
    const viewport = screen.getByLabelText("Tabs");
    expect(viewport).toHaveAttribute("data-axis", "x");
    expect(viewport).toHaveAttribute("data-contained", "false");
    expect(viewport).toHaveAttribute("data-smooth", "true");
  });

  it("keeps smooth scrolling behind the reduced-motion media query in CSS", () => {
    const css = readFileSync(resolve("src", "atoms", "ScrollViewport", "ScrollViewport.css"), "utf8");
    expect(css).toMatch(/prefers-reduced-motion:\s*no-preference/);
    expect(css).toMatch(/\[data-smooth="true"\][^{]*\{[^}]*scroll-behavior:\s*smooth/);
    expect(css).toMatch(/\[data-axis="x"\][^{]*\{[^}]*overflow-x:\s*auto/);
    expect(css).toMatch(/\[data-contained="true"\][^{]*\{[^}]*overscroll-behavior:\s*contain/);
    expect(css.indexOf("prefers-reduced-motion: no-preference")).toBeLessThan(css.indexOf("scroll-behavior: smooth"));
    expect(css).toMatch(/prefers-reduced-motion:\s*reduce\)\s*\{\s*\.scroll-viewport\s*\{\s*scroll-behavior:\s*auto/);
  });
});
