# Story 3.1 - Diagnose and fix residual volume stuttering

As a listener, I want smooth, responsive volume adjustments so dragging or clicking the slider does not interrupt playback or make the thumb jump.

Follow AGENTS.md and [the development workflow](prompts/01-development.md). This follows [STORY-4.3](STORY-4.3.md). Preserve its existing immediate gain and final-value guarantees. Keep one audio element, existing public controls and no new dependencies.

## AC1 - Responsive thumb and uninterrupted playback

1. Reproduce in a production build with a synthetic local track already buffered. Compare the shared player on a quiet page and a populated feed. Repeat while paused. Test clicks, slow sweeps, fast reversals and release between frames. Record browser, display refresh rate, player variant and CPU load.
2. Capture equal 10-second baseline and drag traces. Compare frame intervals, missed frames, long tasks and input-to-paint delay. Separately profile React commits for the slider, waveform, App and feed rows. Count native gain writes. Identify whether the delay affects the thumb, sound or both before choosing a change.
3. Keep the thumb under the pointer and at the final value through release. Check audible clicks, gaps and crackle by listening. No playback restart, new media request or seek during a volume change. Repeat on the same setup after the fix and report measured differences. Flag unavailable browser or listening checks as unverified.

## AC2 - Bound work and preserve the latest value

- [AudioPlayer](../packages/ui/src/organisms/AudioPlayer/AudioPlayer.tsx) calls setScrubVolume on each input. A leading callback and a pending frame can both run before paint. If profiling shows expensive player renders, isolate the volume control so immediate thumb updates do not redraw waveform or unrelated controls.
- [Playback hook](../apps/web/src/hooks/useAudioPlayback.ts) writes gain immediately, schedules a React commit and also writes gain in an effect. Trace stale or duplicate writes. Preserve immediate clamped gain, skip redundant work and keep at most one scheduled shared volume commit per frame. Avoid stacking another timer or delaying gain until release.
- Check the release race. endScrub clears local state before the controlled value may have caught up. Reproduce with delayed parent updates. Ensure older props or queued callbacks cannot overwrite a newer input, mute or external update. Cover pointer cancellation, blur, keyboard after click, unmount and track changes.
- Trace propagation through [useCommunity](../apps/web/src/hooks/useCommunity.ts) and [App](../apps/web/src/app/App.tsx). Only change those owners if measured render cost warrants it. Preserve synchronization between mounted players and last-audible-volume restoration.

## AC3 - Regression coverage and documentation

1. Extend [player tests](../packages/ui/src/organisms/AudioPlayer/AudioPlayer.test.tsx) and [hook tests](../packages/ui/src/useAudioPlayback.test.tsx) with a cancellable frame queue. Test bursts across several frames, reversal, repeated values and release before flush. Assert intermediate values, gain writes, bounded commits and exact final agreement. First demonstrate a failing regression on the current code.
2. Use [player integration tests](../packages/ui/src/AppPlayer.test.tsx) for delayed controlled feedback and cross-player behaviour. Verify mute, keyboard and playback continuity. Avoid machine-dependent timing assertions in jsdom.
3. Update [product systems](../docs/developer/product-systems.md) with gain ownership, scheduling, release and cancellation semantics. Record what was measured and any remaining audio or layout checks.

<!-- qwen-source: packages/ui/src/organisms/AudioPlayer/AudioPlayer.tsx function endScrub() -->
<!-- qwen-source: packages/ui/src/organisms/AudioPlayer/AudioPlayer.tsx function scrubTo( -->
<!-- qwen-source: packages/ui/src/organisms/AudioPlayer/AudioPlayer.tsx aria-label="Volume" -->
<!-- qwen-source: apps/web/src/hooks/useAudioPlayback.ts function setVolume( -->
<!-- qwen-source: apps/web/src/hooks/useAudioPlayback.ts audio.volume = playback.volume -->

## Verification

Build tokens, UI, web and admin in order before app tests. Run the full focused suites after changes.

~~~powershell
pnpm.cmd --filter @craft/ui exec vitest run src\organisms\AudioPlayer\AudioPlayer.test.tsx src\useAudioPlayback.test.tsx src\AppPlayer.test.tsx
~~~
