import { KATALOG } from './katalog.js';
import { ILLER } from './iller.js';
// Yazım farklarını birleştiren öneri mantığı. Kayıtlardaki metinleri değiştirmez.
export const anahtar = s => String(s ?? '').replace(/[ıİ]/g, 'i').toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

const bosluk = s => s.replace(/\s+/g, ' ').trim();
const EK = { ti: 'Ti', super: 'Super', xt: 'XT' };
export const guzelEkran = s => bosluk(s.replace(/(RTX|GTX|RX|GT)\s*-?\s*(\d{3,4})\s*(T[Iİıi]|SUPER|XT)?(?![a-z0-9])/gi,
  (_, seri, no, ek) => ` ${seri.toUpperCase()} ${no}${ek ? ' ' + EK[anahtar(ek)] : ''} `));

// Serbest yazılmış eski metinlerden tek tek modelleri çıkarır.
const MARKA = { asus: 'Asus', msi: 'MSI', gigabyte: 'Gigabyte', zotac: 'Zotac', inno3d: 'Inno3D', inno: 'Inno3D', galax: 'Galax', palit: 'Palit',
  aoc: 'AOC', benq: 'BenQ', samsung: 'Samsung', lg: 'LG', dell: 'Dell', monster: 'Monster', viewsonic: 'ViewSonic', wiewsonic: 'ViewSonic', acer: 'Acer',
  gamepower: 'GamePower', gameboster: 'GameBooster', gamebooster: 'GameBooster', zowie: 'Zowie', hp: 'HP', philips: 'Philips' };
const M = '(?:\\b(inno\\s?3d|' + Object.keys(MARKA).join('|') + ')\\s*-?\\s*)?';
const KALIP = {
  ekran: new RegExp(M + '((?:(?:rog|strix|stirx|dual|tuf|prime)\\s+)*)(rtx|gtx|rx|gt)\\s*-?\\s*(\\d{3,4})(?:\\s*(ti|super|xt)(?![a-z0-9]))?', 'gi'),
  anakart: new RegExp(M + '(prime\\s+)?(ex[-\\s]?)?\\b([abhxz]\\d{3}m?)(?:[-\\s]?(k|a|r|e|c|v\\d|gaming|plus)(?![a-z0-9]))?', 'gi'),
  monitor: new RegExp(M + "(?:\\b([a-z]{2}\\d{2,3}[a-z]{1,4}\\d?[a-z]?)\\b|(?:\\b(2[4-9]|3[0-4])\\b['\"\\s]*(?:curved\\s*)?(?:1\\s*ms\\s*)?)?(\\d{3})\\s*hz)", 'gi'),
};
const marka = m => m ? MARKA[anahtar(m)] + ' ' : '';
const YAZ = {
  ekran: ([, m, seri, tur, no, ek]) => marka(m) + (/dual/i.test(seri) ? 'Dual ' : /sti?rix|stirx/i.test(seri) ? 'Strix ' : '') + tur.toUpperCase() + ' ' + no + (ek ? ' ' + EK[ek.toLowerCase()] : ''),
  anakart: ([, m, prime, ex, no, ek]) => marka(m) + (prime ? 'Prime ' : '') + (ex ? 'EX-' : '') + no.toUpperCase() + (ek ? '-' + (ek.length > 2 ? ek[0].toUpperCase() + ek.slice(1).toLowerCase() : ek.toUpperCase()) : ''),
  monitor: ([, m, kod, boy, hz]) => kod ? marka(m) + kod.toUpperCase() : m ? marka(m) + (boy ? boy + ' ' : '') + hz + 'Hz' : '',
};
export function modelleriAyir(metin, tur) {
  if (!KALIP[tur]) return String(metin ?? '').split(/[,;\n]/).map(p => bosluk(p.replace(/\s\d+\s*adet\s*$/i, ''))).filter(Boolean);   // klavye, mouse
  const duz = String(metin ?? '').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return [...duz.matchAll(KALIP[tur])].map(YAZ[tur]).filter(Boolean);
}
export const firmalariAyir = m => String(m ?? '').split(/[\\/,;\n]|\s-\s|\sve\s/).map(bosluk)
  .filter(p => p.length >= 2 && p.split(' ').length <= 3 && !/\.$|internet|ikinci el|al[ıi]yor|yap[ıi]yor|bak[ıi]yor|al[ıi]m/i.test(p));

export { ILLER };

export const HAZIR_LISTE = {
  monitor: ['Asus VG279QM', 'Asus VG259QM', 'Asus XG27VQ', 'AOC 27 240Hz', 'AOC 24 165Hz', 'BenQ 27 240Hz', 'Samsung 27 240Hz'],
  anakart: ['Asus H310M-K', 'Asus H510M-K', 'Asus H610M-K', 'Asus B650M-K', 'Asus B650M-R', 'Asus Prime B450M-K', 'Asus Prime B760M-K'],
  ekran: ['GTX 1050 Ti', 'GTX 1060', 'GTX 1650', 'GTX 1660 Super', 'RTX 2060', 'RTX 3050', 'RTX 3060', 'RTX 3060 Ti', 'RTX 3070', 'RTX 4060', 'RTX 4060 Ti', 'RTX 4070', 'RTX 5060', 'RTX 5060 Ti', 'RTX 5070'],
  klavye: ['Logitech G213', 'Logitech G413', 'HyperX Alloy Core', 'HyperX Alloy Origins', 'SteelSeries Apex 3', 'Razer Cynosa', 'Razer BlackWidow', 'Asus TUF Gaming K1', 'Asus ROG Strix Scope'],
  mouse: ['Logitech G102', 'Logitech G203', 'Logitech G Pro', 'Razer DeathAdder Essential', 'Razer Viper', 'SteelSeries Rival 3', 'HyperX Pulsefire Core', 'Zowie EC2', 'Asus TUF Gaming M3'],
  firmalar: [],
};

let katalogKumesi;
const katalogAdlari = t => Array.isArray(KATALOG[t]) ? KATALOG[t] : Object.entries(KATALOG[t] ?? {}).flatMap(([b, l]) => l.map(m => b + ' ' + m));
export const katalogdaMi = (ad, tur) => (katalogKumesi ??= Object.fromEntries(Object.keys(KATALOG).map(t => [t, new Set(katalogAdlari(t).map(anahtar))])))[tur]?.has(anahtar(ad)) ?? false;
export function onerileriKur(kayitlar, liste) {
  for (const t in yazilanMarka) { yazilanMarka[t].clear(); for (const b of liste.markalar?.[t] ?? []) yazilanMarka[t].add(b); }
  const topla = (hazir, eskiler) => {
    const m = new Map();
    for (const t of hazir) if (anahtar(t)) m.set(anahtar(t), { metin: bosluk(t), sayi: 0 });
    const yazimlar = new Map();
    for (const t of eskiler) {
      const a = anahtar(t);
      if (!a) continue;
      if (!m.has(a)) { m.set(a, { metin: t, sayi: 0 }); yazimlar.set(a, new Map()); }
      m.get(a).sayi++;
      const y = yazimlar.get(a);
      if (y) {                       // listede yoksa en çok kullanılan yazım gösterilir
        y.set(t, (y.get(t) ?? 0) + 1);
        m.get(a).metin = [...y].sort((p, q) => q[1] - p[1])[0][0];
      }
    }
    return [...m].map(([a, o]) => ({ a, ...o }));
  };
  for (const t in yazilanMarka) for (const k of kayitlar) for (const s of k.satirlar?.[t] ?? []) if (s.marka) yazilanMarka[t].add(bosluk(s.marka));
  for (const t in yazilanMarka) for (const k of kayitlar) for (const x of String(k[t + 'Marka'] ?? '').split(',')) if (x.trim()) yazilanMarka[t].add(bosluk(x));
  const markalar = Object.fromEntries(Object.keys(MARKALAR).map(t => ['marka_' + t, topla([...MARKALAR[t], ...(liste.markalar?.[t] ?? [])], kayitlar.flatMap(k => modeller(k, t).map(m => markaAyir(m, t).marka)))]));
  const o = { ...markalar, ...modelOneri() };
  for (const t in KATALOG) {                       // katalog en sona; aynı model ("Asus Prime B650M-R" / "Asus B650M-R") ikinci kez çıkmaz
    const sade = m => anahtar(t === 'anakart' ? m.replace(/\bprime\b/i, '') : m), var_ = new Set(o[t].map(x => sade(x.metin)));
    const yeni = katalogAdlari(t);
    o[t].push(...yeni.filter(m => !var_.has(sade(m))).map((m, i) => ({ a: anahtar(m), metin: m, sayi: 0, katalog: i + 1 })));
  }
  return o;
  function modeller(k, ad) {
    if (ad === 'diger') return (k.satirlar?.diger ?? []).map(s => tamAd({ ...s, urun: '' })).filter(Boolean);
    return k.satirlar?.[ad]?.map(tamAd) ?? modelleriAyir(k[ad], ad); }
  function modelOneri() { return {
    monitor: topla(liste.monitor, kayitlar.flatMap(k => modeller(k, 'monitor'))),
    anakart: topla(liste.anakart, kayitlar.flatMap(k => modeller(k, 'anakart'))),
    ekran: topla(liste.ekran.map(guzelEkran), kayitlar.flatMap(k => modeller(k, 'ekran')).map(guzelEkran)),
    urun: topla(URUNLER, kayitlar.flatMap(k => (k.satirlar?.diger ?? []).map(s => s.urun ?? ''))),
    diger: topla(liste.diger ?? [], kayitlar.flatMap(k => modeller(k, 'diger'))),
    klavye: topla(liste.klavye, kayitlar.flatMap(k => modeller(k, 'klavye'))),
    mouse: topla(liste.mouse, kayitlar.flatMap(k => modeller(k, 'mouse'))),
    firmalar: topla(liste.firmalar, kayitlar.flatMap(k => firmalariAyir(k.firmalar))),
  }; }
}

export function oneriAra(liste, yazi, adet = 12) {
  const a = anahtar(yazi);
  return liste.filter(o => o.a.includes(a))
    .sort((p, q) => ((q.sayi > 0) - (p.sayi > 0)) || (q.a.startsWith(a) - p.a.startsWith(a)) || q.sayi - p.sayi || (p.katalog ?? 0) - (q.katalog ?? 0) || p.metin.localeCompare(q.metin, 'tr'))
    .slice(0, adet);
}

// Excel'de tek hücrede durur: "Asus VG279QM 20 adet"
/* Telefon: 5063814565, 0506 381 45 65, +90 506... -> "506 381 45 65". İki numara yan yana olabilir.
   10 haneli Türkiye numarası olarak anlaşılmayan yazı olduğu gibi kalır. */
export function telYaz(metin) {
  const m = bosluk(String(metin ?? '')), tek = p => {
    if (/[^\d\s()+.-]/.test(p)) return null;
    const r = p.replace(/\D/g, '').replace(/^(?:0090|90(?=\d{10}$)|0)/, '');
    return /^[2-58]\d{9}$/.test(r) ? r.replace(/^(\d{3})(\d{3})(\d{2})(\d{2})$/, '$1 $2 $3 $4') : null;
  };
  const biri = tek(m); if (biri) return biri;
  const p = m.split(/(\s-\s|\s?[,;\/]\s?)/), y = p.map((x, i) => i % 2 ? x : tek(x));
  return p.length > 1 && y.every(Boolean) ? y.join('') : m;
}
export const tamAd = s => [s.urun, s.marka, s.model].filter(Boolean).join(' ');
export const birlestir = satirlar => satirlar.map(s => s.adet ? `${tamAd(s)} ${s.adet} adet` : tamAd(s)).join(', ');

// Formdaki marka önerileri; listede olmayan marka da yazılabilir ve sonra önerilir
const MARKALAR = {
  monitor: ['Asus', 'AOC', 'BenQ', 'Samsung', 'LG', 'MSI', 'Dell', 'Acer', 'ViewSonic', 'Philips', 'Gigabyte', 'GamePower', 'GameBooster', 'Zowie', 'Monster', 'HP', 'Rampage', 'Lenovo', 'Casper', 'Corsair', 'KTC'],
  anakart: ['Asus', 'MSI', 'Gigabyte', 'ASRock', 'Biostar', 'Colorful', 'NZXT', 'Esonic', 'Turbox'],
  ekran: ['Asus', 'MSI', 'Gigabyte', 'Zotac', 'Palit', 'Inno3D', 'Galax', 'PNY', 'Gainward', 'Sapphire', 'XFX', 'PowerColor', 'Colorful', 'EVGA', 'ASRock', 'Sparkle', 'Intel'],
  klavye: ['Logitech', 'Razer', 'HyperX', 'SteelSeries', 'Asus', 'Corsair', 'Redragon', 'Rampage', 'Everest', 'Bloody', 'A4Tech', 'MSI', 'Gigabyte', 'GamePower', 'GameBooster', 'Kingston', 'Monster'],
  mouse: ['Logitech', 'Razer', 'HyperX', 'SteelSeries', 'Zowie', 'Asus', 'Corsair', 'Redragon', 'Rampage', 'Everest', 'Bloody', 'A4Tech', 'MSI', 'Gigabyte', 'GamePower', 'GameBooster', 'Kingston', 'Monster'],
  diger: ['HyperX', 'Logitech', 'Razer', 'SteelSeries', 'Corsair', 'Asus', 'MSI', 'Kingston', 'Intel', 'AMD', 'Samsung', 'Cooler Master', 'Rampage', 'Everest', 'GamePower', 'GameBooster'],
};
const NV = /^(RTX|GTX|GT) /, AMD = /^(RX|R9|R7|HD) /;
const YONGA = { zotac: NV, palit: NV, inno3d: NV, galax: NV, pny: NV, gainward: NV, evga: NV, sapphire: AMD, xfx: AMD, powercolor: AMD, intel: /^Arc / };
const URUNLER = ['Kulaklık', 'Mouse pad', 'Oyuncu koltuğu', 'Masa', 'Kasa', 'Güç kaynağı', 'İşlemci', 'RAM', 'SSD', 'Soğutucu', 'Mikrofon', 'Kamera'];
const yazilanMarka = Object.fromEntries(Object.keys(MARKALAR).map(t => [t, new Set()]));
export function markaAyir(metin, tur) {
  const m = bosluk(String(metin ?? '')), a = m.replace(/[ıİ]/g, 'i').toLowerCase();
  const b = [...MARKALAR[tur], ...yazilanMarka[tur]].sort((x, y) => y.length - x.length)
    .find(x => { const k = x.replace(/[ıİ]/g, 'i').toLowerCase(); return a === k || a.startsWith(k + ' '); });
  return b ? { marka: m.slice(0, b.length), model: m.slice(b.length).trim() } : { marka: '', model: m };
}
// "Kulaklık HyperX Cloud II" -> ürün + marka + model. markalar: kaydın marka sütunundaki adlar
function parcala(ad, tur, markalar) {
  const kucuk = x => x.replace(/[ıİ]/g, 'i').toLowerCase(), a = kucuk(ad);
  if (tur === 'diger') {
    for (const b of [...markalar, ...MARKALAR.diger]) { const i = (' ' + a + ' ').indexOf(' ' + kucuk(b) + ' '); if (i > 0) return { urun: ad.slice(0, i - 1).trim(), marka: ad.slice(i, i + b.length), model: ad.slice(i + b.length).trim() }; }
    const u = URUNLER.find(x => a.startsWith(kucuk(x) + ' '));
    return u ? { urun: ad.slice(0, u.length), marka: '', model: ad.slice(u.length).trim() } : { urun: ad, marka: '', model: '' };
  }
  const b = markalar.find(x => a === kucuk(x) || a.startsWith(kucuk(x) + ' '));
  return b ? { marka: ad.slice(0, b.length), model: ad.slice(b.length).trim() } : markaAyir(ad, tur);
}
/* Excel'den gelen metni forma ayrı kutular olarak koyar. Yalnızca belirsizlik yoksa: satırlar geri birleştirilince
   metin harfi harfine aynı olmalı ve her parçada tek ürün bulunmalı. Aksi hâlde null. */
export function satirlaraAyir(metin, tur, markaMetni = '') {
  const t = String(metin ?? '').trim(), markalar = String(markaMetni ?? '').split(',').map(bosluk).filter(Boolean);
  if (!t.trim()) return null;
  const s = t.split(', ').map(p => { const e = p.match(/^(.+?)(?: (\d+) adet)?$/); return e && { ...parcala(e[1], tur, markalar), adet: e[2] ?? '' }; });
  const net = s.every(x => x && !/adet|[;\n*]|\s-|-\s|\sve\s|karış/i.test(tamAd(x)) && (!KALIP[tur] || modelleriAyir(tamAd(x), tur).length <= 1) && (tur !== 'ekran' || (x.model.match(/\d{3,4}/g) ?? []).length <= 1)
    && (tur === 'diger' || !markaAyir(x.model, tur).marka) && [...new Set(MARKALAR[tur].filter(b => new RegExp('(^|[^a-z])' + b.toLowerCase() + '(?![a-z])').test(tamAd(x).replace(/[ıİ]/g, 'i').toLowerCase())))].length <= (x.marka || tur === 'diger' ? 1 : 0));
  return net && birlestir(s) === t ? s : null;
}
/* Karışık yazılmış eski metin için ÖNERİ (kişi kontrol eder): "Asus 280HZ 21 ADET- Benq 360 HZ 15 Adet" */
export function karisikAyir(metin, tur) {
  const ham = String(metin ?? '');
  const bitir = satirlar => {          // metinde geçip satırlara yerleştirilemeyen marka ve adetler kişiye gösterilir
    const v = new Set(satirlar.map(x => anahtar(x.marka))), a = satirlar.map(x => x.adet);
    const adet = [...ham.matchAll(/(\d+)\s*adet/gi)].map(m => m[1]).filter(n => { const i = a.indexOf(n); if (i >= 0) a.splice(i, 1); return i < 0; });
    return { satirlar, kalan: [...markalariBul({ [tur]: ham }, tur).filter(x => !v.has(anahtar(x))), ...adet.map(n => n + ' adet')] };
  };
  if (!KALIP[tur]) return bitir(ham.split(/[,;\n]/).map(p => { const e = p.match(/^(.*?)\s*(\d+)\s*adet\s*$/i); return { ...parcala(bosluk(e ? e[1] : p), tur, []), adet: e?.[2] ?? '' }; }).filter(s => tamAd(s)));
  const duz = ham.replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, ''), b = [];
  for (const m of duz.matchAll(KALIP[tur])) {
    let ad = YAZ[tur](m);
    if (!ad && tur === 'monitor' && m[4]) ad = (m[3] ? m[3] + ' ' : '') + m[4] + 'Hz';        // markası yazılmamış ekran
    const o = b.at(-1);                                                   // "PG248QP 540Hz": aynı monitörün iki özelliği
    if (o && tur === 'monitor' && m[4] && !m[1] && o.kod && /^[\s('"]*$/.test(duz.slice(o.son, m.index))) { o.model += ' ' + ad; o.son = m.index + m[0].length; continue; }
    if (ad) { const x = markaAyir(ad, tur); b.push({ marka: x.marka, model: x.model, bas: m.index, son: m.index + m[0].length, kod: !!m[2] && tur === 'monitor' }); }
  }
  const adetler = [...duz.matchAll(/(\d+)\s*adet/gi)], once = adetler.length > 0 && b.length > 0 && adetler[0].index < b[0].bas;   // "20 adet VG279QM" düzeni
  // Marka yalnızca tek ve bitişikse verilir; "Asus ve MSI RTX 4060" gibi belirsizlerde boş kalır
  const adlar = [...new Set([...MARKALAR[tur], ...Object.values(MARKA)])].map(x => x.toLowerCase()).concat('wiewsonic', 'gameboster', 'inno 3d', 'inno');
  const gecen = [...duz.toLowerCase().matchAll(new RegExp('(?<![a-z0-9])(' + adlar.sort((x, y) => y.length - x.length).join('|') + ')(?![a-z])', 'g'))];
  const ad = m => MARKA[anahtar(m[1])] ?? MARKALAR[tur].find(x => anahtar(x) === anahtar(m[1])) ?? '';
  const aradaki = (p, q) => gecen.filter(m => m.index >= p && m.index < q);
  return bitir(b.map((x, i) => {
    const bas = b[i - 1]?.son ?? 0, son = b[i + 1]?.bas ?? duz.length;
    const a = (once ? duz.slice(bas, x.bas) : duz.slice(x.son, son)).match(/(\d+)\s*adet/i), onde = aradaki(bas, x.bas), arkada = aradaki(x.son, son);
    let marka = x.marka;
    if (marka && onde.length && (!b[i - 1] || b[i - 1].marka)) marka = '';
    else if (!marka && onde.length === 1 && !b[i - 1]) marka = ad(onde[0]);
    else if (!marka && !onde.length && arkada.length === 1 && (!b[i + 1] || b[i + 1].marka) && /^[\s.]*$/.test(duz.slice(x.son, arkada[0].index)) && !/^\s*\d/.test(duz.slice(arkada[0].index + arkada[0][0].length))) marka = ad(arkada[0]);
    return { marka, model: x.model, adet: a?.[1] ?? '' };
  }));
}
// Bir kaydın o gruptaki markaları (Excel'deki marka sütunu ve rapor)
const listeMarka = Object.fromEntries(Object.entries(MARKALAR).map(([t, l]) => [t, new Map(l.map(x => [anahtar(x), x]))]));
export function markalariBul(k, tur) {
  const m = new Map(), ekle = x => { const a = anahtar(x); if (a && !m.has(a)) m.set(a, listeMarka[tur].get(a) ?? bosluk(x)); };
  const s = k.satirlar?.[tur];
  if (s && birlestir(s) === k[tur]) { s.forEach(x => ekle(x.marka ?? markaAyir(x.model, tur).marka)); return [...m.values()]; }
  String(k[tur + 'Marka'] ?? '').split(',').forEach(ekle);
  if (tur !== 'diger') for (const p of modelleriAyir(k[tur], tur)) ekle(markaAyir(p, tur).marka);
  // Eski serbest metinde marka modelden sonra da yazılmış olabilir: "RTX 4060 Asus"
  const duz = String(k[tur] ?? '').replace(/[ıİ]/g, 'i').toLowerCase();
  for (const x of [...MARKALAR[tur], ...yazilanMarka[tur]]) {
    const y = x.replace(/[ıİ]/g, 'i').toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp('(^|[^a-zçğöşü0-9])' + y + '(?![a-zçğöşü])').test(duz)) ekle(x);
  }
  return [...m.values()];
}
// Donanım adetleri bilgisayar sayısını tutuyor mu? Adedi yazılmamış satır varsa yalnızca fazlalık kesin söylenebilir.
export function adetFarki(pc, { eski = '', satirlar = [] } = {}) {
  const n = parseInt(pc, 10);
  if (!n) return null;
  const e = eski.split(/,\s+/).map(x => x.trim()).filter(Boolean).map(x => x.match(/^(.+?) (\d+) adet$/));
  if (e.some(x => !x || /\d+\s*adet/i.test(x[1]))) return null;   // eski serbest metin: adet güvenle okunamaz
  const adet = [...e.map(x => x[2]), ...satirlar.map(s => s.adet)], toplam = adet.reduce((t, a) => t + (parseInt(a, 10) || 0), 0);
  if (!toplam || toplam === n || (toplam < n && adet.some(a => !a))) return null;
  return { toplam, pc: n, fark: toplam - n };
}
// Marka seçiliyse yalnızca o markanın (ve markasız yazılmış) modelleri, markası tekrarlanmadan
export function modelOnerileri(liste, marka, tur) {
  if (!anahtar(marka)) return liste;
  const yonga = tur === 'ekran' && YONGA[anahtar(marka)];      // Zotac RX, Sapphire RTX üretmez
  const s = new Map();
  for (const o of liste) {
    const x = markaAyir(o.metin, tur), a = anahtar(x.model);
    if (!o.sayi && yonga && !yonga.test(x.model)) continue;
    if (!a || (x.marka && anahtar(x.marka) !== anahtar(marka))) continue;
    const e = s.get(a);
    if (e) e.sayi += o.sayi; else s.set(a, { a, metin: x.model, sayi: o.sayi, katalog: o.katalog });
  }
  return [...s.values()];
}
