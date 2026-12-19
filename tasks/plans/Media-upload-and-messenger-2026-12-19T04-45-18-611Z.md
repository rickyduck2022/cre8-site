**Objective**: Implement page-specific upload buttons, global header uploader, and Messenger sidebar grouping per story `tasks/Media-upload-and-messenger.md`.

**Current State**: `apps/web/src/app/App.tsx` and `packages/ui/src/AppNavigation.test.tsx` are modified (unfamiliar). These must be preserved.

**Plan**:
1.  **AC1 (Contextual Uploads)**: Identify page title owners (`LatestDubsTemplate`, etc.). Insert contextual buttons beside titles using semantic tokens (`--action-dub`, `--action-vocal`, `--action-stems-presets`). Remove upload shortcuts from sidebar groups. Ensure `canUpload` guards and editor state preservation.
2.  **AC2 (Global Upload)**: Update `AppHeader` to show neutral **+ Upload**. Implement three-option picker (Dubs, Vocals, Stems/Presets) with matching icons/accent colors. Ensure cancel returns focus and preserves drafts/page state.
3.  **AC3 (Messenger Grouping)**: In `createNavigationSections`, move Messenger to a new "Communication" group below media sections. Implement unread badge logic (hide at zero). Preserve deep links/mobile access.
4.  **AC4 & AC5 (Messenger/Responsive)**: Verify `ChatComposer` Send is orange primary, `MessengerTemplate` Share is secondary. Ensure responsive wrapping for new controls. Validate keyboard activation, Escape dismissal, focus return, and contrast/touch targets for Simple/Explorer modes and themes. Check 320px, 390px, and short viewport layouts.
5.  **AC6 (Tests/Docs)**: Update `AppNavigation.test.tsx` to assert contextual buttons in headers (not sidebars) and correct editor opening. Update `AppHeader.test.tsx` for global picker. Verify Messenger badge visibility in `MessengerTemplate.test.tsx`. Add/update `ChatComposer.test.tsx` for Send/Share behavior. Document new entry points.

**Affected Files**:
*   `apps/web/src/app/App.tsx` (Logic/UI changes)
*   `packages/ui/src/templates/MessengerTemplate/MessengerTemplate.tsx` (Sidebar structure)
*   `packages/ui/src/molecules/ChatComposer/ChatComposer.tsx` (Verify Send/Share)
*   `packages/ui/src/AppNavigation.test.tsx` (Test assertions)
*   `packages/ui/src/organisms/AppHeader.test.tsx` (Global upload test)
*   `packages/ui/src/templates/MessengerTemplate.test.tsx` (Badge tests)

**Risks**:
*   Overwriting existing edits in `App.tsx`. *Mitigation*: Diff carefully, preserve unrelated logic.
*   Missing source for page title components (`LatestDubsTemplate`, etc.). *Flag*: Inspect these before editing to ensure correct insertion points.
*   Breaking mobile navigation parity. *Mitigation*: Test both desktop and mobile views explicitly.

**Docs/Tests**:
*   Build order: Tokens, UI, Web, Admin, then App tests.
*   Run: `pnpm.cmd --filter @craft/ui exec vitest run src\AppNavigation.test.tsx src\organisms\AppHeader.test.tsx src\templates\MessengerTemplate.test.tsx src\molecules\ChatComposer.test.tsx`
*   Manual QA: Verify upload context switching, Messenger unread badge, and responsive layouts.

**Missing Evidence**: Source for page title components (`LatestDubsTemplate`, etc.) not provided. Must inspect to identify insertion points.

Awaiting APPROVE PLAN
