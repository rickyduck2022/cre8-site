import type { Meta, StoryObj } from "@storybook/react";
import { LibraryTemplate } from "./LibraryTemplate";
import type { DubPack } from "../../types/domain";

const meta = {
  title: "Templates/LibraryTemplate",
  component: LibraryTemplate,
  args: {
    downloads: [{
      downloadedAt: "2026-11-02T12:00:00.000Z",
      dub: {
        id: "dub-library", title: "Night Drive", artist: "Amber", uploader: "amber",
        uploaderDisplayName: "Amber", uploadedAt: "2026-11-01T12:00:00.000Z", bpm: 174,
        genre: "Jungle, Rollers", tags: ["Jungle", "Rollers"], duration: "03:30",
        likes: 2, downloads: 12, artwork: "whitelabel", message: "Fresh from the studio.",
      },
    }],
    onDownload: () => undefined,
    onPlay: () => undefined,
  },
} satisfies Meta<typeof LibraryTemplate>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Populated: Story = {};
export const Empty: Story = { args: { downloads: [] } };

const saved = meta.args.downloads[0].dub;
const release: DubPack = { id: "saved-pack", title: "Partly Saved Sessions", description: "", kind: "dub",
  status: "published", distribution: "worldwide", aListPublic: false, licence: "Original works",
  ownerUsername: "amber", ownerDisplayName: "Amber", createdAt: saved.uploadedAt, updatedAt: saved.uploadedAt, totalBytes: 0,
  items: [{ dub: saved }, { dub: { ...saved, id: "not-saved", title: "Not Yet Saved" } }] };
export const SavedPackMembers: Story = {
  args: { vaultKind: "dub", tracks: [saved], packs: [release], onPlayPack: () => {}, onOpenPack: () => {} },
};
