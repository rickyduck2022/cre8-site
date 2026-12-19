# Story 1.1 — Consolidate and normalize media sharing

As a user, I want one familiar sharing flow for single items and packs so I can share any media type without learning different controls.

## Muse instructions

Follow AGENTS.md and tasks/prompts/01-development.md. Check Git status and preserve unrelated work. Trace the existing flows, briefly plan, then implement, test, review and fix. Do not commit or deploy.

## Acceptance criteria

- **AC1 — One flow.** Use the same design-system ShareDialog for singles, packs and supported Stems/Presets bundles. Match recipient selection, validation, confirmation, pending state, cancellation and focus return on desktop and mobile. Keep wrappers thin. Preserve payload distinctions, permissions, distribution restrictions and existing API contracts. Sharing a pack sends the pack once, never each track separately.
- **AC2 — Success.** After confirmed success, close the dialog and show exactly one standard success notification identifying the media and destination. Prevent duplicate submission.
- **AC3 — Failure.** Handle network failure, invalid recipients, blocked actions and rate limits through the existing accessible error component. Keep the dialog open, retain input, clear pending state and allow correction or retry when permitted. Respect retry delays. Never report success on failure or resend successful deliveries after partial failure.
- **AC4 — Tests and docs.** Exercise both single and pack entry points with synthetic integration fixtures. Verify payload and recipient IDs, successful notification, each failure above, recovery, cancellation and duplicate-submit protection. Document the shared component's single and pack payload examples, callbacks and feedback behaviour.

## Code pointers

1. Inspect [ShareDialog](../packages/ui/src/organisms/ShareDubDialog/ShareDialog.tsx), [ShareDubDialog](../packages/ui/src/organisms/ShareDubDialog/ShareDubDialog.tsx) and [SharePackDialog](../packages/ui/src/organisms/DubPackCard/SharePackDialog.tsx). Reuse existing shared behaviour.
2. Trace both callbacks in [App](../apps/web/src/app/App.tsx). Inspect [PackView](../apps/web/src/components/PackView.tsx) for separate sharing UI. Check card, player and workspace entry points. Preserve Messenger's separate in-thread media picker.
3. Follow the existing notification path to [NotificationToast](../packages/ui/src/molecules/NotificationToast/NotificationToast.tsx). Identify the standard error component before editing. Avoid duplicate feedback from the dialog and its caller.
4. Extend [shared tests](../packages/ui/src/organisms/ShareDubDialog/ShareDialog.test.tsx), [single tests](../packages/ui/src/organisms/ShareDubDialog/ShareDubDialog.test.tsx), [pack tests](../packages/ui/src/organisms/DubPackCard/SharePackDialog.test.tsx) and [pack integration tests](../packages/ui/src/Packs.test.tsx) as applicable. Update [pack guidance](../docs/packs.md) and shared component stories.

## Verification

Build tokens, UI, web and admin in order before app tests. Run focused Vitest suites and git diff --check. Report changed files, results by acceptance criterion, pre-existing failures and outstanding manual checks.
