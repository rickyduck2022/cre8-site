# Private group conversations

[Developer handbook](../developer/README.md)

## User journey

Start a group from **New group** in Messenger, **New group conversation** in the
start-conversation dialog, or **Add people** in a direct thread’s header. The current friend stays selected.
In an active group the creator’s plus opens the invitation picker directly.
Creating from a direct thread preselects that friend; it never converts, merges
or copies the direct conversation. Supply a name (1-80 characters) and invite
2-19 existing friends.

Groups reserve at most **20 places**, counting the creator, accepted members and
pending invitations. Invitees see the group name and inviter in Messenger and
must accept or decline. They cannot read messages before accepting. A cancelled
or replaced invitation cannot be used later.

The creator sees the conversation immediately, even with no messages and only
themselves joined. Conversation rows and the header distinguish joined people
from pending invitations. The initial thread explains the wait and offers
Manage invitations; the creator can write a welcome before others accept.
Standalone creation selects Conversations and opens the new thread.

The creator can rename, invite friends, cancel invitations and remove members
through Group details. Members can leave. Leaving or removal removes conversation
access; group participation does not create friendships between members.

**Close group** is the creator's leave action: confirmation archives the group
read-only for the creator and remaining members and cancels pending invitations.
Archived groups allow history/read-state access but reject messages, unsend,
renaming and invitations. Other members can leave an archive.

Accepted members see the full message history, including author identities.
Existing private/A-List attachment permissions still apply: joining does not
grant retrospective access. Unavailable attachments use Messenger's existing
redaction. Sending media validates every current member before writing messages,
shares or grants. Private packs require confirmation to grant all current
recipients access; pending invitees are not recipients. Unsend and leaving do not
revoke previously granted media access.

Group conversations use the existing desktop/mobile list/thread layout and can
open in grouped workspace windows. Drafts are separate per thread and are not
saved in workspace layouts. Removed groups disappear from windows and snapshots.

## Private publishing

First-publish track and pack forms offer **Keep private** (default), **Create
group conversation**, and **Send individually** beside Private distribution.
Group mode collects a name and 2-19 friends; individual mode needs at least one.
The pack review step summarizes the choice. File uploads, Save draft, failed
publication and later edits never dispatch this first-publish delivery.

After publication, group delivery commits the group, invitations, one initial
attachment and explicitly confirmed release grants together. Selected invitees
can access this release immediately, including all current files of a shared
pack, but must accept before reading the group. This explicit initial share is
the only exception to ordinary sends excluding pending invitees; accepting any
invitation still does not grant unrelated historical media.

The user stays on the release result with **Open conversation**, rather than
being redirected to Messenger. Individual mode sends separate direct messages.
Delivery failures retain the published release and offer **Retry delivery**.
Confirmed individual successes are skipped, and stable request identifiers
prevent duplicate groups/messages after a lost response. Retry never uploads or
publishes again. Delivery choices are local to the publishing session, not
stored as draft metadata.

## Data and API

[API implementation](../../apps/api/src/server.mjs),
[group lifecycle helpers](../../apps/api/src/groupConversations.mjs),
[domain types](../../packages/ui/src/types/domain.ts),
[Messenger](../../packages/ui/src/templates/MessengerTemplate/MessengerTemplate.tsx)
and [application hook](../../apps/web/src/hooks/useCommunity.ts) own the feature.

Schema **8** adds `groupConversations` alongside unchanged direct conversations.
Each group stores canonical messages once, creator/members, pending invitations,
monotonic message sequences and per-member read sequences. Sender-relative
`you`/`them` and author profiles are projected per viewer. Snapshots expose only
accepted groups plus minimal invitations; pending people cannot fetch details.
The newest 30 messages are returned initially; older pages use message-ID cursors.
Tombstone IDs reconcile unsent messages in already-loaded older pages.
Per-account group revisions prevent delayed snapshots from restoring a group
after removal or rolling back a newer membership/read-state change. Delayed group
requests are also discarded after the account changes.

| Route | Request / behavior |
| --- | --- |
| `POST /api/group-conversations` | `{name, userIds}`; returns `{groupId, snapshot}` |
| `GET /api/group-conversations/:id` | Authorized group summary |
| `GET /api/group-conversations/:id/messages?before=:messageId` | Paged history, `hasMoreMessages` |
| `POST /api/group-conversations/:id/messages` | `{text, dubId?, packId?, confirmPackAccess?}` |
| `DELETE /api/group-conversations/:id/messages/:messageId` | Unsend own message in an open group |
| `POST /api/group-conversations/:id/accept` or `/decline` | `{invitationId}`; invitee only |
| `POST /api/group-conversations/:id/invite` | `{userId}`; creator's existing friend |
| `POST /api/group-conversations/:id/cancel` | `{invitationId}`; creator only |
| `POST /api/group-conversations/:id/remove` | `{userId}`; creator removes another member |
| `POST /api/group-conversations/:id/rename` | `{name}`; creator only |
| `POST /api/group-conversations/:id/leave` | Creator requires `{confirm:true}` to archive |
| `POST /api/group-conversations/:id/read` | Mark current history read |

Mutations return the caller's community snapshot except creation. Direct-chat
endpoints retain their friendship-ID contract. Client thread keys use
`group:<id>`, workspace window IDs use `conversation:group:<id>`, and links use
`#messenger?group=<id>`. Push payloads explicitly carry `groupId`, while existing
`buddyId` push targets remain supported.

All mutation responses and realtime/push effects retain the API's commit ordering.
WebSocket delivery remains process-local; this does not add distributed chat.

Group creation accepts an optional `requestId` (1-128 ASCII letters, digits,
colon, underscore or hyphen). Initial release delivery additionally supplies
`initialShare: {dubId?, packId?, confirmAccess:true}` with exactly one owned,
published private release and requires `requestId`. Preflight completes before
granting access or inserting the group. Direct-message sends also accept
`requestId`. Replaying an identical keyed request returns the committed result;
reusing its key with a different payload returns 409. Minimal replay metadata
is retained on existing group/sender-message records and validated on import;
it does not require a new collection or storage version.

## Storage upgrade and validation

JSON v7 data normalizes to v8 with an empty group collection, preserving direct
history. Back up JSON/media before upgrading as with other schema changes.

For PostgreSQL, stop application writers, take a verified backup and explicitly
run the documented [database migration command](../../apps/api/README.md#explicit-bootstrap).
The unchanged initial SQL checksum identifies v7; the transactional v8 upgrade
extends the collection/schema constraints and records the combined checksum.
Unknown checksums fail closed. Application startup does not automatically upgrade
PostgreSQL. Import inspection normalizes supported JSON before validation; it does
not modify the source.

Focused validation:

```powershell
node --test apps\api\test\group-conversations.test.mjs apps\api\test\community-postgres.test.mjs apps\api\test\push-worker.test.mjs
pnpm.cmd --filter @craft/ui exec vitest run src\templates\MessengerTemplate\MessengerTemplate.test.tsx src\organisms\GroupConversationDialogs\GroupConversationDialogs.test.tsx src\CommunityReconnect.test.tsx
```

Real PostgreSQL integration requires the explicitly configured disposable
loopback test database described in the API README. Unit migration checks are
not a substitute for that integration run.

Public groups, ownership transfer, arbitrary file attachments, calls, typing
indicators and read receipts are not included.
