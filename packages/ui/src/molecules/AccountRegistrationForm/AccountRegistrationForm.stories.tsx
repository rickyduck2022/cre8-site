import type { Meta, StoryObj } from "@storybook/react";
import { AccountRegistrationForm } from "./AccountRegistrationForm";

const meta = {
  title: "Molecules/AccountRegistrationForm",
  component: AccountRegistrationForm,
  args: {
    onSubmit: () => undefined,
    onSwitchToSignIn: () => undefined,
  },
} satisfies Meta<typeof AccountRegistrationForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Busy: Story = { args: { isSubmitting: true } };
export const Error: Story = { args: { error: "Account registration is unavailable. Try again later." } };
