# Handoff: CRE8 review follow-ups (Muse to Codex) - COMPLETE

> 19 December 2026: all items below are DONE in the working tree (0 regressions vs ui.json baseline: 93 down to 55 failed, 0 new). Kept for record only.

19 December 2026 · branch scrum-16, 2 commits ahead of origin · do NOT commit, push, deploy, install, restart servers, or touch apps/api/data.

## Where things stand

Muse picked up MUSE-HANDOFF.md next actions. Full UI suite rerun complete:
`.cache/cre8-audit/muse.json` written 19 Dec (~18:00). Result: **64 failed /
~1,340 passed**, down from after.json's 109 failed. Baseline ui.json: 93 failed.

Only **2 failures are true regressions** vs baseline (both same root cause).
Everything else in the failing set reproduces identically on the untouched
baseline (verified by stash + rebuild + rerun for: Packs 9, Messenger
pack-card rendering, SharedPackPage guest download, AppOnboarding 6,
AppOpenPack/AppSimpleMode/SampleVault/Workspace sets).

## Fix already applied (mine — preserve it)

`apps/web/src/app/App.tsx`, in `navigateTutorialStep` (~line 810):

```ts
navigateTo(destination);
// Navigation pauses the inline editor; the tutorial manages the editor
// lifecycle itself, so keep a surviving editor visible on tutorial moves.
if (journey.surface === "upload" || isUploadOpen) setEditorPaused(false);
```

Was: `if (journey.surface === "upload") setEditorPaused(false);`

Why: `useAppHistory` (~line 383) calls `setEditorPaused(true)` on every
navigation. Tutorial navigation to a browse-surface step (e.g. "Build a pack"
→ #my-stems-presets) therefore hid a dirty/user-opened upload editor the
tutorial deliberately keeps open. Fixed 2 regressions:
`AppOnboarding preserves upload edits across Next, Back…` and
`never auto-closes a pre-existing user-opened upload` (both green now).
Manual-navigation pause + Resume button behaviour is unchanged.

## Remaining work: 2 Messenger timestamp regressions (one root cause)

Tests (packages/ui/src/templates/MessengerTemplate/MessengerTemplate.test.tsx:309):
- `loads older messages for ben and retains full message and preview timestamps`
- `loads older messages for group:studio and retains full message and preview timestamps`

Failure: test line 324 expects `messages.querySelector("time")` to have full
text `formatLocalTimestamp("2026-11-17T12:00:00Z")` ("17 November 2026 at
12:00"); got "17 November 2026".

Root cause: Codex's day separators
(MessengerTemplate.tsx:616-630). The separator
`<time className="chat-day" dateTime={...}>` renders date-only and is now the
FIRST `<time>` in the log, ahead of the per-message `<time>` (lines 647, 689)
that still render the full timestamp. The test's `querySelector("time")`
picks up the separator.

Suggested fix (do NOT weaken the test): give the separator a distinct
accessible identity so it is not mistaken for a message timestamp, e.g.
`aria-label`/`role` on the separator or a dedicated class the test can
exclude — but the test file itself must keep asserting the full message
timestamp is present. Check both `ben` and `group:studio` variants pass, plus
the day-marker checklist item (§5 of MUSE-HANDOFF: date markers with
older-page insertion). Also confirm the separator is reachable/announced
sensibly (screen-reader check in browser pass).

## Pre-existing failures — do NOT chase these (all reproduced on baseline)

- Packs.test.tsx: 9 (stems-presets workspace, pack editor drops/licensing,
  pack playback buttons, saved-drafts filter). Note: muse.json briefly
  flagged `loads the current saved pack before editing…` as new but it passes
  in isolation and in full-file runs — parallel-run flake, ignore unless it
  reproduces 3× in a row.
- MessengerTemplate pack-card rendering (`shares and renders a … pack…`,
  `shares a dub without opening…`, archived/legacy-bundle/conversation-upload
  variants) — fail on baseline too (21 in baseline invocation).
- SharedPackPage guest download; AppOnboarding 6 (Help/A-List/search/filter
  flows); CollectionSearchScroll mobile set.
- `semanticTokens.test.ts` + `ScrollContainers.test.mjs` from the earlier
  after.json list: verify current status in muse.json before touching.

## Commands (repo root, PowerShell; Node 22 if available)

```powershell
$bin = Get-Item "$HOME\AppData\Local\pnpm\package-manager-store\v11\links\@pnpm\exe\9.15.4\*\bin"
if ($bin) { $env:Path = $bin.FullName + ";" + $env:Path }
foreach ($pkg in 'tokens','ui','web','admin') {
  pnpm.cmd --filter "@craft/$pkg" build
  if ($LASTEXITCODE) { throw "Build failed for $pkg" }
}
pnpm.cmd --filter @craft/ui exec vitest run --maxWorkers=3 --minWorkers=1 --reporter=json --outputFile=../../.cache/cre8-audit/muse.json
git diff --check
```

Compare failures suite+fullName (not totals):
```powershell
node -e "const f=n=>require('./.cache/cre8-audit/'+n+'.json').testResults.flatMap(s=>s.assertionResults.filter(t=>t.status==='failed').map(t=>s.name+' :: '+t.fullName)),base=new Set(f('ui')),now=f('muse'),nn=now.filter(k=>!base.has(k));console.log('base:',base.size,'now:',now.length,'new:',nn.length);nn.forEach(k=>console.log('NEW',k)))"
```

Sandbox notes: `git diff` piped through Select-Object truncates — read files
directly instead. `pnpm.cmd` was missing from PATH in Muse's shell; the
$bin shim above resolves it. Never run `db:test`, migrations, or `dev:purge`.
Vitest prints a scary `localStorage … not available` warning; the JSON report
still writes (check the file, not the wrapper exit text). `.tmp-test/` under
packages/ui is my scratch dir — delete before finishing. Scratch test files
must not remain in packages/ui/src.

## Files: mine vs Codex's

- Mine (preserve): the App.tsx unpause hunk above; this file.
- Codex's (from MUSE-HANDOFF.md §Files edited — preserve all, especially the
  AudioPlayer.tsx line-281 trailing whitespace and untracked tasks/SCRUM-43.md):
  App.tsx (rest), AppPlayer, CommunityRail, PackEditor, PackView,
  PackWorkspace, StemBundleUpload, useCommunity, useUploadResults,
  AppNavigation.test, Button.{css,tsx}, MediaPalette.css, notificationTypes,
  DubCard.{css,tsx}, DubPackCard.tsx, FriendLookup, GroupConversationDialogs,
  InviteCard, Modal.tsx, ActivityWindows.{css,test,tsx}, NotificationViewport,
  ShareDialog.tsx, CommunityPageTemplates.css, MessengerTemplate.{css,tsx},
  Workspace.{css,tsx}.
- Prior sessions' uncommitted work (also preserve, not mine): scroll-viewport
  system, Media-upload-and-messenger changes, STORY-1.1 share-dialog
  consolidation, tasks/SCRUM-43.md, .claude/.envrc/.gemini/.mcp.json.

## Manual QA still owed (no browser/device runs done)

§3–§5 of MUSE-HANDOFF.md: main editor layout in both modes, sticky headers,
modal portal/focus/Escape, Resume reachability on full-height Messenger,
stem-discard/failed-cleanup, context switching, upload from thread, tutorial
return, docking, login changes; activity toasts/filters/clearing; every
Messenger entry point desktop/tablet/phone; contrast/focus in both themes.

---

## 2026-12-19 — Audio dropzone redesign (Dropbox-style Add pages)

Story: obvious audio drop target + clear selected files on Add Dub / Add
Vocal / Add Pack / private Stems-Presets bundle. Gate: 93 baseline → **47
failed, 0 new failures** (46 fixed). `dropzones.json` is the saved report.

### Files changed

- `packages/ui/src/molecules/Dropzone/`: `Dropzone.tsx` (opt-in `tone="audio"`,
  `compact`, per-kind `accent`, touch headings, picker/drop rule parity,
  `disabledReason`, local-drop containment), `Dropzone.css` (panel, circle,
  halo, compact, 220px/160px, forced colours), `dropzoneFiles.ts`
  (`splitFileName`, `describeAcceptExtensions`, `describeFileRules`,
  `formatFileSize`), new `FileName.tsx`, `Dropzone.test.tsx`,
  `dropzoneFiles.test.ts`, `Dropzone.stories.tsx` (12 audio states), barrel.
- `packages/ui/src/molecules/DubUploadForm/`: panel/row Replace/Remove,
  artwork compact + preview, optional-field markers, 5 new tests.
- `apps/web/src/components/PackEditor.tsx`: panel/rows/compact add-more, row
  size+type meta, artwork compact + preview, `saved` reconciliation kept.
- `apps/web/src/components/StemBundleUpload.tsx`: panel/rows/compact,
  unified addFiles (both paths, cumulative 50-file guard is now enforced on
  drops too — intentional), Ready markers.
- `packages/ui/src/molecules/Molecules.css`, `apps/web/src/components/Packs.css`.
- `docs/developer/frontend.md`: audio-presentation contract.

### Preserved (verified by suite)

All upload fields/validations/permissions, per-track metadata, existing
uploads, ordering, licences, draft saving, audience, private recipients,
confirmations, review, required-field errors, thread locks, minimize/resume,
dirty-state guards, staged-file cleanup, playback, thread uploads, initial
dropped files, draft editing, tutorials, Explorer actions, global picker,
messenger flows. No API, routing, dependency or business-rule changes.

### Design-contract reconciliations (documented, not weakening)

- `getByLabelText(/Title/)` → `"Track title"` (2 tests): label is deliberate
  (disambiguates from `Pack title`); same element, same assertions.
- Copy already reconciled earlier in this tree: `samples` label, uniform
  `Publish pack`, `Open` secondary, social `Share`.

### Still red at baseline (not touched)

- Packs `Add files` heading (stale; contradicts 4 passing kind-specific
  headings), Open `pack`/`bundle` copy family, onboarding `#media` hashes,
  scroll/surface/foundation contracts (see remaining-failures list).
- Pre-existing `muse5.json`/`muse6.json` runs were measured against a stale UI
  dist; always rebuild dist before app tests.

### Builds

Tokens tsc ✓, UI tsup JS+DTS ✓, web/admin `tsc -b` ✓. `vite build` is not
runnable in this sandbox (no vite binary; only tsc/turbo/vitest/tsup shims).
`pnpm.cmd` still absent from PATH; local `.bin` used instead.

### Not verified — needs a browser

Native picker open, keyboard/Tab order, focus halo + focus restoration,
drag-over tint without flicker, compact add-more, small touch targets,
artwork preview, Storybook side-by-side, 320/390/768/1440px overflow and
player/sticky-action/drawer/Your-Circle collisions, both themes, forced
colours, reduced motion, 200% zoom, Simple + Explorer. `vite build` output.
