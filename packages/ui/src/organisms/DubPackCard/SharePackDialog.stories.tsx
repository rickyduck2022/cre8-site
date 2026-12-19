import type { Meta, StoryObj } from "@storybook/react";
import { SharePackDialog } from "./SharePackDialog";

const meta = {
  title: "Organisms/SharePackDialog",
  component: SharePackDialog,
  tags: ["autodocs"],
  args: {
    pack: {
      id: "pack-1", title: "Night Sessions", description: "", kind: "dub", status: "published",
      distribution: "worldwide", aListPublic: false, licence: "", ownerUsername: "amber", ownerDisplayName: "Amber",
      items: [], totalBytes: 1200, createdAt: "2026-11-10", updatedAt: "2026-11-10",
    },
    buddies: [
      { id: "friend-1", username: "meladee", displayName: "Meladee", presence: "online", genre: "Jungle", role: "DJ", bio: "", groups: [] },
      { id: "friend-2", username: "holik", displayName: "Holik", presence: "offline", genre: "Jungle", role: "DJ", bio: "", groups: [] },
    ],
    onClose: () => undefined,
    onSend: async () => true,
    onShared: () => undefined,
  },
} satisfies Meta<typeof SharePackDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const PrivatePack: Story = { args: { pack: { ...meta.args.pack, distribution: "private" } } };
