import crypto from "node:crypto";
import path from "node:path";
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { otpProvider } from "../../../../config/env.js";
import { getMediaKind, saveUploadedFile } from "../../../../features/chat/chat.adapters.js";
import { ChatService } from "../../../../features/chat/chat.service.js";
import { chatStore, loadMedia, persistStore } from "../../../../features/chat/chat.store.js";
import { getPushPublicKey } from "../../../../features/chat/chat.push.js";

function requireChatAuth(request: FastifyRequest, reply: FastifyReply): string | null {
  const auth = request.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.status(401).send({ success: false, message: "Missing authorization token" });
    return null;
  }
  try {
    const payload = ChatService.verifyToken(auth.slice(7));
    return payload.userId;
  } catch {
    reply.status(401).send({ success: false, message: "Invalid or expired token" });
    return null;
  }
}

export const chatRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get("/push/key", async (request, reply) => {
    if (!requireChatAuth(request, reply)) return;
    return { success: true, data: { publicKey: getPushPublicKey() } };
  });

  fastify.post("/push/subscription", async (request, reply) => {
    const userId = requireChatAuth(request, reply);
    if (!userId) return;
    const schema = z.object({ endpoint: z.string().url().max(2048).refine((value) => {
      const host = new URL(value).hostname;
      return new URL(value).protocol === "https:" && (host === "fcm.googleapis.com" || host === "updates.push.services.mozilla.com" || host === "web.push.apple.com" || host.endsWith(".notify.windows.com"));
    }), keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ success: false, message: "Invalid push subscription" });
    const subscriptions = chatStore.pushSubscriptions[userId] || [];
    chatStore.pushSubscriptions[userId] = [...subscriptions.filter((item) => item.endpoint !== parsed.data.endpoint), parsed.data];
    persistStore();
    return { success: true, data: null };
  });

  fastify.delete("/push/subscription", async (request, reply) => {
    const userId = requireChatAuth(request, reply);
    if (!userId) return;
    const parsed = z.object({ endpoint: z.string().url() }).safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ success: false, message: "Invalid push subscription" });
    chatStore.pushSubscriptions[userId] = (chatStore.pushSubscriptions[userId] || []).filter((item) => item.endpoint !== parsed.data.endpoint);
    persistStore();
    return { success: true, data: null };
  });
  // 1. Auth: Request & Verify OTP
  fastify.post("/auth/otp/request", async (request, reply) => {
    if (otpProvider === "disabled") return reply.status(503).send({ success: false, message: "Phone login is disabled" });
    const schema = z.object({ phone: z.string().min(6) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ success: false, message: "Valid phone number required" });
    const data = await ChatService.requestOtp(parsed.data.phone);
    return { success: true, data };
  });

  fastify.post("/auth/otp/verify", async (request, reply) => {
    if (otpProvider === "disabled") return reply.status(503).send({ success: false, message: "Phone login is disabled" });
    const schema = z.object({ phone: z.string().min(6), code: z.string().length(6), name: z.string().optional() });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ success: false, message: "Phone and 6-digit OTP required" });
    try {
      const data = ChatService.verifyOtp(parsed.data.phone, parsed.data.code, parsed.data.name);
      return { success: true, data };
    } catch (err) {
      return reply.status(400).send({ success: false, message: err instanceof Error ? err.message : "OTP failed" });
    }
  });

  // 2. Guest Session & Upgrade
  fastify.post("/auth/guest", async (request, reply) => {
    const schema = z.object({
      name: z.string().max(40).optional(),
      avatar: z.string().optional(),
      recoveryCode: z.string().optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ success: false, message: "Invalid guest payload" });
    if (!parsed.data.recoveryCode && !parsed.data.name?.trim()) {
      return reply.status(400).send({ success: false, message: "Display name or recovery code required" });
    }
    try {
      const data = ChatService.createGuestSession(parsed.data.name || "Guest", parsed.data.avatar, parsed.data.recoveryCode);
      return { success: true, data };
    } catch (err) {
      return reply.status(400).send({ success: false, message: err instanceof Error ? err.message : "Guest login failed" });
    }
  });

  fastify.post("/auth/upgrade", async (request, reply) => {
    if (otpProvider === "disabled") return reply.status(503).send({ success: false, message: "Phone login is disabled" });
    const userId = requireChatAuth(request, reply);
    if (!userId) return;
    const schema = z.object({ phone: z.string().min(6), code: z.string().length(6) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ success: false, message: "Phone and OTP required" });
    try {
      const data = ChatService.upgradeGuestToRegistered(userId, parsed.data.phone, parsed.data.code);
      return { success: true, data };
    } catch (err) {
      return reply.status(400).send({ success: false, message: err instanceof Error ? err.message : "Upgrade failed" });
    }
  });

  // 3. Profile & User Search
  fastify.get("/me", async (request, reply) => {
    const userId = requireChatAuth(request, reply);
    if (!userId) return;
    const user = chatStore.users[userId];
    if (!user) return reply.status(404).send({ success: false, message: "User not found" });
    return { success: true, data: user };
  });

  fastify.put("/me", async (request, reply) => {
    const userId = requireChatAuth(request, reply);
    if (!userId) return;
    const schema = z.object({ name: z.string().optional(), about: z.string().optional(), avatar: z.string().optional() });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ success: false, message: "Invalid profile data" });
    const user = ChatService.updateProfile(userId, parsed.data);
    return { success: true, data: user };
  });

  fastify.get("/users/search", async (request, reply) => {
    const userId = requireChatAuth(request, reply);
    if (!userId) return;
    const q = (request.query as { phone?: string }).phone || "";
    const users = ChatService.searchUserByPhone(q).filter((u) => u.id !== userId);
    return { success: true, data: users };
  });

  // 4. Rooms & Messages
  fastify.get("/rooms", async (request, reply) => {
    const userId = requireChatAuth(request, reply);
    if (!userId) return;
    const rooms = ChatService.getUserRooms(userId).map((room) => {
      const msgs = (chatStore.messages[room.id] || []).filter((m) => !m.deletedForUserIds.includes(userId));
      const unreadCount = msgs.filter((m) => m.senderId !== userId && !m.readBy.includes(userId)).length;
      const members = room.memberIds.map((id) => chatStore.users[id]).filter(Boolean).map((member) => {
        const publicUser = { ...member };
        delete publicUser.guestRecoveryCode;
        return publicUser;
      });
      return { ...room, unreadCount, lastMessage: msgs[msgs.length - 1] || null, members };
    });
    return { success: true, data: rooms };
  });

  fastify.post("/rooms/direct", async (request, reply) => {
    const userId = requireChatAuth(request, reply);
    if (!userId) return;
    const schema = z.object({
      targetUserId: z.string().min(1).optional(),
      codeOrPhone: z.string().min(1).optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success || (!parsed.data.targetUserId && !parsed.data.codeOrPhone)) {
      return reply.status(400).send({ success: false, message: "targetUserId or codeOrPhone required" });
    }
    let targetId = parsed.data.targetUserId;
    if (!targetId && parsed.data.codeOrPhone) {
      const q = parsed.data.codeOrPhone.trim();
      const found = Object.values(chatStore.users).find(
        (u) => u.guestCode === q || u.phone === q
      );
      if (!found) {
        return reply.status(404).send({ success: false, message: "No user found with that Guest Code or phone" });
      }
      targetId = found.id;
    }
    const room = ChatService.createDirectChat(userId, targetId!);
    return { success: true, data: room };
  });

  fastify.post("/rooms", async (request, reply) => {
    const userId = requireChatAuth(request, reply);
    if (!userId) return;
    const schema = z.object({
      name: z.string().min(1).max(60),
      type: z.enum(["group", "guest_room"]),
      password: z.string().optional(),
      memberIds: z.array(z.string()).optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ success: false, message: "Invalid room payload" });
    const room = ChatService.createRoom(userId, parsed.data);
    return { success: true, data: room };
  });

  fastify.post("/rooms/join", async (request, reply) => {
    const userId = requireChatAuth(request, reply);
    if (!userId) return;
    const schema = z.object({ code: z.string().min(4), password: z.string().optional() });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ success: false, message: "Room code required" });
    try {
      const room = ChatService.joinRoomByCode(userId, parsed.data.code, parsed.data.password);
      return { success: true, data: room };
    } catch (err) {
      return reply.status(400).send({ success: false, message: err instanceof Error ? err.message : "Failed to join" });
    }
  });

  fastify.post("/rooms/:roomId/code/regenerate", async (request, reply) => {
    const userId = requireChatAuth(request, reply);
    if (!userId) return;
    const { roomId } = request.params as { roomId: string };
    const room = ChatService.regenerateRoomCode(userId, roomId);
    return { success: true, data: room };
  });

  fastify.post("/rooms/:roomId/code/revoke", async (request, reply) => {
    const userId = requireChatAuth(request, reply);
    if (!userId) return;
    const { roomId } = request.params as { roomId: string };
    const room = ChatService.revokeRoomCode(userId, roomId);
    return { success: true, data: room };
  });

  fastify.put("/rooms/:roomId", async (request, reply) => {
    const userId = requireChatAuth(request, reply);
    if (!userId) return;
    const { roomId } = request.params as { roomId: string };
    const schema = z.object({
      name: z.string().optional(),
      disappearingTimer: z.enum(["off", "24h", "7d"]).optional(),
      togglePin: z.boolean().optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ success: false, message: "Invalid update" });
    if (parsed.data.togglePin) {
      const target = chatStore.rooms[roomId];
      if (target && !target.pinnedBy.includes(userId)) {
        const pinnedCount = Object.values(chatStore.rooms).filter((r) => r.pinnedBy.includes(userId)).length;
        if (pinnedCount >= 3) {
          return reply.status(400).send({ success: false, message: "You can pin up to 3 chats" });
        }
      }
    }
    const room = ChatService.updateRoomSettings(userId, roomId, parsed.data);
    return { success: true, data: room };
  });

  fastify.post("/rooms/:roomId/members", async (request, reply) => {
    const userId = requireChatAuth(request, reply);
    if (!userId) return;
    const { roomId } = request.params as { roomId: string };
    const schema = z.object({ targetUserId: z.string(), action: z.enum(["add", "remove"]) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ success: false, message: "Invalid member action" });
    const room = ChatService.manageGroupMember(userId, roomId, parsed.data.targetUserId, parsed.data.action);
    return { success: true, data: room };
  });

  fastify.post("/rooms/:roomId/leave", async (request, reply) => {
    const userId = requireChatAuth(request, reply);
    if (!userId) return;
    const { roomId } = request.params as { roomId: string };
    const room = chatStore.rooms[roomId];
    if (!room) return reply.status(404).send({ success: false, message: "Room not found" });
    room.memberIds = room.memberIds.filter((id) => id !== userId);
    room.adminIds = room.adminIds.filter((id) => id !== userId);
    persistStore();
    return { success: true, data: { left: true } };
  });

  fastify.post("/rooms/:roomId/clear", async (request, reply) => {
    const userId = requireChatAuth(request, reply);
    if (!userId) return;
    const { roomId } = request.params as { roomId: string };
    const msgs = chatStore.messages[roomId] || [];
    for (const m of msgs) {
      if (!m.deletedForUserIds.includes(userId)) {
        m.deletedForUserIds.push(userId);
      }
    }
    persistStore();
    return { success: true, data: { cleared: true } };
  });

  fastify.get("/rooms/:roomId/messages", async (request, reply) => {
    const userId = requireChatAuth(request, reply);
    if (!userId) return;
    const { roomId } = request.params as { roomId: string };
    const room = chatStore.rooms[roomId];
    if (!room || !room.memberIds.includes(userId)) {
      return reply.status(403).send({ success: false, message: "Not a member of this room" });
    }
    const msgs = (chatStore.messages[roomId] || []).filter((m) => !m.deletedForUserIds.includes(userId));
    return { success: true, data: msgs };
  });

  // 5. Media Upload & Serve (25 MB limit, whitelist, sanitized)
  fastify.post("/media/upload", async (request, reply) => {
    const userId = requireChatAuth(request, reply);
    if (!userId) return;
    const file = await request.file();
    if (!file) return reply.status(400).send({ success: false, message: "No file uploaded" });
    const buffer = await file.toBuffer();
    const isVoice = (request.query as { voice?: string }).voice === "true";
    try {
      const saved = await saveUploadedFile(buffer, file.filename, file.mimetype);
      return {
        success: true,
        data: {
          id: crypto.randomUUID(),
          originalName: file.filename,
          sanitizedName: saved.sanitizedName,
          mimeType: file.mimetype,
          size: buffer.length,
          url: saved.url,
          kind: getMediaKind(file.mimetype, isVoice),
        },
      };
    } catch (err) {
      return reply.status(400).send({ success: false, message: err instanceof Error ? err.message : "Upload failed" });
    }
  });

  fastify.get("/media/:filename", async (request, reply) => {
    const { filename } = request.params as { filename: string };
    const safeName = path.basename(filename);
    const media = await loadMedia(safeName);
    if (!media) {
      return reply.status(404).send({ success: false, message: "File not found" });
    }
    reply.header("Content-Type", media.mimeType);
    reply.header("X-Content-Type-Options", "nosniff");
    return reply.send(media.content);
  });

  // 6. Block & Report
  fastify.post("/users/block", async (request, reply) => {
    const userId = requireChatAuth(request, reply);
    if (!userId) return;
    const schema = z.object({ targetUserId: z.string() });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ success: false, message: "targetUserId required" });
    const blocked = ChatService.toggleBlockUser(userId, parsed.data.targetUserId);
    return { success: true, data: blocked };
  });

  fastify.post("/users/report", async (request, reply) => {
    const userId = requireChatAuth(request, reply);
    if (!userId) return;
    const schema = z.object({ reportedUserId: z.string(), reason: z.string().min(3), roomId: z.string().optional() });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ success: false, message: "Valid report reason required" });
    const report = ChatService.reportUser(userId, parsed.data.reportedUserId, parsed.data.reason, parsed.data.roomId);
    return { success: true, data: report };
  });
};

export default chatRoutes;
