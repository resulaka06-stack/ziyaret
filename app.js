import * as db from './db.js';
import { excelOku } from './xlsx.js';
import { gonder, DosyaDegisti } from './senkron.js';
import * as dbx from './dropbox.js';
import { kucult } from './foto.js';
import { ILLER } from './iller.js';
import { raporla, ilBul, csv, tekrarlar, karsilastir, degisenKafeler, kafeAnahtari, kafeGrupla, yerAyir, yerAdi, ilceListesi, takip, ziyaretNumaralari } from './rapor.js';
import { konumAl, adresBul, koordinatOku, koordinatYaz } from './konum.js';
import { fotolariGonder } from './fotosenkron.js';
import { modelEkrani } from './modeller.js';
import { kapidanGec, kilitle, sifreDegistir, izinKapandi, oturumIzni, defterOku, gelenAc } from './hesap.js';
import { zarflariGonder, zarflariAl, kutuOzeti, kimin } from './posta.js';
import { yonetimGoster } from './yonetim.js';
import { anahtar, onerileriKur, oneriAra, birlestir, HAZIR_LISTE, markaAyir, modelOnerileri, markalariBul, adetFarki, satirlaraAyir, karisikAyir, telYaz } from './oneri.js';

const $ = s => document.querySelector(s);
const form = $('#form');
const DUZ = ['yapan', 'sehir', 'ilce', 'kafe', 'tarih', 'yetkili', 'telefon', 'adres', 'pc', 'firmalar', 'mail', 'notlar'];
const MODEL = ['monitor', 'anakart', 'ekran', 'klavye', 'mouse', 'diger'];
const DURUM = { excel: "Excel'de", bekliyor: 'Bekliyor', gonderildi: 'Gönderildi', hata: 'Hata' };

let modelGoster;
let kisiAdi = '';                     // yeni ziyarete kendiliğinden yazılan ad soyad
let kayitlar = [], liste = HAZIR_LISTE, oneriler, acik = null, ilk = {}, fotolar = [], formKimlik = null, seritli = true;

const el = (ad, oz = {}, ...cocuk) => { const e = Object.assign(document.createElement(ad), oz); e.append(...cocuk); return e; };
const bugun = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const trTarih = k => k.tarih ? k.tarih.split('-').reverse().join('.') : (k.tarihMetin || 'Tarih yok');
const kimlik = () => crypto.randomUUID?.() ?? [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');

function bildir(m) {
  const b = $('#bildirim'); b.textContent = m; b.classList.add('acik');
  clearTimeout(bildir.t); bildir.t = setTimeout(() => b.classList.remove('acik'), 3500);
}
function sor(metin, secenekler) {
  return new Promise(ok => {
    const d = $('#dlg');
    $('#dlgMetin').textContent = metin;
    $('#dlgDugme').replaceChildren(...secenekler.map(([yazi, deger, sinif = '']) =>
      el('button', { type: 'button', textContent: yazi, className: sinif, onclick: () => d.close(deger) })));
    d.returnValue = '';
    d.addEventListener('close', () => ok(d.returnValue), { once: true });
    d.showModal();
  });
}

// ---- Öneriler ----
function oneriBagla(girdi, tur, coklu = false, { ara, secince, ekle } = {}) {   // ara: öneri listesini, secince: seçilenin yazılışını değiştirir
  const kap = el('div', { className: 'oneriKap' });
  girdi.replaceWith(kap);
  const ul = el('ul', { className: 'oneriler', hidden: true });
  ul.setAttribute('role', 'listbox');
  kap.append(girdi, ul);
  let secili = -1;
  const parca = () => coklu ? girdi.value.split(',').pop() : girdi.value;
  const kapat = () => { ul.hidden = true; secili = -1; };
  const sec = metin => {
    if (secince) metin = secince(metin);
    girdi.value = coklu ? [...girdi.value.split(',').slice(0, -1).map(s => s.trim()), metin].join(', ') : metin;
    girdi.dispatchEvent(new Event('input', { bubbles: true }));
    kapat();
  };
  const goster = () => {
    const bulunan = oneriAra(ara ? ara() : oneriler[tur], parca(), tur === 'sehir' || tur === 'ilce' ? 81 : 12);      // bütün iller ve bir ilin bütün ilçeleri
    const yazi = parca().trim(), yeni = ekle && yazi && !bulunan.some(o => o.a === anahtar(yazi));   // listede yok: elle ekleme satırı
    if ((!bulunan.length && !yeni) || (bulunan.length === 1 && bulunan[0].metin === yazi)) return kapat();
    secili = -1;
    ul.replaceChildren(...bulunan.map(o => {
      const li = el('li', { textContent: o.metin, onclick: e => { e.preventDefault(); sec(o.metin); } });
      li.setAttribute('role', 'option');
      return li;
    }));
    if (yeni) {
      const li = el('li', { className: 'yeniUrun', textContent: `+ “${yazi}” olarak ekle`, onclick: e => { e.preventDefault(); girdi.value = yazi; kapat(); taslakYaz(); } });
      li.setAttribute('role', 'option'); ul.append(li);
    }
    ul.hidden = false;
  };
  girdi.addEventListener('focus', goster);
  girdi.addEventListener('input', goster);
  girdi.addEventListener('blur', kapat);
  ul.addEventListener('mousedown', e => e.preventDefault());
  girdi.addEventListener('keydown', e => {
    if (ul.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = ul.children.length;
      secili = secili < 0 ? (e.key === 'ArrowDown' ? 0 : n - 1) : (secili + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
      [...ul.children].forEach((li, i) => li.setAttribute('aria-selected', i === secili));
      ul.children[secili].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && secili >= 0) { e.preventDefault(); ul.children[secili].click(); }
    else if (e.key === 'Escape') kapat();
  });
}

// ---- Model + adet satırları ----
const kutu = ad => form.querySelector(`[data-model=${ad}]`);
function satirEkle(ad, s = {}) {
  if (s.marka == null) s = { ...s, ...markaAyir(s.model, ad) };   // eski kayıt: "Asus VG279QM" -> Asus + VG279QM
  const marka = el('input', { className: 'marka', value: s.marka, placeholder: 'Marka' });
  const model = el('input', { className: 'model', value: s.model, placeholder: 'Model / özellik' });
  const adet = el('input', { className: 'adet', value: s.adet ?? '', placeholder: 'Adet', inputMode: 'numeric' });
  marka.setAttribute('aria-label', 'Marka'); model.setAttribute('aria-label', 'Model veya özellik'); adet.setAttribute('aria-label', 'Adet');
  const urun = ad === 'diger' && el('input', { className: 'urun', value: s.urun ?? '', placeholder: 'Ürün (ör. Kulaklık)' });
  if (urun) urun.setAttribute('aria-label', 'Ürün');
  const sil = el('button', { type: 'button', textContent: '✕' });
  sil.setAttribute('aria-label', 'Satırı sil');
  const satir = el('div', { className: 'satir' }, ...(urun ? [urun] : []), marka, model, adet, sil);
  sil.onclick = () => { satir.remove(); taslakYaz(); uyumGoster(); };
  kutu(ad).querySelector('.ekle').before(satir);
  if (urun) oneriBagla(urun, 'urun', false, { ekle: true });
  oneriBagla(marka, 'marka_' + ad, false, { ekle: true });
  oneriBagla(model, ad, false, {
    ekle: true,
    ara: () => modelOnerileri(oneriler[ad], marka.value, ad),
    secince: m => { if (marka.value.trim()) return m; const x = markaAyir(m, ad); marka.value = x.marka; return x.model; },
  });
  return urun || marka;
}
function modelDoldur(ad, eski, satirlar) {
  const f = kutu(ad);
  f.replaceChildren(f.querySelector('legend'));
  if (eski) {
    f.append(el('label', {}, 'Kayıtlı metin', el('textarea', { className: 'eski', rows: 3, value: eski })));
    if (karisikAyir(eski, ad).satirlar.length) f.append(el('button', { type: 'button', className: 'ayir', textContent: 'Marka ve modele ayır', onclick: () => {
      const metin = f.querySelector('.eski').value, onceki = modelOku(ad).satirlar, { satirlar: s, kalan } = karisikAyir(metin, ad);
      modelDoldur(ad, '', [...s, ...onceki]);
      const y = kalan.length ? `\nYerleştirilemeyen: ${kalan.join(', ')}. Bunları siz ekleyin.` : '';
      f.querySelector('legend').after(el('div', { className: 'uyari ayrildi' }, el('p', { textContent: 'Kontrol edin; yanlış veya eksik olanı düzeltin. Eski metin: ' + metin.trim() + y }),
        el('button', { type: 'button', textContent: 'Eski metne dön', onclick: () => { modelDoldur(ad, metin, onceki); taslakYaz(); uyumGoster(); } })));
      taslakYaz(); uyumGoster();
    } }));
  }
  f.append(el('button', { type: 'button', className: 'ekle', textContent: '+ Model ekle', onclick: () => satirEkle(ad).focus() }));
  if (ad === 'diger') f.querySelector('.ekle').textContent = '+ Ürün ekle';
  satirlar.forEach(s => satirEkle(ad, s));
  if (!eski && !satirlar.length) satirEkle(ad);
}
function modelOku(ad) {
  const f = kutu(ad);
  return {
    eski: f.querySelector('.eski')?.value ?? '',
    satirlar: [...f.querySelectorAll('.satir')].map(s => ({
      ...(ad === 'diger' && { urun: s.querySelector('.urun').value.trim() }), marka: s.querySelector('.marka').value.trim(), model: s.querySelector('.model').value.trim(), adet: s.querySelector('.adet').value.trim(),
    })).filter(s => s.urun || s.marka || s.model || s.adet),
  };
}

// ---- Form ----
/* İl ve ilçe ayrı alanlardır. Excel'in eski satırlarında tek hücrede olabilir ("Manisa /Soma"): formda ayrılmış görünür,
   kullanıcı ikisini de değiştirmediyse eski yazılış aynen kalır. */
let yerHam = { sehir: '', ham: '', il: '', ilce: '' };
function yerDoldur(v) {
  const y = yerAyir(v); yerHam = { sehir: v.sehir ?? '', ham: v.ilce ?? '', ...y };
  form.elements.sehir.value = y.il; form.elements.ilce.value = y.ilce;
}
function yerOku() {
  const il = form.elements.sehir.value, ilce = form.elements.ilce.value;
  return il === yerHam.il && ilce === yerHam.ilce ? { sehir: yerHam.sehir, ilce: yerHam.ham } : { sehir: il, ilce };
}
function yerBagla() {
  const il = form.elements.sehir, ilce = form.elements.ilce;
  const say = (adlar, kullanilan) => { const n = new Map(); for (const x of kullanilan) n.set(x, (n.get(x) ?? 0) + 1); return adlar.map(m => ({ a: anahtar(m), metin: m, sayi: n.get(m) ?? 0 })); };
  oneriBagla(il, 'sehir', false, { ara: () => say(ILLER, kayitlar.map(k => ilBul(k.sehir))), secince: m => { setTimeout(() => ilce.focus()); return m; } });
  oneriBagla(ilce, 'ilce', false, { ara: () => { const i = ilBul(il.value); return say(ilceListesi(i), kayitlar.map(yerAyir).filter(y => y.il === i).map(y => y.ilce)); } });
  il.addEventListener('input', () => { if (ilce.value && !ilceListesi(il.value).some(x => anahtar(x) === anahtar(ilce.value))) ilce.value = ''; });      // başka ilin ilçesi kalmasın
  il.addEventListener('change', () => {                 // "izmir" -> "İzmir", "Kastomonu" -> "Kastamonu", "Bafra Samsun" -> iki kutuya
    const y = yerAyir({ sehir: il.value }); if (!ILLER.includes(y.il) || (y.ilce && ilce.value)) return;
    if (y.il === il.value) return;
    il.value = y.il; if (y.ilce) ilce.value = y.ilce; taslakYaz();
  });
  for (const [g, l] of [[ilce, () => ilceListesi(il.value)]]) g.addEventListener('change', () => { const t = l().find(x => anahtar(x) === anahtar(g.value)); if (t && t !== g.value) { g.value = t; taslakYaz(); } });   // "izmir" -> "İzmir"
}
// Eski kayıttaki telefon ekranda yeni biçimde görünür; yalnız biçim farkı "eski bilgi değişti" sayılmaz, kaydederken yeni biçime çevrilir
let telHam = { ham: '', gor: '' };
const telOku = () => { const t = form.elements.telefon.value; return t === telHam.gor ? telHam.ham : t; };
const formOku = () => ({
  ...Object.fromEntries(DUZ.map(a => [a, form.elements[a].value])), ...yerOku(), telefon: telOku(),
  model: Object.fromEntries(MODEL.map(a => [a, modelOku(a)])),
});
function formDoldur(v) {
  DUZ.forEach(a => { form.elements[a].value = v[a] ?? ''; }); yerDoldur(v);
  telHam = { ham: v.telefon ?? '', gor: telYaz(v.telefon) }; form.elements.telefon.value = telHam.gor;
  MODEL.forEach(a => modelDoldur(a, v.model?.[a]?.eski ?? '', v.model?.[a]?.satirlar ?? []));
  uyumGoster();
}
function kayittanForm(k) {
  const model = {};
  for (const a of MODEL) {
    const s = k.satirlar?.[a];
    const ayri = s && birlestir(s) === k[a] ? s : satirlaraAyir(k[a], a, k[a + 'Marka']);   // başka cihazdan veya Excel'den gelmişse metinden ayrılır
    model[a] = ayri ? { eski: '', satirlar: ayri } : { eski: k[a] ?? '', satirlar: [] };
  }
  return { ...k, model };
}
function formAc(k = null, yeniKimlik = kimlik()) {
  acik = k; formKimlik = k?.id ?? yeniKimlik; yeniOnaylandi = false; eskiyeFoto = null; eksikAcik = false;
  $('#yeniZiyaret').hidden = !eskiMi(k); $('#konumBilgi').textContent = '';
  formDoldur(k ? { ...kayittanForm(k), ...(!yonetici && !k.yapan && { yapan: kisiAdi }) } : { tarih: bugun(), yapan: kisiAdi });
  ilk = formOku();
  $('#sil').hidden = !(k && k.kaynak === 'yeni' && k.durum === 'bekliyor' && !k.zarf);
  $('#vazgec').textContent = k ? 'Vazgeç' : 'Temizle';
  $('#eskiTarih').hidden = !k?.tarihMetin || !!k.tarih;
  if (k?.tarihMetin) $('#eskiTarih').textContent = `Excel'deki tarih metin olarak yazılmış: "${k.tarihMetin}". Seçmezseniz olduğu gibi kalır.`;
  const ayni = k ? kayitlar.filter(x => kafeAnahtari(x) === kafeAnahtari(k)).length : 0;
  $('#karsiAc').hidden = ayni < 2;
  $('#karsiAc').textContent = `Bu kafenin ${ayni} ziyaretini karşılaştır`;
  $('#formHata').hidden = $('#ayniKafe').hidden = true;
  fotoGoster();
}
const ayniKafeler = v => {
  const s = anahtar(v.sehir), c = anahtar(v.kafe), ka = kafeAnahtari(v);
  return s && c ? kayitlar.filter(k => k.id !== acik?.id && kafeAnahtari(k) === ka)
    .sort((a, b) => b.tarih.localeCompare(a.tarih)) : [];
};
function ayniKafeGoster() {
  const a = acik ? [] : ayniKafeler(formOku());
  $('#ayniKafe').hidden = !a.length;
  if (a.length) $('#ayniKafe').textContent = `Bu kafe kayıtlı (son ziyaret: ${trTarih(a[0])}). Bu giriş ayrı bir ziyaret olarak eklenir, eskisi değişmez.`;
}
function taslakYaz() {
  db.ayarYaz('taslak', { id: acik?.id ?? null, kimlik: formKimlik, onay: yeniOnaylandi, v: formOku() }).catch(console.error);
}
const taslakSil = () => db.ayarYaz('taslak', null);

function hataBul(v) {
  if (!acik && !v.yapan.trim()) return ['yapan', 'Ziyareti yapanın adını soyadını yazın.'];
  if (!v.sehir.trim()) return ['sehir', 'İl seçin.'];
  if (!v.kafe.trim()) return ['kafe', 'Kafe adını yazın.'];
  if (!v.tarih && !acik?.tarihMetin) return ['tarih', 'Ziyaret tarihini seçin.'];
  if (v.pc.trim() && !/^\d+$/.test(v.pc.trim())) return ['pc', 'Bilgisayar sayısına yalnızca rakam yazın.'];
  for (const a of MODEL) for (const s of v.model[a].satirlar) {
    const ad = kutu(a).querySelector('legend').textContent;
    if (!s.urun && !s.marka && !s.model) return [null, `${ad}: adet yazılmış ama ürün boş.`];
    if (s.adet && !/^\d+$/.test(s.adet)) return [null, `${ad}: adede yalnızca rakam yazın.`];
  }
}
// Yalnızca değişen alanlar yazılır, dokunulmayan eski metinler aynen kalır.
function kayitOlustur(v) {
  const k = acik ? structuredClone(acik) : { id: formKimlik, kaynak: 'yeni', satir: null, siraNo: '', olusturma: Date.now() };
  const degisen = new Set(acik?.degisen ?? []);
  // Excel'de satırı olan kayıtta ilk hâli sakla: başkası aynı hücreyi değiştirdiyse gönderirken anlaşılır.
  const asilSakla = a => { if (k.siraNo) { k.asil ??= {}; k.asil[a] ??= a === 'tarih' ? acik.tarih || acik.tarihMetin || '' : acik[a] ?? ''; } };
  for (const a of DUZ) if (!acik || v[a] !== ilk[a] || (a === 'telefon' && telYaz(v[a]) !== v[a])) { asilSakla(a); k[a] = a === 'telefon' ? telYaz(v[a]) : v[a].trim(); degisen.add(a); }
  k.satirlar ??= {};
  for (const a of MODEL) {
    const m = v.model[a];
    if (acik && JSON.stringify(m) === JSON.stringify(ilk.model[a])) continue;
    asilSakla(a);
    k[a] = [m.eski.trim(), birlestir(m.satirlar)].filter(Boolean).join(', ');
    if (m.eski.trim()) delete k.satirlar[a]; else k.satirlar[a] = m.satirlar;
    const mk = a + 'Marka';
    asilSakla(mk);
    k[mk] = [...new Set([...m.satirlar.map(s => s.marka).filter(Boolean), ...(m.eski.trim() ? markalariBul({ [a]: m.eski }, a) : [])])].join(', ');
    degisen.add(a); degisen.add(mk);
  }
  return { ...k, degisen: [...degisen], durum: 'bekliyor', cakisma: null, guncelleme: Date.now() };
}
// ---- Eski ziyaretleri koruma: aynı kafeye her gidiş ayrı kayıttır ----
let yeniOnaylandi = false, eskiyeFoto = null;
const ZIYARET_ALANI = ['tarih', 'yetkili', 'telefon', 'adres', 'pc', 'firmalar', 'mail', 'notlar'];
const eskiMi = k => !!k && k.tarih !== bugun();
// Başka güne ait kayıtta dolu bir bilgi değişiyor mu? (Şehir/kafe adı düzeltmesi ve boş alan doldurma sayılmaz)
function eskiyiEzer(v) {
  if (!eskiMi(acik)) return false;
  return ZIYARET_ALANI.some(a => ilk[a].trim() && v[a] !== ilk[a])
    || MODEL.some(a => { const m = ilk.model[a]; return (m.eski.trim() || m.satirlar.length) && JSON.stringify(m) !== JSON.stringify(v.model[a]); });
}
// Açık kaydın bilgileriyle bugün tarihli yeni ziyaret başlatır; eski kayıt olduğu gibi kalır
function yeniZiyareteCevir(v) {
  const yeni = { ...v, telefon: telYaz(v.telefon), yapan: kisiAdi || v.yapan, tarih: v.tarih && v.tarih !== ilk.tarih ? v.tarih : bugun() };
  formAc(); formDoldur(yeni); yeniOnaylandi = true;
  taslakYaz(); sayfa('form');
}
async function boslariTamamla(k, v) {
  await db.fotoSahibi(formKimlik, k.id); await yenile();
  formAc(kayitlar.find(x => x.id === k.id));
  const e = formOku(), dolu = [];
  const adi = a => (form.elements[a].closest('label').firstChild.textContent).trim().replace(' *', '');
  if (v.ilce.trim() && !yerAyir(e).ilce) e.ilce = v.ilce;
  for (const a of DUZ) if (!['yapan', 'sehir', 'ilce', 'kafe', 'tarih'].includes(a) && v[a].trim() && v[a].trim() !== e[a].trim() && !(a === 'telefon' && telYaz(v[a]) === telYaz(e[a]))) { if (e[a].trim()) dolu.push(adi(a)); else e[a] = v[a]; }
  for (const a of MODEL) if (v.model[a].satirlar.length) { if (e.model[a].eski || e.model[a].satirlar.length) dolu.push(kutu(a).querySelector('legend').textContent); else e.model[a] = v.model[a]; }
  formDoldur(e); taslakYaz(); sayfa('form');
  await sor('Boş alanlar dolduruldu. Kontrol edip Kaydet’e basın.' + (dolu.length ? `\nZaten dolu olduğu için değiştirilmedi: ${dolu.join(', ')}.` : ''), [['Tamam', '']]);
}
// Bilgisayar sayısı ile donanım adedi uyuşmazsa uyarır; kaydetmeyi engellemez. "Diğer ürünler" her makinede olmayabilir, bakılmaz.
const uyumsuzlar = v => MODEL.filter(a => a !== 'diger').map(a => ({ a, f: adetFarki(v.pc, v.model[a]) })).filter(x => x.f)
  .map(({ a, f }) => ({ a, metin: `${kutu(a).querySelector('legend').textContent}: ${f.toplam} adet girilmiş, bilgisayar sayısı ${f.pc}. ${Math.abs(f.fark)} ${f.fark > 0 ? 'fazla' : 'eksik'}.` }));
// Yazılmamış bilgisayar sayısı, donanım ve adetler. Kaydederken sorulur; "Düzelteyim" denince yerinde de gösterilir.
let eksikAcik = false;
const EN_AZ_FOTO = 3;
const baslik = a => kutu(a).querySelector('legend').textContent;
function eksikler(v) {
  const e = parseInt(v.pc, 10) ? [] : [{ a: 'pc', metin: 'Bilgisayar sayısı yazılmamış.' }];
  for (const a of MODEL) {
    const { eski, satirlar } = v.model[a], n = satirlar.filter(s => !parseInt(s.adet, 10)).length;
    if (n) e.push({ a, metin: `${baslik(a)}: ${satirlar.length > 1 ? `${n} ürünün ` : ''}adedi yazılmamış.` });
    else if (a !== 'diger' && !satirlar.length && !eski.trim()) e.push({ a, bos: true, metin: `${baslik(a)}: bilgi yazılmamış.` });
  }
  const fn = formFotolari().length;                    // yalnızca yeni ziyarette; eski kayıtlarda sorulmaz
  if (!acik && fn < EN_AZ_FOTO) e.push({ a: 'foto', metin: `Fotoğraf: ${fn ? `${fn} tane eklenmiş` : 'hiç eklenmemiş'}, en az ${EN_AZ_FOTO} olmalı.` });
  return e;
}
const uyariYeri = a => a === 'foto' ? $('#fotoAlan') : a === 'pc' ? form.elements.pc.closest('label') : kutu(a);
function uyumGoster() {
  const v = formOku(), u = new Map([...(eksikAcik ? eksikler(v) : []), ...uyumsuzlar(v)].map(x => [x.a, x.metin]));
  for (const a of ['pc', ...MODEL, 'foto']) {
    let p = uyariYeri(a).querySelector('.uyumsuz');
    if (!u.has(a)) { p?.remove(); continue; }
    if (!p) { p = el('p', { className: 'uyari uyumsuz' }); p.setAttribute('role', 'status'); uyariYeri(a).append(p); }
    if (p.textContent !== u.get(a)) p.textContent = u.get(a);
  }
}
async function kaydet() {
  fotoBekle();
  let v = formOku();
  const h = hataBul(v);
  $('#formHata').hidden = !h;
  if (h) { $('#formHata').textContent = h[1]; if (h[0]) form.elements[h[0]].focus(); return; }
  if (acik && JSON.stringify(v) === JSON.stringify(ilk)) { await taslakSil(); formAc(); sayfa('liste'); senkronla(); return bildir('Değişiklik yok.'); }
  const dokunuldu = a => JSON.stringify(v.model[a]) !== JSON.stringify(ilk.model[a]), pcDegisti = v.pc !== ilk.pc;
  const uyumsuz = uyumsuzlar(v).filter(x => !acik || pcDegisti || dokunuldu(x.a));   // dokunulmayan eski farkı yeniden sorma
  const eksik = eksikler(v).filter(x => !acik || (x.a === 'pc' ? pcDegisti || MODEL.some(dokunuldu) : dokunuldu(x.a)));
  const bos = eksik.filter(x => x.bos).map(x => baslik(x.a));
  const sorun = [...(eksik.length ? ['Eksik bilgi var:\n' + [...eksik.filter(x => !x.bos).map(x => x.metin), ...(bos.length ? [`Hiç bilgi yazılmamış: ${bos.join(', ')}.`] : [])].join('\n')] : []),
    ...(uyumsuz.length ? ['Donanım adetleri bilgisayar sayısıyla uyuşmuyor:\n' + uyumsuz.map(x => x.metin).join('\n')] : [])];
  if (sorun.length && await sor(sorun.join('\n\n'), [['Düzelteyim', '', 'ana'], [uyumsuz.length ? 'Doğru, böyle kaydet' : 'Böyle kaydet', 'kaydet']]) !== 'kaydet') {
    eksikAcik = true; uyumGoster(); uyariYeri((eksik[0] ?? uyumsuz[0]).a).scrollIntoView({ block: 'center' }); return;
  }
  if (acik && eskiyiEzer(v)) {
    const c = await sor(`Bu kayıt ${trTarih(acik)} tarihli ziyarete ait. Değiştirdikleriniz nasıl kaydedilsin?`,
      [['Yeni ziyaret olarak ekle (eskisi aynen kalır)', 'yeni', 'ana'], ['Eski kayıttaki yazım hatasını düzelt', 'duzelt'], ['Vazgeç', '']]);
    if (!c) return;
    if (c === 'yeni') { yeniZiyareteCevir(v); v = formOku(); }
  }
  if (!acik && !yeniOnaylandi) {
    const ayni = ayniKafeler(v), bugunku = ayni.find(k => k.tarih === v.tarih), [eski] = ayni;
    if (eski) {
      const c = await sor(`${eski.kafe.trim()} (${yerAdi(eski)}) zaten kayıtlı.\nSon ziyaret: ${trTarih(eski)}\nEski ziyaretlerin bilgileri değişmez.`,
        [['Yeni ziyaret olarak ekle', 'yeni', 'ana'], ...(bugunku ? [['Aynı günkü kaydın boş alanlarını tamamla', 'tamamla']] : []), ['Vazgeç', '']]);
      if (!c) return;
      if (c === 'tamamla') return boslariTamamla(bugunku, v);
    }
  }
  const k = kayitOlustur(v);
  await db.kayitYaz(k);
  if (yonetici && !acik) { kisiAdi = k.yapan; await db.ayarYaz('yapan', kisiAdi); }      // yönetici adını bir kez yazar
  await taslakSil();
  navigator.storage?.persist?.();
  await yenile();
  formAc(); sayfa('liste');
  bildir('Cihaza kaydedildi.');
  senkronla();
}

// ---- Fotoğraflar ----
let resimAdresleri = [];
function fotoGoster() {
  resimAdresleri.forEach(URL.revokeObjectURL); resimAdresleri = [];
  const f = formFotolari();
  $('#fotolar').replaceChildren(...f.map((x, i) => {
    const adres = URL.createObjectURL(new Blob([x.veri], { type: 'image/jpeg' })); resimAdresleri.push(adres);
    const fig = el('figure', {}, el('img', { src: adres, alt: `Fotoğraf ${i + 1}` }), el('figcaption', { textContent: DURUM[x.durum] }));
    if (x.durum === 'bekliyor' && !x.denendi) {
      const b = el('button', { type: 'button', textContent: '✕', onclick: korumali(async () => {
        if (await sor('Bu fotoğraf silinsin mi?', [['Vazgeç', ''], ['Sil', 'sil', 'tehlike']]) !== 'sil') return;
        await db.fotoSil(x.id); await yenile(); fotoGoster();
      }) });
      b.setAttribute('aria-label', `Fotoğraf ${i + 1} sil`); fig.append(b);
    }
    return fig;
  }));
  $('#fotoBilgi').textContent = acik ? 'Eklenen fotoğraf hemen bu kayda bağlanır.' : `${f.length} fotoğraf eklendi, en az ${EN_AZ_FOTO} olmalı. Kaydı kaydedince gönderilir.`;
  if (eksikAcik) uyumGoster();
  if (acik?.foto) $('#fotoBilgi').append(' ', el('a', { href: dbx.webAdresi(acik.foto), target: '_blank', rel: 'noopener', textContent: 'Klasörü Dropbox’ta aç' }));
}
// Fotoğraf hazırlanırken form değişirse fotoğraf sahipsiz kalır; bitene kadar beklet.
let hazirlanan = 0;
const fotoBekle = () => { if (hazirlanan) throw new Error('Fotoğraflar hazırlanıyor. Birkaç saniye sonra yeniden deneyin.'); };
async function fotoEkle(dosyalar) {
  if (eskiMi(acik) && eskiyeFoto !== acik.id) {
    const c = await sor(`Bu kayıt ${trTarih(acik)} tarihli. Fotoğraf hangi ziyarete ait?`, [['Yeni ziyaret başlat', 'yeni', 'ana'], ['Bu eski ziyarete ekle', 'eski'], ['Vazgeç', '']]);
    if (!c) return;
    if (c === 'yeni') yeniZiyareteCevir(formOku()); else eskiyeFoto = acik.id;
  }
  const sahip = formKimlik, hatali = [];
  let n = 0;
  if (!acik) taslakYaz();
  hazirlanan++;
  try {
  for (const d of dosyalar) {
    $('#fotoBilgi').textContent = `Fotoğraf hazırlanıyor: ${++n} / ${dosyalar.length}`;
    let veri;
    try { veri = await kucult(d); } catch (e) { console.warn(e); hatali.push(d.name); continue; }
    await db.fotoYaz({ id: kimlik(), kayitId: sahip, veri, eklenme: Date.now() + n / 1000, durum: 'bekliyor' });
  }
  } finally { hazirlanan--; }
  navigator.storage?.persist?.();
  await yenile(); fotoGoster();
  if (acik) senkronla();
  if (hatali.length) throw new Error('Açılamayan dosya: ' + hatali.join(', '));
}

// ---- Dropbox ----
let oturum = null, yonetici = false, postaNotu = '';
let bagli = false, dosyaYok = false, senkronYazi = '', surer = null, tekrar = false;
const bekleyenFoto = () => { const s = new Set(kayitlar.map(k => k.id)); return fotolar.filter(f => f.durum === 'bekliyor' && s.has(f.kayitId)); };
function durumGoster() {
  const n = kayitlar.filter(k => k.durum === 'bekliyor' || k.durum === 'hata').length, fn = bekleyenFoto().length;
  $('#senkronDurum').textContent = surer ? (yonetici ? 'Yenileniyor…' : 'Gönderiliyor…') : [n ? `${n} kayıt bekliyor.` : '', fn ? `${fn} fotoğraf bekliyor.` : '', bagli ? senkronYazi + postaNotu : 'Dropbox bağlı değil (Ayarlar).'].filter(Boolean).join(' ');
  $('#gonder').textContent = yonetici && !n && !fn ? 'Yenile' : 'Şimdi gönder'; $('#gonder').hidden = !bagli; $('#gonder').disabled = !!surer;
  $('#dbxDurum').textContent = bagli ? 'Bağlı. ' + senkronYazi : 'Bağlı değil. Kayıtlar yalnızca bu cihazda durur.';
  $('#baglan').hidden = bagli || !$('#kodKutu').hidden; $('#cikis').hidden = !bagli; $('#ilk').hidden = !(bagli && dosyaYok); $('#yerelExcel').hidden = bagli || !yonetici;
}
/* Yönetici ekranı açıkken yeni gelenlere bakar. Önce yalnızca küçük bir özet alınır; değişmişse eşitleme yapılır.
   Doldurulmakta olan form varken beklenir. */
let sonOzet = null, bakiyor = false;
async function yeniVarMi() {
  if (!yonetici || !bagli || surer || bakiyor || dosyaYok || document.hidden || !navigator.onLine || (!$('#s-form').hidden && doluMu())) return;
  bakiyor = true;
  try {
    const ozet = (await dbx.fotoDepo.bilgi(dbx.EXCEL)).rev + '|' + (dbx.gelenVar() ? await kutuOzeti() : '');
    if (ozet !== sonOzet && !surer) { sonOzet = ozet; await senkronla(); }
  } catch (e) { console.warn(e); } finally { bakiyor = false; }
}
function senkronla() {
  if (surer) { tekrar = true; return surer; }
  if (!bagli) return;
  surer = (navigator.locks ? navigator.locks.request('senkron' + db.DENEME, senkronIs) : senkronIs())
    .catch(e => {
      console.warn(e);
      dosyaYok = e instanceof dbx.DosyaYok;
      if (e instanceof dbx.GirisGerekli) { bagli = false; if (e.kesin && !yonetici) izinKapandi().then(k => k && sor('Gönderme izniniz kapatılmış. Kayıtlarınız bu telefonda duruyor. Yöneticiye başvurun.', [['Tamam', '']]).then(() => location.reload())); }
      senkronYazi = navigator.onLine && !(e instanceof TypeError) ? e.message : 'İnternet yok, bağlantı gelince gönderilecek.';
    })
    .finally(async () => {
      surer = null; durumGoster();
      if (!$('#s-liste').hidden) listele();
      if (!$('#s-rapor').hidden) raporGoster();
      if (!$('#s-form').hidden) fotoGoster();
      if (tekrar) { tekrar = false; senkronla(); }
    });
  durumGoster();
  return surer;
}
const saat = () => new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
// Kullanıcıların zarflarını Excel'e işler. Zarf ancak Excel'e yazıldıktan sonra kaldırılır.
async function postayiIsle() {
  if (!oturum.takimGizli) return;
  const liste = (await defterOku(oturum)).liste;
  if (!await gelenAc(oturum)) { postaNotu = liste.length ? '. Gelen kutusu bağlı değil: Ayarlar, Kullanıcılar bölümünden bağlayın' : ''; return; }
  const p = await zarflariAl(oturum, liste);
  if (p.kayitlar.length) {
    const s = await gonder(dbx.excelDepo, p.kayitlar).catch(e => {
      throw e instanceof dbx.DosyaYok ? new dbx.DosyaYok(`${p.kayitlar.length} kullanıcı kaydı geldi ama Dropbox’ta Excel dosyası yok. Ayarlar’dan Excel dosyasını yükleyince listede görünürler.`) : e;
    });
    await db.exceldenYenile(await excelOku(s.buf));
    await p.bitir(s.sonuclar);
    const gelen = s.sonuclar.filter(x => x.durum === 'tamam').length; if (gelen) bildir(`${gelen} kullanıcı kaydı geldi.`);
    s.sonuclar.forEach((x, i) => { if (x.durum !== 'tamam') p.reddedilen.push(`${kimin(p.kayitlar[i].id)}: ${x.mesaj ?? 'kayıt yazılamadı'}`); });
  }
  postaNotu = p.reddedilen.length ? `. ${p.reddedilen.length} kullanıcı dosyası alınamadı (${[...new Set(p.reddedilen)].slice(0, 3).join('; ')})` : '';
}
async function senkronIs() {
  if (!yonetici) {
    await dbx.izinDene();                 // gönderilecek bir şey olmasa da hesap kapatıldıysa anlaşılsın
    try { await zarflariGonder(oturum); } finally { await yenile(); }
    senkronYazi = 'Son gönderme: ' + saat();
    return;
  }
  await postayiIsle();
  const giden = (await db.tumKayitlar()).filter(k => k.durum === 'bekliyor' || k.durum === 'hata');
  const { sonuclar, buf } = await gonder(dbx.excelDepo, giden);
  await db.exceldenYenile(await excelOku(buf), giden, sonuclar);
  await yenile();
  // Fotoğraflar kayıt Excel'e yazıldıktan sonra gider. Yarıda kalırsa gidenlerin bağlantısı yine yazılır.
  const baglar = new Map();
  try {
    await fotolariGonder({ depo: dbx.fotoDepo, kok: dbx.FOTO_KOK, seritli, fotolar: await db.tumFotolar(),
      kayitlar: kayitlar.filter(k => k.siraNo && k.durum !== 'bekliyor' && k.durum !== 'hata'),
      gonderildi: f => db.fotoYaz(f),
      baglantiYaz: (k, klasor) => { if (k.foto !== klasor) baglar.set(k.id, { id: k.id, siraNo: k.siraNo, kaynak: 'excel', foto: klasor, degisen: ['foto'] }); } });
  } finally {
    if (baglar.size) {
      const s = await gonder(dbx.excelDepo, [...baglar.values()], { fotoAdresi: dbx.webAdresi });
      await db.exceldenYenile(await excelOku(s.buf));
    }
    await yenile();
  }
  await gorulenBasla();
  dosyaYok = false;
  senkronYazi = 'Son eşitleme: ' + saat();
  const a = await dbx.alanBilgisi().catch(() => null);
  if (a?.toplam) {
    const oran = a.dolu / a.toplam, gb = x => (x / 2 ** 30).toFixed(2).replace('.', ',');
    $('#alan').hidden = false; $('#alan').className = oran > .85 ? 'uyari' : '';
    $('#alan').textContent = `Dropbox alanı: ${gb(a.dolu)} / ${gb(a.toplam)} GB.` + (oran > .85 ? ' Alan dolmak üzere.' : '');
    if (oran > .85) senkronYazi += '. Dropbox alanı dolmak üzere!';
  }
}
async function cakismaCoz(k) {
  const c = await sor(`${k.kafe.trim()}: ${k.mesaj}`, k.cakisma
    ? [['Benim yazdığımı kullan', 'benim', 'ana'], ['Excel’dekini kullan', 'excel'], ['Kaydı aç', 'ac']] : [['Kaydı aç', 'ac']]);
  if (c === 'benim') { delete k.asil; k.durum = 'bekliyor'; k.guncelleme = Date.now(); }
  else if (c === 'excel') { k.durum = 'gonderildi'; delete k.asil; delete k.degisen; delete k.satirlar; }
  else return c === 'ac';
  delete k.cakisma; delete k.mesaj;
  await db.kayitYaz(k); await yenile(); listele(); senkronla();
  return false;
}

// ---- Liste ----
/* En yeni gelen en üstte: önce henüz Excel'e yazılmamışlar, sonra uygulamadan gelenler (Sıra No geliş sırasıdır), en sonda Excel'in eski kayıtları. */
const gelis = k => k.kaynak !== 'yeni' ? [0, 0] : k.siraNo ? [1, +k.siraNo] : [2, k.olusturma ?? k.guncelleme ?? 0];
function gelisSirasi(a, b) { const x = gelis(a), y = gelis(b); return y[0] - x[0] || y[1] - x[1]; }      // eşitlikte tarih sırası korunur
// Yöneticinin henüz açmadığı kullanıcı kayıtları "Yeni" görünür. null: bu cihazda ilk kullanım, var olanlar görülmüş sayılır
let gorulen = null;
const yeniMi = k => yonetici && !!gorulen && !!kimin(k.id) && !gorulen.has(k.id);
const gorulenYaz = () => db.ayarYaz('gorulen', [...gorulen]);
async function gorulenBasla() { if (yonetici && !gorulen) { gorulen = new Set(kayitlar.filter(k => kimin(k.id)).map(k => k.id)); await gorulenYaz(); } }
function listele() {
  durumGoster();
  const parcalar = $('#ara').value.split(/\s+/).map(anahtar).filter(Boolean);
  const uygun = kayitlar.filter(k => {
    const m = anahtar([k.kafe, k.sehir, k.ilce, k.yapan, k.yetkili, k.telefon, telYaz(k.telefon), '0' + telYaz(k.telefon).replace(/\s/g, ''), k.firmalar, trTarih(k)].join(' '));
    return parcalar.every(p => m.includes(p));
  }).sort(gelisSirasi);
  const yeniSayi = kayitlar.filter(yeniMi).length;
  $('#sayac').textContent = kayitlar.length ? `${uygun.length} kayıt` + (yeniSayi ? `, ${yeniSayi} yeni` : '') : yonetici ? 'Henüz kayıt yok. Eski kayıtları Ayarlar’dan Excel dosyasını seçerek alabilirsiniz.' : 'Henüz kayıt yok. Burada yalnızca bu telefonda eklediğiniz kayıtlar görünür.';
  const fotoBekler = new Set(bekleyenFoto().map(f => f.kayitId));
  const yazi = k => yeniMi(k) && k.durum === 'gonderildi' ? ['yeni', 'Yeni'] : (k.durum === 'gonderildi' || k.durum === 'excel') && fotoBekler.has(k.id) ? ['bekliyor', 'Fotoğraf bekliyor'] : [k.durum, DURUM[k.durum]];
  const no = ziyaretNumaralari(kayitlar);
  $('#liste').replaceChildren(...uygun.map(k => el('li', {}, el('button', { type: 'button', onclick: () => korumali(duzenle)(k) },
    el('strong', { textContent: k.kafe.trim() }), el('span', { className: 'durum ' + yazi(k)[0], textContent: yazi(k)[1] }),
    el('span', { className: 'alt', textContent: yerAdi(k) + (no.get(k.id) > 1 ? `, ${no.get(k.id)}. ziyaret` : '') + (yonetici && (k.yapan || kimin(k.id)) ? `, ziyareti yapan: ${k.yapan || kimin(k.id)}` : '') }), el('span', { className: 'alt', textContent: trTarih(k) })))));
}
const formFotolari = () => fotolar.filter(f => f.kayitId === formKimlik).sort((a, b) => a.eklenme - b.eklenme);
const doluMu = () => (!acik && formFotolari().length > 0) || JSON.stringify(formOku()) !== JSON.stringify(ilk);
async function duzenle(k) {
  fotoBekle();
  if (k.durum === 'hata' && !await cakismaCoz(k)) return;
  if (doluMu() && await sor('Formda kaydedilmemiş bilgiler var. Silinsin mi?', [['Forma dön', ''], ['Sil ve kaydı aç', 'sil', 'tehlike']]) !== 'sil') return sayfa('form');
  if (!acik) { await db.fotoSahibi(formKimlik, null); await yenile(); }
  if (yeniMi(k)) { gorulen.add(k.id); await gorulenYaz(); }
  await taslakSil(); formAc(k); sayfa('form');
}

// ---- Rapor ----
let sonRapor = null;
const acikTablo = new Set();
function donem() {
  const b = bugun(), y = +b.slice(0, 4), a = +b.slice(5, 7), gun = d => d.toISOString().slice(0, 10);
  return { tum: ['', ''], buay: [b.slice(0, 7) + '-01', gun(new Date(Date.UTC(y, a, 0)))], gecenay: [gun(new Date(Date.UTC(y, a - 2, 1))), gun(new Date(Date.UTC(y, a - 1, 0)))],
    buyil: [y + '-01-01', y + '-12-31'], ozel: [$('#rBas').value, $('#rSon').value] }[$('#rDonem').value];
}
// Yalnız kâğıtta görünür: liste kısaltılmışsa eksik olduğu belli olsun
const baskiNotu = (toplam, ilk) => el('p', { className: 'baski', textContent: `Toplam ${toplam.toLocaleString('tr-TR')} satırın ilk ${ilk} tanesi. Hepsi için yazdırmadan önce “Tümünü göster”e basın.` });
function rTablo(baslik, sutunlar, satirlar, { not = '', ilk = 10, cubuk = true } = {}) {
  if (!satirlar.length) return [];
  const enCok = Math.max(...satirlar.map(s => s.sayi)), hepsi = acikTablo.has(baslik) || satirlar.length <= ilk + 2;
  const sayi = v => typeof v === 'number' ? v.toLocaleString('tr-TR') : v ?? '–';
  const t = el('table', { className: 'rTablo' + (sutunlar[1][1] === 'model' ? ' ayrik' : '') }, el('thead', {}, el('tr', {}, ...sutunlar.map(([b]) => { const th = el('th', { textContent: b }); th.scope = 'col'; return th; }))),
    el('tbody', {}, ...(hepsi ? satirlar : satirlar.slice(0, ilk)).map(s => el('tr', {}, ...sutunlar.map(([, a], i) => {
      const td = el('td', {}, String(sayi(s[a])));
      if (cubuk && i === (sutunlar[1][1] === 'model' ? 1 : 0)) { const c = el('span', { className: 'cubuk' }); c.style.width = s.sayi / enCok * 100 + '%'; td.append(c); }
      return td;
    })))));
  return [el('h2', { textContent: baslik }), ...(not ? [el('p', { className: 'rNot', textContent: not })] : []), t,
    ...(hepsi ? [] : [baskiNotu(satirlar.length, ilk), el('button', { type: 'button', className: 'rDaha', textContent: `Tümünü göster (${satirlar.length})`, onclick: () => { acikTablo.add(baslik); raporGoster(); } })])];
}
// Her ürün grubunun sabit bir rengi vardır: başlık, sayı ve çubuk aynı rengi taşır (renkler stil.css'te)
const RENK = [[/^Ekran/, 1], [/^Anakart/, 2], [/^Monitör/, 3], [/^Klavye/, 4], [/^Mouse/, 5], [/^Diğer/, 6], [/firmalar$/, 7], [/^Markalara/, 7], [/^Kafelere/, 1], [/^İllere/, 3], [/^Aylara/, 7], [/^En uzun/, 4]];
function raporGoster() {
  queueMicrotask(karsiGoster);
  const secili = $('#rIl').value, iller = [...new Set(kayitlar.map(k => ilBul(k.sehir)))].sort((a, b) => a.localeCompare(b, 'tr'));
  $('#rIl').replaceChildren(el('option', { value: '', textContent: 'Tüm iller' }), ...iller.map(i => el('option', { value: i, textContent: i })));
  $('#rIl').value = iller.includes(secili) ? secili : '';
  bolumAc(bolum); takipGoster();
  const [bas, son] = donem(), r = sonRapor = raporla(kayitlar, { bas, son, il: $('#rIl').value });
  const tr = t => t.split('-').reverse().join('.');
  $('#rAciklama').textContent = `${$('#rIl').value || 'Tüm iller'}, ${bas || son ? `${bas ? tr(bas) : 'başlangıç'} – ${son ? tr(son) : 'bugün'}` : 'tüm zamanlar'}.` + (r.tarihsiz ? ` ${r.tarihsiz} kaydın tarihi okunamıyor, aylara eklenmedi.` : '');
  $('#rCsv').disabled = $('#rYazdir').disabled = !r.ziyaret;
  if (!r.ziyaret) {
    const bos = () => el('p', { className: 'kart genis', textContent: kayitlar.length ? 'Bu seçimde ziyaret yok. Dönemi veya ili değiştirin.' : 'Henüz ziyaret yok. Kayıt ekleyince rapor burada oluşur.' });
    $('#rZiyaret').replaceChildren(bos()); return $('#rDonanim').replaceChildren(bos());
  }
  const kutu = (ad, n) => el('div', {}, el('dt', { textContent: ad }), el('dd', { textContent: n.toLocaleString('tr-TR') }));
  const ayrik = [['Marka', 'marka'], ['Model', 'model'], ['Kafe', 'sayi'], ['Adet', 'adet']], ayir = (l, tur) => l.map(x => { const m = markaAyir(x.ad, tur); return { ...x, marka: m.marka || '–', model: m.model || '–' }; });
  const donanim = [['Model', 'ad'], ['Kafe', 'sayi'], ['Adet', 'adet']], not = 'Kafe: kaç kafede var. Adet: yalnızca adedi net yazılmış kayıtların toplamı.';
  const kart = (parca, genis) => {
    if (!parca.length) return [];
    const k = el('div', { className: 'kart' + (genis ? ' genis' : '') }, ...parca), r = RENK.find(([d]) => d.test(parca[0].textContent));
    if (r && parca[0].tagName === 'H2') k.dataset.renk = r[1];
    return [k];
  };
  const aySutun = [['Ay', 'ad'], ['İlk', 'ilk'], ['Tekrar', 'tekrar'], ['Toplam', 'sayi']];
  $('#rZiyaret').replaceChildren(
    ...kart([el('dl', { className: 'ozet' }, kutu('ziyaret', r.ziyaret), kutu('farklı kafe', r.kafe), kutu('il', r.il), kutu('bilgisayar', r.pc)),
      el('p', { className: 'rNot', textContent: 'Bilgisayar sayısında her kafenin son ziyareti esas alınır.' })], true),
    ...kart(r.aylar.length ? [el('h2', { textContent: 'Aylık ziyaret grafiği' }), ...ayGrafigi(r.aylar)] : [], true),
    ...kart(rTablo('Kafelere göre ziyaret sayısı', [['Kafe', 'ad'], ['Son ziyaret', 'son'], ['Ziyaret', 'sayi']], r.kafeler.map(k => ({ ...k, son: k.son ? tr(k.son) : '–' })))),
    ...kart(rTablo('İllere göre', [['İl', 'ad'], ['Ziyaret', 'sayi'], ['Kafe', 'kafe'], ['Bilgisayar', 'pc']], r.iller)),
    ...kart(rTablo('Aylara göre ziyaret', aySutun, r.aylar, { ilk: 24 })),
    ...kart(rTablo('En uzun süredir gidilmeyen kafeler', [['Kafe', 'ad'], ['Son ziyaret', 'tarih']], r.eskiler.map(k => ({ ad: `${k.kafe.trim()} (${yerAdi(k)})`, tarih: tr(k.tarih), sayi: 0 })), { cubuk: false, not: 'Dönem seçiminden etkilenmez.' })));
  const markaTablo = (ad, tur) => kart(rTablo(ad + ' markaları', [['Marka', 'ad'], ['Kafe', 'sayi'], ['Adet', 'adet']], r.markalar[tur], { not: r.markasiz[tur] ? `${r.markasiz[tur]} kafede bu ürünün markası yazılmamış.` : '' }));
  $('#rDonanim').replaceChildren(
    ...kart(rTablo('Markalara göre', [['Marka', 'ad'], ['Kafe', 'sayi'], ['Hangi ürünler', 'gruplar']], r.tumMarkalar, { not: 'Kafe: markanın herhangi bir ürününün bulunduğu kafe sayısı.' }), true),
    ...markaTablo('Ekran kartı', 'ekran'), ...kart(rTablo('Ekran kartları', donanim, r.ekran, { not })),
    ...markaTablo('Anakart', 'anakart'), ...kart(rTablo('Anakartlar', donanim, r.anakart, { not })),
    ...markaTablo('Monitör', 'monitor'), ...kart(rTablo('Monitörler', ayrik, ayir(r.monitor, 'monitor'), { not })),
    ...markaTablo('Klavye', 'klavye'), ...kart(rTablo('Klavyeler', ayrik, ayir(r.klavye, 'klavye'), { not })),
    ...markaTablo('Mouse', 'mouse'), ...kart(rTablo('Mouselar', ayrik, ayir(r.mouse, 'mouse'), { not })),
    ...markaTablo('Diğer ürün', 'diger'), ...kart(rTablo('Diğer ürünler', [['Ürün', 'ad'], ['Kafe', 'sayi'], ['Adet', 'adet']], r.diger, { not })),
    ...kart(rTablo('Çalışılan firmalar', [['Firma', 'ad'], ['Kafe', 'sayi']], r.firmalar)));
}
// Sütun grafiği: dokununca ayrıntı altta yazar, aynı sayılar tabloda da var
function sutunGrafik(veri, seriler, bilgi) {
  const enCok = Math.max(1, ...veri.map(v => v.sayi)), yazi = el('p', { className: 'grafikBilgi' }); yazi.setAttribute('role', 'status');
  const g = el('div', { className: 'grafik' }, ...veri.map(v => {
    const s = el('span', { className: 'sutun' }, ...seriler.filter(([a]) => v[a]).map(([a, renk]) => { const p = el('span'); p.style.height = Math.max(2, v[a] / enCok * 130) + 'px'; p.style.background = `var(${renk})`; return p; }));
    const d = el('button', { type: 'button', title: bilgi(v) }, el('span', { className: 'deger', textContent: v.sayi || '' }), s, el('span', { className: 'ay', textContent: v.kisa }));
    d.setAttribute('aria-label', bilgi(v)); d.setAttribute('aria-pressed', 'false');
    d.onclick = () => { g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === d)); yazi.textContent = bilgi(v); };
    return d;
  }));
  yazi.textContent = bilgi(veri.at(-1)); g.lastChild.setAttribute('aria-pressed', 'true');
  return [g, yazi];
}
function ayGrafigi(aylar) {
  const son = aylar.slice(-12), renk = (r, m) => { const i = el('i'); i.style.background = `var(${r})`; return el('span', {}, i, m); };
  return [el('p', { className: 'rNot', textContent: aylar.length > 12 ? 'Son 12 ay. Bir aya dokununca ayrıntısı altta yazar.' : 'Bir aya dokununca ayrıntısı altta yazar.' }),
    el('div', { className: 'gosterge' }, renk('--g2', 'Tekrar ziyaret'), renk('--g1', 'İlk ziyaret')),
    ...sutunGrafik(son, [['tekrar', '--g2'], ['ilk', '--g1']], v => `${v.ad}: ${v.sayi} ziyaret (${v.ilk} ilk, ${v.tekrar} tekrar)`)];
}
// ---- Ziyaret takibi ----
let hedef = 0;
function takipGoster() {
  const t = takip(kayitlar, bugun()), kutu = (n, ad, once) => el('div', {}, el('b', { textContent: n }), el('span', { textContent: ad }), el('small', { textContent: once }));
  const g = el('input', { id: 'hedef', type: 'number', min: 0, max: 999, inputMode: 'numeric', value: hedef || '', placeholder: 'Yok' });
  g.onchange = korumali(async () => { hedef = Math.min(999, Math.max(0, parseInt(g.value, 10) || 0)); await db.ayarYaz('hedef', hedef); takipGoster(); });
  const kalan = hedef - t.ay, olcer = el('div', { className: 'olcer', hidden: !hedef }, el('span')); olcer.firstChild.style.width = hedef ? Math.min(100, t.ay / hedef * 100) + '%' : 0;
  $('#rTakip').replaceChildren(el('div', { className: 'kart' }, el('h2', { textContent: 'Ziyaret sayılarım' }),
    el('div', { className: 'sayaclar' }, kutu(t.hafta, 'bu hafta', `geçen hafta ${t.gecenHafta}`), kutu(t.ay, 'bu ay', `geçen ay ${t.gecenAy}`), kutu(t.yil, 'bu yıl', `geçen yıl ${t.gecenYil}`)),
    el('div', { className: 'hedef' }, el('label', { htmlFor: 'hedef' }, 'Aylık hedefim ', el('small', { textContent: !hedef ? '(isterseniz yazın)' : kalan > 0 ? `${kalan} ziyaret kaldı` : 'Hedefe ulaştınız' })), g, olcer)));
}
let bolum = 'takip';
function bolumAc(ad) {
  bolum = ad;
  document.querySelectorAll('.sekme button').forEach(b => b.setAttribute('aria-pressed', b.dataset.bolum === ad));
  document.querySelectorAll('.rBolum').forEach(b => { b.hidden = b.dataset.b !== ad; });
  $('#rTakip').hidden = ad !== 'takip'; $('#rDonemKutu').hidden = $('#rAciklama').hidden = ad === 'karsi';
  document.querySelectorAll('.rOzel').forEach(x => { x.hidden = ad === 'karsi' || $('#rDonem').value !== 'ozel'; });
}
// ---- İlk ve sonraki ziyaretler ----
let karsiKafe = '', karsiZiyaret = '';
function degisenListe(liste) {
  const d = degisenKafeler(liste), ad = 'Donanımı değişen kafeler', hepsi = acikTablo.has(ad) || d.kafeler.length <= 12;
  return [el('h2', { textContent: ad }), el('p', { textContent: `${d.kafeler.length} kafede değişiklik var, ${d.ayni} kafede yok.` }),
    ...(d.kafeler.length ? [el('p', { className: 'rNot', textContent: `Kaç kafede değişti: ${d.say.map(([a, n]) => `${a.toLocaleLowerCase('tr')} ${n}`).join(', ')}. İlk ve son ziyaret karşılaştırılır. Ayrıntı için kafeye dokunun.` }),
      el('ul', { className: 'degisenler' }, ...(hepsi ? d.kafeler : d.kafeler.slice(0, 10)).map(k => el('li', {}, el('button', { type: 'button', onclick: () => { karsiKafe = k.anahtar; karsiZiyaret = ''; karsiGoster(); $('#karsiAyrinti').scrollIntoView({ block: 'start' }); } },
        el('strong', { textContent: k.ad }), ...k.farklar.map(f => el('span', { textContent: f }))))))] : []),
    ...(hepsi ? [] : [baskiNotu(d.kafeler.length, 10), el('button', { type: 'button', className: 'rDaha', textContent: `Tümünü göster (${d.kafeler.length})`, onclick: () => { acikTablo.add(ad); karsiGoster(); } })])];
}
function karsiGoster() {
  const liste = tekrarlar(kayitlar, $('#rIl').value), kutu = $('#rKarsi');
  const bas = [el('h2', { textContent: 'İlk ve sonraki ziyaretler' })];
  if (!liste.length) return kutu.replaceChildren(el('div', { className: 'kart genis' }, ...bas, el('p', { textContent: 'Bu seçimde birden fazla ziyaret edilen kafe yok.' })));
  const pc = k => parseInt(k.pc, 10) || 0, top = f => liste.reduce((t, x) => t + pc(f(x.ziyaretler)), 0), a = top(z => z[0]), b = top(z => z.at(-1));
  const x = liste.find(q => q.anahtar === karsiKafe) ?? liste[0], z = x.ziyaretler;
  karsiKafe = x.anahtar;
  const sonraki = z.slice(1).find(k => k.id === karsiZiyaret) ?? z.at(-1);
  const sec = (ad, id, deger, secenekler, degis) => { const s = el('select', { id, onchange: e => { degis(e.target.value); karsiGoster(); $('#' + id).focus(); } }, ...secenekler.map(([v, m]) => el('option', { value: v, textContent: m }))); s.value = deger; return el('label', {}, ad, s); };
  const satirlar = karsilastir(z[0], sonraki), degisen = satirlar.filter(s => s.degisti);
  const pcVeri = z.map((k, i) => ({ sayi: pc(k), yok: !String(k.pc ?? '').trim(), kisa: z.length > 4 ? `${i + 1}.` : `${i + 1}. ziyaret\n${trTarih(k)}`, ad: `${i + 1}. ziyaret, ${trTarih(k)}` })).slice(-12);
  const pcIlk = pc(z[0]), pcSon = pc(z.at(-1)), pcFark = pcSon - pcIlk;
  const pcSonuc = !pcIlk || !pcSon ? 'İlk veya son ziyarette bilgisayar sayısı yazılmamış, karşılaştırılamıyor.' : !pcFark ? `Bilgisayar sayısı değişmedi: ${pcSon}.` : `${Math.abs(pcFark)} bilgisayar ${pcFark > 0 ? 'arttı' : 'azaldı'}: ${pcIlk} → ${pcSon}.`;
  kutu.replaceChildren(el('div', { className: 'kart genis' }, ...bas,
    el('p', { textContent: `${liste.length} kafeye birden fazla gidildi. Bu kafelerde bilgisayar sayısı ilk ziyarette ${a.toLocaleString('tr-TR')}, son ziyarette ${b.toLocaleString('tr-TR')}.` }),
    el('p', { className: 'rNot', textContent: 'Dönem seçiminden etkilenmez. Kafeler şehir ve ada göre eşleşir; farklı yazılmış adlar ayrı kafe sayılır.' }),
    el('div', { id: 'karsiSecim' }, sec('Kafe', 'kKafe', x.anahtar, liste.map(q => [q.anahtar, `${q.ad}, ${q.ziyaretler.length} ziyaret`]), v => { karsiKafe = v; karsiZiyaret = ''; }),
    ...(z.length > 2 ? [sec('İlk ziyaretle karşılaştırılacak ziyaret', 'kZiyaret', sonraki.id, z.slice(1).map((k, i) => [k.id, `${i + 2}. ziyaret, ${trTarih(k)}`]), v => { karsiZiyaret = v; })] : []))),
    el('div', { className: 'kart genis', id: 'degisenler' }, ...degisenListe(liste)),
    el('div', { className: 'kart', id: 'pcGrafik' }, el('h2', { textContent: 'Kafedeki bilgisayar sayısı' }), el('p', { className: 'rNot', textContent: x.ad }), el('p', { className: 'pcSonuc', textContent: pcSonuc }),
      el('p', { className: 'rNot', textContent: 'Her sütun bir ziyarettir. Üstündeki sayı, o gün kafede kaç bilgisayar olduğunu gösterir.' + (z.length > 4 ? ' Tarih için sütuna dokunun.' : '') }),
      ...sutunGrafik(pcVeri, [['sayi', '--g1']], v => v.yok ? `${v.ad}: bilgisayar sayısı yazılmamış` : `${v.ad}: ${v.sayi} bilgisayar`)),
    el('div', { className: 'kart', id: 'karsiAyrinti' }, el('h2', { textContent: x.ad }),
    el('p', { textContent: degisen.length ? `${degisen.length} bilgi değişmiş: ${degisen.map(s => s.ad.toLocaleLowerCase('tr')).join(', ')}.` : 'İki ziyaret arasında değişen bilgi yok.' }),
    el('table', { className: 'kTablo' },
      el('thead', {}, el('tr', {}, el('th', { scope: 'col', textContent: `İlk ziyaret, ${trTarih(z[0])}` }), el('th', { scope: 'col', textContent: `${z.indexOf(sonraki) + 1}. ziyaret, ${trTarih(sonraki)}` }))),
      ...satirlar.filter(s => s.ilk || s.sonra).map(s => el('tbody', {},
        el('tr', {}, el('th', { className: 'kAd', colSpan: 2, scope: 'rowgroup' }, s.ad, ...(s.degisti ? [el('span', { className: 'kFark', textContent: s.fark })] : []))),
        el('tr', {}, el('td', { textContent: s.ilk || '–' }), el('td', { textContent: s.sonra || '–' })))))));
}
// ---- Bulunulan yerin adresi (sonradan elle düzeltilebilir) ----
async function konumdanAdres() {
  const g = form.elements.adres, bilgi = m => { $('#konumBilgi').textContent = m; };
  let izin = await db.ayarOku('konumIzni');
  if (!izin) {
    izin = await sor('Adresi bulmak için bulunduğunuz konum OpenStreetMap harita hizmetine gönderilir. Kafe adı ve diğer bilgiler gönderilmez.', [['Kabul et, adresi bul', 'adres', 'ana'], ['Gönderme, yalnızca koordinat yaz', 'koordinat'], ['Vazgeç', '']]);
    if (!izin) return;
    if (izin === 'adres') await db.ayarYaz('konumIzni', izin);
  }
  const once = g.value, sahip = formKimlik, eskiYer = koordinatOku(once);   // internetsizken yazılmış koordinat o yerin adresine çevrilir
  if (once.trim() && !eskiYer && await sor('Adres alanı dolu. Bulunduğunuz yerin adresiyle değiştirilsin mi?', [['Değiştirme', ''], ['Değiştir', 'evet', 'ana']]) !== 'evet') return;
  $('#konum').disabled = true;
  try {
    if (!eskiYer) bilgi('Konum bulunuyor…');
    const k = eskiYer ?? await konumAl();
    let metin = koordinatYaz(k), not = 'Koordinat yazıldı.';
    if (izin === 'adres') {
      bilgi('Adres aranıyor…');
      try { metin = await adresBul(k); not = 'Adres yazıldı. Kontrol edin, yanlışsa elle düzeltin.'; }
      catch (e) { console.warn(e); not = 'Adres şu an bulunamadı, koordinat yazıldı. İnternet varken düğmeye tekrar basın ya da adresi elle yazın.'; }
    }
    if (formKimlik !== sahip) return bilgi('');
    if (g.value !== once) return bilgi('Siz adresi yazdığınız için değiştirilmedi. Bulunan: ' + metin);
    g.value = metin; taslakYaz();
    bilgi(not + (k.sapma > 100 ? ` Konum yaklaşık ${k.sapma} metre şaşabilir.` : ''));
  } catch (e) { bilgi(e.message); } finally { $('#konum').disabled = false; }
}
async function csvIndir() {
  const ad = `Kafe ziyaretleri ${bugun()}.csv`, d = new File([csv(sonRapor.secilen)], ad, { type: 'text/csv' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [d] })) {   // telefonda paylaş menüsü
    try { return await navigator.share({ files: [d] }); } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = el('a', { href: URL.createObjectURL(d), download: ad });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
}

function sayfa(ad) {
  for (const s of ['form', 'liste', 'rapor', 'ayar']) $('#s-' + s).hidden = s !== ad;
  document.documentElement.dataset.ekran = ad;      // rapor ekranı siyah zeminlidir
  document.querySelectorAll('nav button').forEach(b => b.dataset.sayfa === ad ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $('#baslik').textContent = ad === 'form' ? (acik ? 'Kaydı düzenle' : 'Yeni ziyaret') : { liste: 'Kayıtlar', rapor: 'Rapor', ayar: 'Ayarlar' }[ad];
  if (ad === 'ayar') modelGoster?.();
  if (ad === 'liste') { listele(); yeniVarMi(); }
  if (ad === 'rapor') raporGoster();
  if (ad === 'ayar' && yonetici) yonetimGoster(oturum, { sor, bildir });
  scrollTo(0, 0);
}
async function yenile() {
  kayitlar = (await db.tumKayitlar()).sort((a, b) => b.tarih.localeCompare(a.tarih) || (b.guncelleme ?? 0) - (a.guncelleme ?? 0));
  fotolar = await db.tumFotolar(); kafeGrupla(kayitlar);
  oneriler = onerileriKur(kayitlar, liste);
}
const agGoster = () => { $('#ag').textContent = navigator.onLine ? '' : 'İnternet yok, cihaza kaydediliyor'; };
const korumali = is => async (...a) => { try { await is(...a); } catch (e) { console.error(e); await sor('İşlem tamamlanamadı: ' + e.message, [['Tamam', '']]); } };

// ---- Başlat ----
const karisik = $('#surum')?.textContent !== window.SURUM && !sessionStorage.getItem('yenilendi');
if (karisik) { sessionStorage.setItem('yenilendi', '1'); location.reload(); }   // ekran ile kod farklı sürümden
else korumali(async () => {
  sessionStorage.removeItem('yenilendi');
  $('#deneme').hidden = !db.DENEME;
  oturum = await kapidanGec(); yonetici = oturum.rol === 'admin';
  document.querySelectorAll('[data-admin]').forEach(x => { x.hidden = !yonetici; });
  $('#kullaniciKart').hidden = !oturum.takimGizli; $('#hesapKart').hidden = !oturum.kisi;
  $('#hesapAd').textContent = `${oturum.gorunen ?? oturum.ad} (${yonetici ? 'yönetici' : 'kullanıcı'})`;
  $('#cikisYap').onclick = kilitle;   // yazılanlar ve bekleyen kayıtlar cihazda kalır
  $('#sifreAc').onclick = () => { $('#sifreKutu').hidden = !$('#sifreKutu').hidden; };
  $('#sifreKaydet').onclick = korumali(async () => {
    await sifreDegistir(oturum, $('#sEski').value, $('#sYeni').value, $('#sTekrar').value);
    for (const i of ['#sEski', '#sYeni', '#sTekrar']) $(i).value = '';
    $('#sifreKutu').hidden = true; bildir('Şifre değişti.');
  });
  liste = { ...HAZIR_LISTE, ...await db.ayarOku('liste') };
  seritli = await db.ayarOku('serit') ?? true;
  $('#serit').checked = seritli;
  $('#serit').onchange = korumali(async e => { seritli = e.target.checked; await db.ayarYaz('serit', seritli); });
  for (const i of ['#kamera', '#galeri']) $(i).onchange = korumali(async e => {
    const d = [...e.target.files]; e.target.value = '';
    if (d.length) await fotoEkle(d);
  });
  kisiAdi = yonetici ? await db.ayarOku('yapan') ?? oturum.gorunen ?? '' : oturum.gorunen ?? oturum.ad;
  form.elements.yapan.readOnly = !yonetici;
  await yenile();
  { const g = await db.ayarOku('gorulen'); if (g) gorulen = new Set(g); else if (kayitlar.length) await gorulenBasla(); }
  yerBagla();
  form.elements.telefon.addEventListener('change', e => { const t = telYaz(e.target.value); if (t !== e.target.value) { e.target.value = t; taslakYaz(); } });
  form.querySelectorAll('[data-oneri]').forEach(g => oneriBagla(g, g.dataset.oneri, 'coklu' in g.dataset));
  formAc();
  const t = await db.ayarOku('taslak');
  const tk = t?.id ? kayitlar.find(k => k.id === t.id) : null;
  if (t && (!t.id || tk)) {
    formAc(tk, t.kimlik);
    formDoldur({ ...t.v, yapan: t.v.yapan ?? form.elements.yapan.value }); yeniOnaylandi = !!t.onay; sayfa('form');
    if (doluMu()) bildir('Yarım kalan form geri getirildi.');
  }
  modelGoster = modelEkrani(() => ({ liste, oneriler }), async yeni => { await db.ayarYaz('liste', yeni); liste = yeni; await yenile(); });
  modelGoster();

  let kaydediliyor = false;
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (kaydediliyor) return;
    kaydediliyor = true;
    try { await korumali(kaydet)(); } finally { kaydediliyor = false; }
  });
  form.addEventListener('input', () => { taslakYaz(); });
  form.addEventListener('focusout', ayniKafeGoster);
  form.addEventListener('focusout', () => setTimeout(uyumGoster, 250));   // dokunulan düğme yerinden kaymasın
  $('#vazgec').onclick = korumali(async () => {
    fotoBekle();
    if (doluMu() && await sor('Yazdıklarınız silinsin mi?', [['Forma dön', ''], ['Sil', 'sil', 'tehlike']]) !== 'sil') return;
    const eski = acik;
    if (!eski) { await db.fotoSahibi(formKimlik, null); await yenile(); }
    await taslakSil(); formAc(); sayfa(eski ? 'liste' : 'form');
  });
  $('#sil').onclick = korumali(async () => {
    fotoBekle();
    if (await sor(`${acik.kafe} kaydı bu cihazdan silinsin mi?`, [['Vazgeç', ''], ['Kaydı sil', 'sil', 'tehlike']]) !== 'sil') return;
    await db.kayitSil(acik.id); await db.fotoSahibi(acik.id, null); await taslakSil(); await yenile(); formAc(); sayfa('liste'); bildir('Kayıt silindi.');
  });
  document.querySelectorAll('nav button').forEach(b => { b.onclick = () => sayfa(b.dataset.sayfa); });
  $('#konum').onclick = korumali(konumdanAdres);
  $('#guncelle').onclick = async () => {
    const yaz = m => { $('#guncelBilgi').textContent = m; };
    try {
      fotoBekle(); yaz('Denetleniyor…');
      const r = await navigator.serviceWorker?.getRegistration();
      if (!r) return yaz('Bu tarayıcıda otomatik güncelleme yok. Sayfayı yenileyin.');
      await r.update();
      const y = r.installing ?? r.waiting;
      if (!y) return yaz('En güncel sürümü kullanıyorsunuz.');
      yaz('Yeni sürüm yükleniyor…');
      await new Promise((tamam, hata) => { const bak = () => { if (y.state === 'activated') tamam(); if (y.state === 'redundant') hata(new Error('yükleme yarım kaldı')); }; y.addEventListener('statechange', bak); bak(); setTimeout(() => hata(new Error('zaman aşımı')), 30000); });
      location.reload();   // yazılanlar taslakta durur
    } catch (e) { console.warn(e); yaz('Güncellenemedi. İnterneti kontrol edip tekrar deneyin. (' + e.message + ')'); }
  };
  $('#haritaAc').onclick = e => {   // yalnızca adres alanındaki yazı gider
    const a = form.elements.adres.value.trim().replace(/\s+/g, ' ');
    if (!a) { e.preventDefault(); $('#konumBilgi').textContent = 'Önce adresi yazın.'; return; }
    e.currentTarget.href = 'https://www.google.com/maps/search/?' + new URLSearchParams({ api: 1, query: a });
  };
  $('#yeniZiyaret').onclick = korumali(async () => { fotoBekle(); yeniZiyareteCevir(formOku()); bildir('Yeni ziyaret başladı. Değişenleri güncelleyin.'); });
  $('#karsiAc').onclick = () => {
    karsiKafe = kafeAnahtari(acik); karsiZiyaret = acik.id; $('#rIl').value = '';
    bolum = 'karsi'; sayfa('rapor');
  };
  $('#ara').oninput = listele;
  document.querySelectorAll('.sekme button').forEach(b => { b.onclick = () => bolumAc(b.dataset.bolum); });
  hedef = await db.ayarOku('hedef') ?? 0;
  for (const i of ['#rDonem', '#rIl', '#rBas', '#rSon']) $(i).onchange = raporGoster;
  $('#rYazdir').onclick = () => print();
  $('#rCsv').onclick = korumali(csvIndir);
  $('#excel').onchange = async e => {
    const [d] = e.target.files;
    if (!d) return;
    try {
      const satirlar = await excelOku(await d.arrayBuffer());
      await db.exceldenYenile(satirlar); await yenile();
      const metinTarih = satirlar.filter(s => s.tarihMetin);
      $('#excelSonuc').textContent = `${satirlar.length} kayıt alındı.` + (metinTarih.length ? ` Tarihi metin olarak yazılmış satır: ${metinTarih.map(s => s.satir).join(', ')}.` : '');
    } catch (h) { $('#excelSonuc').textContent = 'Dosya okunamadı: ' + h.message; }
    e.target.value = '';
  };
  $('#gonder').onclick = () => senkronla();
  const kodAc = adres => { $('#dbxAc').href = adres; $('#kodKutu').hidden = false; durumGoster(); };
  $('#baglan').onclick = korumali(async () => kodAc(await dbx.girisBaslat()));
  $('#kodGonder').onclick = korumali(async () => {
    if (!$('#kod').value.trim()) throw new Error('Kod boş.');
    await dbx.girisTamamla($('#kod').value);
    $('#kod').value = ''; $('#kodKutu').hidden = true; bagli = true; durumGoster();
    bildir('Dropbox bağlandı.'); await senkronla();
  });
  $('#cikis').onclick = korumali(async () => {
    if (await sor('Dropbox bağlantısı kesilsin mi? Kayıtlar bu cihazda kalır.', [['Vazgeç', ''], ['Bağlantıyı kes', 'kes', 'tehlike']]) !== 'kes') return;
    await dbx.cikis(); oturumIzni(null); bagli = dosyaYok = false; durumGoster();
  });
  const ilkYukle = async (buf, sorulsunMu) => {
    const yaz = m => { $('#yuklemeSonuc').textContent = m; };
    try {
      yaz('Dosya okunuyor…');
      const n = (await excelOku(buf)).length;
      if (sorulsunMu && await sor(`"${sorulsunMu}" (${n} kayıt) Dropbox’a yüklensin mi?`, [['Vazgeç', ''], ['Yükle', 'yukle', 'ana']]) !== 'yukle') return yaz('Yükleme iptal edildi.');
      yaz('Yükleniyor…');
      // Dosya zaten oradaysa (önceki yanıt kaybolduysa) üzerine yazılmaz, olan kullanılır
      try { await dbx.excelDepo.ilkYukleme(buf); } catch (e) { if (!(e instanceof DosyaDegisti)) throw e; }
      yaz('Dosya Dropbox’a yüklendi.');
      senkronla();
    } catch (e) { console.warn(e); yaz('Yüklenemedi: ' + (e instanceof TypeError ? 'internet bağlantısı kurulamadı.' : e.message)); }
  };
  $('#ilkExcel').onchange = async e => {
    const [d] = e.target.files;
    if (!d) return;
    const buf = await d.arrayBuffer(); e.target.value = '';
    await ilkYukle(buf, d.name);
  };
  $('#denemeYukle').hidden = !db.DENEME;
  $('#denemeYukle').onclick = async () => {
    const y = await fetch('deneme.xlsx').catch(() => null);
    if (!y?.ok) { $('#yuklemeSonuc').textContent = 'Deneme dosyası açılamadı. Siyah pencere açık mı?'; return; }
    await ilkYukle(await y.arrayBuffer());
  };
  addEventListener('online', () => senkronla());
  setInterval(yeniVarMi, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) senkronla(); });
  addEventListener('online', agGoster); addEventListener('offline', agGoster); agGoster();
  if (db.DENEME) document.title = 'DENEME - Kafe Ziyaret';
  bagli = await dbx.bagliMi();
  const yarimGiris = yonetici && !bagli && await dbx.girisAdresi();   // kod alınırken uygulama yeniden açıldıysa
  if (yarimGiris) kodAc(yarimGiris);
  durumGoster();
  document.body.dataset.hazir = '1'; sessionStorage.removeItem('yukleme');
  // Yeni sürüm gelince yenile. Yazılan bir şey varsa bekle, sonraki açılışta geçilir.
  window.yeniSurum = () => {
    if (!doluMu() && !hazirlanan && !surer && !$('#dlg').open) location.reload();
    else bildir('Yeni sürüm hazır. Uygulamayı kapatıp açınca gelir, yazdıklarınız silinmez.');
  };
  senkronla();
})();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(console.error);
}
