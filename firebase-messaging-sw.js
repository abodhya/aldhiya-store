/* ALDHIYA_NATIVE_PUSH_SW_V2 */
self.addEventListener("install", function () {
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", function (event) {
  var payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch (e) {
      try {
        payload = { notification: { title: "✨ متجر الضياء", body: event.data.text() } };
      } catch (e2) {
        payload = {};
      }
    }
  }

  var n = (payload && payload.notification) || {};
  var d = (payload && payload.data) || {};
  var fcmLink = payload && payload.fcmOptions && payload.fcmOptions.link;

  var title = n.title || d.title || "✨ عرض جديد في متجر الضياء";
  var body = n.body || d.body || "تصفّح أحدث العروض والمنتجات الآن";
  var targetUrl = d.url || fcmLink || "https://aldhiya-store.vercel.app/";

  var options = {
    body: body,
    icon: n.icon || "/icon-512.png?v3",
    badge: n.badge || "/icon-512.png?v3",
    dir: "rtl",
    lang: "ar",
    vibrate: [180, 80, 180],
    data: { url: targetUrl }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var d = (event.notification && event.notification.data) || {};
  var targetUrl = d.url || "https://aldhiya-store.vercel.app/";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (c.url && c.url.indexOf("aldhiya-store") !== -1 && "focus" in c) {
          return c.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
