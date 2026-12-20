# Your Circle hierarchy · CRE8-UI-04

**Approved and implemented locally.** The colour assignments in UI-01 are independent.

## Audit and intended hierarchy

CommunityPanel already supplies the rail, sticky controls and scrolling viewport.
Previously CommunityRail selected the card variant for each SidebarSection and for ArtistCard
inside those sections. Section backgrounds, header treatments, inner row
borders and repeated insets accumulated. Music also added sub-tabs and a second set of
section gaps. The tab panels, lists, headings and privacy controls have distinct
semantics and should stay mounted as today.

- Your Circle and friend count
  - Social | Music
  - Social sections with a heading, optional count and rows
    - Invitations with respond controls when present
    - Online friends with avatar, name, username, presence and Message
    - Visibility setting with its explanation
    - Suggested friends with Add and Find friends
    - Grow your circle with the existing embedded invitation action
  - Music sub-tabs with a heading, release rows and existing playback controls

## Implementation

1. In apps/web/src/components/CommunityRail.tsx switch both panels to the
   default SidebarSection and use compact ArtistCard for members. Keep
   SectionLabel, Badge, Checkbox, GroupInvitationCard, InviteCard embedded,
   CollectionTabs and AudioPlayer. Preserve the existing permission checks,
   callbacks, keyboard order, panel IDs, hidden states and request lifecycle.
   Keep meaningful invitation decisions grouped. Use inline empty and loading
   copy and retain alerts with Retry.
2. In apps/web/src/components/CommunityRail.css let the section own its inset.
   Use the existing adjacent-section border and remove redundant stack gaps.
   Align Social and Music headings and rows using --spacing-2, --spacing-3,
   --inset-compact, --type-size-compact and --text-secondary. Keep one
   --surface-raised rail with a --border-default edge. Use social buttons and
   --action-primary-pressed for Social, existing media variants for Music.
   Leave shared card defaults, player layout and palette definitions alone.
3. Preserve CommunityPanel's single viewport and collapse behaviour. Allow
   long names to wrap and inline actions to flow below at narrow widths.
   Retain visible focus and target size. Check the phone Your Circle route,
   collapsed rail and short desktop above expanded and minimized players.

## Acceptance checks

Update packages/ui/src/organisms/CommunityPanel/CommunityPanel.stories.tsx
with both tab states, long names, no friends, loading and retry. Reuse
packages/ui/src/molecules/ArtistCard/ArtistCard.stories.tsx for compact rows.
Exercise packages/ui/src/CommunityRail.test.tsx and
packages/ui/src/organisms/CommunityPanel/CommunityPanel.test.tsx after
ordered builds. Verify mutual presence and opt-out, discovery, invitation
generation and sharing, chat launch, tab focus, music history, queue identity
and playback in both modes and themes at 320, 390, 768 and desktop widths.
Check scroll reachability, accessible names, clipping and footer collisions.
No data or API work is needed.
