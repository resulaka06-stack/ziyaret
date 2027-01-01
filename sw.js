// Uygulama ekranını internetsiz açar. Dosyalar değişince SURUM artırılır.
const SURUM = 'kafe-53';
const DOSYALAR = ['./', 'index.html', 'stil.css', 'app.js', 'db.js', 'xlsx.js', 'oneri.js', 'senkron.js', 'dropbox.js', 'foto.js', 'rapor.js', 'guncel.js', 'konum.js', 'katalog.js', 'iller.js', 'modeller.js', 'fotosenkron.js', 'kilit.js', 'posta.js', 'hesap.js', 'yonetim.js', 'manifest.webmanifest', 'manifest-deneme.webmanifest', 'ikon-180.png', 'ikon-192.png', 'ikon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(SURUM).then(c => c.addAll(DOSYALAR.map(d => new Request(d, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const ad of await caches.keys()) if (ad.startsWith('kafe-') && ad !== SURUM) await caches.delete(ad);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(SURUM).then(async c => await c.match(e.request, { ignoreSearch: true }) ?? fetch(e.request)));
});
