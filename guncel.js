// Güncelleme koruması. Sayfa açılırken yeni sürüm devreye girerse eski ekranla yeni kod karışmasın diye baştan yükler.
window.SURUM = '42';
// Deneme adresinden ana ekrana eklenen simge yine denemeyi açsın
if (new URLSearchParams(location.search).has('deneme')) {
  document.querySelector('link[rel=manifest]').href = 'manifest-deneme.webmanifest';
  document.querySelector('meta[name=apple-mobile-web-app-title]').content = 'Kafe Deneme';
}
if (navigator.serviceWorker?.controller) navigator.serviceWorker.addEventListener('controllerchange', () => {
  if (window.yeniSurum) window.yeniSurum(); else location.reload();   // henüz açılmadıysa hemen yenile
});
// Zayıf internette bir dosya inmezse uygulama açılmadan kalmasın: iki kez kendiliğinden dener, sonra haber verir
addEventListener('error', e => {
  if (e.target?.tagName !== 'SCRIPT') return;
  const n = +(sessionStorage.getItem('yukleme') ?? 0);
  sessionStorage.setItem('yukleme', n + 1);
  if (n < 2) return setTimeout(() => location.reload(), 1000 * (n + 1));
  const p = document.createElement('p');
  p.className = 'uyari'; p.id = 'acilmadi';
  p.textContent = 'Uygulama tam yüklenemedi. İnternet bağlantınızı kontrol edip sayfayı yenileyin.';
  document.querySelector('main').prepend(p);
}, true);
