importScripts("https://www.gstatic.com/firebasejs/13.0.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/13.0.0/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyD3VSLXwIAQSstYcWvZIktL5GAUxWEotEo",
  authDomain: "king-mobile-shop.firebaseapp.com",
  projectId: "king-mobile-shop",
  storageBucket: "king-mobile-shop.firebasestorage.app",
  messagingSenderId: "874763857595",
  appId: "1:874763857595:web:031d71310fce683287439e"
});

const messaging = firebase.messaging();

/* नया SW तुरंत लागू हो */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

/* Google Drive फोटो का बड़ा / छोटा साइज़ */
function sized(u, w) {
  u = String(u || "");
  return /=w\d+$/.test(u) ? u.replace(/=w\d+$/, "=w" + w) : u;
}

messaging.onBackgroundMessage((payload) => {
  const d = payload.data || {};
  const title = d.title || payload.notification?.title || "King Mobile Shop";
  const photo = d.image || d.icon || "";
  const options = {
    body: d.body || payload.notification?.body || "आपके लिए नया अपडेट है।",
    icon: photo ? sized(photo, 256) : "/favicon.ico",
    tag: d.tag || "fb-offer",
    renotify: false,
    actions: [{ action: "book", title: "🛒 अभी देखें" }],
    data: { url: d.url || payload.fcmOptions?.link || "/" }
  };
  if (photo) options.image = sized(photo, 1000);   // खोलने पर बड़ी फोटो
  return self.registration.showNotification(title, options);
});

/* एक नोटिफिकेशन पर टैप = बाकी सारे F/B नोटिफिकेशन भी हट जाएँ + आइटम खुले */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin).href;

  event.waitUntil((async () => {
    try {
      const all = await self.registration.getNotifications();
      all.forEach((n) => n.close());
    } catch (e) {}
    const wins = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of wins) {
      if (w.url.startsWith(self.location.origin)) {
        try { await w.focus(); if (w.navigate) await w.navigate(target); return; } catch (e) {}
      }
    }
    return clients.openWindow(target);
  })());
});
