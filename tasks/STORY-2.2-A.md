# SCRUM-16 A — Validate Save draft and correct the error message

Parent SCRUM-14 · Story 2.2 · Restrict & Isolate Empty Drafts

As a creator, I want a clear error when saving a blank pack so I can correct it without losing my work.

Follow [AGENTS.md](../AGENTS.md) and [the draft contract](../docs/packs.md#draft-validation-and-public-surfaces). Check existing behaviour first. Only change proven gaps. Keep workspace drafts out of scope.

## Acceptance checks

1. Save a pack with whitespace for a title and no files. Show the standard form alert and invalid title state. Preserve edits and send no save request.
2. With files but no title, show the title error. With a title and no files, allow the first draft save so files can be added later. Keep publication requirements intact.
3. Correct the misleading file requirement in both error messages. Suggested copy is “Empty drafts cannot be saved. Enter a pack title to continue.” Confirm the invalid state clears after correction.
4. Verify direct PATCH rejects a blank draft with HTTP 400 and leaves persisted state unchanged. Check whether creation allocates a private placeholder before changing that path.

## Code and tests

- [PackEditor](../apps/web/src/components/PackEditor.tsx) handles Save draft, alert and title validity. [Service](../apps/web/src/services/packs.ts) owns packDraftSaveError.
- [Server](../apps/api/src/server.mjs) handles PATCH /api/packs/:id. Use a repository-aware agent for API work. The local Qwen script excludes API sources.
- Extend [service tests](../packages/ui/src/packsService.test.ts), [editor tests](../packages/ui/src/Packs.test.tsx) and [API tests](../apps/api/test/packs.test.mjs) only for missing assertions. Use isolated synthetic fixtures.

<!-- qwen-source: apps/web/src/services/packs.ts export function packDraftSaveError -->
<!-- qwen-source: apps/web/src/components/PackEditor.tsx const draftError -->
<!-- qwen-source: packages/ui/src/Packs.test.tsx blocks saving a completely empty draft -->

## Verification

~~~powershell
pnpm.cmd --filter @craft/ui exec vitest run src\packsService.test.ts src\Packs.test.tsx
node --test apps\api\test\packs.test.mjs
~~~

Report existing coverage, changes and any unverified API checks. Continue with [public visibility](STORY-2.2-B.md) and [sharing](STORY-2.2-C.md).
