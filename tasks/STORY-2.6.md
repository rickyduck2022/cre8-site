# Task: Story 2.6 — Drag-and-Drop Upload in Messenger & Individual Upload UIs

Cross-cutting upload interaction. Follow `AGENTS.md` and the media/upload
contract in `docs/packs.md`. Be concise. Inventory first; do not assume this
feature is missing or duplicate existing drag-and-drop behavior.

## Goal

Users can drop supported files into the relevant Messenger or individual upload
surface and continue through its existing upload/attachment workflow. Use one
shared design-system `Dropzone`, consistent drag-over feedback and validation,
and preserve the same rules and callbacks as the corresponding file picker.

## Scope

In scope for inventory: Messenger conversations; Dub/Vocal audio and artwork;
pack audio and artwork; Stems/Presets audio and preset ZIPs; app-wide drop
routing; and other likely file-upload targets, including profile picture and
cover artwork inputs.

Implementation scope is limited to verified gaps in those surfaces, after the
decisions below. The shared `Dropzone` and global app drop handler already exist
and are in use; extend them only where needed.

Out of scope: changing API upload endpoints, permissions, storage, quota/tier
rules from Story 6.1, or upload/publish lifecycle behavior without approval.
Do not change unrelated pointer-based drag-and-drop such as pack track ordering.
Do not add dependencies or weaken existing assertions.

## Rules that apply (from `AGENTS.md` and `docs/packs.md`)

- Reuse `packages/ui/src/molecules/Dropzone/Dropzone.tsx` and
  `dropzoneFiles.ts`; do not create per-screen drag handlers or duplicate
  validation.
- Accepted types, multiple-file behavior, file counts, and size limits must
  match the target file input and current workflow. Keep server-side checks and
  Story 6.1 quota/tier rules authoritative; client validation is feedback, not
  authorization.
- A drop must use the target's existing callback and state. It must not bypass
  form validation, upload progress, retry-only-failed behavior, recipient/access
  confirmation, or pack licensing requirements. Pack uploads continue through
  the existing Next/review/publish flow unless the user approves a lifecycle
  change.
- Messenger drops must respect the selected conversation, archived/disabled
  state, private-upload rules, and current attachment limits. Prevent a drop
  from being handled both by a local `Dropzone` and the app-wide listener.
- Keep invalid-file and limit errors accessible and consistent. Preserve valid
  files in a mixed valid/invalid drop when that is the existing component
  contract; do not emit duplicate inline errors and notifications.
- Preserve labels, accessible names, keyboard/file-picker behavior, callbacks,
  and responsive/theme conventions. Use semantic tokens and the existing
  drag-over styles; no literal colors or page-local recolors.
- Update the relevant upload contract in `docs/packs.md` if implemented behavior
  changes. Keep the task's proposed, implemented, and verified behavior distinct.

## Confirmed decisions and implementation scope

Phase 1 inventory is complete. The user approved Phase 2 with these constraints:

1. Drops stage files; network uploads remain on the existing submit/Next path.
2. Messenger opens the locked conversation upload form. Dropped audio is queued there and submitted one file at a time; every item remains bound to the captured conversation.
3. Keep the app-wide drop fallback and current domain/no-thread routing. Support audio and preset ZIP drops in the Stems/Presets domain.
4. Include profile picture and cover-banner fields as local drop targets.
5. Align the app-wide and local drag-over feedback using the shared Dropzone visual treatment.
6. Queue all files where the existing surface represents multiple files. A single-file field must report a count/limit issue for extras rather than silently discarding them. Multiple audio files in Dubs/Vocals upload flows switch to a Pack upload with those files staged; normal Pack Details/Next/licensing rules remain in force.

## Step 1 — Inventory only (completed)

The inventory is recorded in the Phase 1 report in chat. No implementation edits
were made during Step 1. Continue only with the approved Phase 2 scope above.

## Step 2 — Implement, test, verify (after approval)

1. Fix only the approved gaps, reusing the shared `Dropzone` and existing
   file-selection/upload callbacks. Keep drag-over state local to the target;
   prevent the global route from duplicating a local drop.
2. Add/update focused tests for `dragenter`, `dragover`, nested `dragleave`,
   `drop`, disabled targets, accepted files, unsupported types, count/size
   limits, mixed valid/invalid files, and file-picker parity as applicable.
   Add integration coverage for Messenger destination/attachment behavior,
   current-domain routing, and each newly covered upload surface. Update
   Storybook examples and `docs/packs.md` only for real contract changes.
3. From repo root, run focused changed tests, then required builds. After shared
   UI changes, follow `AGENTS.md` build order: tokens -> UI -> web -> admin;
   rebuild tokens only if token sources changed. Do not run databases or alter
   API storage.
4. Final report: files changed, exact commands/results, existing behavior left
   unchanged and why, remaining failures, and visual checks not performed.

## Done means

- Every approved target uses the shared `Dropzone`; file-picker and drop paths
  reach the same validation and existing workflow without duplicate handling.
- Unsupported types, counts, and sizes produce accessible standardized
  feedback; valid files follow the approved single/multiple-file behavior.
- Messenger destination/private-delivery behavior and pack Next/retry/licensing
  invariants remain intact unless explicitly changed by approval.
- Tests and required builds pass; Storybook and `docs/packs.md` describe the
  verified behavior. Do not claim visual checks that were not run.

## Existing implementation references (verify before changing)

- Shared component, validation, tests and Storybook:
  `packages/ui/src/molecules/Dropzone/`
- Dub/Vocal audio and artwork: `packages/ui/src/molecules/DubUploadForm/`
- Pack audio and artwork: `apps/web/src/components/PackEditor.tsx`
- Stems/Presets: `apps/web/src/components/StemBundleUpload.tsx`
- Messenger thread: `packages/ui/src/templates/MessengerTemplate/`
- App-wide fallback routing: `apps/web/src/app/App.tsx`
- Profile picture/cover file inputs: `packages/ui/src/molecules/EditProfileForm/`
- Current contract: `docs/packs.md`, “Drag and drop uploads”
