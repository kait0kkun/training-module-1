/* Web Push handlers, imported by the generated Workbox service worker. */

// The app may be served from a sub-path (for example /dashboard/). The service
// worker's scope is that path, so icons and the home page are resolved from it
// instead of from the site root.
const APP_HOME = new URL(self.registration.scope).pathname;
const homeIfRoot = (path) => (!path || path === "/" ? APP_HOME : path);
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }

  const title = data.title || "Trinovation Dashboard";
  const options = {
    body: data.body || "A watched store has new work.",
    icon: `${APP_HOME}pwa-192x192.png`,
    badge: `${APP_HOME}pwa-192x192.png`,
    tag: data.tag || "trino-dashboard",
    renotify: Boolean(data.tag),
    data: { url: homeIfRoot(data.url) },
  };

  // Open dashboard pages are told that the push arrived, so the Settings test
  // can tell "delivered to this device" from "accepted by the push service".
  const announce = self.clients
    .matchAll({ type: "window", includeUncontrolled: true })
    .then((windows) => {
      for (const client of windows) {
        client.postMessage({ type: "trino-push", tag: options.tag, title, body: options.body });
      }
    })
    .catch(() => undefined);

  event.waitUntil(
    Promise.all([
      // A display failure must still reach the page (and must not hide the arrival).
      self.registration.showNotification(title, options).catch(() =>
        self.registration.showNotification(title, { body: options.body, tag: options.tag }),
      ),
      announce,
    ]),
  );
});

// The push service can replace a subscription at any time. Without this the
// server would keep sending to the dead one and alerts would stop silently;
// open pages re-register the new subscription (usePush).
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windows) => {
        for (const client of windows) client.postMessage({ type: "trino-push-resubscribe" });
      })
      .catch(() => undefined),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const requested = homeIfRoot(event.notification.data && event.notification.data.url);
  let target = APP_HOME;
  try {
    const url = new URL(requested, self.location.origin);
    if (url.origin === self.location.origin) target = `${url.pathname}${url.search}${url.hash}`;
  } catch {
    // Malformed notification destinations fall back to the app home page.
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windows) => {
        for (const client of windows) {
          if (client.url.startsWith(self.location.origin) && "focus" in client) {
            return client.navigate(target).then(() => client.focus());
          }
        }
        return self.clients.openWindow(target);
      }),
  );
});
