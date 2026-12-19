import { describe, expect, it } from "vitest";
import { describeAcceptExtensions, describeFileRules, fileMatchesAccept, formatFileSize, partitionDroppedFiles, splitFileName } from "./dropzoneFiles";

function sized(name: string, size: number, type = "") {
  const f = new File([new Uint8Array(size)], name, { type });
  return f;
}

describe("fileMatchesAccept", () => {
  it("matches extensions, exact MIME types and wildcard MIME types", () => {
    expect(fileMatchesAccept(sized("track.WAV", 1, ""), [".wav"])).toBe(true);
    expect(fileMatchesAccept(sized("track.mp3", 1, "audio/mpeg"), ["audio/*"])).toBe(true);
    expect(fileMatchesAccept(sized("cover.png", 1, "image/png"), ["image/jpeg", "image/png"])).toBe(true);
    expect(fileMatchesAccept(sized("notes.txt", 1, "text/plain"), ["audio/*"])).toBe(false);
    expect(fileMatchesAccept(sized("archive.zip", 1, ""), [".wav"])).toBe(false);
    expect(fileMatchesAccept(sized("anything.bin", 1, ""), [])).toBe(true);
  });
});

describe("partitionDroppedFiles", () => {
  it("accepts valid files and reports type, size and count issues in order", () => {
    const { accepted, issues } = partitionDroppedFiles(
      [sized("a.wav", 5, "audio/wav"), sized("b.txt", 5, "text/plain"), sized("c.wav", 50, "audio/wav"), sized("d.wav", 5, "audio/wav")],
      { accept: [".wav", "audio/*"], maxSizeBytes: 10, maxFiles: 1 },
    );
    expect(accepted.map((f) => f.name)).toEqual(["a.wav"]);
    expect(issues.map((i) => [i.file.name, i.reason])).toEqual([["b.txt", "type"], ["c.wav", "size"], ["d.wav", "count"]]);
    expect(issues[0].message).toContain("not a supported file type");
  });

  it("keeps only the first file when multiple is false", () => {
    const { accepted, issues } = partitionDroppedFiles([sized("a.wav", 1), sized("b.wav", 1)], { multiple: false });
    expect(accepted.map((f) => f.name)).toEqual(["a.wav"]);
    expect(issues).toHaveLength(1);
    expect(issues[0].reason).toBe("count");
  });

  it("accepts everything when no rules are given", () => {
    const { accepted, issues } = partitionDroppedFiles([sized("a.bin", 999)]);
    expect(accepted).toHaveLength(1);
    expect(issues).toEqual([]);
  });
});

describe("splitFileName", () => {
  it("keeps the extension separate so rows can shorten the base and keep the type visible", () => {
    expect(splitFileName("Night Drive.wav")).toEqual({ base: "Night Drive", extension: ".wav" });
    expect(splitFileName("archive.tar.gz")).toEqual({ base: "archive.tar", extension: ".gz" });
    expect(splitFileName("UPPER.MP3")).toEqual({ base: "UPPER", extension: ".MP3" });
  });

  it("treats dotfiles, trailing dots and extensionless names as having no extension", () => {
    expect(splitFileName(".env")).toEqual({ base: ".env", extension: "" });
    expect(splitFileName("stems.")).toEqual({ base: "stems.", extension: "" });
    expect(splitFileName("README")).toEqual({ base: "README", extension: "" });
  });
});

describe("describeAcceptExtensions", () => {
  it("expands wildcards, maps known MIME types and deduplicates extensions", () => {
    expect(describeAcceptExtensions(["audio/*", ".wav"])).toEqual(["WAV", "MP3", "OGG", "M4A", "AAC", "FLAC", "WebM"]);
    expect(describeAcceptExtensions(["image/jpeg", "image/png", "image/webp", ".jpg"])).toEqual(["JPG", "PNG", "WebP"]);
    expect(describeAcceptExtensions([])).toEqual([]);
  });

  it("advertises preset ZIPs only when the rules include them", () => {
    expect(describeAcceptExtensions([".wav", ".zip"])).toContain("preset ZIPs");
    expect(describeAcceptExtensions([".wav", ".mp3"])).not.toContain("preset ZIPs");
  });
});

describe("formatFileSize", () => {
  it("renders megabytes with one decimal", () => {
    expect(formatFileSize(100 * 1024 * 1024)).toBe("100.0 MB");
    expect(formatFileSize(Math.round(2.34 * 1024 * 1024))).toBe("2.3 MB");
  });
});

describe("describeFileRules", () => {
  it("derives single-file audio guidance from the active rules", () => {
    expect(describeFileRules({
      accept: ["audio/*", ".wav", ".mp3", ".ogg", ".m4a", ".aac", ".flac", ".webm"],
      maxSizeBytes: 100 * 1024 * 1024,
    })).toBe("WAV, MP3, OGG, M4A, AAC, FLAC or WebM · up to 100 MB");
  });

  it("derives batch guidance with per-file limits", () => {
    expect(describeFileRules({
      accept: ["audio/*", ".wav"],
      maxFiles: 50,
      maxSizeBytes: 100 * 1024 * 1024,
    })).toBe("WAV, MP3, OGG, M4A, AAC, FLAC or WebM · up to 50 files, 100 MB each");
  });

  it("keeps bundle totals specific to the private bundle workflow", () => {
    expect(describeFileRules({
      accept: [".wav", ".mp3", ".zip"],
      maxFiles: 50,
      maxSizeBytes: 100 * 1024 * 1024,
      totalLabel: "500 MB combined",
    })).toBe("WAV, MP3 or preset ZIPs · up to 50 files, 100 MB each, 500 MB combined");
  });

  it("derives artwork guidance without audio types", () => {
    expect(describeFileRules({
      accept: ["image/jpeg", "image/png", "image/webp", ".jpg", ".jpeg", ".png", ".webp"],
      maxSizeBytes: 10 * 1024 * 1024,
    })).toBe("JPG, PNG or WebP · up to 10 MB");
  });
});
