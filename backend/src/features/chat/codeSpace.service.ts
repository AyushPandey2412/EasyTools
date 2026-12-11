import crypto from "node:crypto";
import { createRequire } from "node:module";
import { PassThrough } from "node:stream";
import type * as ArchiverTypes from "archiver";
const require = createRequire(import.meta.url);
const archiverMod = require("archiver") as {
  ZipArchive: new (options?: ArchiverTypes.ArchiverOptions) => ArchiverTypes.Archiver;
};
import { chatStore, persistStore } from "./chat.store.js";
import type { CodeNode, CodeNodeKind, CodeRole, CodeSpace, CodeVersion } from "./chat.types.js";

const MAX_FILE_BYTES = 200 * 1024; // 200 KB
const MAX_SPACE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_FILES_PER_SPACE = 500;
const MAX_FOLDER_DEPTH = 8;
const MAX_VERSIONS_PER_FILE = 30;

export class CodeSpaceError extends Error {
  statusCode: number;
  conflictNode?: CodeNode;
  constructor(message: string, statusCode = 400, conflictNode?: CodeNode) {
    super(message);
    this.statusCode = statusCode;
    this.conflictNode = conflictNode;
  }
}

export function sanitizeNodeName(name: string): string {
  // Never trim content, but sanitize file/folder names strictly
  const clean = name.replace(/[/\\]/g, "").trim();
  if (!clean) throw new CodeSpaceError("Name cannot be empty");
  if (clean.includes("..")) throw new CodeSpaceError("Name cannot contain '..'");
  if (clean.startsWith(".")) throw new CodeSpaceError("Name cannot start with '.'");
  if (clean.length > 100) throw new CodeSpaceError("Name cannot exceed 100 characters");
  return clean;
}

export function validateTextContent(content: string): number {
  if (content.includes("\0")) {
    throw new CodeSpaceError("Binary or null-byte content is not allowed");
  }
  const bytes = Buffer.byteLength(content, "utf-8");
  if (bytes > MAX_FILE_BYTES) {
    throw new CodeSpaceError("File exceeds 200 KB limit");
  }
  return bytes;
}

export class CodeSpaceService {
  static getUserRole(space: CodeSpace, userId: string): CodeRole | null {
    if (space.ownerId === userId) return "owner";
    const explicit = space.members.find((m) => m.userId === userId);
    if (explicit) return explicit.role;

    // If linked to a chat group/room, all room members get editor access by default
    if (space.roomId) {
      const room = chatStore.rooms[space.roomId];
      if (room && room.memberIds.includes(userId)) {
        return room.adminIds.includes(userId) ? "owner" : "editor";
      }
    }
    return null;
  }

  static requireRole(spaceId: string, userId: string, allowed: CodeRole[]): { space: CodeSpace; role: CodeRole } {
    const space = chatStore.spaces[spaceId];
    if (!space) throw new CodeSpaceError("Code space not found", 404);

    const role = this.getUserRole(space, userId);
    if (!role || !allowed.includes(role)) {
      throw new CodeSpaceError("Insufficient permissions for this action", 403);
    }
    return { space, role };
  }

  static listSpaces(userId: string): Array<CodeSpace & { myRole: CodeRole }> {
    const result: Array<CodeSpace & { myRole: CodeRole }> = [];
    for (const space of Object.values(chatStore.spaces)) {
      try {
        const { role } = this.requireRole(space.id, userId, ["owner", "editor", "viewer"]);
        result.push({ ...space, myRole: role });
      } catch {
        // Not accessible
      }
    }
    return result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  static createSpace(userId: string, name: string, roomId?: string): CodeSpace {
    if (roomId) {
      const room = chatStore.rooms[roomId];
      if (!room || !room.memberIds.includes(userId)) {
        throw new CodeSpaceError("You must be a member of the linked room", 403);
      }
    }

    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let shareCode = "";
    for (let i = 0; i < 6; i++) shareCode += chars[crypto.randomInt(0, chars.length)];

    const cleanName = sanitizeNodeName(name);
    const space: CodeSpace = {
      id: crypto.randomUUID(),
      name: cleanName,
      ownerId: userId,
      roomId,
      shareCode,
      members: [{ userId, role: "owner" }],
      createdAt: new Date().toISOString(),
    };
    chatStore.spaces[space.id] = space;

    // Create a default hello.ts file so every new space starts ready to edit
    const defaultContent = 'console.log("Hello, World!");\n';
    const defaultFile: CodeNode = {
      id: crypto.randomUUID(),
      spaceId: space.id,
      parentId: null,
      type: "file",
      name: "hello.ts",
      kind: "code",
      language: "typescript",
      content: defaultContent,
      size: Buffer.byteLength(defaultContent, "utf-8"),
      version: 1,
      updatedBy: userId,
      updatedAt: new Date().toISOString(),
    };
    chatStore.nodes[defaultFile.id] = defaultFile;

    persistStore();
    return space;
  }

  static updateSpace(userId: string, spaceId: string, name: string): CodeSpace {
    const { space } = this.requireRole(spaceId, userId, ["owner"]);
    space.name = sanitizeNodeName(name);
    persistStore();
    return space;
  }

  static deleteSpace(userId: string, spaceId: string): void {
    this.requireRole(spaceId, userId, ["owner"]);
    delete chatStore.spaces[spaceId];
    for (const node of Object.values(chatStore.nodes)) {
      if (node.spaceId === spaceId) {
        delete chatStore.versions[node.id];
        delete chatStore.nodes[node.id];
      }
    }
    persistStore();
  }

  static setMemberRole(ownerId: string, spaceId: string, targetUserId: string, role: CodeRole | "remove"): CodeSpace {
    const { space } = this.requireRole(spaceId, ownerId, ["owner"]);
    if (targetUserId === space.ownerId) {
      throw new CodeSpaceError("Cannot change owner role");
    }
    space.members = space.members.filter((m) => m.userId !== targetUserId);
    if (role !== "remove") {
      space.members.push({ userId: targetUserId, role });
    }
    persistStore();
    return space;
  }

  static joinSpaceByCode(userId: string, code: string): CodeSpace & { myRole: CodeRole } {
    const clean = code.trim().toUpperCase();
    const space = Object.values(chatStore.spaces).find((s) => s.shareCode === clean);
    if (!space) throw new CodeSpaceError("Code space not found", 404);
    const existingRole = this.getUserRole(space, userId);
    if (!existingRole) {
      space.members.push({ userId, role: "editor" });
      persistStore();
    }
    return { ...space, myRole: this.getUserRole(space, userId) || "editor" };
  }

  static listNodes(userId: string, spaceId: string): CodeNode[] {
    this.requireRole(spaceId, userId, ["owner", "editor", "viewer"]);
    return Object.values(chatStore.nodes)
      .filter((n) => n.spaceId === spaceId)
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  }

  static getFolderDepth(parentId: string | null): number {
    let depth = 0;
    let curr = parentId;
    while (curr) {
      depth += 1;
      const node = chatStore.nodes[curr];
      curr = node ? node.parentId : null;
      if (depth > MAX_FOLDER_DEPTH + 2) break;
    }
    return depth;
  }

  static createNode(
    userId: string,
    spaceId: string,
    payload: {
      parentId: string | null;
      type: "folder" | "file";
      name: string;
      kind?: CodeNodeKind;
      language?: string;
      content?: string;
    }
  ): CodeNode {
    this.requireRole(spaceId, userId, ["owner", "editor"]);
    let cleanName = sanitizeNodeName(payload.name);
    if (
      payload.type === "file" &&
      (payload.kind === "note" || payload.kind === "prompt") &&
      !cleanName.includes(".")
    ) {
      cleanName = `${cleanName}.md`;
    }

    if (payload.parentId) {
      const parent = chatStore.nodes[payload.parentId];
      if (!parent || parent.spaceId !== spaceId || parent.type !== "folder") {
        throw new CodeSpaceError("Invalid parent folder");
      }
      if (this.getFolderDepth(payload.parentId) >= MAX_FOLDER_DEPTH) {
        throw new CodeSpaceError(`Maximum folder depth of ${MAX_FOLDER_DEPTH} exceeded`);
      }
    }

    const spaceNodes = Object.values(chatStore.nodes).filter((n) => n.spaceId === spaceId);
    if (spaceNodes.filter((n) => n.type === "file").length >= MAX_FILES_PER_SPACE) {
      throw new CodeSpaceError(`Maximum ${MAX_FILES_PER_SPACE} files per space exceeded`);
    }

    const duplicate = spaceNodes.find(
      (n) => n.parentId === payload.parentId && n.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      throw new CodeSpaceError(`"${cleanName}" already exists in this folder`);
    }

    const content = payload.type === "file" ? payload.content ?? "" : undefined;
    let size = 0;
    if (content !== undefined) {
      size = validateTextContent(content);
      const totalBytes = spaceNodes.reduce((sum, n) => sum + n.size, 0);
      if (totalBytes + size > MAX_SPACE_BYTES) {
        throw new CodeSpaceError("Space 5 MB limit exceeded");
      }
    }

    const node: CodeNode = {
      id: crypto.randomUUID(),
      spaceId,
      parentId: payload.parentId,
      type: payload.type,
      name: cleanName,
      kind: payload.type === "file" ? payload.kind || "code" : undefined,
      language: payload.type === "file" ? payload.language : undefined,
      content,
      size,
      version: 1,
      updatedBy: userId,
      updatedAt: new Date().toISOString(),
    };

    chatStore.nodes[node.id] = node;
    persistStore();
    return node;
  }

  static updateNode(
    userId: string,
    spaceId: string,
    nodeId: string,
    payload: {
      name?: string;
      parentId?: string | null;
      kind?: CodeNodeKind;
      language?: string;
      content?: string;
      expectedVersion?: number;
    }
  ): CodeNode {
    this.requireRole(spaceId, userId, ["owner", "editor"]);
    const node = chatStore.nodes[nodeId];
    if (!node || node.spaceId !== spaceId) {
      throw new CodeSpaceError("File or folder not found", 404);
    }

    if (payload.content !== undefined && node.type === "file") {
      if (payload.expectedVersion !== undefined && payload.expectedVersion !== node.version) {
        throw new CodeSpaceError("Someone else changed this file", 409, node);
      }

      const newSize = validateTextContent(payload.content);
      const otherBytes = Object.values(chatStore.nodes)
        .filter((n) => n.spaceId === spaceId && n.id !== nodeId)
        .reduce((sum, n) => sum + n.size, 0);
      if (otherBytes + newSize > MAX_SPACE_BYTES) {
        throw new CodeSpaceError("Space 5 MB limit exceeded");
      }

      // Save previous version to history (keep last 30)
      const user = chatStore.users[userId];
      const prevVersion: CodeVersion = {
        id: crypto.randomUUID(),
        nodeId: node.id,
        version: node.version,
        content: node.content ?? "",
        by: userId,
        byName: user?.name || "User",
        ts: node.updatedAt,
      };
      if (!chatStore.versions[node.id]) chatStore.versions[node.id] = [];
      chatStore.versions[node.id].unshift(prevVersion);
      if (chatStore.versions[node.id].length > MAX_VERSIONS_PER_FILE) {
        chatStore.versions[node.id] = chatStore.versions[node.id].slice(0, MAX_VERSIONS_PER_FILE);
      }

      node.content = payload.content;
      node.size = newSize;
      node.version += 1;
    }

    if (payload.name !== undefined || payload.parentId !== undefined) {
      const targetParent = payload.parentId !== undefined ? payload.parentId : node.parentId;
      const targetName = payload.name !== undefined ? sanitizeNodeName(payload.name) : node.name;
      if (targetParent === node.id) throw new CodeSpaceError("Cannot move a folder into itself");
      if (targetParent) {
        const parent = chatStore.nodes[targetParent];
        if (!parent || parent.spaceId !== spaceId || parent.type !== "folder") {
          throw new CodeSpaceError("Invalid target folder");
        }
      }
      const dup = Object.values(chatStore.nodes).find(
        (n) =>
          n.spaceId === spaceId &&
          n.id !== node.id &&
          n.parentId === targetParent &&
          n.name.toLowerCase() === targetName.toLowerCase()
      );
      if (dup) throw new CodeSpaceError(`"${targetName}" already exists in target folder`);
      node.name = targetName;
      node.parentId = targetParent;
    }

    if (payload.kind !== undefined && node.type === "file") node.kind = payload.kind;
    if (payload.language !== undefined && node.type === "file") node.language = payload.language;

    node.updatedBy = userId;
    node.updatedAt = new Date().toISOString();
    persistStore();
    return node;
  }

  static deleteNode(userId: string, spaceId: string, nodeId: string): void {
    this.requireRole(spaceId, userId, ["owner", "editor"]);
    const node = chatStore.nodes[nodeId];
    if (!node || node.spaceId !== spaceId) {
      throw new CodeSpaceError("Node not found", 404);
    }

    const toDelete = new Set<string>([nodeId]);
    let added = true;
    while (added) {
      added = false;
      for (const n of Object.values(chatStore.nodes)) {
        if (n.spaceId === spaceId && n.parentId && toDelete.has(n.parentId) && !toDelete.has(n.id)) {
          toDelete.add(n.id);
          added = true;
        }
      }
    }

    for (const id of toDelete) {
      delete chatStore.versions[id];
      delete chatStore.nodes[id];
    }
    persistStore();
  }

  static listVersions(userId: string, spaceId: string, nodeId: string): CodeVersion[] {
    this.requireRole(spaceId, userId, ["owner", "editor", "viewer"]);
    return chatStore.versions[nodeId] || [];
  }

  static restoreVersion(userId: string, spaceId: string, nodeId: string, versionId: string): CodeNode {
    this.requireRole(spaceId, userId, ["owner", "editor"]);
    const versions = chatStore.versions[nodeId] || [];
    const target = versions.find((v) => v.id === versionId);
    if (!target) throw new CodeSpaceError("Version not found", 404);
    return this.updateNode(userId, spaceId, nodeId, { content: target.content });
  }

  static searchSpace(userId: string, spaceId: string, query: string): CodeNode[] {
    this.requireRole(spaceId, userId, ["owner", "editor", "viewer"]);
    const q = query.toLowerCase();
    if (!q) return [];
    return Object.values(chatStore.nodes).filter(
      (n) =>
        n.spaceId === spaceId &&
        (n.name.toLowerCase().includes(q) || (n.type === "file" && n.content?.toLowerCase().includes(q)))
    );
  }

  static async buildZipBuffer(userId: string, spaceId: string, folderId?: string): Promise<{ buffer: Buffer; filename: string }> {
    const { space } = this.requireRole(spaceId, userId, ["owner", "editor", "viewer"]);
    const nodes = Object.values(chatStore.nodes).filter((n) => n.spaceId === spaceId);
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));

    const getRelativePath = (node: CodeNode): string | null => {
      const parts: string[] = [node.name];
      let curr = node.parentId;
      while (curr) {
        if (folderId && curr === folderId) break;
        const p = nodeMap.get(curr);
        if (!p) return null;
        parts.unshift(p.name);
        curr = p.parentId;
      }
      if (folderId && curr !== folderId && node.parentId !== folderId) {
        return null;
      }
      return parts.join("/");
    };

    const archive = new archiverMod.ZipArchive({ zlib: { level: 9 } });
    const chunks: Buffer[] = [];
    const stream = new PassThrough();
    stream.on("data", (chunk) => chunks.push(Buffer.from(chunk)));

    const done = new Promise<Buffer>((resolve, reject) => {
      stream.on("end", () => resolve(Buffer.concat(chunks)));
      archive.on("error", reject);
    });

    archive.pipe(stream);

    for (const node of nodes) {
      if (node.type !== "file") continue;
      const relPath = getRelativePath(node);
      if (relPath !== null) {
        archive.append(Buffer.from(node.content ?? "", "utf-8"), { name: relPath });
      }
    }

    await archive.finalize();
    const buffer = await done;
    const rootName = folderId ? nodeMap.get(folderId)?.name || space.name : space.name;
    return { buffer, filename: `${rootName.replace(/[^a-zA-Z0-9._-]/g, "_")}.zip` };
  }
}
