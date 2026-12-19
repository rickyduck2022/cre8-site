import { describe, expect, it } from "vitest";
import type { Dub, DubPack } from "../types/domain";
import { getMediaCollectionEntries, isEmptyPack, isPublicPack, matchesCollectionPack } from "./mediaCollection";
import { createEmptyDubSearchFilters } from "../organisms/DubSearch/DubSearch";

const member: Dub = { id: "member", title: "Night Drive", artist: "Amber", uploader: "amber",
  uploaderDisplayName: "Amber", uploadedAt: "2026-01-03", bpm: 174, genre: "Jungle", duration: "03:00",
  likes: 3, downloads: 0, artwork: "whitelabel", message: "", tags: ["Jungle"], audioFormat: "WAV" };
const single = { ...member, id: "single", title: "Standalone", uploadedAt: "2026-01-01" };
const pack: DubPack = { id: "release", title: "Night Sessions", description: "", kind: "dub", status: "published",
  distribution: "worldwide", aListPublic: false, licence: "Original", ownerUsername: "amber", ownerDisplayName: "Amber",
  items: [{ dub: member }], createdAt: "2026-01-02", updatedAt: "2026-01-02", totalBytes: 0 };
const ids = (entries: ReturnType<typeof getMediaCollectionEntries>) => entries.map((entry) => entry.type === "pack" ? entry.pack.id : entry.dub.id);

describe("mixed media collections", () => {
  it("interleaves unique releases newest first and contains pack tracks only inside packs", () => {
    const newest = { ...single, id: "new", uploadedAt: "2026-01-04" };
    expect(ids(getMediaCollectionEntries([member, single, single, newest], [pack, pack]))).toEqual(["new", "release", "single"]);
  });
  it("keeps membership stable across searches and retains files whose pack is ineligible", () => {
    expect(ids(getMediaCollectionEntries([member], [pack], { matchesPack: () => false }))).toEqual([]);
    expect(ids(getMediaCollectionEntries([member], []))).toEqual(["member"]);
  });
  it("retains distinct overlapping packs and owner drafts without duplicating top-level members", () => {
    const draft = { ...pack, id: "draft", status: "draft" as const };
    expect(ids(getMediaCollectionEntries([member], [pack, draft]))).toEqual(["draft", "release"]);
  });
  it("sorts packs and singles together by likes", () => {
    expect(ids(getMediaCollectionEntries([{ ...single, likes: 5 }], [pack], { order: "liked" }))).toEqual(["single", "release"]);
  });
  it("finds pack metadata or matching members even with no standalone search hits", () => {
    const filters = createEmptyDubSearchFilters();
    expect(matchesCollectionPack(pack, "Sessions", filters)).toBe(true);
    expect(matchesCollectionPack(pack, "Drive", filters)).toBe(true);
    expect(matchesCollectionPack(pack, "missing", filters)).toBe(false);
    expect(ids(getMediaCollectionEntries([], [pack], { matchesPack: (entry) => matchesCollectionPack(entry, "Drive", filters) }))).toEqual(["release"]);
  });
  it("requires file details and member text to match the same file while filtering audience on the pack", () => {
    const release = { ...pack, distribution: "alist" as const,
      items: [{ dub: { ...member, bitrateKbps: 320 } }, { dub: { ...single, bpm: 120, audioFormat: "MP3" } }] };
    const filters = { ...createEmptyDubSearchFilters(), distributions: ["alist" as const], fileType: "MP3", minBpm: "170" };
    expect(matchesCollectionPack(release, "", filters)).toBe(false);
    expect(matchesCollectionPack(release, "Drive", { ...filters, fileType: "WAV" })).toBe(true);
    expect(matchesCollectionPack(release, "", { ...filters, distributions: ["private"] })).toBe(false);
    expect(matchesCollectionPack(release, "", { ...filters, mediaKind: "stems-presets" })).toBe(false);
  });
  it("keeps empty drafts searchable without requiring member metadata", () => {
    expect(matchesCollectionPack({ ...pack, status: "draft", items: [] }, "Sessions", createEmptyDubSearchFilters())).toBe(true);
  });
  it("classifies empty and draft packs as non-public while keeping owned surfaces untouched", () => {
    const emptyPublished = { ...pack, id: "empty", items: [] };
    const draftWithFile = { ...pack, id: "draft-file", status: "draft" as const };
    const presetOnly = { ...pack, id: "presets", kind: "stems-presets" as const, items: [], presets: [{ id: "p", name: "Presets.zip", bytes: 1, downloadUrl: "/p" }] };
    expect(isEmptyPack(pack)).toBe(false);
    expect(isEmptyPack(emptyPublished)).toBe(true);
    expect(isEmptyPack(presetOnly)).toBe(false);
    expect(isPublicPack(pack)).toBe(true);
    expect(isPublicPack(emptyPublished)).toBe(false);
    expect(isPublicPack(draftWithFile)).toBe(false);
    expect(isPublicPack(presetOnly)).toBe(true);
    const entries = getMediaCollectionEntries([member], [pack, emptyPublished, draftWithFile], { matchesPack: isPublicPack });
    expect(ids(entries)).toEqual(["release"]);
  });
});
