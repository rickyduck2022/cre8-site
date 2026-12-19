# Match the CRE8 Studio “Upload a dub” screen

As a creator I want to see what I am adding and who will receive it before I share.

Read AGENTS.md and tasks/prompts/design-quality.md. Open [CRE8-Studio.html](../plans/cre8-review/CRE8-Studio.html), select Dubs → Upload a dub, then try Single, Pack and the selected-file state. Inspect the upload() markup and styles. Use this specific screen as the visual target. Capture the current production screen before editing. Preserve existing work, including any drag overlay fixes.

## What to build

1. **Page header.** Use the compact Back link, small accent-coloured “Create / Dubs” label and “Upload a dub” heading from Studio. Back should identify the actual return destination, including Messenger. Retain the existing back, close, minimize, resume and unsaved-work guards. Avoid duplicate headings and controls.
2. **Two panels.** Recreate the prototype’s wider Release details panel and narrower Review panel, roughly 60/40 where space permits. Align their tops. Match the restrained raised surfaces, fine borders, corner radii and spacing using existing tokens. Stack details then review when the container is narrow, including Explorer windows.
3. **Release details.** Use the compact Single / Pack pills in place of the format dropdown where switching is allowed. Reuse an accessible design-system control with a programmatically selected state. Keep the existing media-type selector where applicable. Respect locked types and recipients. A cancelled switch must leave the previous option, files and edits intact. Do not trigger pack creation on initial render.
4. **Title and audio.** Put the labelled title input above the dashed “Add a track” area as in Studio. Keep the large plus, Browse files, real formats and limits from [Audio-dropzones.md](Audio-dropzones.md). Preserve title autofill, replacement, removal, errors and the single-overlay behaviour. Use “Add your files” for packs where the existing step allows it.
5. **Keep the full form.** Group artist, sharing, tags, tempo, artwork and all other current fields below the primary inputs. Keep required validation visible. Preserve licence, private delivery, ordering, drafts and existing-upload selection in their applicable workflows. Keep existing pack steps.
6. **Live Review.** Adapt the current Release summary into the Studio Review panel. Show the real media type and file count, title, file and artwork state. Recreate the accent-edged destination callout using the actual audience and recipients. Do not infer publication or delivery from file selection. Never show example recipients, simulated data or demo controls.
7. **One submission action.** Use Studio’s media-coloured primary styling on the real action. Keep Share Dub, Cancel and equivalent actions in the existing sticky bottom bar per the latest product requirement. Do not duplicate submission inside Review. Keep the final fields, errors and global player accessible.

## Implementation and checks

Start with apps/web/src/app/App.tsx (upload-choices and editor navigation), packages/ui/src/molecules/DubUploadForm/DubUploadForm.tsx and packages/ui/src/molecules/Molecules.css (workspace and summary). Check apps/web/src/components/Packs.css, PackEditor.tsx and StemBundleUpload.tsx for shared layout. Reuse the existing production handlers and semantic tokens. Do not import prototype CSS or scripts. Keep the private bundle workflow distinct.

Start with Dubs, then apply shared presentation to Vocals, Packs and Stems/Presets where applicable. Compare Studio and production side by side at desktop and phone widths. Verify keyboard selection, dirty switch cancellation, invalid files, private recipients, narrow widths, sticky actions, browser history and Messenger return in Simple and Explorer. Check the existing AppNavigation, AppOnboarding, DubUploadForm, Dropzone and Packs suites against a fresh baseline. Preserve behavioural coverage when changing control semantics. Follow repository build order. Report screenshots, actual results and remaining differences.
