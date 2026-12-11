import fs from "node:fs";
import path from "node:path";
import type { ChatMessage, ChatRoom, ChatUser, CodeNode, CodeSpace, CodeVersion, UserReport } from "./chat.types.js";

interface StoreData {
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
const STORE_TMP_FILE = path.join(DATA_DIR, "chat-store.json.tmp");

function loadStore(): StoreData {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, "utf-8");
      const parsed = JSON.parse(raw) as Partial<StoreData>;
      return {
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
  return { users: {}, rooms: {}, messages: {}, reports: [], otps: {}, spaces: {}, nodes: {}, versions: {} };
}

export const chatStore: StoreData = loadStore();

export function persistStore(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    // Atomic write: write temp file, then rename so JSON cannot corrupt
    fs.writeFileSync(STORE_TMP_FILE, JSON.stringify(chatStore, null, 2), "utf-8");
    fs.renameSync(STORE_TMP_FILE, STORE_FILE);
  } catch (err) {
    console.error("Failed to persist chat store:", err);
  }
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
}, 60_000);
