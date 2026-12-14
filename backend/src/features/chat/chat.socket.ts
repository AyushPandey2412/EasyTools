import crypto from "node:crypto";
import type { Server as HttpServer } from "node:http";
import { Server as SocketIOServer } from "socket.io";
import { env } from "../../config/env.js";
import { ChatService } from "./chat.service.js";
import { chatStore, persistStore } from "./chat.store.js";
import { sendChatPush } from "./chat.push.js";
import { CodeSpaceService } from "./codeSpace.service.js";
import type { ChatMessage } from "./chat.types.js";

function computeExpiry(timer: "off" | "24h" | "7d"): string | undefined {
  if (timer === "24h") return new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  if (timer === "7d") return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  return undefined;
}

export function initChatSocket(httpServer: HttpServer): SocketIOServer {
  const allowedOrigins = env.CORS_ORIGIN.split(",").map((o) => o.trim());
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
      credentials: true,
    },
  });

  const emitToRoomMembers = (roomId: string, event: string, payload: unknown, exceptUserId?: string) => {
    const room = chatStore.rooms[roomId];
    if (!room) return;
    for (const client of io.sockets.sockets.values()) {
      const recipientId = client.data.userId as string;
      if (recipientId !== exceptUserId && room.memberIds.includes(recipientId)) client.emit(event, payload);
    }
  };
  const emitToSpaceMembers = (spaceId: string, event: string, payload: unknown, exceptUserId?: string) => {
    const space = chatStore.spaces[spaceId];
    if (!space) return;
    for (const client of io.sockets.sockets.values()) {
      const recipientId = client.data.userId as string;
      if (recipientId !== exceptUserId && client.rooms.has(`space:${spaceId}`) && CodeSpaceService.getUserRole(space, recipientId)) {
        client.emit(event, payload);
      }
    }
  };

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token as string | undefined;
      if (!token) return next(new Error("Authentication required"));
      const payload = ChatService.verifyToken(token);
      if (!chatStore.users[payload.userId]) return next(new Error("User not found"));
      socket.data.userId = payload.userId;
      next();
    } catch {
      next(new Error("Invalid token"));
    }
  });

  io.on("connection", (socket) => {
    const userId = socket.data.userId as string;
    const user = chatStore.users[userId];
    const canAccessRoom = (roomId: string) => Boolean(chatStore.rooms[roomId]?.memberIds.includes(userId));
    const canAccessSpace = (spaceId: string) => {
      const space = chatStore.spaces[spaceId];
      return Boolean(space && CodeSpaceService.getUserRole(space, userId));
    };
    if (user) {
      user.online = true;
      user.lastSeen = new Date().toISOString();
      persistStore();
      io.emit("presence:update", { userId, online: true, lastSeen: user.lastSeen });
    }

    // Join all rooms the user belongs to
    const rooms = ChatService.getUserRooms(userId);
    for (const r of rooms) {
      socket.join(r.id);
    }

    socket.on("room:join", (roomId: string) => {
      const room = chatStore.rooms[roomId];
      if (room && room.memberIds.includes(userId)) {
        socket.join(roomId);
      }
    });

    socket.on("typing:start", (roomId: string) => {
      if (!canAccessRoom(roomId)) return;
      emitToRoomMembers(roomId, "typing:update", { roomId, userId, name: user?.name || "Someone", typing: true }, userId);
    });

    socket.on("typing:stop", (roomId: string) => {
      if (!canAccessRoom(roomId)) return;
      emitToRoomMembers(roomId, "typing:update", { roomId, userId, name: user?.name || "Someone", typing: false }, userId);
    });

    socket.on(
      "message:send",
      (payload: {
        roomId: string;
        ciphertext?: string;
        iv?: string;
        media?: ChatMessage["media"];
        code?: ChatMessage["code"];
        replyToId?: string;
        forwardedFrom?: string;
      }) => {
        const room = chatStore.rooms[payload.roomId];
        if (!room || !room.memberIds.includes(userId)) return;

        if (payload.code && Buffer.byteLength(payload.code.content, "utf-8") > 200 * 1024) {
          return;
        }

        const msg: ChatMessage = {
          id: crypto.randomUUID(),
          roomId: payload.roomId,
          senderId: userId,
          senderName: user?.name || "User",
          ciphertext: payload.ciphertext,
          iv: payload.iv,
          media: payload.media,
          code: payload.code,
          replyToId: payload.replyToId,
          forwardedFrom: payload.forwardedFrom,
          deletedForUserIds: [],
          reactions: [],
          deliveredTo: [userId],
          readBy: [userId],
          expiresAt: computeExpiry(room.disappearingTimer),
          createdAt: new Date().toISOString(),
        };

        if (!chatStore.messages[room.id]) {
          chatStore.messages[room.id] = [];
        }
        chatStore.messages[room.id].push(msg);
        room.updatedAt = msg.createdAt;
        persistStore();

        emitToRoomMembers(room.id, "message:new", msg);
        const offlineMembers = room.memberIds.filter((memberId) => memberId !== userId && ![...io.sockets.sockets.values()].some((client) => client.data.userId === memberId));
        void sendChatPush(offlineMembers, room.id, msg.senderName);
      }
    );

    socket.on("message:delivered", ({ roomId, messageId }: { roomId: string; messageId: string }) => {
      if (!canAccessRoom(roomId)) return;
      const msgs = chatStore.messages[roomId];
      const msg = msgs?.find((m) => m.id === messageId);
      if (msg && !msg.deliveredTo.includes(userId)) {
        msg.deliveredTo.push(userId);
        persistStore();
        emitToRoomMembers(roomId, "message:status", { roomId, messageId, deliveredTo: msg.deliveredTo, readBy: msg.readBy });
      }
    });

    socket.on("message:read", ({ roomId, messageIds }: { roomId: string; messageIds: string[] }) => {
      if (!canAccessRoom(roomId)) return;
      const msgs = chatStore.messages[roomId];
      if (!msgs) return;
      let updated = false;
      for (const id of messageIds) {
        const msg = msgs.find((m) => m.id === id);
        if (msg && !msg.readBy.includes(userId)) {
          if (!msg.deliveredTo.includes(userId)) msg.deliveredTo.push(userId);
          msg.readBy.push(userId);
          updated = true;
          emitToRoomMembers(roomId, "message:status", { roomId, messageId: id, deliveredTo: msg.deliveredTo, readBy: msg.readBy });
        }
      }
      if (updated) persistStore();
    });

    socket.on(
      "message:edit",
      ({ roomId, messageId, ciphertext, iv }: { roomId: string; messageId: string; ciphertext: string; iv: string }) => {
        if (!canAccessRoom(roomId)) return;
        const msg = chatStore.messages[roomId]?.find((m) => m.id === messageId);
        if (!msg || msg.senderId !== userId || msg.deletedForEveryone) return;
        msg.ciphertext = ciphertext;
        msg.iv = iv;
        msg.edited = true;
        (msg as unknown as { editedAt?: string }).editedAt = new Date().toISOString();
        persistStore();
        emitToRoomMembers(roomId, "message:updated", msg);
      }
    );

    socket.on(
      "message:delete",
      ({ roomId, messageId, scope }: { roomId: string; messageId: string; scope: "me" | "everyone" }) => {
        if (!canAccessRoom(roomId)) return;
        const msg = chatStore.messages[roomId]?.find((m) => m.id === messageId);
        if (!msg) return;
        if (scope === "everyone" && msg.senderId === userId) {
          msg.deletedForEveryone = true;
          msg.ciphertext = undefined;
          msg.iv = undefined;
          msg.media = undefined;
          persistStore();
          emitToRoomMembers(roomId, "message:updated", msg);
        } else if (scope === "me") {
          if (!msg.deletedForUserIds.includes(userId)) {
            msg.deletedForUserIds.push(userId);
            persistStore();
          }
          socket.emit("message:updated", msg);
        }
      }
    );

    socket.on(
      "message:react",
      ({ roomId, messageId, emoji }: { roomId: string; messageId: string; emoji: string }) => {
        if (!canAccessRoom(roomId)) return;
        const msg = chatStore.messages[roomId]?.find((m) => m.id === messageId);
        if (!msg) return;
        const existingIdx = msg.reactions.findIndex((r) => r.userId === userId && r.emoji === emoji);
        if (existingIdx >= 0) {
          msg.reactions.splice(existingIdx, 1);
        } else {
          msg.reactions.push({ emoji, userId });
        }
        persistStore();
        emitToRoomMembers(roomId, "message:updated", msg);
      }
    );

    // Code Space live collaboration events
    socket.on("codespace:join", (spaceId: string) => {
      if (!canAccessSpace(spaceId)) return;
      socket.join(`space:${spaceId}`);
    });

    socket.on("codespace:leave", (spaceId: string) => {
      socket.leave(`space:${spaceId}`);
    });

    socket.on(
      "codespace:presence",
      ({ spaceId, nodeId, mode }: { spaceId: string; nodeId: string | null; mode: "viewing" | "editing" }) => {
        if (!canAccessSpace(spaceId) || !socket.rooms.has(`space:${spaceId}`)) return;
        emitToSpaceMembers(spaceId, "codespace:presence:update", {
          spaceId,
          nodeId,
          userId,
          name: user?.name || "Someone",
          mode,
        }, userId);
      }
    );

    socket.on("codespace:tree:changed", (spaceId: string) => {
      if (!canAccessSpace(spaceId) || !socket.rooms.has(`space:${spaceId}`)) return;
      emitToSpaceMembers(spaceId, "codespace:tree:refresh", { spaceId }, userId);
    });

    socket.on("disconnect", () => {
      if (user) {
        user.online = false;
        user.lastSeen = new Date().toISOString();
        persistStore();
        io.emit("presence:update", { userId, online: false, lastSeen: user.lastSeen });
      }
    });
  });

  return io;
}
