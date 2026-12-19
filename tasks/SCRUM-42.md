# SCRUM-42 — Close the tutorial from an icon next to Minimize

As a user, I want a Close icon next to the Hide guide control on the tutorial so I can close it in one click whenever it gets in my way.

Follow [AGENTS.md](../AGENTS.md) and [the onboarding contract](../docs/onboarding.md). Check existing behaviour first, including what Skip lesson and the existing open and close path already do. Only change proven gaps. Keep Get started, Not now, Skip step, Skip journey, lesson content and the spotlight component out of scope.

## Acceptance checks

1. Show an icon-only Close button beside the Hide guide / Show guide button in the tutorial header, in both the expanded and collapsed states, on desktop and mobile. Use the same Button component, the shared close icon from the icons package and the accessible name "Close tutorial", with visible focus, the minimum touch target size and keyboard operation.
2. Clicking Close ends the current lesson the way Skip lesson does: cancel any pending automatic navigation or completion timer, clear the active step so the spotlight and highlights disappear, and mark nothing complete. Then close the guide through the existing open and close path. Leave no control blocked or hidden, return focus to the previously focused element and show no confirmation.
3. Add no new persistence. Close must not call the dismiss or complete callbacks, because dismissal is already recorded before a lesson can start. After reload on that platform the welcome must not be offered again, replay must still work, the other platform stays unaffected and no activity event is emitted.
4. Add tests modelled on the existing skip-lesson tests: Close renders beside Hide guide when expanded and collapsed, closes the guide, clears the active step, calls no dismiss, complete or action callback, cancels a pending timer, works by keyboard and returns focus. Update the contract to explain how Close, Hide guide, Skip lesson and Not now differ.

## Code and tests

- [TutorialGuide](../packages/ui/src/organisms/TutorialGuide/TutorialGuide.tsx) renders the header with Hide guide / Show guide, the Skip lesson handler named stop, and the onOpenChange and onStepChange props. Add Close beside Hide guide and reuse that handler logic. Check that the shared icons package has a close icon; if it does not, stop and report. Add no literal colours.
- [Tutorials](../apps/web/src/features/onboarding/Tutorials.tsx) owns the open state, the active step that drives the spotlight, and the per-platform dismissal. Do not change it. The local Qwen script excludes API sources, so stop and report if the API needs any change.
- Extend [guide tests](../packages/ui/src/organisms/TutorialGuide/TutorialGuide.test.tsx) and [onboarding tests](../packages/ui/src/AppOnboarding.test.tsx) only for missing assertions, mirroring the existing skip-lesson tests. Use isolated synthetic fixtures. Update the [onboarding contract](../docs/onboarding.md).

<!-- qwen-source: packages/ui/src/organisms/TutorialGuide/TutorialGuide.tsx aria-label={collapsed ? "Show guide" : "Hide guide"} -->
<!-- qwen-source: packages/ui/src/organisms/TutorialGuide/TutorialGuide.tsx onClick={stop}>Skip lesson</Button> -->
<!-- qwen-source: apps/web/src/features/onboarding/Tutorials.tsx startReady={Boolean(progress?.[platform].dismissed)} -->
<!-- qwen-source: packages/ui/src/organisms/TutorialGuide/TutorialGuide.test.tsx skipping a lesson does not mark it complete -->

## Verification

~~~powershell
pnpm.cmd --filter @craft/ui exec vitest run src\organisms\TutorialGuide\TutorialGuide.test.tsx src\AppOnboarding.test.tsx
~~~

Report existing coverage, changes and any unverified checks.