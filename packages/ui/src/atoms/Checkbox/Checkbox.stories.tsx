import type { Meta, StoryObj } from "@storybook/react";
import { Checkbox } from "./Checkbox";

const meta = { title: "Atoms/Checkbox", component: Checkbox } satisfies Meta<typeof Checkbox>;
export default meta;

export const States: StoryObj<typeof meta> = {
  render: () => <div style={{ display: "grid", gap: "var(--spacing-3)" }}>
    <label><Checkbox /> Unchecked</label>
    <label><Checkbox defaultChecked /> Checked</label>
    <label><Checkbox defaultChecked disabled /> Disabled</label>
  </div>,
};
