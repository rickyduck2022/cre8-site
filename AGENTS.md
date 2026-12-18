# AGENTS.md — cre8 / @craft monorepo

Instructions for coding agents working in this repository.
Source code, package manifests and focused tests are the final authority when
docs disagree. Make small, reviewable changes and verify with the smallest
relevant check. When unsure, stop and ask instead of guessing.

## 1. Stack and layout

pnpm 9.15.4 workspace with Turbo. Node 22. Shell is Windows PowerShell:
ALWAYS write `pnpm.cmd`, never `pnpm`. Filesystem paths in commands use `\`.

| Path | Responsibility |
| --- | --- |
| apps/web/src/app | Community composition, navigation, window/player wiring |
| apps/web/src/hooks | Community, realtime, playback, layout, persistence adapters |
| apps/web/src/components | Pack/editor/player, sharing, PWA composition |
| apps/web/src/features | Feature logic (e.g. onboarding) |
| apps/web/src/services | Upload/download/pack HTTP helpers |
| apps/api/src | Framework-free Node ESM HTTP API (server.mjs, createApiServer), media, storage, realtime |
| apps/admin/src | Separately built admin console |
| packages/ui/src | Shared types, foundations, atoms, molecules, organisms, templates, Workspace |
| packages/tokens/src | Design tokens (CSS, TypeScript, JSON) |
| packages/icons/src | SVG React icons (source export, no build) |
| scripts | Dev orchestration, guide recording/publishing |

Package names: @craft/ui, @craft/web, @craft/admin, @craft/api, @craft/tokens.

## 2. Never do these

- NEVER run `dev:purge`, `db:test`, database migrations, imports, synthetic
  database seeding, resets, deployments or credential changes. Only the user
  may request these, and only after reading apps/api/README.md.
- NEVER touch apps\api\data (runtime data, not fixtures). Never edit shared
  development records to make a test pass.
- NEVER print, paste or commit secrets, session tokens, passwords, database
  URLs or connection strings. Use synthetic data in tests, examples and docs.
- NEVER restart or kill a dev server you did not start. Never reuse a running
  stack without checking its checkout and built assets.
- NEVER add a verification bypass for account email, or silently fall back
  from PostgreSQL to JSON storage.
- NEVER weaken or delete a test assertion just to make it pass.
- NEVER install new dependencies unless the task requires it and you say so.

## 3. Before you start any task

1. Run `git status --short`. Preserve unfamiliar edits (the worktree may be
   shared with other sessions).
2. Say which files you plan to read and change.
3. Read the specialist doc for the area (Section 10) before editing it.
4. Propose a short plan before large edits. Implement in small slices.
5. If scope is ambiguous (live vs staging vs disposable data, storage mode),
   STOP and ask.

## 4. Commands

Install and run:

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd --filter @craft/tokens build
pnpm.cmd --filter @craft/ui build
pnpm.cmd dev
```

`pnpm.cmd dev` starts web (:5173), admin (:5174) and API (:3001). `dev:web`
currently starts the same three services. The web proxy targets API port
3001; changing the API port alone does not retarget it. Storybook:
`pnpm.cmd storybook` (port 6006).

Smallest useful tests (paths for vitest are relative to packages/ui):

```powershell
pnpm.cmd --filter @craft/ui exec vitest run src\organisms\Window\Window.test.tsx
node --test apps\api\test\packs.test.mjs apps\api\test\windowWorkspace.test.mjs
node --test apps\api\test\accounts.test.mjs apps\api\test\community-postgres.test.mjs
pnpm.cmd --filter @craft/ui build
pnpm.cmd --filter @craft/ui exec vitest run src\AppOpenPack.test.tsx src\AppPlayer.test.tsx
pnpm.cmd --filter @craft/web build
pnpm.cmd --filter @craft/admin build
```

Build rules:
- Dev serving aliases @craft/ui to SOURCE. Production builds and app
  integration tests use UI `dist`. A working dev page does not prove dist is
  current. After shared UI changes, build tokens -> ui -> web -> admin BEFORE
  app tests/builds. Rebuild tokens first if tokens changed.
- Web has no `test` script. Many web integration tests live in packages/ui
  and import web components/hooks.
- API build/typecheck only syntax-check the main server. They do NOT replace
  behavior tests.
- Use root `pnpm.cmd test`, `typecheck` or `build` only for cross-cutting work
  or unexplained regressions, not for every CSS edit.
- Guide checks: `pnpm.cmd guides:test`.

## 5. Architecture rules

- Layering: foundations/types/utilities -> atoms -> molecules -> organisms ->
  templates -> app composition. Shared UI must NOT import app runtime code and
  must NOT fetch app data. Templates receive scoped data and callbacks.
- State owners: API owns accounts, releases, packs, grants, messages,
  downloads, A-List decisions. `useCommunity` holds the authorized snapshot
  (not an authorization source). `useAudioPlayback` is the ONLY audio engine.
  `Workspace` plus the window registry own layouts. Form drafts and File
  objects are session-only and must never be serialized into account layouts.
- Production is one Node process serving web at `/`, admin at `/admin`,
  guides at `/guides` and the API at `/api`. No browser-to-database access.
- A new media surface carries media kind and distribution separately through
  types, filters, cards, pack queues and server checks.
- New window content needs stable IDs, grouping/close behavior and a decision
  on restorable vs session-only persistence. Keep stable content/portal
  identity so switching or grouping does not remount and lose drafts.
- New tutorial actions report typed activity at the real successful operation
  boundary, never from a button click.

## 6. API and data rules

- The API is framework-free Node ESM. Do NOT assume Express middleware.
  Routes, parsing, authorization and snapshots live in apps/api/src/server.mjs.
- Follow route branch, frontend caller and focused test for exact fields and
  statuses. Errors are JSON `{ error }` with explicit status. Media routes
  stream bytes and some responses are empty 204: never JSON-decode those.
- Storage modes: default JSON (single instance, in-memory sessions) and
  explicit `COMMUNITY_STORAGE=postgres`. No fallback between them. Do not
  bypass `persist()` or the commit-effect helpers (commitEffects.mjs).
- Commit-before-side-effect: responses/cookies, socket snapshots, push and
  destructive media cleanup run only AFTER persistence succeeds. A rollback
  must not leak in-memory mutations into later requests.
- Disk media and database commits are not atomic together. Do not delete
  uploaded media because a commit acknowledgment was lost. Not every command
  is idempotent, so do not blindly retry mutations.
- Authorization is ALWAYS server-side. Hiding a React control is not a check.
  Recheck access on metadata, search, snapshots, public links, artwork, audio,
  Messenger attachments and ZIP streams. Roles: owner, explicit file grant,
  published pack grant, Worldwide, public A-List, restricted A-List.
  Classification never grants access. Admin = `ADMIN_USERNAMES` only, never
  profile role text.
- Session cookie `cre8_session` is HttpOnly, SameSite=Lax. Never expose
  password or session fields in snapshots. Email is private to the account.
  Password reset is single-use, 30 minutes, and revokes sessions and chat
  sockets atomically.
- Workspace and onboarding writes include `ownerId` to reject delayed saves
  after account switches. Schemas are versioned; legacy payloads need explicit
  compatibility, not silent replacement.
- Limits: packs 50 files, 100 MiB per file, 500 MiB audio per archive.
  Anonymous public audio is a generated length-limited preview (30/60/90 s),
  never an original-file fallback. Range requests act on the allowed resource.
- `/api/chat` is process-local WebSocket fan-out. Device push is best-effort,
  not a durable outbox. Do not scale horizontally or assume shared sockets.
- Do not confuse normal API config (`COMMUNITY_*`) with experimental
  `SPIKE_*` config. Stage A/B and staging harnesses (apps/api/spikes) are NOT
  the normal API.

## 7. Product invariants

- Media kinds are `dub`, `sample`, `vocal`. Classification: published Sample
  Pack membership makes a sample (draft membership does not); explicit Vocal
  upload or published Vocal Pack membership is checked first. Classification
  and grants are independent; never duplicate underlying media.
- Pack compatibility: Dub Packs accept dubs; Sample Packs accept samples and
  vocals; Vocal Packs accept vocals. Enforce in API and pickers.
- My Uploads = owned files/packs including drafts. Full Library = currently
  authorized tracks. Received collections need real grants/shares, not just
  public discovery. Pack members are not repeated as standalone cards.
- Pack file-metadata search must match ONE member file, not different files
  per criterion.
- A media change must reach navigation/counts, profile media, search, shared
  links, Messenger attachments, player queues and owned/received surfaces.
- Uploads: validate and upload pending files on Next; retry only failures;
  never silently omit pending/failed files at publish. Sample/Vocal publishing
  requires uploader licence text, included in the ZIP. Cancelling a form does
  not roll back successful uploads. Removing from a pack keeps the file.
  Changing shared file metadata affects the file everywhere.
- Downloads are authorized requests, not proof of completed transfers. Keep
  whole-pack ZIP requests separate from member-file requests; missing counts
  show Unavailable.
- Audio: Main, pack, standalone and minimized controls all use the single
  engine. Each window context keeps its own queue, progress, shuffle/repeat
  and history. Pack playback uses exact ordered membership and pack queue
  identity; transport must not escape into another pack. Opening a window
  must not start playback. Revoked or removed tracks must not stay playable.
- Workspaces: Draft plus named workspaces are flat peers. Explorer mode
  restores layout only after the resume/start-empty choice, never autoplay.
  New accounts default to Simple (normal pages and dialogs, no window
  manager). Mode changes are app-owned, guarded by dirty/busy editors, and
  preserve Explorer layouts and audible audio. Account hydration is not a
  user mode switch. Do not equate hidden, minimized, closed, suspended.
  Read docs/packs.md before changing any lifecycle, layout or transfer logic.
- Messenger/groups: REST does mutations and paged reads; `/api/chat` delivers
  snapshots. Redact attachments by access. Unsending is not revoking a
  private grant. Groups cap at 20 including pending invitations; membership
  does not retroactively grant restricted media.
- Shared links: guests get reduced previews with sign-in for originals.
  Private/restricted content must never leak via metadata, artwork or
  streams. Crates are retained but deferred and not a live workflow.
- PWA caches shell/static assets only, never API responses, messages, uploads
  or audio, and never queues offline writes.
- Onboarding: failed requests, guide-driven reveals and unrelated actions
  cannot satisfy a lesson. Highlights must not block the controls taught.

## 8. Frontend rules (summary)

BEFORE editing styling, layout or components in packages/ui or apps/web, READ
the handbook frontend page (frontend.md). It overrides this summary.
- Colors and states come from shared semantic tokens only. NEVER add
  page-local literal colors. Keep theme.css, index.ts and tokens.json in sync.
  Use existing component variants; media identity, audience styling and
  permissions are separate concerns.
- Preserve legacy hashes, history and desktop/mobile navigation parity.
- Media collections: one newest-first list of packs and singles, no
  All/Singles/Packs tabs, each release counted once, drafts only in owned
  collections.
- Accessibility: 760px mobile boundary, accessible labels, keyboard
  equivalents, visible focus, adequate touch targets, and a non-drag
  alternative for any drag action.

## 9. Testing rules

- API tests: build servers with `createApiServer` using temporary dataPath,
  mediaDirectory and publicAudioDirectory on an ephemeral loopback port, and
  clean up their own resources. Follow existing tests in apps/api/test.
- Account tests inject a captured mailbox and clock; exercise the real
  `/api/account/verify`. Signup without email must work without a mail service.
- `db:test` needs a disposable loopback database named
  `cre8_community_test_<suffix>`. It is opt-in and NEVER to be run by you.
- UI window fixtures must explicitly select Explorer. Absence of the window
  manager in Simple mode is intentional.
- Contract tests read selectors/values from disk. Update them only for
  intentional behavior changes.
- Browser checks for changed UI: desktop plus 320px/390px widths and short
  heights; no horizontal overflow; reachable pinned actions; touch target
  size; settled computed colors and contrast; keyboard and focus return;
  dirty/busy/error/retry states. Use synthetic fixtures only. Await actual
  playback before asserting pause/seek.
- On failures, record the exact selector, command and observed result.
  Separate new regressions from pre-existing behavior. Never report old totals
  as a fresh run.

Quick diagnosis:

| Symptom | Check first |
| --- | --- |
| Dev UI fine, tests/build stale | Rebuild UI dist; source alias vs package exports |
| API unreachable after port change | Proxy still targets 3001 |
| Login works, admin denied | `ADMIN_USERNAMES` |
| Wrong queue plays | Selected vs audible context, exact pack identity |
| Layout not restored | Mode, resume choice, active vs inspected owner, checkpoint |
| Guides 404 | Generated guide library and `GUIDES_DIRECTORY` |
| Postgres startup rejected | DB name, TLS, mode; never fall back silently |

## 10. Read the specialist doc first

| Area | Document |
| --- | --- |
| Media, uploads, packs, licensing, playback, windows, workspaces | docs/packs.md |
| Tutorials and onboarding | docs/onboarding.md |
| Group conversations | docs/features/group-conversations.md |
| Crates (deferred) | docs/features/crates.md |
| API bootstrap, import, storage modes, push | apps/api/README.md |
| Admin setup and authorization | apps/admin/README.md |
| Typography | docs/typography.md |
| Production assessment, experimental stages | docs/backend-production-spike.md |
| Release inventory | docs/release-notes-unreleased.md |

Historical release notes and strategy docs are not runtime contracts.
The developer handbook (README, getting-started, architecture, frontend,
product-systems, api-and-data, testing, operations) is the overview.

## 11. Operations (summary)

NEVER deploy, migrate, import, reset or change storage yourself. Config in Git
is not evidence of a deployment, and `/api/health` is not proof of recovery.
For any storage or deployment question, read the handbook operations page and
apps/api/README.md, explain what you found, and ask the user.

## 12. Documentation (summary)

- Update the relevant specialist contract together with the code; link to it
  instead of copying long procedures.
- Keep implemented, experimental, proposed and deployed behavior distinct.
- Doc-only changes need no app builds. Check relative links and command names;
  do not start apps or databases to verify prose.

## 13. Output style

- Be concise. Give one implementation, not alternatives.
- No explanations, feature lists or summaries unless asked.
- When editing, output only the change and a one-line result.

## 14. How to report your work

When finished, state: files changed, commands you ran and their results,
anything you could not verify, and any rule above that constrained you. If a
check fails, report the exact command and output instead of guessing a fix.