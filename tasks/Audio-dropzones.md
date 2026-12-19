# Redesign audio dropzones on CRE8 Add pages

As a creator, I want an obvious place to add audio and a clear view of my chosen files, so I can check and correct them before publishing or sharing.

## Visual brief

Give the Add page a Dropbox-style empty state with CRE8 character. Make a **large +** the focal point. Once files arrive, give that space back to the editor.

- **Shape** — Full column width, rounded corners, a fine dashed outline and a subtly inset surface. Aim for 220px tall on desktop and 160px on phones. Allow height to grow when text wraps.
- **Focal point** — Centre a fine-line 36px plus in a 64px softly tinted circle. Use cyan for Dubs, violet for Vocals and green for Stems/Presets. Keep the plus decorative inside one labelled file control.
- **Hierarchy** — Below the plus, use one strong heading, a visibly actionable **Browse files** label and a compact line of supported formats and limits. Avoid competing buttons and duplicate native input chrome.
- **Feedback** — Quiet at rest. Brighten the outline and give the plus a tight 4px halo on hover or focus. Preserve a clear keyboard outline. On file drag, tint the surface and show **Release to add** without moving surrounding fields. No pulsing.
- **Artwork** — Keep the optional artwork picker smaller and visually secondary, with its own image preview and validation.

| Entry point | Desktop heading | Touch-first heading |
| --- | --- | --- |
| Add Dub | Drop your dub here | Choose your dub |
| Add Vocals | Drop your vocal here | Choose your vocal |
| Add Pack | Drop audio files here | Choose audio files |
| Private Stems/Presets bundle | Drop stems or preset ZIPs here | Choose stems or preset ZIPs |

Derive guidance from the active file rules. Only advertise ZIPs where supported. The private bundle currently accepts up to 50 files, 100 MB each and 500 MB combined. Keep these limits specific to that workflow.

## Acceptance criteria

### AC1 — One obvious action

Clicking or tapping anywhere in the empty panel opens the native picker exactly once. Provide one keyboard-accessible control. Dragging over nested elements causes no flicker. A local drop cannot also open the global uploader. Leaving, dropping or cancelling restores the correct prior state. Ignore non-file drags.

### AC2 — Compact selected state

Replace the large empty panel with a file row or list. Show filename, type, readable size and status. Preserve the extension when shortening long names and expose the full name accessibly. Show **Replace** and **Remove** for singles where permitted. Batches retain a compact **+ Add more files** target, count, combined size and individual removal. Keep row actions outside the picker trigger. Preserve drop support after selection.

### AC3 — No lost work

Picker and drop enforce identical type, count, size and permission rules. Name rejected files, explain why and give a next step. Preserve earlier valid files and entered metadata after invalid replacement or cancellation. Respect existing mixed-batch rules. Support same-file reselection after removal. Keep empty-title autofill and never overwrite a manually entered title. Disabled and busy targets explain why adding is unavailable.

### AC4 — Honest transfer feedback

Show **Ready** after selection. Keep the existing upload timing. Selection never publishes, sends or starts playback. Use actual progress and distinguish transferring, processing, saved and delivered. Keep retry with the existing owner. A saved private bundle with failed delivery retries sending without uploading again. Avoid duplicate toasts, parallel queues and unsupported cancellation controls.

### AC5 — Preserve all journeys

Retain artwork, per-track metadata, existing uploads, ordering, licences, draft saving, audience, private recipients, confirmations and review. Keep required fields and errors discoverable. Verify contextual Add, global Upload, owned collections, Messenger private upload, initial dropped files, draft editing, tutorials and Explorer workspace actions. Preserve thread locks, minimize/resume, dirty-state guards, staged-file cleanup and playback. Other dropzones keep their current behaviour.

### AC6 — Accessibility and responsive layout

Support keyboard and touch without dragging. Restore logical focus after cancellation or removal. Associate instructions and errors with the input. Announce meaningful state changes without reading every percentage. Aim for 44px touch targets. Check both themes, forced colours, reduced motion and 200% zoom. At 320, 390, 768 and 1440px verify no horizontal overflow or collisions with the player, sticky actions, activity drawer or Your Circle.

## Implementation and verification

Follow [AGENTS.md](../AGENTS.md), [frontend](../docs/developer/frontend.md), [packs](../docs/packs.md) and [testing](../docs/developer/testing.md). Preserve unrelated edits.

1. Extend [Dropzone](../packages/ui/src/molecules/Dropzone/Dropzone.tsx) and [its CSS](../packages/ui/src/molecules/Dropzone/Dropzone.css) with an opt-in audio presentation. Reuse [file rules](../packages/ui/src/molecules/Dropzone/dropzoneFiles.ts), existing icons and semantic tokens. Keep file ownership in the forms.
2. Apply first to [DubUploadForm](../packages/ui/src/molecules/DubUploadForm/DubUploadForm.tsx), then [PackEditor](../apps/web/src/components/PackEditor.tsx) and [StemBundleUpload](../apps/web/src/components/StemBundleUpload.tsx). Check [App](../apps/web/src/app/App.tsx) global drag handling. No API, dependency, routing or business-rule changes.
3. Extend [Storybook](../packages/ui/src/molecules/Dropzone/Dropzone.stories.tsx) with empty, focus, drag-over, selected, batch, busy, complete, rejected, partial failure and restricted examples. Show all media accents and narrow layouts. Review empty and populated states side by side.
4. Extend [Dropzone tests](../packages/ui/src/molecules/Dropzone/Dropzone.test.tsx), [file rule tests](../packages/ui/src/molecules/Dropzone/dropzoneFiles.test.ts), [single upload tests](../packages/ui/src/molecules/DubUploadForm/DubUploadForm.test.tsx) and [pack tests](../packages/ui/src/Packs.test.tsx). Use synthetic files. Cover AC1–AC5, including same-file reselection and failed private delivery.
5. Establish a focused baseline. The saved Muse report contains two single-upload failures locating Title and nine pack failures. Diagnose relevant failures before changing selectors. Never weaken assertions. Build tokens, UI, web and admin in order before app tests. Verify native picker, keyboard and drag interactions in a browser in Simple and Explorer. Update frontend documentation and report remaining gaps.
