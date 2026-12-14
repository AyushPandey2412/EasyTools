import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { env } from "../../config/env.js";
import type { ChatMessage, ChatRoom, ChatUser, CodeNode, CodeSpace, CodeVersion, UserReport } from "./chat.types.js";

interface StoreData {
  pushSubscriptions: Record<string, { endpoint: string; keys: { p256dh: string; auth: string } }[]>;
  users: Record<string, ChatUser>;
  rooms: Record<string, ChatRoom>;
  messages: Record<string, ChatMessage[]>;
  reports: UserReport[];
  otps: Record<string, { code: string; expiresAt: number }>;
  spaces: Record<string, CodeSpace>;
  nodes: Record<string, CodeNode>;
  versions: Record<string, CodeVersion[]>; // keyed by nodeId
}

const DATA_DIR = path.resolve(process.cwd(), "data");
const STORE_FILE = path.join(DATA_DIR, "chat-store.json");

function loadStore(): StoreData {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, "utf-8");
      const parsed = JSON.parse(raw) as Partial<StoreData>;
      return {
        pushSubscriptions: parsed.pushSubscriptions || {},
        users: parsed.users || {},
        rooms: parsed.rooms || {},
        messages: parsed.messages || {},
        reports: parsed.reports || [],
        otps: parsed.otps || {},
        spaces: parsed.spaces || {},
        nodes: parsed.nodes || {},
        versions: parsed.versions || {},
      };
    }
  } catch (err) {
    console.error("Failed to load chat store, starting fresh:", err);
  }
  return { users: {}, rooms: {}, messages: {}, reports: [], otps: {}, spaces: {}, nodes: {}, versions: {}, pushSubscriptions: {} };
}

export const chatStore: StoreData = loadStore();
const pool = new Pool({ connectionString: env.DATABASE_URL });
let initialized = false;
let writeQueue: Promise<void> = Promise.resolve();

export async function initChatStore(): Promise<void> {
  const result = await pool.query<{ data: StoreData }>("SELECT data FROM chat_state WHERE id = 1");
  if (result.rows[0]) {
    const data = result.rows[0].data;
    Object.assign(chatStore, {
      pushSubscriptions: data.pushSubscriptions || {},
      users: data.users || {}, rooms: data.rooms || {}, messages: data.messages || {},
      reports: data.reports || [], otps: data.otps || {}, spaces: data.spaces || {},
      nodes: data.nodes || {}, versions: data.versions || {},
    });
  } else {
    await pool.query("INSERT INTO chat_state (id, data) VALUES (1, $1::jsonb)", [JSON.stringify(chatStore)]);
  }
  initialized = true;
}

export async function closeChatStore(): Promise<void> {
  await writeQueue;
  await pool.end();
}

export async function saveMedia(filename: string, mimeType: string, content: Buffer): Promise<void> {
  await pool.query(
    "INSERT INTO chat_media (id, filename, mime_type, content, size_bytes) VALUES ($1, $2, $3, $4, $5)",
    [filename.split("_")[1], filename, mimeType, content, content.length]
  );
}

export async function loadMedia(filename: string): Promise<{ mimeType: string; content: Buffer } | null> {
  const result = await pool.query<{ mime_type: string; content: Buffer }>(
    "SELECT mime_type, content FROM chat_media WHERE filename = $1", [filename]
  );
  const row = result.rows[0];
  return row ? { mimeType: row.mime_type, content: row.content } : null;
}

export function persistStore(): void {
  if (!initialized) return;
  const snapshot = JSON.stringify(chatStore);
  writeQueue = writeQueue
    .catch((err) => console.error("Failed to persist chat store:", err))
    .then(async () => {
      await pool.query("UPDATE chat_state SET data = $1::jsonb, updated_at = now() WHERE id = 1", [snapshot]);
    });
}

// Periodic cleanup for expired disappearing messages
setInterval(() => {
  const now = Date.now();
  let changed = false;

  for (const roomId of Object.keys(chatStore.messages)) {
    const before = chatStore.messages[roomId].length;
    chatStore.messages[roomId] = chatStore.messages[roomId].filter((msg) => {
      if (!msg.expiresAt) return true;
      return new Date(msg.expiresAt).getTime() > now;
    });
    if (chatStore.messages[roomId].length !== before) {
      changed = true;
    }
  }

  if (changed) {
    persistStore();
  }
}, 60_000).unref();
