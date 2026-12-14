import crypto from "node:crypto";
import webpush from "web-push";
import { env } from "../../config/env.js";
import { chatStore, persistStore } from "./chat.store.js";

function derivedVapidKeys(): { publicKey: string; privateKey: string } {
  // A stable, domain-separated key lets existing deployments use push without extra secrets.
  for (let attempt = 0; ; attempt++) {
    const secret = crypto.createHmac("sha256", env.JWT_SECRET)
      .update(`pager-vapid-v1:${attempt}`).digest();
    const ecdh = crypto.createECDH("prime256v1");
    try {
      ecdh.setPrivateKey(secret);
      return {
        publicKey: ecdh.getPublicKey().toString("base64url"),
        privateKey: secret.toString("base64url"),
      };
    } catch { /* Try the next derived candidate if outside the curve order. */ }
  }
}

const derived = derivedVapidKeys();
const publicKey = process.env.VAPID_PUBLIC_KEY || derived.publicKey;
const privateKey = process.env.VAPID_PRIVATE_KEY || derived.privateKey;
const subject = process.env.VAPID_SUBJECT || "https://pager-chat.vercel.app";
webpush.setVapidDetails(subject, publicKey, privateKey);

export function getPushPublicKey(): string {
  return publicKey;
}

export async function sendChatPush(userIds: string[], roomId: string, senderName: string): Promise<void> {
  const payload = JSON.stringify({ title: senderName, body: "New message in Pager", roomId });
  for (const userId of userIds) {
    for (const subscription of [...(chatStore.pushSubscriptions[userId] || [])]) {
      try {
        await webpush.sendNotification(subscription, payload, { TTL: 60 * 60 });
      } catch (error) {
        const statusCode = (error as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) {
          chatStore.pushSubscriptions[userId] = chatStore.pushSubscriptions[userId].filter((item) => item.endpoint !== subscription.endpoint);
          persistStore();
        } else {
          console.error("Web push failed:", error);
        }
      }
    }
  }
}
