/**
 * Common domain types for UI components
 * 
 * This file exports domain types used across molecules and organisms
 * to avoid importing from templates and reduce upward dependencies.
 */

export type Presence = "online" | "away" | "offline";
export type MediaKind = "dub" | "stems-presets" | "vocal";
export type ActionDomain = MediaKind | "general";
export const artistTypes = ["producer", "vocalist"] as const;
export type ArtistType = typeof artistTypes[number];
export const artistTypeDetails: Record<ArtistType, { label: string; mediaKind: "dub" | "vocal"; description: string }> = {
  producer: { label: "Producer", mediaKind: "dub", description: "Create and share dubs, tracks and stems." },
  vocalist: { label: "Vocalist", mediaKind: "vocal", description: "Share vocals, hooks and acapellas." },
};

export interface ConversationRecipient {
  id: string;
  name: string;
}

export interface ConversationSearchMatch {
  buddyId: string;
  text: string;
  sentAt: string;
}

/** Owner-only account data; never part of a public member profile. */
export interface AccountDetails {
  email: string | null;
  pendingEmail: string | null;
  emailVerified: boolean;
  isArtist: boolean;
  artistType: ArtistType | null;
  canUpload: boolean;
  canOptOut: boolean;
}

export type AListRole = "DJ" | "Producer" | "DJ & Producer" | "MC / Vocalist" | "Other";

export type AListProvider = "instagram" | "tiktok" | "facebook" | "soundcloud";

export interface AListApplicationFields {
  artistName: string;
  roles: AListRole[];
  djExperience: string;
  producerExperience: string;
  events: string[];
  supporters: string[];
  labels: string[];
  social: Record<AListProvider, { url: string; followers: number | null }>;
  additionalInfo: string;
}

export interface AListApplication {
  id: string;
  userId: string;
  status: "pending" | "approved" | "rejected" | "more_information" | "revoked";
  createdAt: string;
  updatedAt: string;
  versions: Array<{ fields: AListApplicationFields; submittedAt: string }>;
  decisions: Array<{ action: string; note: string; administratorId: string; administrator: string; decidedAt: string }>;
}

export type ChatConnectionStatus =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected";

export interface Buddy {
  mutual?: boolean;
  id: string;
  userId?: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  presence: Presence;
  genre: string;
  role: string;
  bio: string;
  groups: string[];
  unread?: number;
  aListApproved?: boolean;
}

export interface MemberSearchResult {
  id: string;
  artistId?: string;
  username: string;
  displayName: string;
  genre: string;
  avatarUrl?: string;
  aListApproved?: boolean;
}

export interface Dub {
  allowDownloads?: boolean;
  canDownload?: boolean;
  id: string;
  mediaKind?: MediaKind;
  title: string;
  artist: string;
  artistId?: string;
  artistAListApproved?: boolean;
  uploaderAListApproved?: boolean;
  uploader: string;
  uploaderDisplayName: string;
  uploaderAvatarUrl?: string;
  uploadedAt: string;
  bpm: number;
  genre: string;
  tags?: string[];
  duration: string;
  likes: number;
  downloads: number;
  artwork: string;
  message: string;
  audioUrl?: string;
  audioFileName?: string;
  audioFormat?: string;
  bitrateKbps?: number;
  artworkUrl?: string;
  likedByCurrentUser?: boolean;
  downloadedByCurrentUser?: boolean;
  downloaders?: Array<{ username: string; displayName: string; downloadedAt: string; avatarUrl?: string; aListApproved?: boolean }>;
  distribution?: "worldwide" | "private" | "alist";
  aListPublic?: boolean;
  previewSeconds?: number;
  version?: number;
  sharedBuddyIds?: string[];
  grants?: Array<{ id: string; username: string; displayName: string; avatarUrl?: string; aListApproved?: boolean }>;
}

export interface LibraryDownload {
  downloadedAt: string;
  dub: Dub;
}

export interface DubPack {
  likedByCurrentUser?: boolean;
  allowDownloads?: boolean;
  canDownload?: boolean;
  id: string;
  title: string;
  description: string;
  kind: MediaKind;
  status: "draft" | "published";
  distribution: "worldwide" | "private" | "alist";
  aListPublic: boolean;
  licence: string;
  artworkUrl?: string;
  ownerUsername: string;
  ownerDisplayName: string;
  items: Array<{ dub: Dub; key?: string }>;
  presets?: Array<{ id: string; name: string; bytes: number; downloadUrl: string }>;
  grants?: Array<{ id: string; username: string; displayName: string }>;
  createdAt: string;
  publishedAt?: string;
  updatedAt: string;
  totalBytes: number;
  zipDownloads?: number;
}

export interface ArtistOption {
  id: string;
  name: string;
}

export interface ChatMessage {
  id: string;
  sender: "you" | "them";
  text: string;
  sentAt: string;
  dubId?: string;
  packId?: string;
  unsent?: boolean;
  author?: GroupPerson;
}

export interface GroupPerson {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  aListApproved?: boolean;
}

export interface GroupConversation {
  id: string;
  name: string;
  creatorId: string;
  archived: boolean;
  members: GroupPerson[];
  invitations: (GroupPerson & { id: string })[];
  unread: number;
  messages: ChatMessage[];
  hasMoreMessages: boolean;
  unsentMessageIds?: string[];
}

export interface GroupInvitation {
  id: string;
  groupId: string;
  name: string;
  inviter: string;
}

export type ConversationTarget = { kind: "direct"; buddyId: string } | { kind: "group"; groupId: string };
export type GroupAction = "accept" | "decline" | "invite" | "cancel" | "remove" | "rename" | "leave" | "read";

export type PrivateDeliverySelection =
  | { mode: "none" }
  | { mode: "individual"; buddyIds: string[] }
  | { mode: "group"; buddyIds: string[]; name: string };

export interface PublishedMedia {
  kind: "dub" | "pack";
  id: string;
  title: string;
}

export type OnPrivatePublished = (media: PublishedMedia, delivery: PrivateDeliverySelection) => Promise<void>;

export interface Conversation {
  buddyId: string;
  messages: ChatMessage[];
  hasMoreMessages?: boolean;
}

export interface ChatMessagePage {
  buddyId: string;
  messages: ChatMessage[];
  hasMoreMessages: boolean;
}

export interface MemberProfile {
  id: string;
  username: string;
  displayName: string;
  presence: Presence;
  genre: string;
  role: string;
  bio: string;
  groups: string[];
  avatarUrl?: string;
  bannerUrl?: string;
  links?: Array<{ label: string; url: string }>;
  aListApproved?: boolean;
}
