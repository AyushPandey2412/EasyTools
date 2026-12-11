import fs from "node:fs/promises";
import process from "node:process";
import console from "node:console";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
try {
  process.loadEnvFile(path.join(backendDir, ".env"));
} catch {
  // Environment variables may already be provided by the host.
}
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
try {
  const sql = await fs.readFile(path.join(backendDir, "sql", "schema.sql"), "utf8");
  await pool.query(sql);
  console.log("Chat database schema applied");
} finally {
  await pool.end();
}
