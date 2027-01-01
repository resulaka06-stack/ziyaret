// Cihazdaki veritabanı (IndexedDB)
// ?deneme ile açılınca ayrı veritabanı ve ayrı Dropbox klasörü kullanılır
export const DENEME = new URLSearchParams(location.search).has('deneme');
/* Aynı cihazda birden çok hesap: her birinin kayıtları ayrı veritabanında durur, birbirini görmez.
   '' ilk hesabın yeridir. Sekme kapanana kadar geçerli seçim oturumla birlikte saklanır. */
const YER = 'yer' + (DENEME ? '-deneme' : '');
let vt, yer = sessionStorage.getItem(YER) ?? '';
export function yerSec(y) { if (y === yer) return; yer = y; const e = vt; vt = null; e?.then(d => d.close(), () => {}); }
export const yerSakla = () => sessionStorage.setItem(YER, yer);
export const yerUnut = () => sessionStorage.removeItem(YER);
export const yerim = () => yer;
function ac() {
  return vt ??= new Promise((ok, hata) => {
    const i = indexedDB.open((DENEME ? 'kafe-deneme' : 'kafe-ziyaret') + yer, 2);
    i.onupgradeneeded = e => {
      if (e.oldVersion < 1) {
        i.result.createObjectStore('kayitlar', { keyPath: 'id' });
        i.result.createObjectStore('ayarlar');
      }
      if (e.oldVersion < 2) i.result.createObjectStore('fotolar', { keyPath: 'id' });
    };
    i.onsuccess = () => { i.result.onversionchange = () => { i.result.close(); vt = null; }; ok(i.result); };
    i.onblocked = () => hata(new Error('Uygulama başka sekmede açık. Diğer sekmeyi kapatıp yenileyin.'));
    i.onerror = () => { vt = null; hata(i.error); };
  });
}
async function islem(depo, kip, is) {
  const d = await ac();
  return new Promise((ok, hata) => {
    const t = d.transaction(depo, kip), sonuc = is(t.objectStore(depo));
    t.oncomplete = () => ok(sonuc?.result);
    t.onerror = t.onabort = () => hata(t.error);
  });
}
export const tumKayitlar = () => islem('kayitlar', 'readonly', d => d.getAll());
export const kayitYaz = k => islem('kayitlar', 'readwrite', d => d.put(k));
export const kayitSil = id => islem('kayitlar', 'readwrite', d => d.delete(id));
// Fotoğraflar: { id, kayitId, veri (yazısız JPEG), eklenme, durum }
export const tumFotolar = () => islem('fotolar', 'readonly', d => d.getAll());
export const fotoYaz = f => islem('fotolar', 'readwrite', d => d.put(f));
export const fotoSil = id => islem('fotolar', 'readwrite', d => d.delete(id));
export const fotoSahibi = (eski, yeni) => islem('fotolar', 'readwrite', d => {   // yeni yoksa siler
  const i = d.getAll();
  i.onsuccess = () => i.result.filter(f => f.kayitId === eski).forEach(f => yeni ? d.put({ ...f, kayitId: yeni }) : d.delete(f.id));
});
export const ayarOku = ad => islem('ayarlar', 'readonly', d => d.get(ad));
export const ayarYaz = (ad, v) => islem('ayarlar', 'readwrite', d => d.put(v, ad));

// Kullanıcının zarfı buluta ulaştı. O sırada yeniden düzenlendiyse kayıt beklemeye devam eder.
export const zarfGitti = (id, guncelleme) => islem('kayitlar', 'readwrite', d => {
  const i = d.get(id);
  i.onsuccess = () => {
    const k = i.result;
    if (!k) return;
    k.zarf = true;
    if (k.guncelleme === guncelleme) { k.durum = 'gonderildi'; delete k.degisen; delete k.asil; delete k.mesaj; delete k.cakisma; }
    d.put(k);
  };
});
export async function hepsiniSil() { for (const d of ['kayitlar', 'fotolar', 'ayarlar']) await islem(d, 'readwrite', x => x.clear()); }

const bekliyorMu = k => k.durum === 'bekliyor' || k.durum === 'hata';
export const ALAN = ['sehir', 'kafe', 'yetkili', 'tarih', 'telefon', 'adres', 'pc', 'monitor', 'anakart', 'ekran', 'klavye', 'mouse', 'diger', 'monitorMarka', 'anakartMarka', 'ekranMarka', 'klavyeMarka', 'mouseMarka', 'digerMarka', 'notlar', 'firmalar', 'mail', 'yapan', 'ilce'];

/* Gönderme sonuçlarını işler ve cihazı Excel'in güncel hâline getirir (tek işlem).
   Cihazda bekleyen değişikliklere dokunmaz. gonderilen: gönderilen kayıtların o anki hâli. */
export const exceldenYenile = (satirlar, gonderilen = [], sonuclar = []) => islem('kayitlar', 'readwrite', d => {
  const i = d.getAll();
  i.onsuccess = () => {
    const cihaz = new Map(i.result.map(k => [k.id, k])), giden = new Map(gonderilen.map(k => [k.id, k]));
    for (const s of sonuclar) {
      const k = cihaz.get(s.id), g = giden.get(s.id);
      if (!k) continue;
      if (s.durum !== 'tamam') {
        if (k.guncelleme === g.guncelleme) Object.assign(k, { durum: 'hata', cakisma: s.alanlar ?? null, mesaj: s.mesaj ?? 'Bu kayıt Excel’de de değişmiş.' });
      } else {
        Object.assign(k, { siraNo: s.siraNo, satir: s.satir });
        delete k.mesaj; delete k.cakisma;
        if (k.guncelleme === g.guncelleme) { k.durum = 'gonderildi'; delete k.asil; delete k.degisen; }
        else {                          // gönderilirken yeniden düzenlenmiş: yeni farkları beklet
          k.asil = Object.fromEntries(ALAN.map(a => [a, g[a] ?? '']));
          k.degisen = ALAN.filter(a => (k[a] ?? '') !== k.asil[a]);
          k.durum = 'bekliyor';
        }
      }
      d.put(k);
    }
    const noIle = new Map([...cihaz.values()].filter(k => k.siraNo).map(k => [k.siraNo, k])), kalan = new Set();
    for (const { kimlik, ...s } of satirlar) {
      const k = cihaz.get(kimlik) ?? noIle.get(s.siraNo);
      if (k) kalan.add(k.id);
      if (k && bekliyorMu(k)) continue;
      const id = k?.id ?? kimlik ?? (s.siraNo ? 'excel-s' + s.siraNo : 'excel-r' + s.satir);
      kalan.add(id);
      d.put({ ...s, id, kaynak: kimlik ? 'yeni' : 'excel', durum: kimlik ? 'gonderildi' : 'excel',
        ...(k?.satirlar && { satirlar: k.satirlar }), ...(k?.guncelleme && { guncelleme: k.guncelleme }) });
    }
    for (const k of cihaz.values()) if (!bekliyorMu(k) && !kalan.has(k.id)) d.delete(k.id);
  };
});
