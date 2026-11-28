export function canonicalMediaKind(kind) {
  return kind === "sample" ? "stems-presets" : kind;
}

export function migrateStemsPresets(data) {
  for (const pack of data.packs ?? []) {
    if (pack.kind === "sample") pack.kind = "stems-presets";
  }
  for (const dub of data.dubs ?? []) {
    if (dub.mediaKind === "sample") dub.mediaKind = "stems-presets";
  }
  data.schemaVersion = 12;
}
