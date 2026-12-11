import crypto from "node:crypto";
import { Pool } from "pg";
import { env } from "../src/config/env.js";
import { closeChatStore, initChatStore, loadMedia, saveMedia } from "../src/features/chat/chat.store.js";

await initChatStore();
const filename = `test_${crypto.randomUUID()}_sample.txt`;
const content = Buffer.from("chat storage smoke test");
try {
  await saveMedia(filename, "text/plain", content);
  const loaded = await loadMedia(filename);
  if (!loaded || !loaded.content.equals(content) || loaded.mimeType !== "text/plain") {
    throw new Error("Media round trip failed");
  }
  console.log("Chat state and media storage OK");
} finally {
  const pool = new Pool({ connectionString: env.DATABASE_URL });
  await pool.query("DELETE FROM chat_media WHERE filename = $1", [filename]);
  await pool.end();
  await closeChatStore();
}
