export function migratePrivateSamples(data) {
  const samplePacks = (data.packs ?? []).filter((pack) => pack.kind === "sample");
  const samplePackIds = new Set(samplePacks.map((pack) => pack.id));
  const publishedSampleIds = new Set(samplePacks.filter((pack) => pack.status === "published").flatMap((pack) => pack.dubIds));
  const publishedVocalIds = new Set((data.packs ?? []).filter((pack) => pack.kind === "vocal" && pack.status === "published").flatMap((pack) => pack.dubIds));
  for (const pack of samplePacks) {
    pack.distribution = "private";
    pack.aListPublic = false;
  }
  for (const dub of data.dubs) {
    if (dub.draftPackId && samplePackIds.has(dub.draftPackId)) {
      dub.distribution = "private";
      dub.aListPublic = false;
      dub.draftAudience = { distribution: "private", aListPublic: false };
    } else if (publishedSampleIds.has(dub.id) && dub.mediaKind !== "vocal" && !publishedVocalIds.has(dub.id)) {
      dub.distribution = "private";
      dub.aListPublic = false;
    }
  }
}
