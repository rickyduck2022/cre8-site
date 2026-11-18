import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { ChevronDown, Download, Folder, MessageCircle } from "@craft/icons";
import { Button } from "../../atoms/Button/Button";
import { CardActions } from "./CardActions";

function ActionsExample({ layout, title }: { layout?: "row" | "grid" | "responsive-grid"; title: string }) {
  const [expanded, setExpanded] = useState(false);
  const [notice, setNotice] = useState("");
  return <>
    <CardActions title={title} label="Pack actions" layout={layout}>
      <Button variant={expanded ? "audio" : "secondary"} leadingIcon={<ChevronDown />} aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>{expanded ? "Hide playlist" : "Show playlist"}</Button>
      <Button variant="primary" leadingIcon={<Folder />} onClick={() => setNotice("Open pack requested.")}>Open pack</Button>
      <Button variant="primary" leadingIcon={<Download />} onClick={() => setNotice("Download requested. Preview only; no ZIP is created.")}>Download Pack</Button>
      <Button variant="primary" leadingIcon={<MessageCircle />} onClick={() => setNotice("Share pack requested.")}>Share pack</Button>
    </CardActions>
    {expanded && <p>Playlist content belongs directly below the action composite.</p>}
    <p role="status">{notice}</p>
  </>;
}

const meta = {
  title: "Molecules/CardActions",
  component: CardActions,
  tags: ["autodocs"],
  args: { title: "Night Sessions", layout: "responsive-grid", children: null },
  render: (args) => <ActionsExample {...args} />,
} satisfies Meta<typeof CardActions>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Responsive: Story = {};
export const NarrowContainer: Story = {
  decorators: [(Story) => <div style={{ maxWidth: 320 }}><Story /></div>],
};
export const RowWithMobileOverflow: Story = { args: { layout: "row" } };
export const TwoColumns: Story = { args: { layout: "grid" } };
