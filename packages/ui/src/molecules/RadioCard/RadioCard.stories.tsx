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

export const ArtistDomains: StoryObj<typeof meta> = {
  render: () => <fieldset style={{ display: "grid", gap: "var(--spacing-3)", maxWidth: "24rem" }}>
    <legend>Artist type</legend>
    <RadioCard name="artist-story" value="producer" label="Producer" description="Create dubs and tracks." actionDomain="dub" defaultChecked />
    <RadioCard name="artist-story" value="vocalist" label="Vocalist" description="Share vocals and acapellas." actionDomain="vocal" />
  </fieldset>,
};
