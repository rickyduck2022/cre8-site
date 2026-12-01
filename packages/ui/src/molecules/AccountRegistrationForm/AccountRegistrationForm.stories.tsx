import type { Meta, StoryObj } from "@storybook/react";
import { AccountRegistrationForm } from "./AccountRegistrationForm";

const meta = {
  title: "Molecules/AccountRegistrationForm",
  component: AccountRegistrationForm,
  parameters: {
    docs: {
      description: {
        component: "Artist access is an optional hero choice using the shared Checkbox. It reveals Producer/Vocalist radio cards; Producer is selected by default. The saved choice sets the public role and starts the corresponding onboarding, without changing upload permissions or requiring email verification.",
      },
    },
  },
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
