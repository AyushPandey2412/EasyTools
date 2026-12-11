import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// ============================================================================
// Pluggable OTP Adapter (DEV | TWILIO | FIREBASE)
// ============================================================================
export interface OtpSendResult {
  provider: string;
  devOtp?: string;
}

export async function sendOtp(phone: string, otp: string): Promise<OtpSendResult> {
  const provider = (process.env.OTP_PROVIDER || "dev").toLowerCase();

  if (provider === "twilio") {
    const sid = process.env.TWILIO_ACCOUNT_SID;
    const token = process.env.TWILIO_AUTH_TOKEN;
    const from = process.env.TWILIO_FROM_NUMBER;
    if (!sid || !token || !from) {
      throw new Error("Twilio credentials missing in environment");
    }
    const body = new URLSearchParams({
      To: phone,
      From: from,
      Body: `Your EasyTools Chat verification code is: ${otp}`,
    });
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });
    if (!res.ok) {
      throw new Error(`Twilio SMS failed with status ${res.status}`);
    }
    return { provider: "twilio" };
  }

  if (provider === "firebase") {
    const apiKey = process.env.FIREBASE_WEB_API_KEY;
    if (!apiKey) {
      throw new Error("FIREBASE_WEB_API_KEY missing in environment");
    }
    // Firebase Phone Auth is initiated client-side or via Identity Toolkit
    console.log(`[Firebase OTP Adapter] Prepared OTP ${otp} for ${phone}`);
    return { provider: "firebase" };
  }

  // Default DEV mode: prints OTP to server console & returns it for dev banner
  console.log(`\n🔐 [DEV OTP] Phone: ${phone} | Code: ${otp}\n`);
  return { provider: "dev", devOtp: otp };
}

// ============================================================================
// Pluggable Storage Adapter (LOCAL | S3 | CLOUDINARY)
// ============================================================================
export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "video/mp4",
  "video/webm",
  "audio/mpeg",
  "audio/ogg",
  "audio/wav",
  "audio/webm",
  "audio/mp4",
  "application/pdf",
  "text/plain",
  "application/zip",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

export function sanitizeFilename(filename: string): string {
  const base = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, "_");
  return `${Date.now()}_${crypto.randomBytes(4).toString("hex")}_${base.slice(0, 80)}`;
}

export function getMediaKind(mimeType: string, isVoice?: boolean): "image" | "video" | "audio" | "voice" | "document" {
  if (isVoice) return "voice";
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("audio/")) return "audio";
  return "document";
}

export async function saveUploadedFile(
  buffer: Buffer,
  originalName: string,
  mimeType: string
): Promise<{ sanitizedName: string; url: string }> {
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new Error(`File type '${mimeType}' is not allowed`);
  }
  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    throw new Error("File exceeds 25 MB limit");
  }

  const sanitizedName = sanitizeFilename(originalName);
  const provider = (process.env.STORAGE_PROVIDER || "local").toLowerCase();

  if (provider === "cloudinary") {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const uploadPreset = process.env.CLOUDINARY_UPLOAD_PRESET;
    if (!cloudName || !uploadPreset) {
      throw new Error("Cloudinary env variables missing");
    }
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(buffer)], { type: mimeType }), sanitizedName);
    form.append("upload_preset", uploadPreset);
    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`, {
      method: "POST",
      body: form,
    });
    if (!res.ok) throw new Error("Cloudinary upload failed");
    const data = (await res.json()) as { secure_url: string };
    return { sanitizedName, url: data.secure_url };
  }

  // Default LOCAL disk storage
  const uploadDir = path.resolve(process.cwd(), process.env.UPLOAD_DIR || "uploads/chat");
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
  const filePath = path.join(uploadDir, sanitizedName);
  await fs.promises.writeFile(filePath, buffer);
  return {
    sanitizedName,
    url: `/api/v1/chat/media/${sanitizedName}`,
  };
}
