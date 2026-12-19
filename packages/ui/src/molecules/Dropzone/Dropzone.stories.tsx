import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { AUDIO_ACCEPT, MAX_AUDIO_BYTES } from "./dropzoneFiles";
import { Dropzone } from "./Dropzone";

function Example() {
  const [names, setNames] = useState<string[]>([]);
  return (
    <div style={{ maxWidth: 420 }}>
      <Dropzone
        label="Drop audio files to add them"
        hint="Drag WAV, MP3, OGG, M4A, AAC, FLAC or WebM files here, up to 100 MB each."
        accept={AUDIO_ACCEPT.split(",")}
        maxSizeBytes={MAX_AUDIO_BYTES}
        onFiles={(files) => setNames((current) => [...current, ...files.map((file) => file.name)])}
      >
        <p style={{ border: "1px solid var(--border-default)", borderRadius: 8, padding: 16 }}>
          Audio upload area (the file input or form content goes here)
        </p>
      </Dropzone>
      {names.length > 0 && <p role="status">Added: {names.join(", ")}</p>}
    </div>
  );
}

const meta = {
  title: "Molecules/Dropzone",
  component: Dropzone,
  tags: ["autodocs"],
  args: { label: "Drop files here", onFiles: () => {}, children: null },
  render: () => <Example />,
} satisfies Meta<typeof Dropzone>;
export default meta;
type Story = StoryObj<typeof meta>;

export const AudioUpload: Story = {};
export const Uploading: Story = {
  render: () => (
    <Dropzone label="Drop audio files" status="uploading" onFiles={() => {}}>
      <p>Uploading… the border and glow show the system is busy.</p>
    </Dropzone>
  ),
};
export const Complete: Story = {
  render: () => (
    <Dropzone label="Drop audio files" status="complete" onFiles={() => {}}>
      <p>Upload complete. The success border confirms it finished.</p>
    </Dropzone>
  ),
};
export const Disabled: Story = {
  render: () => (
    <Dropzone label="Drop audio files" disabled onFiles={() => {}}>
      <p>Uploads are disabled while saving.</p>
    </Dropzone>
  ),
};
