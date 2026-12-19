# Frontend and design system

[Handbook](README.md) / Frontend

## Composition and navigation

The community [entry point](../../apps/web/src/main.tsx) initializes theme before
rendering and wraps the app with theme/PWA providers. Its
[App wrapper](../../apps/web/src/App.tsx) leads to the main
[composition](../../apps/web/src/app/App.tsx). Start there when tracing a user
journey, then follow the relevant hook/service and shared component.

Community navigation uses hash sections from
[`CommunitySection`](../../apps/web/src/types/community.ts):

- Discovery: `#dubs`, `#samples`, `#vocals`, `#alist`.
- Owned: `#my-dubs`, `#my-samples`, `#my-vocals`, `#all-uploads`.
- Received: `#shared-with-me`, `#shared-samples`, `#shared-vocals`.
- Other: `#library`, `#full-library`, `#profile`, `#buddies`, `#messenger`,
  `#alist-application`.

Preserve legacy hashes, browser history and desktop/mobile navigation parity when
adding destinations. The A-List feed is approval-gated; the application information
is a different journey. External shared links are handled by app entry/link helpers,
not by treating every URL as a community section.

## Shared UI and styling

On Add pages, single-file, pack and Stems/Presets actions stick to the bottom
of the editor scroll area. Keep the final fields and validation messages
reachable above the action bar. The global player retains its own space.

Media collections default to one newest-first list of packs and standalone
singles, without All / Singles / Packs or media-type view tabs. The
[collection model](../../packages/ui/src/utils/mediaCollection.ts) determines
membership from eligible packs before searching and counts each
release once. Templates supply scoped data and existing card callbacks; shared
UI must not fetch app data. Drafts participate only in owned collections.
Personal vault packs qualify through saved member IDs and show saved/unsaved
markers without mutating likes, downloads or exact pack playback queues.
Storybook's **Templates / Dub Vault / Mixed Releases** demonstrates the combined
list, search and interactive disclosure; **LibraryTemplate / Saved Pack
Members** demonstrates partial vault membership.

Public exports are in [UI index](../../packages/ui/src/index.ts). Component-owned
styles are imported by their components; global foundations and shared palettes
define reusable roles. [UI package exports](../../packages/ui/package.json) point
to `dist` outside the web development alias.

Dropzone upload states use the `--dropzone-*` tokens in
[tokens](../../packages/tokens/src/theme.css): idle takes
`--dropzone-border-idle`, drag-over and uploading share
`--dropzone-border-active` with `--dropzone-glow-active`, and complete takes
`--dropzone-border-complete` with `--dropzone-glow-complete`. The overlay and
border change fade with `--dropzone-fade`, and reduced motion disables it.
The shared [Dropzone](../../packages/ui/src/molecules/Dropzone/Dropzone.tsx)
exposes these as `data-dropzone-state` (`idle`, `drag-over`, `uploading`,
`complete`); callers pass `status` from their real upload state.

### Audio dropzone presentation

Add pages use the opt-in `tone="audio"` presentation for a single obvious panel:
one panel, one file control, rule-derived guidance. It reuses the `--dropzone-*`
tokens, the existing depth-counter drag logic and the `Plus` icon; media tints
resolve through the existing `media-kind--*` classes (`--media-accent`), so no
new colours are introduced.

- Empty state: 64px tinted circle with a 36px plus, one strong heading, an
  actionable browse label and a limits line derived from the active file rules
  (`describeFileRules` in `dropzoneFiles.ts`). Desktop heading first, touch
  heading on coarse pointers (`touchHeading`).
- Entry headings: Add Dub `Drop your dub here` / `Choose your dub`, Add Vocals
  `Drop your vocal here` / `Choose your vocal`, Add Pack `Drop audio files here` /
  `Choose audio files`, private Stems/Presets bundle `Drop stems or preset ZIPs
  here` / `Choose stems or preset ZIPs`. Advertise ZIPs only where the rules
  include them.
- The panel owns its single visually-hidden file control (`inputLabel` keeps the
  established accessible names: `Upload audio files`, `Audio file`,
  `Audio stems and preset ZIPs`). Clicking anywhere on the panel opens the
  picker exactly once; the input is described by the limits line. Local drops
  stop propagation so they never reach the global uploader (covered by test).
- Selected state is owned by the forms, not the dropzone: the panel is replaced
  by file rows (filename via `FileName`, which keeps the extension visible and
  exposes the full name in `title`, plus type, readable size and `Ready`
  status) with actions outside the picker trigger. Batches keep a `compact`
  add-more target that preserves drop support.
- Picker selections travel through the same `partitionDroppedFiles` rules as
  drops, so type, count and size enforcement is identical. Forms keep file
  ownership plus their own cumulative rules (for example the 500 MB bundle
  total). Removing a staged file clears the control value so the same file can
  be picked again; cancelling the picker never clears anything.
- `disabled` + `disabledReason` explain unavailable targets (for example while
  saving). No pulsing, no auto-publish/send/playback on selection. Reduced
  motion, forced colours and the 220px/160px panel heights follow the same
  tokens as the default dropzone.

Use the shared [DismissibleNotice](../../packages/ui/src/molecules/DismissibleNotice/DismissibleNotice.tsx)
for persistent informational sections, including local-backend and recovery-email
reminders. Dismissal is browser-local and reports storage failures. Scope account
notice storage keys by member ID and remount with that ID as the React key when
switching accounts; one member's dismissal must not hide another's reminder.

Design colors are maintained together in token
[CSS](../../packages/tokens/src/theme.css),
[TypeScript](../../packages/tokens/src/index.ts) and
[JSON](../../packages/tokens/src/tokens.json).

| Foundation | Purpose |
| --- | --- |
| [MediaPalette](../../packages/ui/src/foundations/MediaPalette.css) | Dub turquoise, Sample green, Vocal violet and reusable media states |
| [AudiencePalette](../../packages/ui/src/foundations/AudiencePalette.css) | Worldwide/Private/A-List identity |
| [DistributionSurfaces](../../packages/ui/src/foundations/DistributionSurfaces.css) | Audience-specific release surfaces/overrides |
| [WorkspacePalette](../../packages/ui/src/foundations/WorkspacePalette.css) | Explorer, window/manager state and dependency tones |
| [ThemePalette](../../packages/ui/src/foundations/ThemePalette.css) | Theme mappings used by the app |

A-List gold identifies the release distribution, not merely an approved artist.
Brand actions and artist-approval badges retain their existing orange identity.
Navigation variants are defined in the shared NavigationPalette: blue
personal-vault items sit inside their media accordions.
Media identity, permission checks and audience styling are separate concerns.
Use existing component variants; do not recolor a single page/card locally.
Derived color recipes must resolve on the element owning the variant so local
CSS custom-property overrides take effect.

[`ThemeProvider`](../../packages/ui/src/foundations/Theme.tsx) supports dark/light,
defaults to dark and stores the preference under `cre8:theme`. It listens for
cross-tab storage changes and reports persistence errors. This is a browser
preference, not server account synchronization. Typography contracts are in
[typography](../typography.md).

## Windows and players

- [Workspace](../../packages/ui/src/workspaces/Workspace/Workspace.tsx) owns the
  library/manager journey and independent context lifecycle.
- [Window](../../packages/ui/src/organisms/Window/Window.tsx) owns the shared
  registry, grouped tabs, placement, focus, minimization and close controls.
- [PackWindows](../../apps/web/src/components/PackWindows.tsx) and
  [TrackWindow](../../apps/web/src/components/TrackWindow.tsx) wire content and
  playback into shared windows.
- [AppPlayer](../../apps/web/src/components/AppPlayer.tsx) composes the persistent
  player; [usePlayerLayout](../../apps/web/src/hooks/usePlayerLayout.ts) handles its
  arrangement.

Keep stable content/portal identity so grouping, hiding or switching contexts does
not remount and lose a draft. Do not equate hidden, minimized, closed and suspended.
Pack controls must select exact queue identity; a shared track in another pack is
not sufficient. See [product contracts](product-systems.md).

## Accessibility and responsive work

Use the shared `760px` mobile boundary consistently. Window sheets, fullscreen
Explorer, pinned actions and guide overlays require short-height checks as well
as width checks. Controls need accessible labels, keyboard equivalents, visible
focus and adequate mobile touch targets. Drag-only functionality is insufficient:
retain menu/keyboard alternatives for moving, grouping and ordering.

The mobile community layout reserves footer space in its main region only.
Keep the outer dashboard's bottom padding at zero so the scrolling feed continues
behind the player control rail without an opaque empty strip.

For changed layouts, measure overflow, bounding boxes, target size, settled
computed colors and contrast in a browser. Test both media and audience variants.
Screenshots supplement assertions. Preserve input scaling behavior; use
[`MobileInputScale.test.mjs`](../../packages/ui/src/MobileInputScale.test.mjs).

Build shared UI before consuming tests/builds, even if the Vite source view works.
See [testing](testing.md) for precise commands and mock conventions.

## Scroll containers

Use the shared [ScrollViewport](../../packages/ui/src/atoms/ScrollViewport/ScrollViewport.tsx)
for every new scrollable region; shared UI must not invent per-component
scrollbar, gutter or overscroll rules.

- One element owns scrolling per region. Ancestors and descendants do not also
  set `overflow: auto/scroll`; flex/grid parents give the viewport
  `min-height: 0` (and `min-width: 0` for horizontal regions) so it can shrink.
  `overflow: hidden` for clipping or text truncation is not a scroll container.
- `axis` is `y` (default), `x` or `both`. Only the owning axis scrolls.
- `contained` defaults to `true`: wheel/touch at the boundary does not chain
  into an ancestor, which suits windows, menus, modals and playlists. Top-level
  feeds (for example the dashboard page viewport) pass `contained={false}` so
  reaching a nested boundary never feels sticky against the page.
- Desktop viewports reserve a stable scrollbar gutter, so content does not
  jump when a bar appears; at or below `760px` bars are hidden and no gutter
  is reserved. The global [Scrollbar foundation](../../packages/ui/src/foundations/Scrollbar.css)
  keeps Firefox (`scrollbar-width: thin`) and WebKit styling consistent, and
  also standardizes the legacy regions that predate `ScrollViewport`; new
  regions must use the component instead of extending that selector list.
- `smooth` opts into smooth anchor/focus scrolling only. It takes effect under
  `prefers-reduced-motion: no-preference`; reduced motion keeps scrolling
  instant, and programmatic position resets never opt in.

### Cross-browser manual QA checklist

Automated coverage ([ScrollViewport tests](../../packages/ui/src/atoms/ScrollViewport/ScrollViewport.test.tsx),
[scrollbar tests](../../packages/ui/src/foundations/Scrollbar.test.mjs),
[scroll container audit](../../packages/ui/src/foundations/ScrollContainers.test.mjs))
cannot exercise real wheel, trackpad, touch or native scrollbar rendering, so
verify each row manually and record the build and date beside it. Safari and
mobile rows in particular cannot be signed off from a Windows workstation.

Verified cells record engine, build and date. The Chrome and mobile-touch
passes below ran on 2026-12-19 against the local `dist` build of this change
set (Playwright 1.65, chromium-1254) over a synthetic page using the built
`@craft/ui` stylesheet: nested wheel scrolled the inner viewport to its end
while the feed stayed at `0`, wheeling the feed itself scrolled it, the
stable gutter kept `clientWidth` identical when content grew, keyboard focus
brought the last action into view, `data-smooth` computed to `smooth` with no
motion preference and `auto` under reduced motion, and touch drags scrolled
the nested viewport at both `390px` and `320px` emulation. Mobile-touch ticks
are Chromium touch emulation, not a physical device.

| Check | Chrome | Safari | Firefox | Mobile touch |
| --- | --- | --- | --- | --- |
| Wheel/trackpad at a nested boundary (window, menu, playlist) does not trap or chain unexpectedly | ☑ | ☐ | ☐ | ☑ |
| Top-level feed keeps scrolling smoothly past nested regions | ☑ | ☐ | ☐ | ☑ |
| No content jump when a scrollbar appears or hides | ☑ | ☐ | ☐ | ☑ |
| Keyboard focus scrolls the focused control into view, clear of sticky headers | ☑ | ☐ | ☐ | ☐ |
| `320px`/`390px` widths and short-height layouts keep pinned actions reachable | ☑ | ☐ | ☐ | ☑ |
| Reduced-motion preference keeps scrolling instant; smooth opt-ins do not animate | ☑ | ☐ | ☐ | ☐ |

Blocked cells, with the obtain attempt and its failure as evidence
(2026-12-19): no system Chrome/Firefox/Safari is installed on this Windows
workstation. Firefox has no Playwright executable
(`ms-playwright\firefox-1572\firefox\firefox.exe` missing) and Safari's
WebKit proxy has none either (`ms-playwright\webkit-2388\Playwright.exe`
missing); the normal obtain step,
`node node_modules\playwright\cli.js install firefox webkit`, was refused by
the sandbox network policy, so neither engine could be launched. Safari on
Windows is additionally unavailable outside WebKit emulation, and no
physical mobile device is attached, so the keyboard-focus and
reduced-motion rows cannot be exercised for mobile touch here.

Until a row is ticked for a browser, that browser is unverified for this
checklist; do not report the story as cross-browser verified on automated
tests alone.
