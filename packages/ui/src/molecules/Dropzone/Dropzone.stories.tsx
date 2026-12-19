import { useEffect, useRef, useState } from "react";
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

function audioDragTransfer(names: string[]) {
  const transfer = new DataTransfer();
  for (const name of names) transfer.items.add(new File(["audio"], name, { type: "audio/wav" }));
  return transfer;
}

export const AudioEmptyDub: Story = {
  render: () => (
    <Dropzone tone="audio" accent="dub" label="Drop an audio file to upload it"
      heading="Drop your dub here" touchHeading="Choose your dub"
      accept={AUDIO_ACCEPT.split(",")} maxSizeBytes={MAX_AUDIO_BYTES}
      inputLabel="Upload audio file" onFiles={() => {}} />
  ),
};

export const AudioEmptyVocal: Story = {
  render: () => (
    <Dropzone tone="audio" accent="vocal" label="Drop an audio file to upload it"
      heading="Drop your vocal here" touchHeading="Choose your vocal"
      accept={AUDIO_ACCEPT.split(",")} maxSizeBytes={MAX_AUDIO_BYTES}
      inputLabel="Upload audio file" onFiles={() => {}} />
  ),
};

export const AudioEmptyStems: Story = {
  render: () => (
    <Dropzone tone="audio" accent="stems-presets" label="Drop audio stems or preset ZIPs to add them"
      heading="Drop stems or preset ZIPs here" touchHeading="Choose stems or preset ZIPs"
      accept={[...AUDIO_ACCEPT.split(","), ".zip"]} maxFiles={50} maxSizeBytes={MAX_AUDIO_BYTES}
      totalLabel="500 MB combined" inputLabel="Upload stems or preset ZIPs" onFiles={() => {}} />
  ),
};

export const AudioNarrow: Story = {
  render: () => (
    <div style={{ maxWidth: 320 }}>
      <Dropzone tone="audio" accent="dub" label="Drop an audio file to upload it"
        heading="Drop your dub here" accept={AUDIO_ACCEPT.split(",")} maxSizeBytes={MAX_AUDIO_BYTES}
        inputLabel="Upload audio file" onFiles={() => {}} />
    </div>
  ),
};

function FocusAudio() {
  useEffect(() => {
    document.querySelector(".dropzone-audio__input")?.focus?.();
  }, []);
  return (
    <Dropzone tone="audio" accent="vocal" label="Drop an audio file to upload it"
      heading="Drop your vocal here" accept={AUDIO_ACCEPT.split(",")} maxSizeBytes={MAX_AUDIO_BYTES}
      inputLabel="Upload audio file" onFiles={() => {}} />
  );
}

export const AudioFocus: Story = {
  render: () => <FocusAudio />,
};

function DragOverAudio() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const zone = ref.current?.querySelector(".dropzone");
    zone?.dispatchEvent(new DragEvent("dragenter", { bubbles: true, dataTransfer: audioDragTransfer(["demo.wav"]) }));
  }, []);
  return (
    <div ref={ref}>
      <Dropzone tone="audio" accent="dub" label="Drop an audio file to upload it"
        heading="Drop your dub here" dropActiveLabel="Release to add"
        accept={AUDIO_ACCEPT.split(",")} maxSizeBytes={MAX_AUDIO_BYTES}
        inputLabel="Upload audio file" onFiles={() => {}} />
    </div>
  );
}

export const AudioDragOver: Story = {
  render: () => <DragOverAudio />,
};

function SelectedAudio() {
  const [files, setFiles] = useState(() => [new File(["audio"], "first-take.wav", { type: "audio/wav" })]);
  return (
    <>
      <ul aria-label="Selected files">
        {files.map((file) => (
          <li key={file.name}>{file.name} <button type="button" onClick={() => setFiles(files.filter((entry) => entry !== file))}>Remove</button></li>
        ))}
      </ul>
      <Dropzone tone="audio" compact accent="dub" label="Drop an audio file to upload it"
        browseLabel="Add more files" accept={AUDIO_ACCEPT.split(",")} maxSizeBytes={MAX_AUDIO_BYTES}
        inputLabel="Upload audio file" onFiles={(added) => setFiles([...files, ...added])} />
    </>
  );
}

export const AudioSelectedBatch: Story = {
  render: () => <SelectedAudio />,
};

function RejectedAudio() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const zone = ref.current?.querySelector(".dropzone");
    if (!zone) return;
    const transfer = new DataTransfer();
    transfer.items.add(new File(["x"], "notes.txt", { type: "text/plain" }));
    zone.dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer: transfer }));
  }, []);
  return (
    <div ref={ref}>
      <Dropzone tone="audio" accent="dub" label="Drop an audio file to upload it"
        heading="Drop your dub here" accept={AUDIO_ACCEPT.split(",")} maxSizeBytes={MAX_AUDIO_BYTES}
        inputLabel="Upload audio file" onFiles={() => {}} />
    </div>
  );
}

export const AudioRejected: Story = {
  render: () => <RejectedAudio />,
};

export const AudioUploading: Story = {
  render: () => (
    <Dropzone tone="audio" accent="stems-presets" label="Drop audio stems or preset ZIPs to add them"
      heading="Drop stems or preset ZIPs here" status="uploading"
      accept={[...AUDIO_ACCEPT.split(","), ".zip"]} maxFiles={50} maxSizeBytes={MAX_AUDIO_BYTES}
      totalLabel="500 MB combined" inputLabel="Upload stems or preset ZIPs" onFiles={() => {}} />
  ),
};

export const AudioComplete: Story = {
  render: () => (
    <Dropzone tone="audio" accent="vocal" label="Drop an audio file to upload it"
      heading="Drop your vocal here" status="complete"
      accept={AUDIO_ACCEPT.split(",")} maxSizeBytes={MAX_AUDIO_BYTES}
      inputLabel="Upload audio file" onFiles={() => {}} />
  ),
};

export const AudioRestricted: Story = {
  render: () => (
    <Dropzone tone="audio" accent="dub" label="Drop an audio file to upload it"
      heading="Drop your dub here" disabled disabledReason="Uploading your release…"
      accept={AUDIO_ACCEPT.split(",")} maxSizeBytes={MAX_AUDIO_BYTES}
      inputLabel="Upload audio file" onFiles={() => {}} />
  ),
};
