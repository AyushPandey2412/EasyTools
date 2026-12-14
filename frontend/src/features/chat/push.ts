import { chatFetch } from "./api";

function decodeKey(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.padEnd(Math.ceil(value.length / 4) * 4, "=").replace(/-/g, "+").replace(/_/g, "/");
  const bytes = atob(padded);
  const key = new Uint8Array(new ArrayBuffer(bytes.length));
  for (let i = 0; i < bytes.length; i++) key[i] = bytes.charCodeAt(i);
  return key;
}

export function supportsWebPush(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export async function enableWebPush(token: string): Promise<void> {
  if (!supportsWebPush()) throw new Error("This browser does not support web push");
  const { publicKey } = await chatFetch<{ publicKey: string | null }>("/push/key", {}, token);
  if (!publicKey) throw new Error("Web push is not configured on the server yet");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Allow notifications in your browser settings");
  const registration = await navigator.serviceWorker.register("/pager-push-sw.js");
  const existing = await registration.pushManager.getSubscription();
  const subscription = existing || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeKey(publicKey) });
  await chatFetch("/push/subscription", { method: "POST", body: JSON.stringify(subscription.toJSON()) }, token);
}

export async function disableWebPush(token: string): Promise<void> {
  if (!supportsWebPush()) return;
  const registration = await navigator.serviceWorker.getRegistration("/pager-push-sw.js");
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  try {
    await chatFetch("/push/subscription", { method: "DELETE", body: JSON.stringify({ endpoint: subscription.endpoint }) }, token);
  } finally {
    await subscription.unsubscribe();
  }
}
