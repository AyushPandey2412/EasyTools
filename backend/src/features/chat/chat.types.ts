export type UserType = "registered" | "guest";

export interface ChatUser {
  id: string;
  type: UserType;
  phone?: string;
  name: string;
  avatar?: string;
  about: string;
  guestCode?: string;
  guestRecoveryCode?: string;
  guestExpiresAt?: string;
  online: boolean;
  lastSeen: string;
  blockedUserIds: string[];
  createdAt: string;
}

export type DisappearingTimer = "off" | "24h" | "7d";

export interface ChatRoom {
  id: string;
  type: "direct" | "group" | "guest_room";
  name: string;
  code?: string; // 6-8 char join code for guest/shareable rooms
  codeExpiresAt?: string;
  passwordHash?: string;
  adminIds: string[];
  memberIds: string[];
  pinnedBy: string[];
  disappearingTimer: DisappearingTimer;
  createdAt: string;
  updatedAt: string;
}

export interface MediaAttachment {
  id: string;
  originalName: string;
  sanitizedName: string;
  mimeType: string;
  size: number;
  url: string;
  kind: "image" | "video" | "audio" | "voice" | "document";
}

export interface MessageReaction {
  emoji: string;
  userId: string;
}

export interface CodeMessagePayload {
  filename: string;
  language: string;
  content: string;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  // Client-encrypted text; current room keys can be derived from server-known identifiers.
  ciphertext?: string;
  iv?: string;
  // Fallback plaintext only for system notices (e.g. "User joined")
  systemText?: string;
  media?: MediaAttachment;
  code?: CodeMessagePayload;
  replyToId?: string;
  forwardedFrom?: string;
  edited?: boolean;
  deletedForEveryone?: boolean;
  deletedForUserIds: string[];
  reactions: MessageReaction[];
  deliveredTo: string[];
  readBy: string[];
  expiresAt?: string;
  createdAt: string;
}

export interface UserReport {
  id: string;
  reporterId: string;
  reportedUserId: string;
  roomId?: string;
  reason: string;
  createdAt: string;
}

// ============================================================================
// Code Space Types
// ============================================================================
export type CodeRole = "owner" | "editor" | "viewer";
export type CodeNodeKind = "code" | "prompt" | "note";

export interface CodeSpaceMember {
  userId: string;
  role: CodeRole;
}

export interface CodeSpace {
  id: string;
  name: string;
  ownerId: string;
  roomId?: string;
  shareCode?: string;
  members: CodeSpaceMember[];
  createdAt: string;
}

export interface CodeNode {
  id: string;
  spaceId: string;
  parentId: string | null;
  type: "folder" | "file";
  name: string;
  kind?: CodeNodeKind;
  language?: string;
  content?: string;
  size: number;
  version: number;
  updatedBy: string;
  updatedAt: string;
}

export interface CodeVersion {
  id: string;
  nodeId: string;
  version: number;
  content: string;
  by: string;
  byName: string;
  ts: string;
}
