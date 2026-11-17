self.addEventListener("push", (event) => {
  if (!event.data) return;
  let payload;
  try {
    payload = event.data.json();
  } catch (error) {
    console.error("Invalid push notification payload:", error);
    return;
  }
  const target = typeof payload.groupId === "string" && payload.groupId ? { groupId: payload.groupId }
    : typeof payload.buddyId === "string" && payload.buddyId ? { buddyId: payload.buddyId } : null;
  if (typeof payload.title !== "string" || typeof payload.body !== "string" || !target) {
    console.error("Invalid push notification payload.");
    return;
  }
  event.waitUntil(self.registration.showNotification(payload.title, {
    body: payload.body,
    icon: "/pwa-192.png",
    data: target,
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const buddyId = event.notification.data?.buddyId;
  const groupId = event.notification.data?.groupId;
  const target = typeof groupId === "string" && groupId ? { groupId }
    : typeof buddyId === "string" && buddyId ? { buddyId } : null;
  if (!target) return;
  const url = new URL("/", self.location.origin);
  url.hash = typeof target.groupId === "string" ? `messenger?group=${encodeURIComponent(target.groupId)}` : `messenger?buddy=${encodeURIComponent(target.buddyId)}`;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const existing = windows.find((client) => {
      const current = new URL(client.url);
      return current.origin === self.location.origin && current.pathname === "/";
    });
    if (existing) {
      existing.postMessage({ type: "push.openConversation", ...target });
      return existing.focus();
    }
    return self.clients.openWindow(url.href);
  })());
});
