/* مشكاة — عامل الخدمة: تخزين مؤقت والعمل دون اتصال */
const CACHE = "mshk-v33";
/* ملف الأذان الافتراضي (المنشاوي) — نفس الرابط في ADHAN_VOICES داخل index.html */
const ADHAN_DEFAULT_URL = "https://cdn.jsdelivr.net/gh/Kiwifu/adhan-mp3@main/Mohamed_Siddiq_El-Minshawi_-_Egypt_1_%28%D9%85%D8%AD%D9%85%D8%AF_%D8%B5%D8%AF%D9%8A%D9%82_%D8%A7%D9%84%D9%85%D9%86%D8%B4%D8%A7%D9%88%D9%8A_-_%D9%85%D8%B5%D8%B1%29.mp3";
function isAdhanAudio(url){
  if (url.protocol !== "https:") return false;
  if (url.hostname !== "cdn.jsdelivr.net" && url.hostname !== "cdn.aladhan.com") return false;
  return /adhan/i.test(url.pathname);
}
const CORE = [
  "./index.html",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(CORE))
      .then(() => self.skipWaiting())
      .catch(() => {})
  );
  /* ملف الأذان الافتراضي يُخزَّن مسبقاً بأفضل جهد — فشله لا يمنع التثبيت */
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.add(new Request(ADHAN_DEFAULT_URL, { mode: "no-cors" })).catch(() => {}))
      .catch(() => {})
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
      .catch(() => {})
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  /* ملفات الأذان من CDN: الكاش أولاً (مخزّنة مسبقاً) ثم الشبكة مع التخزين */
  if (isAdhanAudio(url)) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && (res.status === 200 || res.type === "opaque")) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        }).catch(() => caches.match(req, { ignoreSearch: true }));
      })
    );
    return;
  }
  if (url.origin !== self.location.origin) return; /* الصوتيات والخطوط تُترك للشبكة */

  if (req.mode === "navigate") {
    /* الصفحة: الشبكة أولاً، والنسخة المخزّنة عند انقطاع الاتصال */
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put("./index.html", copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match("./index.html", { ignoreSearch: true }))
    );
    return;
  }

  /* باقي ملفات التطبيق: الكاش أولاً ثم الشبكة مع التخزين */
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});

/* ===== إشعارات الأذان (Web Push) — توصل والتطبيق مقفول ===== */
self.addEventListener("push", (event) => {
  event.waitUntil(
    self.registration.showNotification("🕌 حان وقت الصلاة", {
      body: "دوس لفتح مشكاة وسماع الأذان",
      icon: "./icon-192.png",
      badge: "./icon-192.png",
      dir: "rtl",
      lang: "ar",
      tag: "mishkat-adhan",
      renotify: true,
      vibrate: [200, 100, 200],
      data: { url: "./index.html#adhan" }
    })
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "./index.html#adhan";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.includes("mishkat") && "focus" in c) {
          if ("navigate" in c) c.navigate(target).catch(() => {});
          return c.focus();
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
