# Task: Upload buttons use the primary orange variant

Small presentation change. Follow AGENTS.md. Be concise. Do not write plan
files: print the inventory in chat. Use forward slashes in all commands.

## Goal

Every Upload button in the web app uses the EXISTING primary orange variant of
the shared button component, consistently, in all themes and states.

## Scope

In scope: buttons whose purpose is to start or open an upload (visible label
"Upload", "Upload files" or equivalent), on desktop and mobile, in Simple and
Explorer modes, and in empty states.

Out of scope: unrelated buttons, text links, tabs/nav labels, tutorial copy,
upload logic, API, token VALUES, and the admin app unless an Upload button is
found there (report it and ask).

## Rules that apply (from AGENTS.md)

- Use the existing shared button variant (prop), not new CSS. NEVER add a
  literal color, local override or page-specific recolor. If no primary orange
  variant exists, or it would need a new token, STOP and ask.
- Brand actions keep the orange identity. A-List gold marks release
  distribution and media colors (dub turquoise, sample green, vocal violet) mark
  media kind. Do not use orange to imply access or audience, and do not touch
  those palettes.
- Check audience or media overrides (DistributionSurfaces, MediaPalette) so an
  override does not silently recolor the Upload button back. Derived color
  recipes must resolve on the element that owns the variant.
- Cover all states: default, hover, focus-visible, active, disabled, busy.
  Verify text/background contrast and border/focus contrast in BOTH dark and
  light themes. Disabled must still look disabled.
- Do not change behavior, labels, accessible names, keyboard handling or
  callbacks. Shared UI must not import app code.
- Contract tests read values from disk. Update an assertion only where the
  Upload button's color intentionally changed, never to hide a failure.

## DECISION TO CONFIRM BEFORE CODING

Some Upload buttons may currently take the media color of their section. This
task makes them all orange. If any button is deliberately media-colored, list it
and wait for confirmation.

## Step 1 — Inventory only (no edits). Stop afterwards.

The user pastes `rg` output below if available. Otherwise search yourself
(`rg -n -i "upload" packages/ui/src apps/web/src --glob "*.tsx"`) and read only
matching line ranges, never whole large files.

Print one table in chat: file, component, how it is colored today (variant
prop, class, CSS file), planned change. Also report: where the primary orange
variant is defined, any overrides that could recolor it, and tests that assert
current Upload button colors. Then wait for approval.

## Step 2 — Implement, test, verify (one session)

1. Switch each listed button to the primary orange variant. Remove only the
   now-dead local color CSS for those buttons.
2. Update or add tests: Upload buttons render the primary variant; adjust
   affected contract tests.
3. Run, from repo root:

```powershell
pnpm.cmd --filter @craft/ui exec vitest run <changed tests, relative to packages/ui> src/Theme.test.tsx src/semanticTokens.test.ts
pnpm.cmd --filter @craft/ui build
pnpm.cmd --filter @craft/web build
```

Build admin (`pnpm.cmd --filter @craft/admin build`) only if packages/ui
changes could affect it. Tokens build is not needed unless a token changed
(it should not).

4. Final report: files changed, commands and results, any button left
   unchanged and why. Do not claim visual checks you did not do.

## Done means

- Every inventoried Upload button uses the primary orange variant; no new
  literal colors; no per-page overrides.
- States and contrast verified in code or tests; the user does the final visual
  check (desktop, 390px, dark and light, hover/focus/disabled).
- Tests and builds above pass.

## Pasted search results (optional)

<paste rg output here># Task: Upload buttons use the primary orange variant

Small presentation change. Follow AGENTS.md. Be concise. Do not write plan
files: print the inventory in chat. Use forward slashes in all commands.

## Goal

Every Upload button in the web app uses the EXISTING primary orange variant of
the shared button component, consistently, in all themes and states.

## Scope

In scope: buttons whose purpose is to start or open an upload (visible label
"Upload", "Upload files" or equivalent), on desktop and mobile, in Simple and
Explorer modes, and in empty states.

Out of scope: unrelated buttons, text links, tabs/nav labels, tutorial copy,
upload logic, API, token VALUES, and the admin app unless an Upload button is
found there (report it and ask).

## Rules that apply (from AGENTS.md)

- Use the existing shared button variant (prop), not new CSS. NEVER add a
  literal color, local override or page-specific recolor. If no primary orange
  variant exists, or it would need a new token, STOP and ask.
- Brand actions keep the orange identity. A-List gold marks release
  distribution and media colors (dub turquoise, sample green, vocal violet) mark
  media kind. Do not use orange to imply access or audience, and do not touch
  those palettes.
- Check audience or media overrides (DistributionSurfaces, MediaPalette) so an
  override does not silently recolor the Upload button back. Derived color
  recipes must resolve on the element that owns the variant.
- Cover all states: default, hover, focus-visible, active, disabled, busy.
  Verify text/background contrast and border/focus contrast in BOTH dark and
  light themes. Disabled must still look disabled.
- Do not change behavior, labels, accessible names, keyboard handling or
  callbacks. Shared UI must not import app code.
- Contract tests read values from disk. Update an assertion only where the
  Upload button's color intentionally changed, never to hide a failure.

## DECISION TO CONFIRM BEFORE CODING

Some Upload buttons may currently take the media color of their section. This
task makes them all orange. If any button is deliberately media-colored, list it
and wait for confirmation.

## Step 1 — Inventory only (no edits). Stop afterwards.

The user pastes `rg` output below if available. Otherwise search yourself
(`rg -n -i "upload" packages/ui/src apps/web/src --glob "*.tsx"`) and read only
matching line ranges, never whole large files.

Print one table in chat: file, component, how it is colored today (variant
prop, class, CSS file), planned change. Also report: where the primary orange
variant is defined, any overrides that could recolor it, and tests that assert
current Upload button colors. Then wait for approval.

## Step 2 — Implement, test, verify (one session)

1. Switch each listed button to the primary orange variant. Remove only the
   now-dead local color CSS for those buttons.
2. Update or add tests: Upload buttons render the primary variant; adjust
   affected contract tests.
3. Run, from repo root:

```powershell
pnpm.cmd --filter @craft/ui exec vitest run <changed tests, relative to packages/ui> src/Theme.test.tsx src/semanticTokens.test.ts
pnpm.cmd --filter @craft/ui build
pnpm.cmd --filter @craft/web build
```

Build admin (`pnpm.cmd --filter @craft/admin build`) only if packages/ui
changes could affect it. Tokens build is not needed unless a token changed
(it should not).

4. Final report: files changed, commands and results, any button left
   unchanged and why. Do not claim visual checks you did not do.

## Done means

- Every inventoried Upload button uses the primary orange variant; no new
  literal colors; no per-page overrides.
- States and contrast verified in code or tests; the user does the final visual
  check (desktop, 390px, dark and light, hover/focus/disabled).
- Tests and builds above pass.
