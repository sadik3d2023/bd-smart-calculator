// Offline cache for the web app. Bump VERSION when files change.
const VERSION = 'hisab-one-web-1.8.2';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'css/print.css',
  'icons/logo.png', 'icons/favicon-32.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png',
  'fonts/noto-bengali-400.woff2', 'fonts/noto-bengali-500.woff2', 'fonts/noto-bengali-600.woff2', 'fonts/noto-bengali-700.woff2', 'fonts/inter-400.woff2', 'fonts/inter-500.woff2', 'fonts/inter-600.woff2', 'fonts/inter-700.woff2', 'fonts/inter-800.woff2',
  'js/app.js', 'js/store.js', 'js/rates.js', 'js/ai.js', 'js/drive.js', 'js/export.js', 'js/ui/dom.js', 'js/ui/ctx.js', 'js/ui/form.js', 'js/ui/result.js', 'js/ui/custom.js', 'js/ui/charts.js', 'js/ui/shop.js', 'js/ui/invoice.js', 'js/ui/personal.js', 'js/print.js', 'print.html', 'privacy.html',
  'js/vendor/decimal.mjs', 'js/engine/core.js', 'js/engine/land.js', 'js/engine/faraid.js', 'js/engine/money.js', 'js/engine/life.js', 'js/engine/smart.js', 'js/engine/khata.js', 'js/engine/shop.js', 'css/memo.css', 'css/memo-A4.css', 'css/memo-A5.css', 'css/memo-80.css', 'css/memo-58.css',
  'js/tools/dsl.js', 'js/tools/mathLand.js', 'js/tools/money.js', 'js/tools/business.js', 'js/tools/life.js', 'js/tools/registry.js',
];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('/rates/rates.json')) return; // exchange rates and daily rates go straight to the network
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
