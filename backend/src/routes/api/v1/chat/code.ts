import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { ChatService } from "../../../../features/chat/chat.service.js";
import { CodeSpaceError, CodeSpaceService } from "../../../../features/chat/codeSpace.service.js";

function requireAuth(request: FastifyRequest, reply: FastifyReply): string | null {
  const auth = request.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.status(401).send({ success: false, message: "Missing authorization token" });
    return null;
  }
  try {
    return ChatService.verifyToken(auth.slice(7)).userId;
  } catch {
    reply.status(401).send({ success: false, message: "Invalid or expired token" });
    return null;
  }
}

function handleErr(reply: FastifyReply, err: unknown) {
  if (err instanceof CodeSpaceError) {
    return reply.status(err.statusCode).send({
      success: false,
      message: err.message,
      conflictNode: err.conflictNode,
    });
  }
  return reply.status(500).send({
    success: false,
    message: err instanceof Error ? err.message : "Internal server error",
  });
}

export const codeSpaceRoutes: FastifyPluginAsync = async (fastify) => {
  // Spaces
  fastify.get("/spaces", async (request, reply) => {
    const userId = requireAuth(request, reply);
    if (!userId) return;
    const { chatStore } = await import("../../../../features/chat/chat.store");
    const spaces = CodeSpaceService.listSpaces(userId).map((s) => ({
      ...s,
      members: s.members.map((m) => ({
        ...m,
        name: chatStore.users[m.userId]?.name || m.userId,
        guestCode: chatStore.users[m.userId]?.guestCode,
      })),
    }));
    return { success: true, data: spaces };
  });

  fastify.post("/spaces", async (request, reply) => {
    const userId = requireAuth(request, reply);
    if (!userId) return;
    const schema = z.object({ name: z.string().min(1), roomId: z.string().optional() });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ success: false, message: "Space name required" });
    try {
      return { success: true, data: CodeSpaceService.createSpace(userId, parsed.data.name, parsed.data.roomId) };
    } catch (err) {
      return handleErr(reply, err);
    }
  });

  fastify.post("/spaces/join", async (request, reply) => {
    const userId = requireAuth(request, reply);
    if (!userId) return;
    const schema = z.object({ code: z.string().min(4) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ success: false, message: "Share code required" });
    try {
      return { success: true, data: CodeSpaceService.joinSpaceByCode(userId, parsed.data.code) };
    } catch (err) {
      return handleErr(reply, err);
    }
  });

  fastify.put("/spaces/:spaceId", async (request, reply) => {
    const userId = requireAuth(request, reply);
    if (!userId) return;
    const { spaceId } = request.params as { spaceId: string };
    const schema = z.object({ name: z.string().min(1) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ success: false, message: "Space name required" });
    try {
      return { success: true, data: CodeSpaceService.updateSpace(userId, spaceId, parsed.data.name) };
    } catch (err) {
      return handleErr(reply, err);
    }
  });

  fastify.delete("/spaces/:spaceId", async (request, reply) => {
    const userId = requireAuth(request, reply);
    if (!userId) return;
    const { spaceId } = request.params as { spaceId: string };
    try {
      CodeSpaceService.deleteSpace(userId, spaceId);
      return { success: true, data: { deleted: true } };
    } catch (err) {
      return handleErr(reply, err);
    }
  });

  fastify.post("/spaces/:spaceId/members", async (request, reply) => {
    const userId = requireAuth(request, reply);
    if (!userId) return;
    const { spaceId } = request.params as { spaceId: string };
    const schema = z.object({ targetUserId: z.string(), role: z.enum(["owner", "editor", "viewer", "remove"]) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ success: false, message: "Invalid member payload" });
    try {
      const q = parsed.data.targetUserId.trim();
      const { chatStore } = await import("../../../../features/chat/chat.store");
      const matchedUser =
        chatStore.users[q] ||
        Object.values(chatStore.users).find((u) => u.guestCode === q || u.phone === q);
      if (!matchedUser) {
        return reply.status(404).send({ success: false, message: "No user found with that Guest Code, Phone, or User ID" });
      }
      return {
        success: true,
        data: CodeSpaceService.setMemberRole(userId, spaceId, matchedUser.id, parsed.data.role),
      };
    } catch (err) {
      return handleErr(reply, err);
    }
  });

  // Nodes (Folders & Files)
  fastify.get("/spaces/:spaceId/nodes", async (request, reply) => {
    const userId = requireAuth(request, reply);
    if (!userId) return;
    const { spaceId } = request.params as { spaceId: string };
    try {
      return { success: true, data: CodeSpaceService.listNodes(userId, spaceId) };
    } catch (err) {
      return handleErr(reply, err);
    }
  });

  fastify.post("/spaces/:spaceId/nodes", async (request, reply) => {
    const userId = requireAuth(request, reply);
    if (!userId) return;
    const { spaceId } = request.params as { spaceId: string };
    const schema = z.object({
      parentId: z.string().nullable(),
      type: z.enum(["folder", "file"]),
      name: z.string().min(1),
      kind: z.enum(["code", "prompt", "note"]).optional(),
      language: z.string().optional(),
      content: z.string().optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ success: false, message: "Invalid node payload" });
    try {
      return { success: true, data: CodeSpaceService.createNode(userId, spaceId, parsed.data) };
    } catch (err) {
      return handleErr(reply, err);
    }
  });

  fastify.put(
    "/spaces/:spaceId/nodes/:nodeId",
    { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const userId = requireAuth(request, reply);
      if (!userId) return;
      const { spaceId, nodeId } = request.params as { spaceId: string; nodeId: string };
      const schema = z.object({
        name: z.string().optional(),
        parentId: z.string().nullable().optional(),
        kind: z.enum(["code", "prompt", "note"]).optional(),
        language: z.string().optional(),
        content: z.string().optional(),
        expectedVersion: z.number().optional(),
      });
      const parsed = schema.safeParse(request.body);
      if (!parsed.success) return reply.status(400).send({ success: false, message: "Invalid update payload" });
      try {
        return { success: true, data: CodeSpaceService.updateNode(userId, spaceId, nodeId, parsed.data) };
      } catch (err) {
        return handleErr(reply, err);
      }
    }
  );

  fastify.delete("/spaces/:spaceId/nodes/:nodeId", async (request, reply) => {
    const userId = requireAuth(request, reply);
    if (!userId) return;
    const { spaceId, nodeId } = request.params as { spaceId: string; nodeId: string };
    try {
      CodeSpaceService.deleteNode(userId, spaceId, nodeId);
      return { success: true, data: { deleted: true } };
    } catch (err) {
      return handleErr(reply, err);
    }
  });

  // Versions
  fastify.get("/spaces/:spaceId/nodes/:nodeId/versions", async (request, reply) => {
    const userId = requireAuth(request, reply);
    if (!userId) return;
    const { spaceId, nodeId } = request.params as { spaceId: string; nodeId: string };
    try {
      return { success: true, data: CodeSpaceService.listVersions(userId, spaceId, nodeId) };
    } catch (err) {
      return handleErr(reply, err);
    }
  });

  fastify.post("/spaces/:spaceId/nodes/:nodeId/versions/:versionId/restore", async (request, reply) => {
    const userId = requireAuth(request, reply);
    if (!userId) return;
    const { spaceId, nodeId, versionId } = request.params as { spaceId: string; nodeId: string; versionId: string };
    try {
      return { success: true, data: CodeSpaceService.restoreVersion(userId, spaceId, nodeId, versionId) };
    } catch (err) {
      return handleErr(reply, err);
    }
  });

  // Search
  fastify.get("/spaces/:spaceId/search", async (request, reply) => {
    const userId = requireAuth(request, reply);
    if (!userId) return;
    const { spaceId } = request.params as { spaceId: string };
    const q = (request.query as { q?: string }).q || "";
    try {
      return { success: true, data: CodeSpaceService.searchSpace(userId, spaceId, q) };
    } catch (err) {
      return handleErr(reply, err);
    }
  });

  // ZIP Download
  fastify.get("/spaces/:spaceId/zip", async (request, reply) => {
    const userId = requireAuth(request, reply);
    if (!userId) return;
    const { spaceId } = request.params as { spaceId: string };
    const folderId = (request.query as { folderId?: string }).folderId;
    try {
      const { buffer, filename } = await CodeSpaceService.buildZipBuffer(userId, spaceId, folderId);
      reply.header("Content-Type", "application/zip");
      reply.header("Content-Disposition", `attachment; filename="${filename}"`);
      return reply.send(buffer);
    } catch (err) {
      return handleErr(reply, err);
    }
  });
};

export default codeSpaceRoutes;
