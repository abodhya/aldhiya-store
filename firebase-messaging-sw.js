importScripts("https://www.gstatic.com/firebasejs/10.12.5/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.5/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyBt8M7KT2SE9ZFebBvIoSoBGo_f7m8Yzy4",
  authDomain: "aldhiya-store.firebaseapp.com",
  databaseURL: "https://aldhiya-store-default-rtdb.firebaseio.com",
  projectId: "aldhiya-store",
  storageBucket: "aldhiya-store.firebasestorage.app",
  messagingSenderId: "69687633259",
  appId: "1:69687633259:web:4966757932d8d4f154582e"
});

var messaging = firebase.messaging();

messaging.onBackgroundMessage(function (payload) {
  if (payload && payload.notification) {
    return;
  }
  var data = (payload && payload.data) || {};
  var title = data.title || "✨ عرض جديد في متجر الضياء";
  var options = {
    body: data.body || "تصفّح أحدث العروض والمنتجات الآن",
    icon: "/icon.svg",
    badge: "/icon.svg",
    dir: "rtl",
    lang: "ar",
    data: { url: data.url || "https://aldhiya-store.vercel.app/" }
  };
  return self.registration.showNotification(title, options);
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var d = (event.notification && event.notification.data) || {};
  var targetUrl = d.url || (d.FCM_MSG && d.FCM_MSG.notification && d.FCM_MSG.notification.click_action) || "https://aldhiya-store.vercel.app/";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (c.url && c.url.indexOf("aldhiya-store") !== -1 && "focus" in c) {
          return c.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});
