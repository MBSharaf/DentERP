const CACHE_NAME = 'denterp-pwa-shell-v2'
const SCOPE_PATH = new URL(self.registration.scope).pathname.replace(/\/?$/, '/')
const INDEX_URL = `${SCOPE_PATH}index.html`
const APP_SHELL = [
  SCOPE_PATH,
  INDEX_URL,
  `${SCOPE_PATH}manifest.webmanifest`,
  `${SCOPE_PATH}icons/icon-192.png`,
  `${SCOPE_PATH}icons/icon-512.png`,
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return

  const url = new URL(req.url)
  // Never cache API, health, or cross-origin requests — financial & case data must ALWAYS be live!
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname === '/health') {
    return
  }

  // Navigation requests: Network-first with cached shell fallback + Arabic offline screen
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const clone = res.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put(INDEX_URL, clone)).catch(() => {})
          return res
        })
        .catch(async () => {
          const cached = await caches.match(INDEX_URL)
          if (cached) return cached
          return new Response(
            '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Dent ERP</title><style>body{font-family:system-ui,sans-serif;background:#303841;color:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center}.card{background:#3A4750;border-radius:20px;padding:28px;max-width:360px}button{margin-top:16px;background:#FF5722;color:#fff;border:0;padding:10px 22px;border-radius:12px;font-weight:700;cursor:pointer}</style></head><body><div class="card"><h2>Dent ERP</h2><p>لا يوجد اتصال بالإنترنت حالياً. تأكد من الاتصال بالشبكة ثم أعد المحاولة.</p><button onclick="location.reload()">إعادة المحاولة</button></div></body></html>',
            { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
          )
        }),
    )
    return
  }

  // Static Vite hashed assets & icons: Stale-while-revalidate for instant mobile startup
  if (url.pathname.includes('/assets/') || url.pathname.includes('/icons/')) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const netFetch = fetch(req)
          .then((res) => {
            if (res.ok) {
              const clone = res.clone()
              caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {})
            }
            return res
          })
          .catch(() => cached)
        return cached || netFetch
      }),
    )
  }
})
