import type { Meta, StoryObj } from "@storybook/react";
import { AudioLines, Disc3, Link, Microphone } from "@craft/icons";
import { ActionMenu } from "./ActionMenu";

const meta = {
  title: "Molecules/ActionMenu",
  component: ActionMenu,
  args: {
    label: "Share",
    icon: <Link />,
    items: [
      { id: "dubs", label: "Dubs", icon: <Disc3 />, mediaKind: "dub" },
      { id: "vocals", label: "Vocals", icon: <Microphone />, mediaKind: "vocal" },
      { id: "stems", label: "Stems/Presets", icon: <AudioLines />, mediaKind: "stems-presets" },
    ],
    onSelect: () => {},
  },
} satisfies Meta<typeof ActionMenu>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Disabled: Story = { args: { disabled: true } };
