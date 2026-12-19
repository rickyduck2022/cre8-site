# SCRUM-16 C — Disable sharing for drafts and document the rules

Parent SCRUM-14 · Story 2.2 · Restrict & Isolate Empty Drafts

As a creator, I want unfinished packs protected from accidental sharing, including older auto-saved drafts.

Follow [AGENTS.md](../AGENTS.md). Check existing guards first. Complete sign-off after [save validation](STORY-2.2-A.md) and [public visibility](STORY-2.2-B.md).

## Acceptance checks

1. Trace canSharePack in [SharePackDialog](../packages/ui/src/organisms/DubPackCard/SharePackDialog.tsx), [DubPackCard](../packages/ui/src/organisms/DubPackCard/DubPackCard.tsx) and [App](../apps/web/src/app/App.tsx). Check card actions, the active pack, Messenger choices and an already-open dialog.
2. For empty drafts, populated drafts and empty published packs, disable rendered Share controls and exclude invalid picker entries. Mouse and keyboard must never invoke a share callback. Recheck eligibility if a selected pack becomes invalid. Preserve valid sharing and audience restrictions.
3. Verify direct requests cannot bypass eligibility in [server](../apps/api/src/server.mjs) with [isolated API tests](../apps/api/test/packs.test.mjs). Assign this check to a repository-aware agent because local Qwen excludes API sources.
4. Extend [card tests](../packages/ui/src/organisms/DubPackCard/DubPackCard.test.tsx) and [sharing tests](../packages/ui/src/organisms/DubPackCard/SharePackDialog.test.tsx) for missing cases. Include an eligible published pack as a positive control.
5. Reconcile [draft validation and public surfaces](../docs/packs.md#draft-validation-and-public-surfaces) with verified behaviour. Cover title-only saves, publishing, legacy records, private recovery and sharing. Avoid duplicating the existing section.

<!-- qwen-source: packages/ui/src/organisms/DubPackCard/SharePackDialog.tsx canSharePack -->
<!-- qwen-source: apps/web/src/app/App.tsx beginSharingPack -->
<!-- qwen-source: apps/web/src/app/App.tsx shareablePacks= -->

## Verification

~~~powershell
pnpm.cmd --filter @craft/ui exec vitest run src\organisms\DubPackCard\DubPackCard.test.tsx src\organisms\DubPackCard\SharePackDialog.test.tsx
node --test apps\api\test\packs.test.mjs
git diff --check
~~~

Report save errors, public queries, sharing and documentation separately with test results. Mark unrun checks unverified. Do not close SCRUM-16 based on a proposed patch alone.
