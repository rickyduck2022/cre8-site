# SCRUM-43 — Align onboarding tests with the Stems/Presets rename

As a developer, I want the onboarding tests to match the Stems/Presets domain rename so the focused checks pass and later onboarding stories can be verified.

Follow [AGENTS.md](../AGENTS.md) and [the onboarding contract](../docs/onboarding.md). Check existing behaviour first. Only change proven gaps. Change tests only; keep application source, lesson content and the API out of scope.

## Acceptance checks

1. Confirm from the lesson data that the Stems/Presets domain, with the vault id stems-presets-vault, the owned id my-stems-presets and the shared id stems-presets, is the current intended behaviour. List the six currently failing tests and state which still expect the old Samples names.
2. Update only the stale expectations: the collection hash assertions that still expect the old samples hash, and the heading assertion that expects the old Samples vault name. Use the names the application now produces. Keep a legacy samples hash as a starting URL where a test deliberately begins from a legacy link.
3. One failing test reports "Unable to fire a click event - please provide a DOM element" and may not be caused by the rename. Find its real cause before editing. If the rename is not the cause, stop and report the cause instead of changing it.
4. Never loosen an assertion: no regex wildcards, no removed expectations, no skipped tests and no changed timers or fixtures beyond the renamed values. Both suites must pass with no other test touched. Report every change as old value to new value.

## Code and tests

- [Lessons](../apps/web/src/features/onboarding/lessons.ts) defines the Stems/Presets domain. Read it only; do not edit it.
- Update [onboarding tests](../packages/ui/src/AppOnboarding.test.tsx) and [guide tests](../packages/ui/src/organisms/TutorialGuide/TutorialGuide.test.tsx) only for the failing assertions. Use the existing synthetic fixtures. If an expectation cannot be fixed without changing application source, stop and report.

<!-- qwen-source: apps/web/src/features/onboarding/lessons.ts { label: "Stems/Presets", vault: "stems-presets-vault" -->
<!-- qwen-source: packages/ui/src/AppOnboarding.test.tsx launches Help from the real account menu and guides actual collection navigation -->
<!-- qwen-source: packages/ui/src/AppOnboarding.test.tsx offers an explicit recovery when leaving the supported collection -->
<!-- qwen-source: packages/ui/src/AppOnboarding.test.tsx offers stable vault-only quick styles from accessible tracks and published pack members -->
<!-- qwen-source: packages/ui/src/organisms/TutorialGuide/TutorialGuide.test.tsx skips a familiar domain without marking skipped work complete or allowing an old completion timer to advance -->

## Verification

~~~powershell
pnpm.cmd --filter @craft/ui exec vitest run src\organisms\TutorialGuide\TutorialGuide.test.tsx src\AppOnboarding.test.tsx
~~~

Report existing coverage, each changed assertion as old to new, and any unverified checks.