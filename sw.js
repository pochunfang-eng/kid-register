// 小小收銀機 offline support.
// The page itself is fetched from the network first (so updates arrive), the
// rest comes from the cache. Bump VERSION when any file below changes, and the
// ?v= of shop3d.js (here and in index.html) when that script changes, and the ?v= of art.webp and bg.webp
// (here, three places in index.html and one in shop3d.js) when the picture sheet changes.
// The recorded voice (voice/v2.bin in Chinese, voice/en1.bin in English, a few MB each) is kept in its own cache from the
// first time the page asks for it, so a new version of the page does not download it again.
// Give a pack a new name (here and VPACKS in index.html) when it changes.
const VERSION = 'kr-v18';
const FONTS = 'kr-fonts';
const VOICE = 'kr-voice', VPACKS = ['voice/v3.bin', 'voice/en2.bin', 'voice/pet1.bin', 'voice/animals1.bin'];
const isPack = u => VPACKS.some(p => u.endsWith(p));
const CORE = ['./', './index.html', './manifest.webmanifest', './zxing.min.js',
  './three.min.js', './shop3d.js?v=13', './art.webp?v=10', './bg.webp?v=2',
  './icon.svg', './icon-180.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== FONTS && k !== VOICE).map(k => caches.delete(k))))
    .then(() => caches.open(VOICE)).then(c => c.keys().then(rs => Promise.all(rs.filter(r => !isPack(r.url)).map(r => c.delete(r)))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate') {
      e.respondWith(fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put('./index.html', copy)); }
        return res;
      }).catch(() => caches.match('./index.html')));
      return;
    }
    if (isPack(url.pathname)) {
      e.respondWith(caches.open(VOICE).then(c => c.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok) c.put(req, res.clone());
        return res;
      }))));
      return;
    }
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).catch(() => caches.match(req, { ignoreSearch: true }))));
    return;
  }

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(c => c.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }))));
  }
});
