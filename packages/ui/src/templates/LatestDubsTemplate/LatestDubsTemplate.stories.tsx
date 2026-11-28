import type { Meta, StoryObj } from "@storybook/react";
import { LatestDubsTemplate } from "./LatestDubsTemplate";
import type { Dub } from "../communityTypes";
import { useState } from "react";
import { createEmptyDubSearchFilters } from "../../organisms/DubSearch/DubSearch";
import type { LatestDubsTemplateProps } from "./LatestDubsTemplate";
import type { DubPack } from "../../types/domain";

const dubs: Dub[] = [
  {
    id: "alien",
    title: "Alien",
    artist: "Malaa",
    uploader: "malaa",
    uploaderDisplayName: "Malaa",
    uploadedAt: "2026-11-07T15:42:00.000Z",
    bpm: 174,
    genre: "Roller",
    duration: "03:42",
    likes: 128,
    downloads: 176,
    artwork: "artwork-cyan",
    message: "One for the late hours. Fresh out of the studio.",
  },
  {
    id: "night-shift",
    title: "Night Shift",
    artist: "Evan.wav",
    uploader: "evan.wav",
    uploaderDisplayName: "Evan",
    uploadedAt: "2026-11-05T15:42:00.000Z",
    bpm: 128,
    genre: "Deep House",
    duration: "05:11",
    likes: 212,
    downloads: 248,
    artwork: "artwork-green",
    message: "For the rooms that don't need a big drop.",
  },
];

const meta = {
  title: "Templates/Dub Vault",
  component: LatestDubsTemplate,
  parameters: { layout: "fullscreen" },
  args: {
    dubs,
    likedDubIds: new Set<string>(),
    nowPlayingId: null,
    isPlaying: false,
    onDownload: () => undefined,
    onOpenProfile: () => undefined,
    onPlay: () => undefined,
  },
} satisfies Meta<typeof LatestDubsTemplate>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

const release: DubPack = {
  id: "night-sessions", title: "Night Sessions", description: "An original two-track release.", kind: "dub",
  status: "published", distribution: "worldwide", aListPublic: false, licence: "Original works",
  ownerUsername: "malaa", ownerDisplayName: "Malaa", createdAt: "2026-11-06T12:00:00Z",
  updatedAt: "2026-11-06T12:00:00Z", totalBytes: 1200000,
  items: [{ dub: dubs[0] }, { dub: { ...dubs[0], id: "closing", title: "Closing" } }],
};

function MixedExample(args: LatestDubsTemplateProps) {
  const [query, setQuery] = useState(args.query ?? "");
  const [filters, setFilters] = useState(createEmptyDubSearchFilters);
  const [nowPlayingId, setTrack] = useState<string | null>(null);
  const [activePackId, setPack] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [notice, setNotice] = useState("");
  return <div style={{ padding: "1rem" }}>
    <LatestDubsTemplate {...args} query={query} onQueryChange={setQuery} filters={filters} onFiltersChange={setFilters}
      nowPlayingId={nowPlayingId} activePackId={activePackId} isPlaying={playing}
      onPlay={(dub) => { setTrack(dub.id); setPlaying(nowPlayingId === dub.id ? !playing : true); }}
      onPlaySingle={(dub) => { setPack(null); setTrack(dub.id); setPlaying(nowPlayingId === dub.id ? !playing : true); }}
      onPlayPack={(tracks, id) => { setPack(id ?? null); setTrack(tracks[0]?.id ?? null); setPlaying(true); }}
      onOpenPack={(pack) => setNotice(`Open requested: ${pack.title}.`)}
      onDownload={() => setNotice("Download requested. No file is transferred in this preview.")}
      onDownloadPack={async () => setNotice("Pack download requested. No file is transferred in this preview.")}
      onSharePack={() => setNotice("Share requested. No message is sent in this preview.")} />
    <p role="status">{notice || "Interactive collection preview; playback is simulated and no API is used."}</p>
  </div>;
}

export const MixedReleases: Story = {
  args: { dubs: [...dubs, release.items[1].dub, { ...dubs[1], id: "fresh-single", title: "Fresh Single", uploadedAt: "2026-11-08T12:00:00Z" }],
    packs: [release], mediaKind: "dub", onPlayPack: () => {}, onOpenPack: () => {} },
  render: (args) => <MixedExample {...args} />,
};
export const FilteredReleases: Story = { ...MixedReleases, args: { ...MixedReleases.args, query: "Closing" } };
export const EmptyCollection: Story = { ...MixedReleases, args: { ...MixedReleases.args, dubs: [], packs: [] } };
export const MixedMobile: Story = { ...MixedReleases, globals: { viewport: { value: "mobile1", isRotated: false } } };
export const SampleReleases: Story = {
  ...MixedReleases, args: { ...MixedReleases.args, mediaKind: "stems-presets", feedName: "Stems/Presets Vault",
    dubs: MixedReleases.args?.dubs?.map((dub) => ({ ...dub, mediaKind: "stems-presets" })),
    packs: [{ ...release, kind: "stems-presets" }] },
};
export const VocalReleases: Story = {
  ...MixedReleases, args: { ...MixedReleases.args, mediaKind: "vocal", feedName: "Vocal Vault",
    dubs: MixedReleases.args?.dubs?.map((dub) => ({ ...dub, mediaKind: "vocal" })),
    packs: [{ ...release, kind: "vocal" }] },
};
export const AListReleases: Story = {
  ...MixedReleases, args: { ...MixedReleases.args, aListOnly: true, feedName: "A-List Releases",
    dubs: MixedReleases.args?.dubs?.map((dub) => ({ ...dub, distribution: "alist" })),
    packs: [{ ...release, distribution: "alist" }] },
};

export const DubplateExchange: Story = { args: { feedName: "The Dubplate Exchange", showIntro: false } };
export const DubVault: Story = { args: { feedName: "The Dub Vault", showIntro: false } };
export const Rotation: Story = { args: { feedName: "The Rotation", showIntro: false } };
export const Selection: Story = { args: { feedName: "The Selection", showIntro: false } };
export const DubRoom: Story = { args: { feedName: "The Dub Room", showIntro: false } };
