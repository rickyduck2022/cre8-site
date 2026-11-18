import { DismissibleNotice } from "@craft/ui";

export function DemoModeNotice() {
  return (
    <DismissibleNotice label="local backend notice" storageKey="cre8:local-backend-notice-dismissed">
      <strong>Local backend</strong> — community changes are saved on this
      development server. Both local artist accounts are available.
    </DismissibleNotice>
  );
}
