import { Modal } from "../../organisms/Modal/Modal";
import { ReleaseRailProvider, useReleaseRail } from "../ReleaseReview/ReleaseReview";
import type { Meta, StoryObj } from "@storybook/react";
import { DubUploadForm } from "./DubUploadForm";

const meta = {
  title: "Molecules/DubUploadForm",
  component: DubUploadForm,
  args: {
    artists: [{ id: "artist-meladee", name: "Meladee" }],
    onCancel: () => undefined,
    onSubmit: () => undefined,
  },
} satisfies Meta<typeof DubUploadForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

function ReviewRail() {
  const review = useReleaseRail();
  return <div ref={review?.setHost} style={{ overflow: "auto", padding: "var(--spacing-4)", background: "var(--surface-raised)" }} />;
}

export const PageWithReview: Story = {
  render: (args) => <ReleaseRailProvider>
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 19rem", gap: "var(--spacing-4)", height: "42rem" }}>
      <div className="upload-workspace">
        <Modal isOpen presentation="page" hidePageActions title="Add Dub" onClose={args.onCancel}>
          <DubUploadForm {...args} lockMediaKind />
        </Modal>
      </div>
      <ReviewRail />
    </div>
  </ReleaseRailProvider>,
};

export const MobileReview: Story = {
  render: (args) => <div className="upload-workspace" style={{ maxWidth: "25rem", height: "42rem" }}>
    <Modal isOpen presentation="page" hidePageActions title="Add Vocal" onClose={args.onCancel}>
      <DubUploadForm {...args} initialMediaKind="vocal" lockMediaKind />
    </Modal>
  </div>,
};
