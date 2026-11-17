import type { Meta, StoryObj } from "@storybook/react";
import { AccountRecoveryForm } from "./AccountRecoveryForm";

const meta = {
  title: "Molecules/AccountRecoveryForm",
  component: AccountRecoveryForm,
  args: { mode: "forgot-password", onSubmit: async () => undefined, onBack: () => undefined },
} satisfies Meta<typeof AccountRecoveryForm>;
export default meta;
type Story = StoryObj<typeof meta>;
export const ForgotPassword: Story = {};
export const ResendVerification: Story = { args: { mode: "resend-verification" } };
export const ResetPassword: Story = { args: { mode: "reset-password", hasToken: true } };
export const VerifyEmail: Story = { args: { mode: "verify-email", hasToken: true } };
export const MissingToken: Story = { args: { mode: "verify-email" } };
