# cre8 / @craft monorepo

Use Node 22, pnpm 9.15.4 and Windows PowerShell. Always invoke `pnpm.cmd`
and use backslashes in shell paths. Source, manifests and focused tests
take precedence over conflicting docs.

## Every task

1. Run `git status --short` first. Preserve unfamiliar edits.
2. Name the files you plan to read and change. Give a short plan for large edits.
3. Read the applicable guidance below before editing. When scope or data
   ownership is unclear, stop and ask. Make small, reviewable changes.

## Safety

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

Keep authorization server-side. Persist before side effects. Use only synthetic
fixtures and isolated temporary test resources. Never run `db:test` yourself.

## Read on demand

Read only relevant sections. Follow the matching specialist links in the
[handbook index](docs/developer/README.md#canonical-specialist-documentation)
before editing each affected area.

- Setup and ports — [Getting started](docs/developer/getting-started.md).
- Layering and state ownership — [Architecture](docs/developer/architecture.md).
  Shared UI never imports app runtime or fetches app data.
- Web and UI components, styling or layout — read [Frontend](docs/developer/frontend.md)
  first. Use shared semantic tokens only. Preserve history, legacy hashes,
  keyboard access and desktop/mobile parity.
- Feature behavior — [Product systems](docs/developer/product-systems.md).
  Read [Packs](docs/packs.md) before media, playback, window lifecycle,
  layout or transfer changes. Keep one audio engine and drafts session-only.
- API, permissions and persistence — [API and data](docs/developer/api-and-data.md).
- Storage or deployment questions — read [Operations](docs/developer/operations.md)
  and the [API README](apps/api/README.md), explain findings and ask the user.
  Never deploy, migrate, import, reset or change storage yourself.

## Verification and handoff

- Follow [Testing](docs/developer/testing.md) for focused commands, fixture
  isolation and browser checks. After shared UI changes build tokens, UI, web
  and admin in order before app tests. Dev aliases UI source, app tests use dist.
- Update the relevant specialist contract with code. Distinguish implemented,
  experimental, proposed and deployed behavior. For docs alone check links and
  commands without starting apps, databases or builds.
- Give one implementation. Report changed files, commands and results,
  unverified items and applicable constraints concisely. Include exact failing
  commands, selectors and output with secrets redacted. Skip unsolicited summaries.
