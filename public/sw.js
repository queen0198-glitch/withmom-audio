// 앱 셸만 캐시한다. /api/* (음원 스트리밍 포함)는 절대 캐시하지 않는다.
const CACHE = 'wma-shell-v5';
const SHELL = ['/index.html', '/style.css', '/js/app.js', '/js/api.js', '/js/admin.js', '/js/member.js', '/js/members.js', '/js/initials.js', '/js/sets.js', '/js/player.js', '/brand/icon-192.png', '/brand/icon-admin-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return; // 네트워크로 직행
  // 화면 이동은 네트워크 우선, 실패 시 캐시된 셸
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('/index.html')));
    return;
  }
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
