import type { Dub, DubPack } from "../types/domain";
import { matchesFileDetails, matchesOwnedFile, type DubSearchFilters } from "./collectionFilters";

export type MediaCollectionEntry = { type: "dub"; dub: Dub } | { type: "pack"; pack: DubPack };

export function isEmptyPack(pack: Pick<DubPack, "items" | "presets">): boolean {
  return pack.items.length === 0 && !(pack.presets?.length);
}

export function isPublicPack(pack: DubPack): boolean {
  return pack.status === "published" && !isEmptyPack(pack);
}

export function matchesCollectionPack(pack: DubPack, query: string, filters: DubSearchFilters): boolean {
  if (filters.mediaKind && filters.mediaKind !== "all" && pack.kind !== filters.mediaKind) return false;
  if (!filters.distributions.includes(pack.distribution)) return false;
  const needle = query.trim().toLocaleLowerCase();
  const matchesRelease = [pack.title, pack.description, pack.ownerUsername, pack.ownerDisplayName, ...(pack.presets?.map(({ name }) => name) ?? [])]
    .some((value) => value.toLocaleLowerCase().includes(needle));
  const memberCriteria = Boolean(filters.tags.length || filters.fileType || filters.minBpm || filters.maxBpm
    || filters.minBitrate || filters.maxBitrate);
  if (matchesRelease && !memberCriteria) return true;
  return pack.items.some(({ dub }) => matchesRelease ? matchesFileDetails(dub, filters)
    : matchesOwnedFile(dub, query, { ...filters, mediaKind: undefined, distributions: [dub.distribution ?? "worldwide"] }));
}

export function matchingCollectionPackDubIds(pack: DubPack, query: string, filters: DubSearchFilters): Set<string> {
  return new Set(pack.items.filter((item) => matchesCollectionPack({ ...pack, items: [item] }, query, filters))
    .map(({ dub }) => dub.id));
}

export function getMediaCollectionEntries(dubs: Dub[], packs: DubPack[], {
  order = "newest", matchesDub = () => true, matchesPack = () => true, prioritizeAList = false,
}: {
  order?: "newest" | "liked";
  matchesDub?: (dub: Dub) => boolean;
  matchesPack?: (pack: DubPack) => boolean;
  prioritizeAList?: boolean;
} = {}): MediaCollectionEntry[] {
  // Membership belongs to the eligible collection, not the current search.
  const members = new Set(packs.flatMap((pack) => pack.items.map(({ dub }) => dub.id)));
  const entries: MediaCollectionEntry[] = [
    ...[...new Map(packs.map((pack) => [pack.id, pack])).values()]
      .filter(matchesPack).map((pack): MediaCollectionEntry => ({ type: "pack", pack })),
    ...[...new Map(dubs.map((dub) => [dub.id, dub])).values()]
      .filter((dub) => !members.has(dub.id) && matchesDub(dub))
      .map((dub): MediaCollectionEntry => ({ type: "dub", dub })),
  ];
  const record = (entry: MediaCollectionEntry) => entry.type === "pack" ? entry.pack : entry.dub;
  const score = (entry: MediaCollectionEntry) => order === "liked"
    ? entry.type === "pack" ? entry.pack.items.reduce((total, { dub }) => total + dub.likes, 0) : entry.dub.likes
    : Date.parse(entry.type === "pack" ? entry.pack.createdAt : entry.dub.uploadedAt);
  return entries.sort((a, b) => (prioritizeAList
    ? Number(record(b).distribution === "alist") - Number(record(a).distribution === "alist") : 0)
    || score(b) - score(a) || `${a.type}:${record(a).id}`.localeCompare(`${b.type}:${record(b).id}`));
}
