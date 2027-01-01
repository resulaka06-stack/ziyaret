// Davet, giriş, yönetici kurulumu ve kullanıcı onayı. Şifreler hiçbir yere yazılmaz veya gönderilmez.
import * as db from './db.js';
import * as dbx from './dropbox.js';
import { DosyaDegisti } from './senkron.js';
import { KOK, KULLANICI } from './posta.js';
import { parolaylaKapat, parolaylaAc, takimKur, kisiKur, davetAnahtari, imzaAcikYap, davetYaz, davetCoz, kodUret, kodlaKapat, kodlaAc, paketle, paketAc, utf8Yaz, utf8Oku } from './kilit.js';

const ADMIN = KOK + '/sistem/admin.json', DEFTER = KOK + '/sistem/kullanicilar.kz', KUTU = KOK + '/sistem/gelen.kz', ANAHTAR = 'oturum' + (db.DENEME ? '-deneme' : '');
const $ = s => document.querySelector(s);
const el = (ad, oz = {}, ...c) => { const e = Object.assign(document.createElement(ad), oz); e.append(...c); return e; };
const p = (m, sinif = '') => el('p', { textContent: m, className: sinif });
const dugme = (m, is, sinif = '') => el('button', { type: 'button', textContent: m, className: sinif, onclick: is });

export const oturumOku = () => { try { return JSON.parse(sessionStorage.getItem(ANAHTAR)); } catch { return null; } };
const oturumYaz = o => { sessionStorage.setItem(ANAHTAR, JSON.stringify(o)); db.yerSakla(); return o; };
export const oturumIzni = izin => { const o = oturumOku(); if (o) oturumYaz({ ...o, izin }); };
export const kilitle = () => { sessionStorage.removeItem(ANAHTAR); db.yerUnut(); location.reload(); };

const adSade = a => a.trim().toLowerCase().replace(/ı/g, 'i');
function parolaDenetle(ad, a, b) {
  if (a.length < 10) return 'Şifre en az 10 karakter olmalı.';
  if (a.toLowerCase().includes(ad)) return 'Şifre kullanıcı adını içermemeli.';
  if (new Set(a).size < 5) return 'Şifre çok basit.';
  return a !== b ? 'İki şifre aynı değil.' : '';
}

// ---- Ekran iskeleti ----
let kapi;
function ekran(baslik, ...ic) {
  $('#baslik').textContent = baslik;
  const hata = el('p', { className: 'hata', hidden: true }); hata.setAttribute('role', 'alert');
  kapi.replaceChildren(el('div', { className: 'kart' }, ...ic.filter(Boolean), hata));
  kapi.querySelector('input:not([readonly])')?.focus();
  return hata;
}
function alan(ad, tur = 'text', ek = {}) {
  const i = el('input', { type: tur, autocapitalize: 'off', spellcheck: false, ...ek });
  return [el('label', {}, ad, i), i];
}
// İş sürerken düğmeyi kapatır, hatayı ekranda gösterir
const yap = (m, is, sinif = 'ana') => dugme(m, async e => {
  const d = e.currentTarget, h = kapi.querySelector('.hata'), eski = d.textContent;
  h.hidden = true; d.disabled = true; d.textContent = 'Bekleyin…';
  try { await is(); } catch (x) { console.warn(x); h.textContent = x instanceof TypeError ? 'İnternet bağlantısı kurulamadı.' : x.message; h.hidden = false; }
  d.disabled = false; d.textContent = eski;
}, sinif);
const satirlar = (...d) => el('div', { className: 'dugmeler' }, ...d.filter(Boolean));
// Mesajla taşınırken satırlara bölünen bağlantı da okunur; sondaki ".son" bağlantının nerede bittiğini gösterir
const davetBul = m => { const x = m.replace(/%20|%0[AD]/gi, '').replace(/\s+/g, '').match(/#davet=([\w.-]+)/)?.[1]; return x?.includes('.son') ? x.slice(0, x.indexOf('.son') + 4) : x; };
const davetMetni = () => davetBul(location.hash);
const davetSil = () => history.replaceState(null, '', location.pathname + location.search);
addEventListener('hashchange', () => { if (davetMetni()) location.reload(); });      // uygulama açıkken bağlantıya dokunuldu
const iphone = () => (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) && !navigator.standalone;
export function davetPaylas(link, gorunen) {
  const yerel = ['localhost', '127.0.0.1'].includes(location.hostname);
  const bilgi = p('', 'rNot'); bilgi.setAttribute('role', 'status');
  const metin = `Merhaba ${gorunen}, Kafe Ziyaret uygulamasına davetlisiniz. Bağlantıya dokunup şifrenizi belirleyin:`;
  const kopya = async () => { try { await navigator.clipboard.writeText(link); bilgi.textContent = yerel ? 'Kopyalandı.' : 'Kopyalandı. WhatsApp’ta kişiye yapıştırıp gönderin.'; } catch { bilgi.textContent = 'Kopyalanamadı.'; } };
  return el('div', {}, satirlar(
    // whatsapp: adresi uygulamayı doğrudan açar; davet hiçbir web sitesine gitmez
    !yerel && el('a', { id: 'davetWhatsapp', className: 'dugme', textContent: 'WhatsApp ile gönder', href: 'whatsapp://send?text=' + encodeURIComponent(metin + '\n' + link) }),
    dugme('Bağlantıyı kopyala', kopya),
    yerel && el('a', { id: 'davetAc', className: 'dugme', target: '_blank', rel: 'noopener', textContent: 'Bu bilgisayarda aç', href: link })), bilgi,
    ...(yerel ? [p('Uygulama henüz yayınlanmadığı için bu bağlantı WhatsApp ile gönderilemez, telefonda açılmaz. Denemek için Bu bilgisayarda aç düğmesini kullanın.', 'uyari')] : []));
}

/* Giriş tamamlanınca oturumu döndürür: { rol, ad, kisi, takimAcik, takimGizli?, izin? } */
export async function kapidanGec() {
  const o = oturumOku();
  if (o && !davetMetni()) { dbx.izinVer((await db.ayarOku('dropbox'))?.yenileme ?? o.izin, o.rol !== 'admin'); return o; }
  document.body.dataset.kapi = '1';
  kapi = el('section', { id: 's-kapi' }); $('main').append(kapi);
  const sonuc = await new Promise(tamam => akis(tamam));
  kapi.remove(); delete document.body.dataset.kapi;
  if (sonuc.izin) dbx.izinVer(sonuc.izin, sonuc.rol !== 'admin');
  return oturumYaz(sonuc);
}
// ---- Bu cihazdaki hesaplar ----
const LISTE = 'hesaplar' + (db.DENEME ? '-deneme' : ''), YONETICI_YERI = 'yoneticiYeri' + (db.DENEME ? '-deneme' : '');
const saklanan = () => { try { return JSON.parse(localStorage.getItem(LISTE)) ?? []; } catch { return []; } };
const kisiYaz = (ad, gorunen) => localStorage.setItem(LISTE, JSON.stringify([...saklanan().filter(k => k.ad !== ad), { yer: db.yerim(), ad, gorunen }]));
const yereGec = y => { db.yerSec(y); dbx.izinVer(null); };
async function ilkYer() { yereGec(''); const h = await db.ayarOku('hesap'); return h?.durum === 'bekliyor' ? null : h; }
async function kisiler() {
  const h = await ilkYer(), l = saklanan();
  return h?.rol === 'kullanici' && !l.some(k => k.yer === '') ? [{ yer: '', ad: h.ad, gorunen: h.gorunen }, ...l] : l;
}
async function akis(tamam) {
  const d = davetMetni();
  return d ? davetli(d, tamam) : karsila(tamam);
}
// Kim olarak girileceğini her zaman kişi seçer
function karsila(tamam) {
  ekran('Kafe Ziyaret', p('Nasıl gireceksiniz?'), satirlar(yap('Yönetici girişi', () => yoneticiGirisi(tamam)), yap('Kullanıcı girişi', () => kullaniciGirisi(tamam))));
}
async function yoneticiGirisi(tamam) {
  let y = localStorage.getItem(YONETICI_YERI);
  if (y === null) { y = (await ilkYer())?.rol === 'kullanici' ? '!yonetici' : ''; localStorage.setItem(YONETICI_YERI, y); }
  yereGec(y);
  const h = await db.ayarOku('hesap');
  return h?.rol === 'admin' ? giris(h, tamam) : adminBagla(tamam);
}
async function kullaniciGirisi(tamam, hepsi) {
  const l = await kisiler();
  if (l.length === 1 && !hepsi) return kisiyeGec(l[0], tamam);
  ekran('Kullanıcı girişi', p(l.length ? 'Adınıza dokunun.' : 'Bu cihazda henüz kullanıcı yok. Yöneticinin gönderdiği davet bağlantısına dokunun ya da mesajı yapıştırın.'),
    l.length && el('div', { className: 'kisiSec' }, ...l.map(k => yap(k.gorunen, () => kisiyeGec(k, tamam), ''))),
    satirlar(dugme('Davet bağlantısını yapıştır', () => yapistir(tamam), l.length ? '' : 'ana'), dugme('Geri', () => karsila(tamam))));
}
async function kisiyeGec(k, tamam) {
  yereGec(k.yer);
  const h = await db.ayarOku('hesap');
  if (!h) { localStorage.setItem(LISTE, JSON.stringify(saklanan().filter(x => x.yer !== k.yer))); return kullaniciGirisi(tamam, true); }
  return h.durum === 'etkin' ? giris(h, tamam) : kapali(h, tamam);
}
function giris(h, tamam) {
  const [a, s] = alan('Şifre', 'password', { autocomplete: 'current-password' });
  const gir = yap('Giriş yap', async () => {
    let ic;
    try { ic = await parolaylaAc(s.value, h.kilitli); } catch { await new Promise(r => setTimeout(r, 800)); s.select(); throw new Error('Şifre yanlış.'); }
    if (h.rol === 'admin') {                    // Dropbox izni de şifrenin arkasına alınır
      const d = await db.ayarOku('dropbox');
      if (d?.yenileme) { ic.izin = d.yenileme; await db.ayarYaz('hesap', { ...h, kilitli: await parolaylaKapat(s.value, ic) }); await db.ayarYaz('dropbox', null); }
    }
    tamam({ rol: h.rol, ad: h.ad, gorunen: h.gorunen, ...ic });
  });
  const kisi = h.rol !== 'admin';
  s.onkeydown = e => { if (e.key === 'Enter') gir.click(); };
  ekran(kisi ? 'Kullanıcı girişi' : 'Yönetici girişi', p(`${kisi ? 'Kullanıcı' : 'Yönetici'}: ${h.gorunen ?? h.ad}`), a, satirlar(gir, kisi && dugme('Başka kullanıcı', () => kullaniciGirisi(tamam, true)), dugme('Geri', () => karsila(tamam)), dugme('Şifremi unuttum', () => h.rol === 'admin' ? kurtar(tamam) : sifirla(tamam))));
}
// ---- Davetle giriş: kişi bağlantıya dokunur, yalnızca şifresini belirler ----
function yapistir(tamam) {
  const t = el('textarea', { rows: 3, className: 'kod', spellcheck: false });
  ekran('Davet bağlantısı', el('label', {}, 'Size gönderilen mesajı buraya yapıştırın', t), satirlar(yap('Devam et', async () => {
    const m = davetBul(t.value); if (!m) throw new Error('Bu mesajda davet bağlantısı yok. Mesajın tamamını yapıştırın.');
    davetCoz(m); history.replaceState(null, '', location.pathname + location.search + '#davet=' + m); await akis(tamam);
  }), dugme('Geri', () => akis(tamam))));
}
async function davetli(metin, tamam, iphoneTamam) {
  const vazgec = m => dugme(m, () => { davetSil(); oturumOku() ? location.reload() : akis(tamam); });      // açık oturum varsa ona döner
  let v, hata;
  try {
    v = davetCoz(metin);
    if (!KULLANICI.test(v.ad) || !v.gorunen) hata = 'Davet bağlantısı geçersiz.';
    else if (v.deneme !== db.DENEME) hata = v.deneme ? 'Bu davet deneme modu için.' : 'Bu davet gerçek uygulama için, siz deneme modundasınız.';
  } catch (e) { hata = e.message; }
  if (hata) return ekran('Davet açılamadı', p(hata + ' Yöneticiden yeni davet isteyin.'), satirlar(vazgec('Tamam')));
  yereGec((await kisiler()).find(k => k.ad === v.ad)?.yer ?? '~' + v.ad);
  const h = await db.ayarOku('hesap');
  if (!h && iphone() && !iphoneTamam) {       // iPhone'da ana ekrandaki uygulama Safari'nin verisini görmez
    const b = p('', 'rNot');
    return ekran(`Merhaba ${v.gorunen}`, p('1. Aşağıdaki Bağlantıyı kopyala düğmesine dokunun.'), p('2. Safari’de Paylaş, sonra Ana Ekrana Ekle’yi seçin.'), p('3. Ana ekrandaki Kafe Ziyaret simgesini açıp Davet bağlantısını yapıştır’a dokunun.'),
      satirlar(dugme('Bağlantıyı kopyala', async () => { try { await navigator.clipboard.writeText(location.href); b.textContent = 'Kopyalandı.'; } catch { b.textContent = 'Kopyalanamadı. WhatsApp’taki mesajı kopyalayın.'; } }, 'ana'), dugme('Safari’de devam et', () => davetli(metin, tamam, true))), b);
  }
  const [s, si] = alan('Şifre (en az 10 karakter)', 'password', { autocomplete: 'new-password' }), [t, ti] = alan('Şifre tekrar', 'password', { autocomplete: 'new-password' });
  ekran(`Merhaba ${v.gorunen}`, p(h?.durum === 'etkin' ? 'Bu cihazda hesabınız zaten var. İsterseniz yeni bir şifre belirleyin; kayıtlarınız silinmez.' : 'Uygulamaya girmek için kendinize bir şifre belirleyin.'), s, t, p('Şifrenizi kimse göremez. Unutmayın.', 'rNot'),
    satirlar(yap('Başla', async () => {
      const x = parolaDenetle(v.ad, si.value, ti.value); if (x) throw new Error(x);
      const ic = { kisi: v.kisi, takimAcik: v.takimAcik, izin: v.izin };
      await db.ayarYaz('hesap', { rol: 'kullanici', ad: v.ad, gorunen: v.gorunen, durum: 'etkin', kilitli: await parolaylaKapat(si.value, ic) });
      kisiYaz(v.ad, v.gorunen); davetSil(); tamam({ rol: 'kullanici', ad: v.ad, gorunen: v.gorunen, ...ic });
    }), vazgec('Vazgeç')));
}
function kapali(h, tamam) {
  ekran('Hesap kapalı', p('Gönderme izniniz kapatılmış. Kayıtlarınız bu telefonda duruyor. Devam etmek için yöneticiden yeni davet bağlantısı isteyin.', 'uyari'),
    satirlar(dugme('Davet bağlantısını yapıştır', () => yapistir(tamam), 'ana'), dugme('Hesabı sil', () => sifirla(tamam)), dugme('Geri', () => karsila(tamam))));
}
async function sifirla(tamam) {
  const n = (await db.tumKayitlar()).filter(k => k.durum === 'bekliyor' || k.durum === 'hata').length, f = (await db.tumFotolar()).filter(x => x.durum === 'bekliyor').length;
  const [o, oi] = alan('Onaylamak için SİL yazın');
  ekran('Hesabı bu cihazdan sil', p('Şifrenizi unuttuysanız silmeyin: yöneticiden yeni davet isteyin, kayıtlarınız durur. Devam ederseniz bu cihazdaki hesap ve kayıtlar silinir. Yöneticiye gönderilmiş kayıtlar onda durur.'),
    (n || f) && p(`DİKKAT: Henüz gönderilmemiş ${n} kayıt ve ${f} fotoğraf var. Silerseniz geri gelmez.`, 'uyari'), o,
    satirlar(yap('Bu cihazdan sil', async () => { if (!/^s[iİıI]l$/i.test(oi.value.trim())) throw new Error('Devam etmek için SİL yazın.'); if (await dbx.bagliMi()) await dbx.cikis(); await db.hepsiniSil(); localStorage.setItem(LISTE, JSON.stringify(saklanan().filter(k => k.yer !== db.yerim()))); db.yerUnut(); sessionStorage.removeItem(ANAHTAR); location.reload(); }, 'tehlike'), dugme('Geri', () => akis(tamam))));
}
// ---- Yönetici ----
async function dropboxAdimi(sonra, tamam) {
  if (await dbx.bagliMi()) return sonra();
  const ac = el('a', { className: 'dugme', target: '_blank', rel: 'noopener', textContent: 'Dropbox sayfasını aç', href: await dbx.girisAdresi() ?? await dbx.girisBaslat() }), [k, ki] = alan('2. Kodu buraya yapıştırın', 'text', { autocomplete: 'off' });
  ekran('Yönetici girişi', p('Yalnızca Dropbox hesabının sahibi yönetici olabilir.'), p('1. Dropbox sayfasını açın, izin verin ve gösterilen kodu kopyalayın.'), ac, k,
    satirlar(yap('Devam et', async () => { if (!ki.value.trim()) throw new Error('Kod boş.'); await dbx.girisTamamla(ki.value); await sonra(); }), dugme('Geri', () => akis(tamam))));
}
const bulutAdmin = async () => { try { return JSON.parse(utf8Oku.decode((await dbx.dosyaOku(ADMIN)).buf)); } catch (e) { if (e instanceof dbx.DosyaYok) return null; throw e; } };
const defterVar = async () => (await dbx.agac(KOK + '/sistem')).some(d => d.yol === DEFTER);
const adminBagla = tamam => dropboxAdimi(async () => {
  const b = await bulutAdmin();
  if (!b) {
    if (await defterVar()) throw new Error('Kullanıcı listesi duruyor ama yönetici hesabı bulunamadı. Yeni hesap açmayın; dropbox.com’da silinen dosyalardan "sistem/admin.json" dosyasını geri getirin.');
    return adminKur(tamam);
  }
  const h = { rol: 'admin', ad: b.ad, kilitli: b.kilitli };
  giris(h, async o => { await db.ayarYaz('hesap', { ...h, ...(await db.ayarOku('hesap')) }); tamam(o); });
}, tamam).catch(e => { console.warn(e); const h = ekran('Yönetici girişi', satirlar(dugme('Yeniden dene', () => adminBagla(tamam), 'ana'), dugme('Geri', () => karsila(tamam)))); h.textContent = e instanceof TypeError ? 'İnternet bağlantısı kurulamadı.' : e.message; h.hidden = false; });
function adminKur(tamam) {
  const [a, ai] = alan('Kullanıcı adı', 'text', { autocomplete: 'username' }), [s, si] = alan('Şifre (en az 10 karakter)', 'password', { autocomplete: 'new-password' }), [t, ti] = alan('Şifre tekrar', 'password', { autocomplete: 'new-password' });
  ekran('Yönetici hesabı oluştur', p('Bu hesap bütün kayıtları görür ve kullanıcıları onaylar.'), a, s, t, satirlar(yap('Hesabı oluştur', async () => {
    const ad = adSade(ai.value);
    if (!KULLANICI.test(ad)) throw new Error('Kullanıcı adı 3-20 karakter olmalı; yalnızca İngilizce harf, rakam, - ve _ kullanın.');
    const x = parolaDenetle(ad, si.value, ti.value); if (x) throw new Error(x);
    const takim = await takimKur(), ic = { kisi: await kisiKur(), takimAcik: takim.acik, takimGizli: takim.gizli };
    await kurtarmaGoster(ad, ic, si.value, null, tamam);
  })));
}
// Hesap, kurtarma kodu yazıldığı doğrulanmadan oluşturulmaz
async function kurtarmaGoster(ad, ic, parola, surum, tamam) {
  const kod = kodUret(), [k, ki] = alan('Kodun son 5 karakteri', 'text', { autocomplete: 'off' });
  ekran('Kurtarma kodunu kâğıda yazın', p('Şifrenizi unutursanız kayıtlara yalnızca bu kodla ulaşabilirsiniz. Ekran görüntüsü almayın, kâğıda yazıp saklayın. Bir daha gösterilmez.', 'uyari'),
    el('p', { className: 'kurtarma', textContent: kod }), k, satirlar(yap('Yazdım, tamamla', async () => {
      if (ki.value.trim().toUpperCase() !== kod.slice(-5)) throw new Error('Son 5 karakter uyuşmuyor. Yazdığınız kodu kontrol edin.');
      const b = { v: 1, ad, kilitli: await parolaylaKapat(parola, ic), kurtarma: await kodlaKapat(kod, ic) };
      try { await dbx.dosyaYaz(ADMIN, utf8Yaz.encode(JSON.stringify(b)).buffer, surum); } catch (e) { throw e instanceof DosyaDegisti ? new Error('Yönetici hesabı bu arada başka cihazda oluşturulmuş. Sayfayı yenileyip giriş yapın.') : e; }
      const izin = (await db.ayarOku('dropbox'))?.yenileme ?? dbx.izinAl();
      await db.ayarYaz('hesap', { rol: 'admin', ad, kilitli: await parolaylaKapat(parola, { ...ic, izin }) }); await db.ayarYaz('dropbox', null);
      tamam({ rol: 'admin', ad, ...ic, izin });
    })));
}
const kurtar = tamam => dropboxAdimi(async () => {
  const { buf, surum } = await dbx.dosyaOku(ADMIN), b = JSON.parse(utf8Oku.decode(buf));
  const [k, ki] = alan('Kurtarma kodu', 'text', { autocomplete: 'off' }), [s, si] = alan('Yeni şifre (en az 10 karakter)', 'password', { autocomplete: 'new-password' }), [t, ti] = alan('Yeni şifre tekrar', 'password', { autocomplete: 'new-password' });
  ekran('Şifreyi yenile', k, s, t, satirlar(yap('Devam et', async () => {
    const x = parolaDenetle(b.ad, si.value, ti.value); if (x) throw new Error(x);
    let ic; try { ic = await kodlaAc(ki.value, b.kurtarma); } catch { throw new Error('Kurtarma kodu yanlış.'); }
    await kurtarmaGoster(b.ad, ic, si.value, surum, tamam);
  }), dugme('Geri', () => akis(tamam))));
}, tamam);

// ---- Gelen kutusu (yalnızca yönetici): izin bir kez alınır, diğer yönetici cihazları ve server şifreli dosyadan okur ----
async function kutuOku(o) {
  try {
    const { buf, surum } = await dbx.dosyaOku(KUTU);
    return { surum, ...JSON.parse(utf8Oku.decode(await paketAc(new Uint8Array(buf), { baglam: KUTU, imzaAcik: o.kisi.imzaAcik, takimGizli: o.takimGizli }))) };
  } catch (e) { if (e instanceof dbx.DosyaYok) return { surum: null }; throw e; }
}
export async function gelenAc(o) {
  if (!dbx.GELEN_ANAHTAR) return false;
  if (!dbx.gelenVar()) { const k = await kutuOku(o); if (k.anahtar !== dbx.GELEN_ANAHTAR) return false; dbx.gelenIzinVer(k.izin); }
  try { await dbx.gelenDene(); return true; } catch (e) { if (!(e instanceof dbx.GirisGerekli)) throw e; dbx.gelenIzinVer(null); return false; }
}
export async function gelenBagla(o, kod) {
  const izin = await dbx.gelenTamamla(kod);
  try {
    const eski = await kutuOku(o), z = await paketle(utf8Yaz.encode(JSON.stringify({ anahtar: dbx.GELEN_ANAHTAR, izin })), { takimAcik: o.takimAcik, kisi: o.kisi, kullanici: o.ad, baglam: KUTU });
    await dbx.dosyaYaz(KUTU, z.buffer, eski.surum);
  } catch (e) { await dbx.izinKapat(izin).catch(console.warn); throw e; }
  dbx.gelenIzinVer(izin);
}

// ---- Kullanıcı defteri (yalnızca yönetici) ----
export async function defterOku(o) {
  try {
    const { buf, surum } = await dbx.dosyaOku(DEFTER);
    return { surum, liste: JSON.parse(utf8Oku.decode(await paketAc(new Uint8Array(buf), { baglam: DEFTER, imzaAcik: o.kisi.imzaAcik, takimGizli: o.takimGizli }))) };
  } catch (e) { if (e instanceof dbx.DosyaYok) return { surum: null, liste: [] }; throw e; }
}
async function defterYaz(o, degistir) {
  for (let i = 0; ; i++) {
    const d = await defterOku(o), liste = degistir(d.liste);
    const z = await paketle(utf8Yaz.encode(JSON.stringify(liste)), { takimAcik: o.takimAcik, kisi: o.kisi, kullanici: o.ad, baglam: DEFTER });
    try { await dbx.dosyaYaz(DEFTER, z.buffer, d.surum); return liste; } catch (e) { if (!(e instanceof DosyaDegisti) || i > 4) throw e; }
  }
}
// Addan kısa kullanıcı adı üretir; kişi bunu yazmak zorunda kalmaz
function adUret(gorunen, dolu) {
  const k = gorunen.replace(/[ıİ]/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 16).replace(/-+$/, '').padEnd(3, '0');
  for (let i = 1; ; i++) { const a = i > 1 ? `${k}-${i}` : k; if (!dolu.has(a)) return a; }
}
// Yeni kişi ya da (ad verilirse) aynı kişiye yeni davet. Dönen: davet bağlantısı
export async function davetEt(o, { ad, gorunen }, dropboxKodu) {
  const izin = await dbx.sinirliTamamla(dropboxKodu), yeni = await davetAnahtari();
  let k, eski;
  try { await defterYaz(o, l => {
    const m = ad && l.find(x => x.ad === ad); eski = m?.izin;
    const anahtar = m?.davet ?? yeni;              // aynı anahtar sürer ki yolda kalmış kayıtlar da açılabilsin
    k = { ad: m ? ad : adUret(gorunen, new Set([o.ad, ...l.map(x => x.ad)])), gorunen, imzaAcik: imzaAcikYap(anahtar), davet: anahtar, durum: 'etkin', onay: new Date().toISOString(), izin };
    return [...l.filter(x => x.ad !== k.ad), k];
  }); } catch (e) { await dbx.izinKapat(izin).catch(console.warn); throw e; }      // kimseye verilmeyen izin açık kalmasın
  if (eski) await dbx.izinKapat(eski).catch(console.warn);
  return location.origin + location.pathname + location.search + '#davet=' + davetYaz({ deneme: db.DENEME, ad: k.ad, gorunen, takimAcik: o.takimAcik, izin, anahtar: k.davet });
}
export async function kullaniciKapat(o, ad) {
  const k = (await defterOku(o)).liste.find(x => x.ad === ad);
  if (k?.izin) await dbx.izinKapat(k.izin);     // önce izin gerçekten kapanır, sonra deftere yazılır
  return defterYaz(o, l => l.map(x => x.ad === ad ? { ...x, durum: 'kapali', kapanis: new Date().toISOString().slice(0, 19) + 'Z', izin: null } : x));
}
export async function sifreDegistir(o, eski, yeni, tekrar) {
  const h = await db.ayarOku('hesap'), x = parolaDenetle(o.ad, yeni, tekrar); if (x) throw new Error(x);
  let ic; try { ic = await parolaylaAc(eski, h.kilitli); } catch { throw new Error('Eski şifre yanlış.'); }
  if (o.rol === 'admin') {
    const { buf, surum } = await dbx.dosyaOku(ADMIN), b = JSON.parse(utf8Oku.decode(buf)), { izin, ...bulut } = ic;
    await dbx.dosyaYaz(ADMIN, utf8Yaz.encode(JSON.stringify({ ...b, kilitli: await parolaylaKapat(yeni, bulut) })).buffer, surum);
  }
  await db.ayarYaz('hesap', { ...h, kilitli: await parolaylaKapat(yeni, ic) });
}
export async function izinKapandi() {
  const h = await db.ayarOku('hesap');
  if (h?.rol === 'kullanici') { sessionStorage.removeItem(ANAHTAR); db.yerUnut(); await db.ayarYaz('hesap', { ...h, durum: 'kapali' }); return true; }
  return false;
}
