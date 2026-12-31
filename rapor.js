// Rapor hesapları. Kayıtları değiştirmez, internetsiz çalışır.
import { anahtar, ILLER, modelleriAyir, firmalariAyir, guzelEkran } from './oneri.js';

const IL_ANAHTAR = new Map(ILLER.map(i => [anahtar(i), i]));
function birHarfFarkli(a, b) {                       // "Kastomonu" -> "Kastamonu"
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = a.length - 1, k = b.length - 1;
  while (i < a.length && a[i] === b[i]) i++;
  while (j >= i && k >= i && a[j] === b[k]) { j--; k--; }
  return j - i < 1 && k - i < 1;
}
export function ilBul(sehir) {
  const p = String(sehir).split(/[\s\\/,-]+/).map(anahtar).filter(Boolean);
  for (const x of p) if (IL_ANAHTAR.has(x)) return IL_ANAHTAR.get(x);
  for (const x of p) if (x.length >= 7) for (const [a, il] of IL_ANAHTAR) if (a.length >= 7 && birHarfFarkli(x, a)) return il;
  return String(sehir).replace(/\s+/g, ' ').trim() || 'Belirtilmemiş';
}
export const kafeAnahtari = k => anahtar(k.sehir) + '|' + anahtar(k.kafe);

// Marka farkını birleştirir: "Asus RTX 3060 Ti" ve "MSI RTX3060TI" -> "RTX 3060 Ti"
const CIP = /(RTX|GTX|RX|GT) \d{3,4}(?: (?:Ti|Super|XT))?/;
const KART = /(?:EX-)?[ABHXZ]\d{3}M?(?:-[A-Za-z0-9]+)?/;
const sade = { ekran: m => m.match(CIP)?.[0] ?? m, anakart: m => m.match(KART)?.[0] ?? m, monitor: m => m };
function modeller(k, tur) {
  const m = new Map(), metin = String(k[tur] ?? ''), parcalar = metin.split(/,\s+/).filter(Boolean);
  const kesin = parcalar.map(p => p.match(/^(.+?) (\d+) adet$/));
  // Adet yalnızca "Model 20 adet, Model 10 adet" biçimi belirsizlik bırakmıyorsa toplanır
  const adetli = parcalar.length > 0 && kesin.every(e => e && modelleriAyir(e[1], tur).length <= 1 && !/\d+\s*adet/i.test(e[1]));
  const ekle = (ad, adet) => { const a = anahtar(ad); if (!a) return; const o = m.get(a) ?? { ad, adet: null }; if (adet != null) o.adet = (o.adet ?? 0) + adet; m.set(a, o); };
  if (adetli) for (const e of kesin) ekle(sade[tur](modelleriAyir(e[1], tur)[0] ?? (tur === 'ekran' ? guzelEkran(e[1]) : e[1])), +e[2]);
  else for (const x of modelleriAyir(metin, tur)) ekle(sade[tur](x));
  return m;
}

export function raporla(kayitlar, { bas = '', son = '', il = '' } = {}) {
  const ildeki = kayitlar.filter(k => !il || ilBul(k.sehir) === il);
  const secilen = ildeki.filter(k => (!bas && !son) || (k.tarih && (!bas || k.tarih >= bas) && (!son || k.tarih <= son)));
  const sonuncu = liste => {
    const m = new Map();
    for (const k of liste) { const a = kafeAnahtari(k), e = m.get(a); if (!e || k.tarih > e.tarih || (k.tarih === e.tarih && +k.siraNo > +e.siraNo)) m.set(a, k); }
    return [...m.values()];
  };
  const kafeler = sonuncu(secilen), pc = l => l.reduce((t, k) => t + (parseInt(k.pc, 10) || 0), 0);
  const iller = new Map(), aylar = new Map(), firma = new Map();
  for (const k of secilen) { const i = ilBul(k.sehir); (iller.get(i) ?? iller.set(i, []).get(i)).push(k); if (k.tarih) aylar.set(k.tarih.slice(0, 7), (aylar.get(k.tarih.slice(0, 7)) ?? 0) + 1); }
  for (const k of kafeler) for (const f of new Map(firmalariAyir(k.firmalar).map(f => [anahtar(f), f])).entries()) { const o = firma.get(f[0]) ?? { ad: f[1], sayi: 0 }; o.sayi++; firma.set(f[0], o); }
  const sirala = l => l.sort((a, b) => b.sayi - a.sayi || a.ad.localeCompare(b.ad, 'tr'));
  const donanim = tur => {
    const m = new Map();
    for (const k of kafeler) for (const [a, o] of modeller(k, tur)) { const t = m.get(a) ?? { ad: o.ad, sayi: 0, adet: null }; t.sayi++; if (o.adet != null) t.adet = (t.adet ?? 0) + o.adet; m.set(a, t); }
    return sirala([...m.values()]);
  };
  return {
    secilen, ziyaret: secilen.length, kafe: kafeler.length, il: iller.size, pc: pc(kafeler), tarihsiz: secilen.filter(k => !k.tarih).length,
    iller: sirala([...iller].map(([ad, l]) => { const s = sonuncu(l); return { ad, sayi: l.length, kafe: s.length, pc: pc(s) }; })),
    aylar: [...aylar].sort().map(([a, sayi]) => ({ ad: new Date(a + '-15T12:00').toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' }), sayi })),
    ekran: donanim('ekran'), anakart: donanim('anakart'), monitor: donanim('monitor'), firmalar: sirala([...firma.values()]),
    eskiler: sonuncu(ildeki).filter(k => k.tarih).sort((a, b) => a.tarih.localeCompare(b.tarih)).slice(0, 10),
  };
}

export function csv(kayitlar) {
  const h = v => { v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
  const s = [['Sıra No', 'Şehir', 'Kafe', 'Yetkili', 'Ziyaret Tarihi', 'Telefon', 'Adres', 'Bilgisayar', 'Monitör', 'Anakart', 'Ekran Kartı', 'Notlar', 'Firmalar', 'Mail']];
  for (const k of kayitlar) s.push([k.siraNo, k.sehir, k.kafe, k.yetkili, k.tarih ? k.tarih.split('-').reverse().join('.') : k.tarihMetin, k.telefon, k.adres, k.pc, k.monitor, k.anakart, k.ekran, k.notlar, k.firmalar, k.mail]);
  return '\ufeff' + s.map(r => r.map(h).join(';')).join('\r\n');
}

// ---- İlk ziyaret ile sonrakileri karşılaştırma ----
const siraTarihi = k => k.tarih || (String(k.tarihMetin ?? '').match(/(\d{1,2})\D+(\d{1,2})\D+(\d{4})/)?.slice(1).reverse().map(x => x.padStart(2, '0')).join('-') ?? '');
export const KARSILASTIR = [['pc', 'Bilgisayar'], ['ekran', 'Ekran kartı'], ['anakart', 'Anakart'], ['monitor', 'Monitör'], ['firmalar', 'Firmalar'], ['yetkili', 'Yetkili'], ['telefon', 'Telefon'], ['adres', 'Adres'], ['mail', 'Mail'], ['notlar', 'Notlar']];

// Birden fazla ziyaret edilen kafeler; ziyaretler eskiden yeniye sıralı
export function tekrarlar(kayitlar, il = '') {
  const m = new Map();
  for (const k of kayitlar) if (!il || ilBul(k.sehir) === il) { const a = kafeAnahtari(k); (m.get(a) ?? m.set(a, []).get(a)).push(k); }
  return [...m].filter(([, l]) => l.length > 1).map(([a, l]) => {
    l.sort((x, y) => siraTarihi(x).localeCompare(siraTarihi(y)) || (+x.siraNo || 1e9) - (+y.siraNo || 1e9) || (x.guncelleme ?? 0) - (y.guncelleme ?? 0));
    return { anahtar: a, ad: `${l.at(-1).kafe.trim()} (${l.at(-1).sehir.trim()})`, ziyaretler: l };
  }).sort((x, y) => x.ad.localeCompare(y.ad, 'tr'));
}
export function karsilastir(ilk, sonra) {
  return KARSILASTIR.map(([alan, ad]) => {
    const a = String(ilk[alan] ?? '').trim(), b = String(sonra[alan] ?? '').trim(), s = { alan, ad, ilk: a, sonra: b, degisti: anahtar(a) !== anahtar(b), fark: '' };
    if (!s.degisti) return s;
    if (!a || !b) { s.fark = a ? 'Sonraki ziyarette yazılmamış' : 'Yeni bilgi'; return s; }
    if (alan === 'pc') { const f = (parseInt(b, 10) || 0) - (parseInt(a, 10) || 0); s.fark = (f > 0 ? '+' : f < 0 ? '−' : '') + Math.abs(f); }
    else if (sade[alan]) {
      const x = modeller(ilk, alan), y = modeller(sonra, alan), ekli = [...y].filter(([q]) => !x.has(q)).map(([, o]) => o.ad), giden = [...x].filter(([q]) => !y.has(q)).map(([, o]) => o.ad);
      s.fark = [ekli.length && 'Yeni: ' + ekli.join(', '), giden.length && 'Artık yazılmamış: ' + giden.join(', ')].filter(Boolean).join('. ') || 'Adet ya da yazım değişmiş';
    } else s.fark = 'Değişmiş';
    return s;
  });
}
