import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { DubCard } from "./DubCard";
import { DubPackIdentity } from "../DubPackCard/DubPackCard";
import { DubPackStatistics } from "../DubPackCard/DubPackStatistics";
import { PackPlaybackButton } from "../../molecules/PackPlaybackButton/PackPlaybackButton";
import { Button } from "../../atoms/Button/Button";
import { CardActions } from "../../molecules/CardActions/CardActions";
import type { DubPack } from "../../types/domain";

const pack: DubPack = {
  id: "archive", title: "Studio draft", description: "", kind: "stems-presets", status: "draft",
  distribution: "private", aListPublic: false, licence: "Original productions.",
  ownerUsername: "amber", ownerDisplayName: "Amber", totalBytes: 120000,
  createdAt: "2026-01-01", updatedAt: "2026-01-01",
  items: [{ dub: {
    id: "break", title: "Break slice", artist: "Amber", uploader: "amber", uploaderDisplayName: "Amber",
    uploadedAt: "2026-01-01", duration: "00:20", bpm: 174, genre: "Jungle", likes: 0, downloads: 0,
    artwork: "", message: "", mediaKind: "stems-presets",
  } }],
};

function ArchiveExample() {
  const [playing, setPlaying] = useState(false);
  const [notice, setNotice] = useState("");
  return <div style={{ maxWidth: 480 }}>
    <DubCard variant="collection" mediaKind={pack.kind} distribution={pack.distribution}
      label="Stems/Presets Bundle: Studio draft" header={<DubPackIdentity pack={pack} compact />}
      playbackLabel="Studio draft playback controls"
      actions={<>
        <PackPlaybackButton kind="stems-presets" fullWidth playing={playing} onClick={() => setPlaying(!playing)} />
        <CardActions title={pack.title} layout="grid">
          <Button variant="secondary" onClick={() => setNotice("Selected file addition requested.")}>Add selected sample</Button>
          <Button onClick={() => setNotice("Open pack requested.")}>Open pack</Button>
        </CardActions>
      </>}>
      <DubPackStatistics pack={pack} />
      <p role="status">{notice || "Owner-only draft preview composition. No audio or API connection."}</p>
    </DubCard>
  </div>;
}

const meta = {
  title: "Organisms/DubCard",
  component: DubCard,
  tags: ["autodocs"],
  args: {
    variant: "collection", mediaKind: pack.kind, distribution: pack.distribution,
    label: "Stems/Presets Bundle: Studio draft", header: <DubPackIdentity pack={pack} compact />,
    actions: null, playbackLabel: "Studio draft playback controls",
  },
} satisfies Meta<typeof DubCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const OwnedArchiveComposition: Story = { render: () => <ArchiveExample /> };
