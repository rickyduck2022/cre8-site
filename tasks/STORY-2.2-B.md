# SCRUM-16 B — Exclude drafts and empty packs from public results

Parent SCRUM-14 · Story 2.2 · Restrict & Isolate Empty Drafts

As a listener, I want public collections to contain usable releases. As an owner, I still need to recover or delete unfinished packs.

Follow [AGENTS.md](../AGENTS.md) and [the draft contract](../docs/packs.md#draft-validation-and-public-surfaces). Audit existing filters before changing code. This task can run independently of [save validation](STORY-2.2-A.md).

## Acceptance checks

| Synthetic pack | Non-owner public results | Owner management |
| --- | --- | --- |
| Legacy or auto-saved empty draft | Excluded | Recoverable |
| Titled or populated draft | Excluded | Recoverable |
| Published without files or preset ZIP | Excluded | Preserve existing management access |
| Published with a file or a supported preset ZIP | Existing audience rules apply | Preserve access |

1. Check the community snapshot with a non-owner account and an owner account. Keep private owner data separate from public results. Use a repository-aware agent for [server](../apps/api/src/server.mjs) and [snapshot tests](../apps/api/test/packs.test.mjs), outside the local Qwen script's scope.
2. Trace isPublicPack in [mediaCollection](../packages/ui/src/utils/mediaCollection.ts) through [public vault](../packages/ui/src/templates/LatestDubsTemplate/LatestDubsTemplate.tsx), [Full Library](../packages/ui/src/templates/LibraryTemplate/LibraryTemplate.tsx) and [Shared With Me](../packages/ui/src/templates/SharedWithMeTemplate/SharedWithMeTemplate.tsx). Verify exclusion before search and pagination. Preserve owner-only file filters.
3. Exercise the actual query with mixed fixtures in [media tests](../packages/ui/src/utils/mediaCollection.test.ts) and [owner filters](../packages/ui/src/utils/collectionFilters.test.ts). Assert returned IDs including a valid positive control. Fix only demonstrated leaks. Never delete or migrate old drafts.

<!-- qwen-source: packages/ui/src/utils/mediaCollection.ts isPublicPack -->
<!-- qwen-source: packages/ui/src/templates/LatestDubsTemplate/LatestDubsTemplate.tsx isPublicPack( -->
<!-- qwen-source: packages/ui/src/templates/LibraryTemplate/LibraryTemplate.tsx isPublicPack( -->
<!-- qwen-source: packages/ui/src/templates/SharedWithMeTemplate/SharedWithMeTemplate.tsx isPublicPack( -->

## Verification

~~~powershell
node --test apps\api\test\packs.test.mjs
pnpm.cmd --filter @craft/ui exec vitest run src\utils\mediaCollection.test.ts src\utils\collectionFilters.test.ts
~~~

Report each surface checked and any unverified cases for [story sign-off](STORY-2.2-C.md).
