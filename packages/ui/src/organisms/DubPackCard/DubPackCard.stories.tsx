import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { DubPackCard, type DubPackCardProps } from "./DubPackCard";
import type { DubPack } from "../../types/domain";

const pack: DubPack = {
  id: "night-sessions", title: "Night Sessions", description: "Original productions and studio tools.",
  kind: "dub", status: "published", distribution: "worldwide", aListPublic: false,
  licence: "Original productions only.", ownerUsername: "amber", ownerDisplayName: "Amber",
  totalBytes: 12000000, createdAt: "2026-01-01", updatedAt: "2026-01-01",
  items: ["Opening", "Closing"].map((title, index) => ({ key: "F minor", dub: {
    id: `track-${index}`, title, artist: "Amber", uploader: "amber", uploaderDisplayName: "Amber",
    uploadedAt: "2026-01-01", duration: "03:00", bpm: 174, genre: "Jungle", likes: 0,
    downloads: 0, artwork: "", message: "", distribution: "worldwide",
  } })),
};

function PackCardExample(args: DubPackCardProps) {
  const [trackId, setTrackId] = useState(args.nowPlayingId);
  const [playing, setPlaying] = useState(args.isPlaying);
  const [volume, setVolume] = useState(0.7);
  const [time, setTime] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [notice, setNotice] = useState("");
  function step(direction: number) {
    const index = args.pack.items.findIndex(({ dub }) => dub.id === trackId);
    const next = args.pack.items[(index + direction + args.pack.items.length) % args.pack.items.length];
    if (next) { setTrackId(next.dub.id); setTime(0); }
  }
  return <div style={{ width: "100%", maxWidth: "70rem" }}>
    <DubPackCard {...args} nowPlayingId={trackId} activePackId={trackId ? args.pack.id : null}
      isPlaying={playing} currentTimeSeconds={time} durationSeconds={180} volume={volume}
      shuffle={shuffle} repeat={repeat} onShuffleChange={setShuffle} onRepeatChange={setRepeat}
      onVolumeChange={setVolume} onSeek={setTime} onSeekProgress={(progress) => setTime(progress * 180)}
      onPrevious={() => step(-1)} onNext={() => step(1)}
      onPlay={(dub) => { setTrackId(dub.id); setPlaying(trackId === dub.id ? !playing : true); }}
      onPlayAll={(tracks) => { setTrackId(tracks[0]?.id ?? null); setPlaying(true); }}
      onDownload={() => setNotice("Track download requested. Story preview only; no file is transferred.")}
      onOpenPack={() => setNotice(`Open pack requested: ${args.pack.title}.`)}
      onSharePack={args.onSharePack ? () => setNotice(`Share pack requested: ${args.pack.title}.`) : undefined}
      onEditPack={args.onEditPack ? () => setNotice("Edit pack requested.") : undefined}
      onDeletePack={args.onDeletePack ? async () => setNotice("Delete requested. Story fixture is not deleted.") : undefined}
      onDownloadPack={args.onDownloadPack ? async (value) => {
        await args.onDownloadPack?.(value);
        setNotice("Pack download requested. Story preview only; no ZIP is created.");
      } : undefined} />
    <p role="status">{notice || "Interactive UI preview. Playback state is simulated; no audio or API connection."}</p>
  </div>;
}

const meta = {
  title: "Organisms/DubPackCard",
  component: DubPackCard,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: {
    pack, nowPlayingId: null, isPlaying: false, likedDubIds: new Set<string>(),
    onPlay: () => {}, onPlayAll: () => {}, onOpenPack: () => {}, onDownload: () => {},
    onSharePack: () => {}, onDownloadPack: async () => {},
  },
  render: (args) => <PackCardExample key={args.pack.id} {...args} />,
} satisfies Meta<typeof DubPackCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Dub: Story = {};
export const Sample: Story = { args: { pack: { ...pack, kind: "stems-presets", title: "Break Toolkit" } } };
export const Vocal: Story = { args: { pack: { ...pack, kind: "vocal", title: "Vocal Sessions" } } };
export const AList: Story = { args: { pack: { ...pack, distribution: "alist", aListPublic: true } } };
export const Private: Story = {
  args: { pack: { ...pack, distribution: "private" }, onSharePack: undefined },
};
export const Playing: Story = { args: { nowPlayingId: "track-0", isPlaying: true } };
export const Paused: Story = { args: { nowPlayingId: "track-1" } };
export const Draft: Story = { args: { pack: { ...pack, status: "draft" } } };
export const Empty: Story = { args: { pack: { ...pack, status: "draft", items: [], totalBytes: 0 } } };
export const Owner: Story = { args: { currentUsername: "amber", onEditPack: () => {}, onDeletePack: async () => {} } };
export const DownloadPending: Story = {
  args: { onDownloadPack: () => new Promise<void>(() => {}) },
  parameters: { docs: { description: { story: "Click Download Pack to inspect the pending/duplicate-request state." } } },
};
export const DownloadError: Story = {
  args: { onDownloadPack: async () => { throw new Error("Access has changed. Refresh this pack."); } },
};
export const ExpandedPlaylist: Story = {
  play: async ({ canvasElement }) => {
    const toggle = canvasElement.querySelector<HTMLButtonElement>('[aria-label="Show playlist"]');
    if (!toggle) throw new Error("The pack playlist disclosure is missing.");
    toggle.click();
  },
};
export const Mobile: Story = {
  parameters: { viewport: { defaultViewport: "mobile1" } },
  decorators: [(Story) => <div style={{ maxWidth: 320 }}><Story /></div>],
};
export const LightTheme: Story = { decorators: [(Story) => <div data-theme="light"><Story /></div>] };
