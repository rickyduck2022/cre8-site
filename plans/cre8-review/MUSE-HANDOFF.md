# CRE8 UI implementation handoff to Muse Code

19 December 2026 · base 2297d11 · uncommitted work in progress · do not merge yet

## Start here

Continue the approved implementation in this working tree. Run git status --short first and read AGENTS.md. Inspect git diff before editing. Preserve all unfamiliar edits, especially the pre-existing packages/ui/src/organisms/AudioPlayer/AudioPlayer.tsx volume move (line 281 already has trailing whitespace) and untracked tasks/SCRUM-43.md. Keep the untracked plans/cre8-review directory. No commit, deployment, runtime data, dependency install or server restart requested.

The user insists every existing user journey survives in Simple and Explorer. Messenger must retain both the real app and the supplied HTML preview functionality. Read CRE8-Plan.md sections 03–08 beside this file, CRE8-Evidence.html and CRE8-Boards.html. CRE8-Studio.html demonstrates three journeys only. The approved original reference is C:\Users\PATCHES\Downloads\cre8_dub_vault_full_interactive_app_preview.html. Inspect renderChatThread, selectConv, switchMsgTab, sendChatMessage, sendDemoMedia and unsendMsg. Keep real permissions, never add demo sends. Use tight glow, unchanged media primaries, orange inverted social actions, original organic waveforms and one audio engine. Read docs/developer/frontend.md, product-systems.md, testing.md, architecture.md and docs/packs.md.

## Current implementation

- Button has opt-in social styling. Share, Invite and Add friend consumers changed. Single and pack cards regained missing Open controls wired to existing handlers, Share before Download, ZIP-aware bundle labels, subtle edge lighting. Open uses secondary per brief. Older DubPackCard tests expect primary. Reconcile intent explicitly without weakening tests.
- App.tsx moves single, pack and stem editors to an inline nonblocking native dialog in the main container. Modal.tsx adds page presentation. The underlying view stays mounted while hidden. Navigation minimizes, Resume restores. Explicit Explorer workspace actions keep feature windows. Global type picker remains short. Existing staged-file cleanup stays with StemBundleUpload.
- ActivityWindows and Workspace provide session display. useUploadResults retains results in session mode and keeps legacy 30-second fallback for other callers. useCommunity, PackWorkspace, PackEditor and StemBundleUpload forward display events. Pack retries update the same ID. Uploads stay editor-owned. Simple single progress uses NotificationViewport. Activity supports filters, close/reopen, minimize and clearing finished rows. New tests in ActivityWindows.test.tsx and AppNavigation.test.tsx.
- Messenger retains the original app component, search, friends, groups, existing right-side picker, playback, message permissions and thread controls. Added day separators and social treatment. Parity is unverified.

## Verification and next actions, in order

1. Check .cache/cre8-audit/round2.log and round2.json before running more tests. Ordered tokens, UI, web, admin builds passed. A second full run was launched after fixes. If report missing and no active run, rerun below. Baseline ui.json used pre-existing dist and had 1,249 passing / 93 failing. First implementation after.json had 1,236 passing / 109 failing including 16 extra failures. Compare by suite path and fullName, not totals. The wrapper printed a misleading vitest not found after writing the first complete JSON. Check JSON itself. All local reports are ignored scratch files.
2. First-run regressions involved AppOnboarding, AppOpenPack, AppSimpleMode, SampleVault, semanticTokens and ScrollContainers. Fixes attempted since include restoring tutorial visibility, Explorer dependency windows, page dialog semantics, close labels, avoiding duplicate Simple progress, moving palette mixes and adding scroll containment. Check all again. Never remove an assertion just to turn it green. Full git diff --check only flagged the pre-existing player whitespace. Scoped check passed.
3. Browser-test main editor layout with real rendered shell in both modes. Check sticky collection headers, overflow, hidden background, modal portal targeting, editor focus restoration, keyboard Escape and dirty Back. Confirm Resume stays reachable on a full-height Messenger screen. Test stem discard and failed cleanup, pack creation, staged-file retry, context switching, upload from a thread, tutorial return, mode switching, dragging, docking, workspace persistence and login changes. Check opening another upload never silently replaces changes.
4. Finish activity integration. Validate overlapping toasts, session owner changes, activity focus and announcements, independent live rows, partial failure, clearing while active and collisions with measured player, mobile navigation, Your Circle and short screens. Hidden or dismissed activity must never cancel work. Verify compact trigger and explicit reopen. Keep successful uploads on retry. Finish one summary per batch, editor-backed recovery, actual skipped and blocked events where supported, route-scoped Add / Add Pack, drafts and share handoff. No new transport cancel API is verified. Do not invent cancellation or quotas. Keep valid retry in editor, no parallel queue. Verify role of Simple single progress and notification history.
5. Check every Messenger entry point on desktop/tablet/phone. Verify date markers with older-page insertion, list switching, unread and search, DM/group/archived, invites, new thread, per-thread drafts, send/failure/retry, unsend, message media, withheld access, shared pack open/download/play, upload privately to correct thread, back navigation and keyboard. Preserve existing controls and actual media picker. Verify queue, standalone Open without autoplay, A-List and private styling, search reset, draft isolation and disabled features across all routes. Check contrast and focus in both themes. Browser, listening, end-to-end and live-service tests have not been done.
6. Finish remaining approved phases and specialist docs/Storybook. Add coverage for every new handoff, especially pack progress and account isolation. Report exact remaining failures and manual gaps to the user. Changes are partial.

## Commands from repository root in PowerShell

Node installed in this session was 26.13.0. Use Node 22 if available. The global pnpm wrapper hit ERR_PNPM_LOCKFILE_WRITE_FILE. Use installed 9.15.4 without changing machine configuration.

~~~powershell
$bin = Get-Item "$HOME\AppData\Local\pnpm\package-manager-store\v11\links\@pnpm\exe\9.15.4\*\bin"
if ($bin) { $env:Path = $bin.FullName + ";" + $env:Path }
pnpm.cmd -v
foreach ($pkg in 'tokens','ui','web','admin') {
  pnpm.cmd --filter "@craft/$pkg" build
  if ($LASTEXITCODE) { throw "Build failed for $pkg" }
}
pnpm.cmd --filter @craft/ui exec vitest run --maxWorkers=3 --minWorkers=1 --reporter=json --outputFile=../../.cache/cre8-audit/muse.json
git diff --check
~~~

Compare reports from the repo root, substituting muse.json when appropriate.

~~~powershell
node -e "const f=n=>require('./.cache/cre8-audit/'+n+'.json').testResults.flatMap(s=>s.assertionResults.filter(t=>t.status==='failed').map(t=>s.name+' '+t.fullName)),base=new Set(f('ui')),now=f('round2'); console.log(now.length,now.filter(k=>!base.has(k)))"
~~~

## Files edited by Codex in this implementation

- apps/web/src/app/App.tsx
- apps/web/src/components/AppPlayer.tsx
- apps/web/src/components/CommunityRail.tsx
- apps/web/src/components/PackEditor.tsx
- apps/web/src/components/PackView.tsx
- apps/web/src/components/PackWorkspace.tsx
- apps/web/src/components/StemBundleUpload.tsx
- apps/web/src/hooks/useCommunity.ts
- apps/web/src/hooks/useUploadResults.ts
- packages/ui/src/AppNavigation.test.tsx
- packages/ui/src/atoms/Button/Button.css
- packages/ui/src/atoms/Button/Button.tsx
- packages/ui/src/foundations/MediaPalette.css
- packages/ui/src/molecules/notificationTypes.ts
- packages/ui/src/organisms/DubCard/DubCard.css
- packages/ui/src/organisms/DubCard/DubCard.tsx
- packages/ui/src/organisms/DubPackCard/DubPackCard.tsx
- packages/ui/src/organisms/FriendLookup/FriendLookup.tsx
- packages/ui/src/organisms/GroupConversationDialogs/GroupConversationDialogs.tsx
- packages/ui/src/organisms/InviteCard/InviteCard.tsx
- packages/ui/src/organisms/Modal/Modal.tsx
- packages/ui/src/organisms/NotificationViewport/ActivityWindows.css
- packages/ui/src/organisms/NotificationViewport/ActivityWindows.test.tsx
- packages/ui/src/organisms/NotificationViewport/ActivityWindows.tsx
- packages/ui/src/organisms/NotificationViewport/NotificationViewport.tsx
- packages/ui/src/organisms/ShareDubDialog/ShareDialog.tsx
- packages/ui/src/templates/CommunityPageTemplates.css
- packages/ui/src/templates/MessengerTemplate/MessengerTemplate.css
- packages/ui/src/templates/MessengerTemplate/MessengerTemplate.tsx
- packages/ui/src/workspaces/Workspace/Workspace.css
- packages/ui/src/workspaces/Workspace/Workspace.tsx
