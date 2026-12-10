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

/* Google Script data-only संदेश भेजती है, इसलिए नोटिफिकेशन सिर्फ़ यहीं से एक बार दिखता है (डबल नहीं)।
   tag एक ही रखा है, इसलिए नया घंटे वाला नोटिफिकेशन पुराने की जगह आता है, ढेर नहीं लगता। */
messaging.onBackgroundMessage((payload) => {
  const d = payload.data || {};
  const n = payload.notification || {};
  self.registration.showNotification(d.title || n.title || "King Mobile Shop", {
    body: d.body || n.body || "आपके लिए नया अपडेट है।",
    icon: "/favicon.ico",
    tag: d.tag || undefined,
    renotify: !!d.tag,
    data: { url: d.url || (payload.fcmOptions && payload.fcmOptions.link) || "/" }
  });
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(clients.openWindow(target));
});
