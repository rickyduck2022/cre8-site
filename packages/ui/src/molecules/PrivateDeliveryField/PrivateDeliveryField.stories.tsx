import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { PrivateDeliveryField, PrivateDeliveryResult } from "./PrivateDeliveryField";
import type { PrivateDeliverySelection } from "../../types/domain";

const meta = { title: "Molecules/Private delivery", component: PrivateDeliveryField,
  args: { title: "Studio sessions", pack: true, buddies: [
    { id: "one", userId: "user-one", username: "amber", displayName: "Amber", presence: "online", genre: "", role: "", bio: "", groups: [] },
    { id: "two", userId: "user-two", username: "ben", displayName: "Ben", presence: "offline", genre: "", role: "", bio: "", groups: [] },
  ], value: { mode: "none" }, onChange: () => {} },
} satisfies Meta<typeof PrivateDeliveryField>;
export default meta;
type Story = StoryObj<typeof meta>;
const interactive: Story["render"] = function Interactive(args) {
  const [value, setValue] = useState<PrivateDeliverySelection>(args.value);
  const [selected, onSelect] = useState<string | null | undefined>(args.bundleGroups?.selected ?? null);
  return <PrivateDeliveryField {...args} value={value} onChange={setValue}
    bundleGroups={args.bundleGroups && { ...args.bundleGroups, selected, onSelect }} />;
};
export const Choices: Story = { render: interactive };
export const SingleTrack: Story = { render: interactive, args: { pack: false, value: { mode: "individual", buddyIds: ["one"] } } };
export const StemBundle: Story = { render: interactive, args: {
  bundleGroups: { options: [{ id: "studio", name: "Studio friends" }], selected: "", onSelect: () => {} },
} };
export const RetryDelivery: Story = { render: () => <PrivateDeliveryResult title="Studio sessions" pending={false} sent={1} failed={1}
  onRetry={() => {}} onDismiss={() => {}} /> };
export const GroupReady: Story = { render: () => <PrivateDeliveryResult title="Studio sessions" groupName="Studio friends" invited={2}
  pending={false} sent={0} failed={0} onRetry={() => {}} onOpen={() => {}} onDismiss={() => {}} /> };
