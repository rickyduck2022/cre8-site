import type { Meta, StoryObj } from "@storybook/react";
import { RadioCard } from "./RadioCard";

const meta = { title: "Molecules/Radio card", component: RadioCard, args: { label: "Keep private" } } satisfies Meta<typeof RadioCard>;
export default meta;

export const Choices: StoryObj<typeof meta> = {
  render: () => <fieldset style={{ display: "grid", gap: "var(--spacing-2)", maxWidth: "24rem" }}>
    <legend>Delivery</legend>
    <RadioCard name="delivery-story" value="private" label="Keep private" description="Do not send messages." defaultChecked />
    <RadioCard name="delivery-story" value="individual" label="Send individually" description="Send a separate message to each friend." />
    <RadioCard name="delivery-story" value="group" label="Send to existing group" disabled />
  </fieldset>,
};
