# Messenger · Studio implementation briefs

Planning only. These four passes expand D3a and D3b in [Studio design deliverables](Studio-design-deliverables.md). Start with M1. Each pass should be usable on its own.

> Implement M1 from tasks/Messenger-studio.md. Follow AGENTS.md, tasks/prompts/design-quality.md and the shared checks below. Preserve existing work. Capture before and after, test, critique, fix and recheck. Stop after this pass.

Replace M1 with M2, M3 or M4 for later passes.

## Shared contract

Read the frontend and testing handbooks, docs/packs.md, docs/features/group-conversations.md and [Media upload and Messenger](Media-upload-and-messenger.md). Compare the chat and share flows in [Studio](../plans/cre8-review/CRE8-Studio.html) and sections 02–05 of [the design plan](../plans/cre8-review/CRE8-Plan.md) with current source. Keep all real destinations, permissions, tutorial anchors and callbacks. No backend, storage or audio engine changes.

Aim for one quiet list, one primary thread and one stable compose area. Use existing semantic surfaces, spacing and type roles. Keep identity and message text prominent, times and delivery information secondary. Use one divider per region. Reserve media colours for media and use a separate visible state for unread, selection and keyboard focus. Reuse shared controls. Keep Your Circle accessible and preserve the new footer, header icon and dismissible Activity.

## M1 · Thread navigation and layout

**Source** — MessengerTemplate.tsx and .css, CommunityPageTemplates.css, CollectionTabs, App.tsx and the CommunityRail layout.

- At 64rem the current Messenger container exposes Friends and Conversations together and hides the tabs. Keep the two existing tabs in one list pane on wide screens. Provide a compact search for the selected list and retain invitations, unread counts, separate queries, pagination and group creation.
- Standardize each row around an avatar, name, short preview, time and trailing unread count. Align this with Your Circle. Truncate previews before names and keep the full accessible name. Use an understated current marker like the left navigation. Distinguish no contacts, no conversations and no search matches.
- Retain the single-pane flow below 44rem and conversation-only Explorer windows. Use available container width. On Back, return to the originating row and scroll position. Preserve #messenger, buddy and group links, browser history and drafts.
- **Accept** when switching Friends → conversation → Back works by pointer and keyboard, the list never occupies two columns, and Circle can open without squeezing the thread into an unusable strip. Test just below and above 44rem and 64rem with long names and group invites. Follow [WAI tabs guidance](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/).
- **Tests** — MessengerTemplate, CollectionTabs, CommunityRail, AppNavigation.

## M2 · Thread header, messages and history

**Source** — MessengerTemplate, its scroll viewport, shared identity and media components, group dialogs and useChatConnection.ts for state ownership.

- Use a compact identity header with presence or group details. Keep conversation tools reachable and ordered. Preserve invitations, member management, open-in-window, archived groups and unsend eligibility.
- Group consecutive messages visually by sender and day. Keep sender and time available to assistive technology. Wrap long links and filenames. Use compact attachment rows with the existing media colours, playback controls and organic waveform. Opening a conversation must never autoplay.
- Audit the existing role="log" and scrollToBottomKey. Keep the newest message in view when following the conversation. Preserve the reading position when loading older history or receiving a message while scrolled up. Offer a jump to latest when needed. Avoid announcing history as new messages or moving focus on receipt. Follow [W3C guidance for chat logs](https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA23).
- **Accept** with direct and group threads, long history, incoming media, offline/reconnect, failed messages, blocked recipients and archived groups. Verify the last message remains reachable above the composer and player.
- **Tests** — MessengerTemplate, GroupConversationDialogs, AppPlayer, AppSimpleMode.

## M3 · Composer, drafts and delivery feedback

**Source** — ChatComposer.tsx and .css, MessengerTemplate.tsx and .css, CommunityPageTemplates.css. Compare overlapping composer rules before moving them to their owning component.

- Use one continuous bottom bar with the existing Share media trigger, a growing multiline field and one clear Send action. Cap growth and scroll the field internally. Reserve the actual player, mobile tabs, safe area and keyboard space. Keep the active field and focus ring visible under zoom. Check [WCAG focus visibility](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html).
- Retain Enter to send, Shift+Enter for newline and existing IME composition safeguards. Keep recipient-keyed drafts. Show sending, failure and retry beside the affected conversation. Never clear another thread’s draft when a delayed send resolves. Keep archived threads readable.
- **Accept** when switching direct and group threads with unsent multiline drafts, opening and dismissing tools, retrying after failure and resizing the player preserve text, recipient and focus. Verify no duplicate sends.
- **Tests** — ChatComposer, MessengerTemplate, FooterPlayerLayout, AppNavigation.

## M4 · Media picker and private upload return

**Source** — SharePickerContainer in MessengerTemplate, ActionMenu, CollectionTabs, shared search, App.tsx and the thread-aware upload flows.

- Anchor the desktop picker to the right inside the conversation. Constrain it to the available thread rectangle and use the existing modal on phones. Keep search, filters and results reachable. Respect the current category eligibility for Dubs, Vocals, packs and Stems/Presets.
- Use the existing muted category tint for Share media. Separate browsing from sending. Show the selected recipient and preserve private destination locks through Upload New. Do not invent extra confirmation steps.
- On dismissal restore focus to the trigger. Thread changes close the picker. In a modal keep focus inside while open and support Escape. See [WAI dialog guidance](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/).
- **Accept** when cancel sends nothing, switching conversations cannot send to a stale recipient, failed delivery can retry without re-upload, and returning from upload restores the correct conversation and draft. Test Activity open, collapsed and dismissed.
- **Tests** — MessengerTemplate, ActionMenu, ChatComposer, PrivateDeliveryField, AppNavigation, ActivityWindows and applicable pack tests.

## Evidence required for each pass

Use the shared build and baseline checks in [Studio design deliverables](Studio-design-deliverables.md). Record the pre-change journey and named failures. Preserve unrelated edits and assertions. Use isolated synthetic accounts and fixtures. Check dark and light, Simple and Explorer, desktop, tablet, 390px, 320px, short height and 200% zoom. Aim for 44px touch targets. Verify keyboard, focus return, contrast, reduced motion and scroll boundaries. Check the real shell with playback running, Circle visible and Activity present. Compare paired screenshots, fix issues and repeat. Document specialist contract changes. Report exact test results, regressions and unverified cases, including real device keyboard and screen-reader testing.
