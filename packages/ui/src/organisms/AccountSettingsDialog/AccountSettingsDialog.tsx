import { useState } from "react";
import { AccountSettingsForm, type AccountSettingsFormProps } from "../../molecules/AccountSettingsForm/AccountSettingsForm";
import { Modal } from "../Modal/Modal";

export interface AccountSettingsDialogProps extends Omit<AccountSettingsFormProps, "onBusyChange"> {
  onClose: () => void;
}

export function AccountSettingsDialog({ onClose, ...props }: AccountSettingsDialogProps) {
  const [pending, setPending] = useState(false);
  return <Modal isOpen title="Account settings" closeDisabled={pending} onClose={() => { if (!pending) onClose(); }}>
    <AccountSettingsForm {...props} onBusyChange={setPending} />
  </Modal>;
}
