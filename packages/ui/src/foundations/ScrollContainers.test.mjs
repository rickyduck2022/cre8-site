import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const roots = [
  resolve("src"),
  resolve("..", "..", "apps", "web", "src"),
  resolve("..", "..", "apps", "admin", "src"),
];

function cssFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return cssFiles(path);
    return name.endsWith(".css") ? [path] : [];
  });
}

function normalize(selector) {
  return selector.replace(/\s+/g, " ").trim();
}

/** Returns [selector, body] pairs, ignoring @media wrappers. */
function rules(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const found = [];
  const pattern = /([^{}@][^{}]*)\{([^{}]*)\}/g;
  for (const match of css.matchAll(pattern)) {
    found.push([normalize(match[1].split(",").pop()), match[2], normalize(match[1])]);
  }
  return found;
}

describe("scroll containers", () => {
  it("gives every scrolling region containment or the ScrollViewport contract", () => {
    const foundation = readFileSync(resolve("src", "foundations", "Scrollbar.css"), "utf8");
    const standardized = new Set();
    for (const [selector, body, fullSelector] of rules(foundation)) {
      if (/overscroll-behavior/.test(body)) {
        for (const part of fullSelector.split(",")) standardized.add(normalize(part));
      }
    }

    const uncovered = [];
    for (const root of roots) {
      for (const file of cssFiles(root)) {
        const css = readFileSync(file, "utf8");
        for (const [selector, body, fullSelector] of rules(css)) {
          if (!/overflow(-x|-y)?\s*:\s*(auto|scroll)/.test(body)) continue;
          if (selector.startsWith(".scroll-viewport")) continue;
          const covered = /overscroll-behavior/.test(body)
            || fullSelector.split(",").map(normalize).some((part) => standardized.has(part))
            || standardized.has(selector);
          if (!covered) uncovered.push(`${file.replace(resolve("..", ".."), "")}: ${selector}`);
        }
      }
    }
    expect(uncovered).toEqual([]);
  });
});
