# Fix duplicate drag overlays on Add pages

As a creator, I want one clear drop target so I know exactly where my files will go.

Read AGENTS.md, tasks/Audio-dropzones.md and tasks/prompts/design-quality.md. Preserve current edits. Fix this independently of sidebar styling.

## Reproduce and trace

Drag a local audio file over the page, then across the large plus, label and border of an audio dropzone. Confirm whether both the page-wide prompt and local “Release to add” appear, and check for a stuck overlay after dropping.

- apps/web/src/app/App.tsx registers window dragenter, dragleave, dragover, drop and dragend listeners. Its onEnter currently activates appDropActive for every file drag.
- packages/ui/src/molecules/Dropzone/Dropzone.tsx also activates on dragenter. Its local drop handler stops propagation, so the global drop listener can miss cleanup.
- Inspect MessengerTemplate and any additional drop targets. Keep the existing rules, target-specific copy, styling and permissions.

## Acceptance criteria

1. Outside local targets, preserve the existing eligible global upload or Messenger prompt. Inside a local target, only its own overlay and status announcement appear. No competing backdrop, duplicate text or flicker.
2. Moving from global to local hides an already visible global prompt. Moving back restores the correct prompt. Moving across children or between audio and artwork does not flash the wrong target.
3. Each drop goes to exactly one handler. Invalid, disabled or busy local targets never fall through to global upload or Messenger. Preserve previous selections, metadata, thread and validation feedback.
4. Clear both visual state and drag counters on drop, cancellation, leaving the browser and target unmount. Test a second drag immediately afterwards. Ignore text drags and preserve pack reordering.
5. Keep shared UI independent of app state. Prefer explicit target ownership using the existing dropzone marker or event path. Separate global cleanup from file processing if using capture. CSS hiding alone or stopping dragenter alone is insufficient.

## Verification

Add a failing integration test with real global listeners and the real shared Dropzone mounted together. Assert one visible prompt, one file delivery, zero unintended navigation and no leftover prompt after a local drop. Extend packages/ui/src/molecules/Dropzone/Dropzone.test.tsx as needed. Verify single, pack, artwork, Stems/Presets and Messenger flows in both modes. Check native desktop file drags and touch picker fallback. Follow repository build order, report exact results and flag any unverified paths.
