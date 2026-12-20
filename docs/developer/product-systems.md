# Product systems and invariants

[Handbook](README.md) / Product systems

This is the feature-to-code map, not a second copy of every product contract.
See [packs and workspaces](../packs.md) for detailed user journeys and limits.

## Identity, profiles and A-List

Authentication/profile operations and member lookup are implemented in the
[API server](../../apps/api/src/server.mjs), exposed through
[`useCommunity`](../../apps/web/src/hooks/useCommunity.ts) and composed in
[App](../../apps/web/src/app/App.tsx). Registration/profile UI uses shared
[organisms](../../packages/ui/src/organisms) and
[ProfileTemplate](../../packages/ui/src/templates/ProfileTemplate/ProfileTemplate.tsx).

Sessions use the API cookie; profile role text is not an authorization grant.
Friend search and public/profile media are access-filtered server-side.
A-List applications use the app
[submission form](../../apps/web/src/components/AListApplication.tsx), with
decisions in the [admin console](../../apps/admin/README.md).
An approval-gated feed and externally shareable public A-List releases are
different policies. Do not infer access from orange styling.

## Discovery, owned media and received shares

The three media domains are `dub`, `sample` and `vocal`, declared in
[domain types](../../packages/ui/src/types/domain.ts). Collection composition
uses [LatestDubsTemplate](../../packages/ui/src/templates/LatestDubsTemplate/LatestDubsTemplate.tsx),
[MyDubsTemplate](../../packages/ui/src/templates/MyDubsTemplate/MyDubsTemplate.tsx),
[SharedWithMeTemplate](../../packages/ui/src/templates/SharedWithMeTemplate/SharedWithMeTemplate.tsx)
and [shared filters](../../packages/ui/src/utils/collectionFilters.ts).

- Published Sample Pack membership classifies a file as a sample; draft
  membership alone does not.
- Explicit Vocal upload or published Vocal Pack membership classifies a vocal
  before considering Sample Pack membership. Classification and grants are
  independent; no duplicate underlying media is created.
- Dub Packs accept dubs; Sample Packs accept samples/vocals; Vocal Packs accept
  vocals. API and pickers enforce compatibility and audience rules.
- My Uploads contains only owned files/packs, including drafts. Full Library
  contains currently authorized tracks, not fictitious download history.
- Received collections depend on actual received shares/current grants, not
  merely public discovery. Pack member files are not repeated as standalone
  cards when their received pack is displayed.
- Search/filter combinations for a pack's file metadata must match a single
  member file, not satisfy each criterion using a different file.

Changes must reach navigation/counts, profile media, search, shared links,
Messenger attachments, player queues and owned/received surfaces together.

## Uploads, packs and downloads

Entry points:
[PackWorkspace](../../apps/web/src/components/PackWorkspace.tsx),
[PackEditor](../../apps/web/src/components/PackEditor.tsx),
[PackView](../../apps/web/src/components/PackView.tsx),
[pack service](../../apps/web/src/services/packs.ts),
[upload helper](../../apps/web/src/services/uploadFile.ts) and
[DubUploadForm](../../packages/ui/src/molecules/DubUploadForm/DubUploadForm.tsx).

Upload entry points (see [the story](../../tasks/Media-upload-and-messenger.md)):
the Dubs, Vocals and private Stems/Presets page headings each show one
contextual upload button in that media's accent (**Upload a dub**,
**Upload vocals**, **Upload stems/presets**) for accounts with upload access,
and the global header’s **+ Upload** opens a colour-coded picker
(Dubs, Dub Pack, Vocals, Vocal Pack, Stems/Presets) before any editor or file selection. Every
entry routes through the same guarded openers in
[App.tsx](../../apps/web/src/app/App.tsx), so busy/dirty-editor protections
and the upload-access check apply everywhere; choosing a type never
publishes, shares or changes the audience. Messenger sits under the desktop
sidebar's **Communication** group, and in a thread **Send** (orange primary)
sends the message while **Share media** (secondary) only opens the share
menu — publishing from an upload entry point and privately sharing media
into a conversation are different actions, and opening or cancelling either
picker sends nothing. The desktop library opens above the right edge of
the composer. Mobile keeps the modal. While the library is open, Share
media uses a muted cyan (Dubs), violet (Vocals) or green (Stems/Presets)
tint. Closing the library or changing threads restores the neutral button.

AC5 verification record (2026-12-19, local `dist` build, Playwright
Chromium): the page upload actions measure 44px tall in both themes at
desktop, 390px, 320px and short (390x360) viewports, wrap directly below
their heading at 390px and below, and produce no horizontal overflow at any
of those sizes. Keyboard Tab focus lands on the page action with a solid
2px focus outline. Computed text/background contrast for the three page
actions and for Send is 6.4:1 or better (Dubs 8.4:1, Vocals 7.5:1,
Stems/Presets 9.6:1, Send 6.4:1), and labels name the media in text, not
colour alone. Picker options and thread actions (Send, Share media)
measure 44px; the global header trigger is the small 32px header control,
labelled "+ Upload" and reachable in the header at every size. Simple and
Explorer coverage is automated (AppSimpleMode, AppNavigation and
MessengerTemplate suites); Escape dismissal and focus return are covered
by the AppNavigation picker test and the Messenger share-menu test. A
physical mobile device and Safari/Firefox were not available for this pass,
so those remain unverified here.

Pack Details -> Add files -> Review is shared between creation and editing.
Next validates and uploads pending files; retries target failures, not successful
files. Never silently omit pending/failed files at publication. Sample/Vocal
publication requires uploader-supplied licence text, included in the ZIP.

First-publish Private delivery uses the shared
[PrivateDeliveryField](../../packages/ui/src/molecules/PrivateDeliveryField/PrivateDeliveryField.tsx).
App coordinates publication separately from group/individual delivery and keeps
retry state keyed to the published release; PackEditor's first-publication
callback is distinct from draft/edit saves. Explicit group-upload release grants
do not bypass invitation acceptance for chat history. See the
[delivery contract](../features/group-conversations.md#private-publishing).

An owned pack can edit/upload inside its stable window. Busy load/upload/save and
dirty editor close guards are not bypassed by workspace navigation/deletion.
Uploaded files are separately persisted; cancelling the form is not a transaction
that rolls back every successful upload. Pack deletion/removal retains the file.
Changing shared file metadata affects the same file everywhere.

Downloads are authorized requests, not proof of completed transfers.
[`DubPackStatistics`](../../packages/ui/src/organisms/DubPackCard/DubPackStatistics.tsx)
separates whole-pack ZIP requests from total member-file requests. File counts
include ZIP downloads and activity outside that pack; ZIP tracking starts with
the update and missing counts show Unavailable.

## Audio and player contexts

[`useAudioPlayback`](../../apps/web/src/hooks/useAudioPlayback.ts) is the single
audio-engine owner. Main, pack, standalone-track and minimized controls must use
that engine rather than instantiate competing playback.

Each window context retains queue, progress, shuffle/repeat and history.
Selecting which context the main player displays is distinct from changing which
queue is audible. Window settings can select a context without interrupting
another audible context. Explicit play/seek/queue actions choose the correct
window context.

Pack playback uses exact ordered membership and pack queue identity. Shuffle
visits members, Previous retraces history, repeat loops the pack, and transport
must not escape to another pack sharing a track. Opening/focusing a window alone
must not start playback. Revoked or removed tracks cannot remain playable because
they were once present in a snapshot.

Only the global footer player opts into volume controls with `showVolume`.
Other players omit the range and mute button, even when passed playback
settings. In the desktop footer, mute and volume sit immediately to the
right of playback controls, before the waveform. Mobile and minimized layouts are unchanged.
The native range moves immediately and previews gain once per animation
frame on the shared audio element without rerendering the whole page.

Release, pointer cancellation, lost capture, blur and removal flush the last
pending value. Keyboard and mute changes go directly to the setter. It
clamps finite input, skips duplicate gain writes and schedules at most one
shared playback state commit per frame. Closing a player preserves pending
volume. Session reset restores the default. The repeat effect only updates
looping. Test real audio separately from render counts and slider values.

## Workspaces, windows and feature dialogs

Core modules:
[Workspace](../../packages/ui/src/workspaces/Workspace/Workspace.tsx),
[Window](../../packages/ui/src/organisms/Window/Window.tsx),
[workspace types/helpers](../../packages/ui/src/organisms/Window/workspace.ts),
[app persistence adapter](../../apps/web/src/hooks/useWindowWorkspace.ts) and
[API parser](../../apps/api/src/windowWorkspace.mjs).

- Workspaces are flat peers: Draft plus named workspaces. Opening activates the
  complete workspace; Manage separately edits its catalog.
- Startup recovery does not auto-play or reveal saved windows before the
  resume/start-empty choice in Explorer mode. Simple is a normal page/dialog
  app, not a running Draft.
- [AppModeContext](../../packages/ui/src/foundations/AppModeContext.tsx) supplies
  the account-bound presentation mode and live transition guards. App owns mode
  changes; Workspace supports the controlled mode and suspends its layers.
  Suspended layers keep layouts/content mounted but disable focus, outside
  interaction, drag/resize, active-group reporting and layout publication.
  Account hydration must not be interpreted as a user-requested mode switch.
- Simple routes file/pack opens to native detail dialogs, profiles/Messenger to
  pages, notifications to toasts/history and uploads to inline/form feedback.
  Shared Modal only becomes a feature window in Explorer. Editors register
  busy/discard guards; a cancelled switch leaves both mode and edits unchanged.
- Mode saves reuse the layout persistence adapter and preserve all Explorer
  ownership, layouts, active/viewed IDs and checkpoints. Returning to Explorer
  resumes the session without changing audible audio; Simple never writes player
  positioning preferences. Reload restores layout, not unsaved forms or autoplay.
- A dependency has one owner. Transfers retain whole-group membership/drafts;
  legacy nested workspace shells are migration data, not current UI.
- Automatic recovery snapshots and last explicit Save checkpoints differ.
  Discard restores checkpoint layout/membership, not published media edits.
- Outside interaction temporarily hides windows. Minimize retains membership;
  close does not necessarily remove catalog membership; switching workspace
  suspends the previous runtime and pauses its audio.
- Mixed groups are explicit. New pure media packs prefer an already open pure
  group of their own kind. Grouping and docking are independent.
- Transient feature dialogs and browser draft contents are session-only. Do not
  serialize File objects or message text into an account layout.

Read the [workspace contract](../packs.md#workspaces-and-saved-arrangements)
before changing any lifecycle, saved-layout or transfer logic.

## Library, friends, Messenger and activity

[LibraryTemplate](../../packages/ui/src/templates/LibraryTemplate/LibraryTemplate.tsx)
handles listening collections. App derives each personal vault from the union
of real download IDs and liked IDs, resolved against current accessible tracks
and scoped by media kind. `vaultKind` supplies its presentation; actual download
dates remain optional, never synthesized for liked-only files. Full Library
remains the separate all-accessible view. Media menus contain personal-vault
and owned-upload routes; All Uploads lives under Your space. A List feed routes
remain directly accessible but are not navigation entries.
[Crates](../features/crates.md) retain UI/API code but
are deferred from app navigation and are not an advertised live workflow.

Friends and messages are wired through `useCommunity`,
[`useChatConnection`](../../apps/web/src/hooks/useChatConnection.ts) and
[MessengerTemplate](../../packages/ui/src/templates/MessengerTemplate/MessengerTemplate.tsx).
REST performs mutations and paged message reads; `/api/chat` delivers authorized
community snapshots and reconnects. Access redaction applies to attachments too.
Unsending a message is not equivalent to revoking a private media grant.

[Private group conversations](../features/group-conversations.md) have a separate
identity and canonical history, accepted invitations and a 20-person limit
including pending invitations. The creator manages membership; closing archives
the group for current members. Direct conversations retain their existing IDs.
Group membership does not retrospectively grant access to restricted media.

[ActivityWindows](../../packages/ui/src/organisms/NotificationViewport/ActivityWindows.tsx)
and [useNotifications](../../apps/web/src/hooks/useNotifications.ts) compose
in-app notifications/upload results. Device push is optional and separate from
successful message persistence; see [operations](operations.md).

## Shared links, PWA and onboarding

Public landing pages:
[SharedDubPage](../../apps/web/src/components/SharedDubPage.tsx),
[SharedPackPage](../../apps/web/src/components/SharedPackPage.tsx).
Guests receive explicit shortened/reduced-quality previews, with sign-in actions
for originals/downloads. Private/restricted content must not leak via public
metadata, artwork or streams. A preview is not DRM.

[PwaStatus](../../apps/web/src/components/PwaStatus.tsx),
[PushSettings](../../apps/web/src/components/PushSettings.tsx) and
[VitePWA configuration](../../apps/web/vite.config.ts) own install/update/offline
UX. Cached shell is not offline audio or queued writes.

Interactive onboarding lives in
[feature code](../../apps/web/src/features/onboarding) and shared
[TutorialGuide](../../packages/ui/src/organisms/TutorialGuide).
Account completion/dismissal is platform-specific; the current step is in-session.
Typed activity is emitted at real successful boundaries. Guide-driven reveals,
failed requests and unrelated paired actions cannot satisfy a lesson.
Tutorial highlights must not intercept or hide the controls being taught.
The [onboarding contract](../onboarding.md) documents replay, skip, focus and
failure behavior.
