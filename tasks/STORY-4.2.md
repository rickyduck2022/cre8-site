# Story 4.2 — Enhance Visual Indication of Active Uploads

As a creator, I want unmistakable visual feedback when files are uploading or being dragged into dropzones, so that I know the system is actively processing my upload.

Follow [AGENTS.md](../AGENTS.md) and [the frontend contract](../docs/developer/frontend.md). Use shared semantic tokens only. Preserve keyboard access and desktop/mobile parity. Only change proven gaps.

## Acceptance checks

1. AC1 Upload progress is unmistakable: a fixed toast in the notification viewport stays on screen in every mode while files upload, showing file name, percent and a progress bar, then becomes a success toast that fades or an error toast that waits for a click. It cannot be dismissed mid-upload.
2. AC2 The design system Dropzone and upload progress tokens display a high-contrast border, subtle glow effect, and smooth fade-in transition during drag-over and active upload states.
3. AC3 Visual states clearly distinguish between idle, drag-over, uploading, and complete.
4. AC4 Visual regression tests capture all four Dropzone states and the uploading, complete and failed toasts; animation and border/glow tokens are documented in the design system.

## Code and tests

- [Dropzone](../packages/ui/src/molecules/Dropzone/Dropzone.tsx) owns drag state today; it has no uploading or complete state. Its styles are in [Dropzone.css](../packages/ui/src/molecules/Dropzone/Dropzone.css).
- Semantic tokens live in [theme.css](../packages/tokens/src/theme.css). Add dropzone/upload tokens there; do not hard-code colours in the component.
- Consumers with real upload state: [PackEditor](../apps/web/src/components/PackEditor.tsx) tracks per-file uploading/done rows, and [StemBundleUpload](../apps/web/src/components/StemBundleUpload.tsx) tracks bundle progress.
- Global upload progress lives on the reusable toast: [NotificationToast](../packages/ui/src/molecules/NotificationToast/NotificationToast.tsx) shell, rendered by the notification viewport in every mode. The old page-flow Upload activity section is retired.
- Extend [Dropzone tests](../packages/ui/src/molecules/Dropzone/Dropzone.test.tsx) for all four states. Stories in [Dropzone stories](../packages/ui/src/molecules/Dropzone/Dropzone.stories.tsx) show the states for visual review.

<!-- qwen-source: packages/ui/src/molecules/Dropzone/Dropzone.tsx export function Dropzone -->
<!-- qwen-source: packages/ui/src/molecules/Dropzone/Dropzone.css .dropzone--active -->

## Verification

~~~powershell
pnpm.cmd --filter @craft/tokens build
pnpm.cmd --filter @craft/ui build
pnpm.cmd --filter @craft/ui exec vitest run src\molecules\Dropzone\Dropzone.test.tsx
~~~

Report the four states, the new tokens, test results and any unverified visual checks.
