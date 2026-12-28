// Shows the phone alerts. It keeps nothing and never touches the app's own requests.

self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  const { title, body, url, tag = "nirvah" } = event.data.json();
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/icon",
      tag, // a new alert takes the place of the last one with the same tag
      renotify: true,
      data: { url },
      actions: [{ action: "open", title: "Open" }],
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(open(new URL(event.notification.data.url, self.location.origin).href));
});

/** Uses the Nirvah tab that is already open, but never someone's ask page. */
async function open(url) {
  const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const home = tabs.find((tab) => new URL(tab.url).pathname === "/");
  if (!home) return self.clients.openWindow(url);
  try {
    return await (await home.navigate(url)).focus();
  } catch {
    return self.clients.openWindow(url);
  }
}
