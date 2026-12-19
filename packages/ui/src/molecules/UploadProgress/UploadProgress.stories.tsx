import type { Meta, StoryObj } from "@storybook/react";
import { UploadProgress } from "./UploadProgress";
import { UploadToast } from "../NotificationToast/UploadToast";

const meta = {
  title: "Molecules/UploadProgress",
  component: UploadProgress,
  args: {
    progress: {
      phase: "uploading",
      fileName: "late-night-dub.wav",
      progress: 64,
    },
  },
} satisfies Meta<typeof UploadProgress>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Uploading: Story = {};

export const Publishing: Story = {
  args: {
    progress: { phase: "publishing", fileName: "", progress: 100 },
  },
};

export const ToastUploading: Story = {
  render: () => (
    <UploadToast
      progress={{ phase: "uploading", fileName: "late-night-dub.wav", progress: 64 }}
      onDismissResult={() => {}}
    />
  ),
};

export const ToastComplete: Story = {
  render: () => (
    <UploadToast
      results={[{ id: "one", message: "Uploaded late-night-dub.wav", type: "success" }]}
      onDismissResult={() => {}}
    />
  ),
};

export const ToastFailed: Story = {
  render: () => (
    <UploadToast
      results={[{ id: "one", message: "Upload failed. Check your connection and try again.", type: "error" }]}
      onDismissResult={() => {}}
    />
  ),
};
