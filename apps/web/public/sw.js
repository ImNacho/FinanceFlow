/* FinanceFlow V3 — Lightweight PWA Service Worker
 * - Precaches static shell icons & manifest for instant launch on iOS/Android.
 * - Strictly NEVER caches /api/*, /auth/*, SSE streams, or cross-origin data.
 * - Uses Network-First for document navigations with a calm offline fallback.
 */

const CACHE_VERSION = 'financeflow-shell-v1';
const PRECACHE_ASSETS = [
  '/manifest.webmanifest',
  '/icon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('financeflow-shell-') && key !== CACHE_VERSION)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isStaticAsset(pathname) {
  return (
    pathname.startsWith('/_next/static/') ||
    pathname === '/icon.svg' ||
    pathname === '/icon-192.png' ||
    pathname === '/icon-512.png' ||
    pathname === '/apple-touch-icon.png' ||
    pathname === '/manifest.webmanifest'
  );
}

function offlineFallbackHtml() {
  return new Response(
    `<!doctype html>
<html lang="es-CO">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
  <title>Sin conexión — FinanceFlow</title>
  <style>
    body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;font-family:system-ui,-apple-system,sans-serif;background:radial-gradient(circle at top,#2a1019,#0d090b 68%);color:#fafafa}
    .card{max-width:420px;width:100%;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);border-radius:24px;padding:28px;text-align:center;backdrop-filter:blur(16px)}
    h1{font-size:1.35rem;margin:0 0 10px}
    p{font-size:.92rem;line-height:1.5;color:#d4d4d8;margin:0 0 20px}
    button{background:linear-gradient(90deg,#9f1239,#be123c);color:#fff;border:0;border-radius:12px;padding:12px 20px;font-weight:600;font-size:.92rem;cursor:pointer}
  </style>
</head>
<body>
  <main class="card">
    <h1>Estás sin conexión</h1>
    <p>Tus datos locales siguen seguros en este dispositivo. Cuando vuelva internet, FinanceFlow sincronizará automáticamente.</p>
    <button onclick="location.reload()">Reintentar</button>
  </main>
</body>
</html>`,
    {
      status: 503,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    }
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept API, Auth, or Realtime SSE endpoints
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/auth/') ||
    url.pathname === '/sw.js'
  ) {
    return;
  }

  // Static immutable assets: Stale-While-Revalidate
  if (isStaticAsset(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_VERSION).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              cache.put(request, response.clone()).catch(() => {});
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
    return;
  }

  // Page navigations: Network-First with cache + calm offline HTML fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          return cached || offlineFallbackHtml();
        })
    );
  }
});
