# CRE8 Studio design deliverables

Planning only. Run one brief at a time in the actual CRE8 checkout. D1 establishes the footer boundary, D2 establishes the side boundary, and D3 uses the remaining space. Keep each change independently reviewable.

## Reusable handoff

> Implement D1 from tasks/Studio-design-deliverables.md, including the shared checks below. Read AGENTS.md and tasks/prompts/design-quality.md first. Preserve existing work. Implement, test, visually compare with Studio, fix and recheck. Stop after this deliverable and give me the evidence.

Replace D1 with the chosen ID. For D3, complete D3a before D3b. No approval of unrelated proposals is implied.

## Shared checks for every brief

- Start with git status --short. Name the files to inspect and change. Read docs/developer/frontend.md, testing.md, relevant specialist links, applicable stories and docs/packs.md for playback, media, layout, transfers and windows.
- Compare the corresponding screen in plans/cre8-review/CRE8-Studio.html with production. Use CRE8-Plan.md sections 02–07 for journey constraints, CRE8-Boards.html for states and CRE8-Evidence.html for leads. Validate historical findings against current source. Never copy demo routes, simulated outcomes, data, colours or scripts.
- Inventory controls, eligibility, keyboard paths, current state ownership and routes. Capture before screenshots and a fresh focused baseline. Keep changes local to shared components and semantic tokens. Preserve forms, nav, dropzones, upload work, activity dismissal and unrelated edits.
- Preserve cyan Dubs, violet Vocals, green Stems/Presets, A-List and private treatments, organic waveforms and tight glows. Keep primary actions clear, labels readable, counts aligned, focus unclipped and touch targets at least 44px where applicable. Cover hover, pressed, disabled, busy, error, empty and restricted states when applicable. Check reduced motion and long content.
- Use isolated synthetic fixtures. Compare dark and light, Simple and Explorer at desktop, tablet, 390px, 320px, short height and 200% zoom. Test keyboard order, focus return, independent scrolling, safe areas and collisions. Check the actual shell as well as isolated stories. Critique, fix and repeat. No live records, backend changes, migrations or deployments.
- Follow AGENTS.md tooling. Use Node 22, pnpm 9.15.4 and PowerShell. After shared UI changes run pnpm.cmd --filter @craft/tokens build, then repeat for @craft/ui, @craft/web and @craft/admin in that order before app tests. Run pnpm.cmd --filter @craft/ui exec vitest run followed by the relevant selectors below. Verify current test names. Never weaken assertions. Compare failures by name with the baseline.
- Deliver code, representative stories or fixtures, regression checks, updated specialist docs and paired screenshots. Report files, commands, results, remaining failures and unverified cases. Do not silently roll into another brief.

## D1 · Footer player

**Outcome** — One continuous playback bar. The playing track, transport and waveform are easy to find while browsing, editing or chatting.

- Trace App.tsx → AppPlayer, AudioPlayer, CommunityPageTemplates.css, usePlayerLayout.ts and FooterPlayerLayout.test.mjs. Inventory Simple, Explorer, minimized, docked, header, floating and full-screen variants. Scope visual changes to the footer and its reserved space.
- Match Studio’s hierarchy. Align artwork, title and artist at the start. Give transport a stable position, the waveform flexible width, time stable digits and utilities a consistent end alignment. Remove redundant inner framing. Keep volume in the footer. Preserve all existing playlist, sharing, download and positioning actions.
- Check no track, long metadata, active single, ordered pack, paused, seeking, muted, loading and unavailable audio. Let secondary controls wrap or use existing menus before they displace playback. Keep every action reachable by keyboard and touch.
- Use measured footer bounds for the editor, Circle, Messenger, Activity and mobile tabs. Verify minimize, expand, playlist disclosure and resize. Keep one audio engine. Opening a detail view must not autoplay. Test real synthetic audio across route changes, seek, queue order, shuffle, repeat and volume restoration.
- **Pass when** playback continues through navigation, the last item and composer remain reachable, and no control or waveform collides with either sidebar or a drawer.
- **Tests** — AppPlayer, AudioPlayer, FooterPlayerLayout, relevant playback hook tests and AppSimpleMode.

## D2 · Right sidebar and Your Circle

**Outcome** — A quiet continuous companion to the left navigation. People, unread messages and presence take priority over repeated panel borders.

- Inspect CommunityPanel.tsx and .css, OnlineFriends, CircleShortcut, BuddyListTemplate, CommunityPageTemplates.css and Workspace.css. Distinguish the community rail from Explorer’s workspace and player controls.
- Align the heading, count, Social and Music tabs, row heights and spacing with the new navigation. Use consistent avatar, name, presence, timestamp and unread positions. Reduce nested boxes. Reuse the existing social button treatment for Add Friend and Invite where eligible.
- Keep search, invitations, pending requests, accept/decline, visibility, profile, conversations and Music actions. Preserve permissions, unread semantics, mobile Your Circle and the existing collapse path. Keep headers reachable and scroll the list above the measured player.
- **Pass when** an empty account, long names, many friends, hidden presence and restricted invites work at all sizes. Opening a chat or restoring the rail leaves playback intact. Activity clears the rail.
- **Tests** — CommunityRail, CommunityPanel, BuddyListTemplate, AppNavigation, Workspace and FooterPlayerLayout.

## D3a · Messenger layout and conversation navigation

**Outcome** — One conversation list beside the active conversation on desktop. One pane at a time on narrow screens.

- Inspect MessengerTemplate.tsx and .css, CommunityPageTemplates.css and App.tsx. At 64rem the current container rule exposes two adjacent lists. Reuse the existing list tabs or Circle access to retain both sets of actions without a permanent extra contacts column.
- Align thread rows with D2. Show name, preview, time and unread state without competing badges. Keep search, groups, invitations, archived states and direct links. Keep the active thread obvious when scrolling.
- Preserve #messenger, buddy and group parameters, browser history, per-thread drafts, older-history loading, unread markers, reconnect, retries and unsend. Keep threads usable in Explorer windows and preserve focus and scroll on mobile Back.
- **Pass when** a user can find a person, open a group, switch threads and return to the same draft without losing context. Check widths immediately above and below both existing container thresholds and with Circle open.
- **Tests** — MessengerTemplate, AppNavigation, AppSimpleMode, CommunityRail and relevant group conversation tests.

## D3b · Messenger composer, attachments and media picker

**Outcome** — A stable compose area above the player and keyboard, with a clear distinction between choosing media and sending it.

- Inspect ChatComposer, MessengerTemplate, CommunityPageTemplates.css and useChatConnection.ts. Consolidate conflicting composer styles at their owner. Keep multiline input, attachments and Send aligned. Use a restrained Share media trigger and clear primary Send.
- Anchor the desktop picker to the conversation end edge. Keep the mobile modal, search, type tabs, eligible files and packs, preview and Upload New. Preserve the active recipient and conversation locks. Cancel sends nothing. Thread changes close the picker and keep drafts separate.
- **Pass when** long text, older messages, attachments, playback, keyboard opening, upload return, blocked users, failed sends and retry preserve the correct draft and destination. The last message stays visible and focus returns predictably.
- **Tests** — ChatComposer, MessengerTemplate, ShareDialog, ShareDubDialog, SharePackDialog and relevant upload/navigation suites.

## D4 · Shared actions, header and upload hierarchy

**Outcome** — One visual language for commands across the header, editor, cards and dialogs.

- Inspect Button, AppHeader, SearchField, MediaPalette.css, App.tsx, PackEditor and PackWorkspace. AppHeader adds a Plus icon while App.tsx supplies “+ Upload”. Render one visible plus and preserve the accessible name and tutorial targets.
- Compare existing button sizes, focus, busy, icon-only, destructive, social and media treatments in one story. Reuse established roles. Remove only demonstrated overrides. Check the repeated brand at wide widths while preserving identity when the rail collapses.
- Resolve duplicate pack title, Close editor and Leave pack editor presentation after tracing their different destinations. Preserve a safe exit for each journey, dirty guards and pack steps. Keep the new title-only upload header, full-width square action bar and + Upload draft return. The latest user instructions supersede older Back, Close, Minimize and Resume requests in Upload-studio-alignment.md.
- **Pass when** each action has a clear purpose, touch and keyboard exits work, and changing media or navigating away never silently discards a draft.
- **Tests** — Button, AppHeader, SearchField, AppNavigation, MobileInputScale, Packs, DubUploadForm and AppOnboarding.

## D5 · Vault, collection and release rows

**Outcome** — Consistent scanning across discovery, owned, shared and saved collections.

- Inspect CollectionTabs, collection header and search, DubCard, DubPackCard and distribution styles. Align the heading, search, filters, sort and contextual upload action. Give titles, metadata, waveform, duration and actions stable positions across singles and packs.
- Distinguish playing, selected, expanded, saved, private, draft, unavailable and A-List states. Keep mixed collections, eligibility, counts, order, exact pack playback and per-track actions. Preserve empty, filtered-empty and error recovery.
- **Pass when** switching vaults, expanding a pack, filtering, playing and sharing work without horizontal overflow or unexpected layout movement. Compare long titles and restricted accounts.
- **Tests** — CollectionTabs, CollectionSearchScroll, mediaCollection, DubCard, DubPackCard, DistributionSurfaces and AppOpenPack.

## D6 · Integrated release check

**Outcome** — A repeatable set of cross-screen checks for the combined design.

- Play a pack → change vault → open Circle → open a thread → type a draft → select media → cancel → return to the draft. Verify actual playback, queue and focus throughout.
- Start a private upload → navigate away → return via + Upload → review files → dismiss Activity → start another transfer. Verify that dismissing the overlay neither clears results nor stops transfers. Check failed and partial outcomes with isolated fixtures.
- Repeat on phone, short desktop and Explorer with a docked or minimized player. Check narrow widths, reconnect, empty states, restricted actions and keyboard access. Capture paired evidence and classify failures against fresh baselines. Fix regressions introduced by D1–D5. List unrelated failures separately.
- **Tests** — Rerun the affected suites above plus ActivityWindows, Modal, Workspace, WindowWorkspace and AppOnboarding. Report any gaps in browser, audio or device coverage explicitly.

