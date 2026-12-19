**Objective**: Implement page-specific upload buttons, global header uploader, and Messenger sidebar grouping per story `tasks/Media-upload-and-messenger.md`.

**Current State**: `apps/web/src/app/App.tsx` and `packages/ui/src/AppNavigation.test.tsx` are modified (unfamiliar). These must be preserved.

**Plan**:
1.  **AC1 & AC2 (Uploads)**: In `App.tsx`, add contextual upload buttons to media page headers using existing semantic tokens (`--action-dub`, etc.). Ensure `uploadChooser` logic in the global header supports the three-option picker. Verify `canUpload` guards are respected.
2.  **AC3 (Messenger)**: In `createNavigationSections`, move Messenger to a new "Communication" group below media sections. Implement unread badge logic (hide at zero).
3.  **AC4 & AC5 (Messenger/Responsive)**: Update `MessengerTemplate` and `MobileNavigation` to reflect the new sidebar structure. Ensure responsive wrapping and keyboard accessibility for new controls.
4.  **AC6 (Tests)**: Update `AppNavigation.test.tsx` to verify contextual buttons appear in headers, not sidebars. Update `AppHeader.test.tsx` for the global picker. Verify Messenger badge visibility.

**Affected Files**:
*   `apps/web/src/app/App.tsx` (Logic/UI changes)
*   `packages/ui/src/templates/MessengerTemplate/MessengerTemplate.tsx` (Sidebar structure)
*   `packages/ui/src/organisms/MobileNavigation/MobileNavigation.tsx` (Mobile layout)
*   `packages/ui/src/AppNavigation.test.tsx` (Test assertions)
*   `packages/ui/src/organisms/AppHeader/AppHeader.test.tsx` (Global upload test)

**Risks**:
*   Overwriting existing edits in `App.tsx`. *Mitigation*: Diff carefully, preserve unrelated logic.
*   Breaking mobile navigation parity. *Mitigation*: Test both desktop and mobile views.

**Docs/Tests**:
*   Run: `pnpm.cmd --filter @craft/ui exec vitest run src\AppNavigation.test.tsx src\organisms\AppHeader\AppHeader.test.tsx src\organisms\MobileNavigation\MobileNavigation.test.tsx src\templates\MessengerTemplate\MessengerTemplate.test.tsx`
*   Manual QA: Verify upload context switching and Messenger unread badge.

**Missing Evidence**: None critical, but `MobileNavigation.tsx` source not provided; rely on test expectations and standard patterns.

Awaiting APPROVE PLAN
