# Story 4.3 — Smooth, responsive volume adjustments

As a listener, I want smooth, responsive volume adjustments, so that dragging or clicking the volume slider does not stutter or glitch audio/UI.

Follow [AGENTS.md](../AGENTS.md), [the frontend contract](../docs/developer/frontend.md) and [product systems](../docs/developer/product-systems.md). Keep one audio engine: the single audio element stays owned by the audio playback hook. Use no new dependencies. Check existing behaviour first and only change proven gaps.

## Acceptance checks

1. AC1 Scrubbing the shared design system volume slider updates both UI position and audio gain smoothly without frame drops or audio crackling.
2. AC2 Rapid volume adjustments are throttled appropriately to prevent excessive re-renders or state race conditions: at most one parent state update per animation frame during a scrub, and the final resting value is always the value applied to the audio.
3. AC3 Mute, unmute, keyboard volume steps and volume changes from outside the slider behave exactly as today, and the slider follows the controlled volume whenever it is not being scrubbed.
4. AC4 Unit and performance tests verify throttled state updates during rapid slider input, and the audio state hook behaviour is documented.

## Code and tests

- [AudioPlayer](../packages/ui/src/organisms/AudioPlayer/AudioPlayer.tsx) owns the volume slider. Today its range input calls the parent on every input event. Hold the scrub position locally while dragging or while the slider is focused, send at most one update per animation frame, and always send the final value on release.
- [useAudioPlayback](../apps/web/src/hooks/useAudioPlayback.ts) owns volume state and the audio element. Coalesce rapid setVolume calls into one animation-frame commit: write the clamped gain to the existing audio element and commit one state update with the same value. Keep the existing volume effect as the safety net; do not add a second audio element or gain path.
- Extend [AudioPlayer tests](../packages/ui/src/organisms/AudioPlayer/AudioPlayer.test.tsx) with a burst test: fire many rapid slider inputs with a mocked animation frame, assert the parent callback stays within the frame budget, and assert the final value is exact.
- Extend [audio playback tests](../packages/ui/src/useAudioPlayback.test.tsx) for the hook: rapid setVolume calls produce one coalesced commit per frame and the audio element ends at the final value.
- Document the hook behaviour (local scrub state, frame-coalesced commits, direct gain write, final value guarantee) in [product systems](../docs/developer/product-systems.md).

<!-- qwen-source: packages/ui/src/organisms/AudioPlayer/AudioPlayer.tsx function handleVolumeChange -->
<!-- qwen-source: packages/ui/src/organisms/AudioPlayer/AudioPlayer.tsx aria-label="Volume" -->
<!-- qwen-source: apps/web/src/hooks/useAudioPlayback.ts function setVolume -->
<!-- qwen-source: apps/web/src/hooks/useAudioPlayback.ts audio.volume = playback.volume -->

## Verification

~~~powershell
pnpm.cmd --filter @craft/tokens build
pnpm.cmd --filter @craft/ui build
pnpm.cmd --filter @craft/web build
pnpm.cmd --filter @craft/admin build
pnpm.cmd --filter @craft/ui exec vitest run src\organisms\AudioPlayer\AudioPlayer.test.tsx src\useAudioPlayback.test.tsx
~~~

Report existing coverage, the frame budget used, test results and any unverified manual listening checks.
