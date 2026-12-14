self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data?.json() || {}; } catch { /* Ignore malformed payloads. */ }
  event.waitUntil(self.registration.showNotification(data.title || "Pager", {
    body: data.body || "New message",
    icon: "/favicon.ico",
    tag: data.roomId || "pager-message",
    data: { url: "/chat" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const url = new URL(event.notification.data?.url || "/chat", self.location.origin).href;
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const existing = clients.find((client) => client.url.startsWith(self.location.origin + "/chat"));
    if (existing) return existing.focus();
    return self.clients.openWindow(url);
  })());
});
