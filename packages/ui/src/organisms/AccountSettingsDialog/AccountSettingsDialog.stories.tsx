import type { Meta, StoryObj } from "@storybook/react";
import { AccountSettingsDialog } from "./AccountSettingsDialog";

const meta = {
  title: "Organisms/AccountSettingsDialog",
  component: AccountSettingsDialog,
  args: {
    account: { email: "member@example.test", pendingEmail: null, emailVerified: false, isArtist: false, artistType: null, canUpload: false, canOptOut: true },
    onUpdate: async () => undefined,
    onResend: async () => undefined,
    onClose: () => undefined,
  },
} satisfies Meta<typeof AccountSettingsDialog>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Member: Story = {};
export const UnverifiedArtist: Story = { args: { account: { ...meta.args.account, isArtist: true, artistType: "vocalist" } } };
export const LegacyArtist: Story = { args: { account: { ...meta.args.account, email: null, isArtist: true, canUpload: true, canOptOut: false } } };
export const PendingEmail: Story = { args: { account: { ...meta.args.account, emailVerified: true, pendingEmail: "new@example.test" } } };
