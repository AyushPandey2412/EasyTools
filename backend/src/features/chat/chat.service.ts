import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { sendOtp } from "./chat.adapters.js";
import { chatStore, persistStore } from "./chat.store.js";
import type { ChatRoom, ChatUser, DisappearingTimer } from "./chat.types.js";

const ROOM_EXPIRY_MS = 24 * 60 * 60 * 1000; // 24 hours

function hashPassword(password: string): string {
  return crypto.createHash("sha256").update(password).digest("hex");
}

function generateRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 32; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return code;
}

export interface AuthPayload {
  userId: string;
  type: "registered" | "guest";
}

export class ChatService {
  static signToken(payload: AuthPayload): string {
    return jwt.sign(payload, env.JWT_SECRET, {
      expiresIn: payload.type === "registered" ? "30d" : "15d",
    });
  }

  static verifyToken(token: string): AuthPayload {
    return jwt.verify(token, env.JWT_SECRET) as AuthPayload;
  }

  static async requestOtp(phone: string) {
    const cleanPhone = phone.replace(/\s+/g, "");
    const otp = String(crypto.randomInt(100000, 999999));
    chatStore.otps[cleanPhone] = {
      code: otp,
      expiresAt: Date.now() + 5 * 60 * 1000,
    };
    persistStore();
    const delivery = await sendOtp(cleanPhone, otp);
    return { phone: cleanPhone, ...delivery };
  }

  static verifyOtp(phone: string, code: string, name?: string) {
    const cleanPhone = phone.replace(/\s+/g, "");
    const record = chatStore.otps[cleanPhone];
    if (!record || record.expiresAt < Date.now() || record.code !== code) {
      throw new Error("Invalid or expired OTP");
    }
    delete chatStore.otps[cleanPhone];

    let user = Object.values(chatStore.users).find(
      (u) => u.type === "registered" && u.phone === cleanPhone
    );

    if (!user) {
      user = {
        id: crypto.randomUUID(),
        type: "registered",
        phone: cleanPhone,
        name: name?.trim() || cleanPhone,
        about: "Hey there! I am using EasyTools Chat.",
        online: true,
        lastSeen: new Date().toISOString(),
        blockedUserIds: [],
        createdAt: new Date().toISOString(),
      };
      chatStore.users[user.id] = user;
    } else {
      user.online = true;
      user.lastSeen = new Date().toISOString();
    }

    persistStore();
    const token = this.signToken({ userId: user.id, type: "registered" });
    return { user, token };
  }

  static createGuestSession(name: string, avatar?: string, recoveryCode?: string) {
    if (recoveryCode && recoveryCode.trim()) {
      const cleanCode = recoveryCode.trim();
      if (env.NODE_ENV === "production" && cleanCode.length < 16) {
        throw new Error("Legacy short guest codes cannot be used in production");
      }
      const existing = Object.values(chatStore.users).find(
        (u) =>
          u.type === "guest" &&
          (u.guestRecoveryCode === cleanCode || (env.NODE_ENV !== "production" && !u.guestRecoveryCode && u.guestCode === cleanCode)) &&
          (!u.guestExpiresAt || new Date(u.guestExpiresAt).getTime() > Date.now())
      );
      if (!existing) {
        throw new Error("Invalid or expired recovery code");
      }
      existing.online = true;
      existing.lastSeen = new Date().toISOString();
      persistStore();
      const token = this.signToken({ userId: existing.id, type: "guest" });
      return { user: existing, token };
    }

    const usedCodes = new Set(
      Object.values(chatStore.users)
        .filter((u) => u.type === "guest" && u.guestCode)
        .map((u) => u.guestCode)
    );
    let guestCode = crypto.randomBytes(12).toString("base64url");
    while (usedCodes.has(guestCode)) {
      guestCode = crypto.randomBytes(12).toString("base64url");
    }
    const user: ChatUser = {
      id: `guest_${crypto.randomUUID()}`,
      type: "guest",
      name: name.trim().slice(0, 40) || "Guest",
      avatar,
      about: "Guest user",
      guestCode,
      guestRecoveryCode: crypto.randomBytes(24).toString("base64url"),
      guestExpiresAt: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString(),
      online: true,
      lastSeen: new Date().toISOString(),
      blockedUserIds: [],
      createdAt: new Date().toISOString(),
    };
    chatStore.users[user.id] = user;
    persistStore();
    const token = this.signToken({ userId: user.id, type: "guest" });
    return { user, token };
  }

  static upgradeGuestToRegistered(guestId: string, phone: string, code: string) {
    const cleanPhone = phone.replace(/\s+/g, "");
    const record = chatStore.otps[cleanPhone];
    if (!record || record.expiresAt < Date.now() || record.code !== code) {
      throw new Error("Invalid or expired OTP");
    }
    delete chatStore.otps[cleanPhone];

    const guest = chatStore.users[guestId];
    if (!guest) throw new Error("Guest user not found");

    guest.type = "registered";
    guest.phone = cleanPhone;
    guest.about = "Hey there! I am using EasyTools Chat.";
    persistStore();

    const token = this.signToken({ userId: guest.id, type: "registered" });
    return { user: guest, token };
  }

  static updateProfile(userId: string, updates: { name?: string; about?: string; avatar?: string }) {
    const user = chatStore.users[userId];
    if (!user) throw new Error("User not found");
    if (updates.name !== undefined) user.name = updates.name.trim().slice(0, 50);
    if (updates.about !== undefined) user.about = updates.about.trim().slice(0, 140);
    if (updates.avatar !== undefined) user.avatar = updates.avatar;
    persistStore();
    return user;
  }

  static searchUserByPhone(phone: string) {
    const clean = phone.replace(/\s+/g, "");
    return Object.values(chatStore.users).filter(
      (u) => u.type === "registered" && u.phone?.includes(clean)
    );
  }

  static ensurePersonalChat(userId: string): ChatRoom {
    const existing = Object.values(chatStore.rooms).find(
      (r) => r.type === "direct" && r.memberIds.length === 1 && r.memberIds[0] === userId
    );
    if (existing) return existing;

    const now = new Date().toISOString();
    const room: ChatRoom = {
      id: `self_${userId}`,
      type: "direct",
      name: "Message Yourself (You)",
      adminIds: [userId],
      memberIds: [userId],
      pinnedBy: [userId],
      disappearingTimer: "off",
      createdAt: now,
      updatedAt: now,
    };
    chatStore.rooms[room.id] = room;
    chatStore.messages[room.id] = [];
    persistStore();
    return room;
  }

  static getUserRooms(userId: string): ChatRoom[] {
    this.ensurePersonalChat(userId);
    return Object.values(chatStore.rooms)
      .filter((r) => r.memberIds.includes(userId))
      .sort((a, b) => {
        const aPinned = a.pinnedBy.includes(userId) ? 1 : 0;
        const bPinned = b.pinnedBy.includes(userId) ? 1 : 0;
        if (aPinned !== bPinned) return bPinned - aPinned;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }

  static createDirectChat(userId: string, targetUserId: string): ChatRoom {
    const existing = Object.values(chatStore.rooms).find(
      (r) =>
        r.type === "direct" &&
        r.memberIds.includes(userId) &&
        r.memberIds.includes(targetUserId)
    );
    if (existing) return existing;

    const target = chatStore.users[targetUserId];
    if (!target) throw new Error("Target user not found");

    const now = new Date().toISOString();
    const room: ChatRoom = {
      id: crypto.randomUUID(),
      type: "direct",
      name: target.name,
      adminIds: [userId, targetUserId],
      memberIds: [userId, targetUserId],
      pinnedBy: [],
      disappearingTimer: "off",
      createdAt: now,
      updatedAt: now,
    };
    chatStore.rooms[room.id] = room;
    chatStore.messages[room.id] = [];
    persistStore();
    return room;
  }

  static createRoom(
    userId: string,
    options: { name: string; type: "group" | "guest_room"; password?: string; memberIds?: string[] }
  ): ChatRoom {
    const now = new Date().toISOString();
    const members = Array.from(new Set([userId, ...(options.memberIds || [])]));
    const room: ChatRoom = {
      id: crypto.randomUUID(),
      type: options.type,
      name: options.name.trim().slice(0, 60) || "Chat Room",
      code: generateRoomCode(),
      codeExpiresAt: new Date(Date.now() + ROOM_EXPIRY_MS).toISOString(),
      passwordHash: options.password ? hashPassword(options.password) : undefined,
      adminIds: [userId],
      memberIds: members,
      pinnedBy: [],
      disappearingTimer: "off",
      createdAt: now,
      updatedAt: now,
    };
    chatStore.rooms[room.id] = room;
    chatStore.messages[room.id] = [];
    persistStore();
    return room;
  }

  static joinRoomByCode(userId: string, code: string, password?: string): ChatRoom {
    const cleanCode = code.trim().toUpperCase();
    const room = Object.values(chatStore.rooms).find((r) => r.code === cleanCode);
    if (!room) throw new Error("Room not found");
    if (room.codeExpiresAt && new Date(room.codeExpiresAt).getTime() < Date.now()) {
      throw new Error("Room code has expired");
    }
    if (room.passwordHash) {
      if (!password || hashPassword(password) !== room.passwordHash) {
        throw new Error("Invalid room password");
      }
    }
    if (!room.memberIds.includes(userId)) {
      room.memberIds.push(userId);
      room.updatedAt = new Date().toISOString();
      persistStore();
    }
    return room;
  }

  static regenerateRoomCode(userId: string, roomId: string): ChatRoom {
    const room = chatStore.rooms[roomId];
    if (!room) throw new Error("Room not found");
    if (!room.adminIds.includes(userId)) throw new Error("Admin access required");
    room.code = generateRoomCode();
    room.codeExpiresAt = new Date(Date.now() + ROOM_EXPIRY_MS).toISOString();
    persistStore();
    return room;
  }

  static revokeRoomCode(userId: string, roomId: string): ChatRoom {
    const room = chatStore.rooms[roomId];
    if (!room) throw new Error("Room not found");
    if (!room.adminIds.includes(userId)) throw new Error("Admin access required");
    room.code = undefined;
    room.codeExpiresAt = undefined;
    persistStore();
    return room;
  }

  static updateRoomSettings(
    userId: string,
    roomId: string,
    updates: { name?: string; disappearingTimer?: DisappearingTimer; togglePin?: boolean }
  ): ChatRoom {
    const room = chatStore.rooms[roomId];
    if (!room) throw new Error("Room not found");

    if (updates.togglePin) {
      if (room.pinnedBy.includes(userId)) {
        room.pinnedBy = room.pinnedBy.filter((id) => id !== userId);
      } else {
        room.pinnedBy.push(userId);
      }
    }

    if (updates.name !== undefined || updates.disappearingTimer !== undefined) {
      if (!room.adminIds.includes(userId)) throw new Error("Admin access required");
      if (updates.name !== undefined) room.name = updates.name.trim().slice(0, 60);
      if (updates.disappearingTimer !== undefined) room.disappearingTimer = updates.disappearingTimer;
    }

    persistStore();
    return room;
  }

  static manageGroupMember(
    adminId: string,
    roomId: string,
    targetUserId: string,
    action: "add" | "remove"
  ): ChatRoom {
    const room = chatStore.rooms[roomId];
    if (!room) throw new Error("Room not found");
    if (!room.adminIds.includes(adminId)) throw new Error("Admin access required");

    if (action === "add" && !room.memberIds.includes(targetUserId)) {
      room.memberIds.push(targetUserId);
    } else if (action === "remove") {
      room.memberIds = room.memberIds.filter((id) => id !== targetUserId);
      room.adminIds = room.adminIds.filter((id) => id !== targetUserId);
    }
    persistStore();
    return room;
  }

  static toggleBlockUser(userId: string, targetUserId: string) {
    const user = chatStore.users[userId];
    if (!user) throw new Error("User not found");
    if (user.blockedUserIds.includes(targetUserId)) {
      user.blockedUserIds = user.blockedUserIds.filter((id) => id !== targetUserId);
    } else {
      user.blockedUserIds.push(targetUserId);
    }
    persistStore();
    return user.blockedUserIds;
  }

  static reportUser(reporterId: string, reportedUserId: string, reason: string, roomId?: string) {
    const report = {
      id: crypto.randomUUID(),
      reporterId,
      reportedUserId,
      roomId,
      reason: reason.trim().slice(0, 300),
      createdAt: new Date().toISOString(),
    };
    chatStore.reports.push(report);
    persistStore();
    return report;
  }
}
