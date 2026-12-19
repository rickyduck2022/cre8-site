# Make uploads specific to each media page and group Messenger under Communication

**Issue type** Story

## User story

As a creator, I want to see what I can upload from the page I'm on and where to start a conversation, so I can publish the right media or share it privately without confusing the two actions.

## Acceptance criteria

### AC1 — Upload from a media page

For an account with upload access, show one contextual button beside the page title in a consistent position. Remove the Upload shortcuts from the expanded media sidebar groups. The global action remains available separately.

| Page | Button label | Existing accent | Opens |
| --- | --- | --- | --- |
| Dubs | Upload a dub | Cyan | Dub upload |
| Vocals | Upload vocals | Violet | Vocal upload |
| Stems/Presets | Upload stems/presets | Green | Private Stems/Presets bundle upload |

The correct media type is selected on entry. Keep the existing single/pack choices where supported. Opening a flow never publishes, shares or changes the audience. Switching between pages must not carry over the previous media type.

### AC2 — Upload from anywhere

The global header shows a neutral **+ Upload** button. On every page where it is available, including Stems/Presets and Messenger, it opens the same three-option picker before file selection. Show **Dubs**, **Vocals** and **Stems/Presets** together, each with its matching icon, text and accent. Each option opens the same flow as AC1. Cancel returns focus to the trigger and leaves the current page and drafts intact.

### AC3 — Find Messenger

Place a **Communication** group below the three media destinations in the desktop sidebar. Show one neutral **Messenger** link there with a chat icon and a distinct active state. Show the unread message count when positive and hide the badge at zero. Preserve existing navigation links, deep links, back/forward behaviour and mobile access. Mobile users must see equivalent unread information without duplicate Messenger entries in the same menu.

### AC4 — Send or share in a thread

In direct and group conversations, **Send** is the orange primary action. **Share media** is a secondary action that opens the existing media menu for the current conversation. Opening or cancelling it preserves the message draft and sends nothing. Preserve current recipient, permissions, pending, archived and retry behaviour. Verify that sending a message still submits exactly once.

### AC5 — Accessible, responsive controls

Check Simple and Explorer modes, supported themes, desktop, 320px and 390px widths, and short screens. Allow the page action to wrap directly below its heading. Keep labels readable, actions reachable and focus visible without horizontal scrolling. Support keyboard activation, Escape dismissal and focus return. Verify contrast and touch targets. Labels and icons must identify media without relying on colour.

### AC6 — Regression coverage and documentation

Add or update focused tests for each entry point, picker choice, upload access restriction, unread badge, and Send versus Share media behaviour. Confirm a user without upload access cannot open an editor through the new controls. Preserve existing busy and dirty-editor protections. Document the new entry points and update affected tutorial targets and copy if needed.

## Scope and design decisions

- The three target pages are `#dubs`, `#vocals` and the existing private `#stems-presets` destination. Keep the distinct discovery vault, personal collections and A-List routes intact. This story adds no new routes or window type.
- This story supersedes [SCRUM-16](SCRUM-16.md) only for the upload entry points listed above. Leave submit buttons, upload forms, drop targets, the in-thread upload action and unrelated orange actions unchanged.
- Reuse the shared media accents and general primary/secondary treatments. No fourth upload colour, page-local colour literals, new dependencies, API changes or permission changes.

## Qwen implementation notes

Use [the development workflow](prompts/01-development.md). Inspect these symbols as needed. Confirm existing behaviour before editing.

### Verified component map

- Dubs and Vocals share [LatestDubsTemplate](../packages/ui/src/templates/LatestDubsTemplate/LatestDubsTemplate.tsx). Use the compact heading branch, preserving owned collection actions. There is no separate VocalsTemplate.
- Private Stems/Presets uses [SharedWithMeTemplate](../packages/ui/src/templates/SharedWithMeTemplate/SharedWithMeTemplate.tsx). Reuse `onUploadStems` and account for both existing desktop and mobile controls. Do not create a StemsPresetsTemplate.
- [AppHeader](../packages/ui/src/organisms/AppHeader/AppHeader.tsx) renders the global trigger. App.tsx supplies its callback, sidebar sections and unread badge. Preserve the existing badge logic. MessengerTemplate owns thread UI, not the main sidebar. These source findings supersede conflicting assumptions in the draft plan.

<!-- qwen-source: apps/web/src/app/App.tsx navigation.splice( -->
<!-- qwen-source: apps/web/src/app/App.tsx const interactiveNavigationSections -->
<!-- qwen-source: apps/web/src/app/App.tsx compactHeader={Boolean(vaultKind)} -->
<!-- qwen-source: packages/ui/src/templates/LatestDubsTemplate/LatestDubsTemplate.tsx {compactHeader ? ( -->
<!-- qwen-source: apps/web/src/app/App.tsx <SharedWithMeTemplate -->
<!-- qwen-source: packages/ui/src/templates/SharedWithMeTemplate/SharedWithMeTemplate.tsx <h1 id="stems-title" -->
<!-- qwen-source: packages/ui/src/organisms/AppHeader/AppHeader.tsx onClick={onCreate} -->
<!-- qwen-source: apps/web/src/app/App.tsx onCreate={() => headerUploadKind -->
<!-- qwen-source: packages/ui/src/templates/MessengerTemplate/MessengerTemplate.tsx actions={<ActionMenu -->
<!-- qwen-source: packages/ui/src/molecules/ChatComposer/ChatComposer.tsx aria-label="Send message" -->

| Area | Start here |
| --- | --- |
| Navigation and access | [App.tsx](../apps/web/src/app/App.tsx) — `createNavigationSections`, `interactiveNavigationSections`, `headerUploadKind`, `canUpload`. Check desktop and mobile independently. |
| Upload flow | In the same file trace `uploadChooser`, `openSingleUpload`, `openPackJourney`, `openStemUpload` and the existing upload tutorial events. Reuse editor guards. Verify which component renders each page title. |
| Theme | [Button](../packages/ui/src/atoms/Button/Button.tsx), [media palette](../packages/ui/src/foundations/MediaPalette.css) and [semantic tokens](../packages/tokens/src/theme.css). Check existing action domains before adding styles. |
| Messenger | [MessengerTemplate](../packages/ui/src/templates/MessengerTemplate/MessengerTemplate.tsx) supplies the Share menu through the actions prop. [ChatComposer](../packages/ui/src/molecules/ChatComposer/ChatComposer.tsx) owns Send. Preserve the accessible name “Send message”. |

## Verification

Start with [AppNavigation.test.tsx](../packages/ui/src/AppNavigation.test.tsx). Its contextual upload test currently looks in the sidebar. Move that assertion to the page heading area and verify the correct editor opens. Check whether the mocked template renders the new action. Exercise real controls in component tests. Verify the old shortcut is absent.

Check [AppHeader](../packages/ui/src/organisms/AppHeader/AppHeader.test.tsx), [MobileNavigation](../packages/ui/src/organisms/MobileNavigation/MobileNavigation.test.tsx), [MessengerTemplate](../packages/ui/src/templates/MessengerTemplate/MessengerTemplate.test.tsx) and [ChatComposer](../packages/ui/src/molecules/ChatComposer/ChatComposer.test.tsx). Update only expectations affected by this story. Follow [testing and build guidance](../docs/developer/testing.md).

For manual QA, start with an unsent message, open and cancel both global Upload and Share media, then send the draft. Confirm the intended thread receives one message and no attachment. Repeat the upload checks after switching from Vocals to Stems/Presets and back to Dubs.
