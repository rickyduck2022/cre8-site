import { describe, expect, it } from "vitest";
import { fileMatchesAccept, partitionDroppedFiles } from "./dropzoneFiles";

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
