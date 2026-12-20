import type { Meta, StoryObj } from "@storybook/react";
import { MessengerTemplate } from "./MessengerTemplate";
import type { Buddy, Conversation, Dub, GroupConversation } from "../communityTypes";

const buddies: Buddy[] = [
  {
    id: "evan",
    username: "evan.wav",
    displayName: "Evan",
    presence: "online",
    genre: "House, Garage",
    role: "Producer",
    bio: "Making warm sounds for small rooms.",
    groups: ["Friends"],
  },
  {
    id: "serena",
    username: "serena",
    displayName: "Serena",
    presence: "away",
    genre: "Jungle, DnB",
    role: "DJ",
    bio: "Digging through old records and new dubs.",
    groups: ["Friends"],
  },
];

const dubs: Dub[] = [
  {
    id: "night-shift",
    title: "Night Shift",
    artist: "Evan.wav",
    uploader: "evan.wav",
    uploaderDisplayName: "Evan",
    uploadedAt: "2026-11-05T15:42:00.000Z",
    bpm: 128,
    genre: "Deep House",
    duration: "05:11",
    likes: 212,
    downloads: 248,
    artwork: "artwork-green",
    message: "For the rooms that don't need a big drop.",
  },
];

const conversations: Conversation[] = [
  {
    buddyId: "evan",
    messages: [
      {
        id: "message-1",
        sender: "them",
        text: "Been working on something new. Want an early listen?",
        sentAt: "2026-11-07T14:52:00.000Z",
      },
      {
        id: "message-2",
        sender: "you",
        text: "Always. Send it over!",
        sentAt: "2026-11-07T14:55:00.000Z",
        dubId: "night-shift",
      },
    ],
  },
];

const meta = {
  title: "Templates/Messenger",
  component: MessengerTemplate,
  parameters: { layout: "fullscreen" },
  args: {
    buddies,
    conversations,
    dubs,
    shareableDubs: dubs,
    initialBuddyId: "evan",
    chatConnectionStatus: "connected",
    nowPlayingId: null,
    isPlaying: false,
    onOpenProfile: () => undefined,
    onPlay: () => undefined,
    onStartConversation: () => undefined,
    onUploadNew: () => undefined,
    onSelectConversation: () => undefined,
    onLoadOlderMessages: async () => true,
    onSearchMessages: async (query: string) => conversations.flatMap((conversation) => {
      const message = [...conversation.messages].reverse().find((item) => !item.unsent && item.text.toLocaleLowerCase().includes(query));
      return message ? [{ buddyId: conversation.buddyId, text: message.text, sentAt: message.sentAt }] : [];
    }),
    onCreateGroup: () => undefined,
    onSendMessage: () => true,
  },
} satisfies Meta<typeof MessengerTemplate>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const UnreadConversation: Story = { args: { buddies: buddies.map((buddy) => buddy.id === "evan" ? { ...buddy, unread: 3 } : buddy) } };
export const NoConversations: Story = { args: { initialBuddyId: "", conversations: [] } };
export const ConversationWindow: Story = { args: { conversationOnly: true } };

const pendingGroup: GroupConversation = { id: "studio", name: "Studio sessions", creatorId: "you", archived: false,
  members: [{ userId: "you", username: "you", displayName: "You" }], invitations: [
    { id: "invite-evan", userId: "evan", username: "evan.wav", displayName: "Evan" },
    { id: "invite-serena", userId: "serena", username: "serena", displayName: "Serena" },
  ], messages: [], hasMoreMessages: false, unread: 0 };
export const WaitingForFriends: Story = { args: { initialBuddyId: "group:studio", groupConversations: [pendingGroup], onGroupDetails: () => undefined } };
export const GroupInvitation: Story = { args: { initialBuddyId: "", conversations: [],
  groupInvitations: [{ id: "invite", groupId: "studio", name: "Studio sessions", inviter: "Evan" }], onRespondGroupInvitation: async () => true } };
export const ArchivedGroup: Story = { args: { initialBuddyId: "group:studio", groupConversations: [{ ...pendingGroup, archived: true, invitations: [],
  messages: [{ id: "welcome", sender: "you", text: "Welcome to the session.", sentAt: "2026-11-17T12:00:00Z" }] }] } };

export const LongNamesAndInvitations: Story = {
  args: {
    ...GroupInvitation.args,
    conversations,
    initialBuddyId: "evan",
    buddies: [{ ...buddies[0], displayName: "Studio collective with a very long display name", unread: 12 }, buddies[1]],
    groupConversations: [pendingGroup],
  },
};
