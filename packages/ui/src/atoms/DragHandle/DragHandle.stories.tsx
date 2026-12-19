import type { Meta, StoryObj } from "@storybook/react";
import { DragHandle } from "./DragHandle";

const meta = {
  title: "Atoms/DragHandle",
  component: DragHandle,
  tags: ["autodocs"],
  args: { label: "Drag to reorder Night Drive" },
} satisfies Meta<typeof DragHandle>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Disabled: Story = { args: { disabled: true } };
