// Rapor hesapları. Kayıtları değiştirmez, internetsiz çalışır.
import { ILCELER } from './iller.js';
import { anahtar, ILLER, modelleriAyir, firmalariAyir, guzelEkran, markalariBul, markaAyir, birlestir, satirlaraAyir, telYaz } from './oneri.js';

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
/* Aynı kafe kimi kayıtta "Samsun", kiminde "Samsun / Bafra" ya da "Bafra Samsun" yazılmış olabilir. O ilde bu adla tek ilçe
   geçiyorsa hepsi aynı kafedir; iki ayrı ilçe varsa ayrı kafelerdir. kafeGrupla kayıtlar değişince çağrılır. */
const ilceBul = (sehir, il) => { const i = anahtar(il), p = String(sehir).split(/[\s\\/,-]+/).map(anahtar).filter(Boolean), n = p.findIndex(x => x === i || (x.length >= 7 && i.length >= 7 && birHarfFarkli(x, i))); return n < 0 ? '' : p.filter((_, j) => j !== n).join(''); };
// Excel'deki tek hücreyi formdaki iki kutuya ayırır: "Safranbolu\Karabük" -> Karabük, Safranbolu. Tanınmayan metin kaybolmaz.
export const ilceListesi = il => ILCELER[ilBul(il)]?.split(',') ?? [];
export function sehirAyir(sehir) {
  const il = ilBul(sehir), ham = String(sehir ?? '').trim();
  if (!ILCELER[il]) return { il: ham, ilce: '' };
  const c = ilceBul(ham, il), tam = ilceListesi(il).find(x => anahtar(x) === c);
  if (tam || !c) return { il, ilce: tam ?? '' };
  const p = ham.split(/[\s\\/,-]+/).filter(Boolean), i = anahtar(il), n = p.findIndex(x => { const a = anahtar(x); return a === i || (a.length >= 7 && i.length >= 7 && birHarfFarkli(a, i)); });
  return { il, ilce: p.filter((_, j) => j !== n).join(' ') };
}
export function yerAyir(k) {
  if (!k.ilce?.trim()) return sehirAyir(k.sehir ?? '');
  const il = ilBul(k.sehir); return { il: ILCELER[il] ? il : String(k.sehir).trim(), ilce: k.ilce.trim() };
}
export const yerAdi = k => { if (!k.ilce?.trim()) return k.sehir.trim(); const y = yerAyir(k); return `${y.il} / ${y.ilce}`; };
let ilceler = new Map();
export function kafeGrupla(kayitlar) {
  ilceler = new Map();
  for (const k of kayitlar) { const il = ilBul(k.sehir), c = anahtar(yerAyir(k).ilce), a = anahtar(il) + '|' + anahtar(k.kafe); if (c) (ilceler.get(a) ?? ilceler.set(a, new Set()).get(a)).add(c); }
}
export function kafeAnahtari(k) {
  const il = ilBul(k.sehir), c = anahtar(yerAyir(k).ilce), a = anahtar(il) + '|' + anahtar(k.kafe), s = ilceler.get(a);
  return (s?.size ?? 0) > 1 || (c && s?.size === 1 && !s.has(c)) ? a + '|' + c : a;
}

// Marka farkını birleştirir: "Asus RTX 3060 Ti" ve "MSI RTX3060TI" -> "RTX 3060 Ti"
const CIP = /(RTX|GTX|RX|GT) \d{3,4}(?: (?:Ti|Super|XT))?/;
const KART = /(?:EX-)?[ABHXZ]\d{3}M?(?:-[A-Za-z0-9]+)?/;
const sade = { ekran: m => m.match(CIP)?.[0] ?? m, anakart: m => m.match(KART)?.[0] ?? m, monitor: m => m, klavye: m => m, mouse: m => m, diger: m => m };
function modeller(k, tur) {
  const m = new Map(), metin = String(k[tur] ?? ''), parcalar = metin.split(/,\s+/).filter(Boolean);
  const kesin = parcalar.map(p => p.match(/^(.+?) (\d+) adet$/));
  // Adet yalnızca "Model 20 adet, Model 10 adet" biçimi belirsizlik bırakmıyorsa toplanır
  const adetli = parcalar.length > 0 && kesin.every(e => e && modelleriAyir(e[1], tur).length <= 1 && !/\d+\s*adet/i.test(e[1]));
  const ekle = (ad, adet) => { const a = anahtar(ad); if (!a) return; const o = m.get(a) ?? { ad, adet: null }; if (adet != null) o.adet = (o.adet ?? 0) + adet; m.set(a, o); };
  // Belirsizlik yoksa satır satır sayılır: kuralların tanımadığı "Gigabyte M27Q", "MSI B450 Tomahawk" da eksik kalmaz
  const net = satirlaraAyir(metin, tur, k[tur + 'Marka']);
  if (net) {
    for (const x of net) {
      const ad = [x.urun, x.marka, x.model].filter(Boolean).join(' '), t = modelleriAyir(ad, tur)[0];
      const tam = tur === 'anakart' && t && anahtar(t) !== anahtar(ad) ? x.model.replace(/^prime\s+/i, '') : null;      // "B450 Tomahawk" yalnızca "B450" olmasın
      ekle(tam ?? sade[tur](t ?? (tur === 'ekran' ? guzelEkran(ad) : ad)), x.adet ? +x.adet : null);
    }
  } else if (adetli) for (const e of kesin) ekle(sade[tur](modelleriAyir(e[1], tur)[0] ?? (tur === 'ekran' ? guzelEkran(e[1]) : e[1])), +e[2]);
  else for (const x of modelleriAyir(metin, tur)) ekle(sade[tur](x));
  return m;
}

// Her kafenin en eski kaydı "ilk ziyaret", sonrakiler "tekrar ziyaret"
export function ziyaretNumaralari(kayitlar) {
  const m = new Map(), n = new Map();
  for (const k of [...kayitlar].sort(ziyaretSirasi)) { const a = kafeAnahtari(k), i = (m.get(a) ?? 0) + 1; m.set(a, i); n.set(k.id, i); }
  return n;
}
const isoGun = d => d.toISOString().slice(0, 10), utc = g => new Date(g + 'T00:00:00Z');
export function takip(kayitlar, bugun) {
  const b = utc(bugun), y = b.getUTCFullYear(), a = b.getUTCMonth(), pzt = new Date(b - ((b.getUTCDay() + 6) % 7) * 864e5);
  const say = (x, z) => kayitlar.filter(k => k.tarih && k.tarih >= x && k.tarih < z).length, g = (...t) => isoGun(new Date(Date.UTC(...t)));
  return { hafta: say(isoGun(pzt), isoGun(new Date(+pzt + 7 * 864e5))), gecenHafta: say(isoGun(new Date(pzt - 7 * 864e5)), isoGun(pzt)),
    ay: say(g(y, a, 1), g(y, a + 1, 1)), gecenAy: say(g(y, a - 1, 1), g(y, a, 1)), yil: say(g(y, 0, 1), g(y + 1, 0, 1)), gecenYil: say(g(y - 1, 0, 1), g(y, 0, 1)) };
}

export const GRUPLAR = { ekran: 'Ekran kartı', anakart: 'Anakart', monitor: 'Monitör', klavye: 'Klavye', mouse: 'Mouse', diger: 'Diğer' };
// Kaç kafede hangi marka var; adet yalnızca "Marka Model 20 adet" gibi net yazılmışsa toplanır
function markaRaporu(kafeler) {
  const markalar = {}, markasiz = {}, tum = new Map();
  for (const tur in GRUPLAR) {
    const m = new Map(); markasiz[tur] = 0;
    for (const k of kafeler) {
      const l = markalariBul(k, tur), adet = markaAdetleri(k, tur);
      if (!l.length && String(k[tur] ?? '').trim()) markasiz[tur]++;
      for (const ad of l) {
        const a = anahtar(ad), o = m.get(a) ?? { ad, sayi: 0, adet: null }, t = tum.get(a) ?? { ad, kafe: new Set(), grup: new Set() };
        o.sayi++; if (adet?.has(a)) o.adet = (o.adet ?? 0) + adet.get(a);
        m.set(a, o); t.kafe.add(kafeAnahtari(k)); t.grup.add(GRUPLAR[tur]); tum.set(a, t);
      }
    }
    markalar[tur] = [...m.values()].sort((a, b) => b.sayi - a.sayi || a.ad.localeCompare(b.ad, 'tr'));
  }
  return { markalar, markasiz, tumMarkalar: [...tum.values()].map(t => ({ ad: t.ad, sayi: t.kafe.size, gruplar: [...t.grup].join(', ') })).sort((a, b) => b.sayi - a.sayi || a.ad.localeCompare(b.ad, 'tr')) };
}
function markaAdetleri(k, tur) {
  const m = new Map(), s = k.satirlar?.[tur], ekle = (marka, n) => { const a = anahtar(marka); if (a && n) m.set(a, (m.get(a) ?? 0) + n); };
  if (s && birlestir(s) === k[tur]) { for (const x of s) ekle(x.marka ?? markaAyir(x.model, tur).marka, parseInt(x.adet, 10)); return m; }
  const p = String(k[tur] ?? '').split(/,\s+/).filter(Boolean).map(x => x.match(/^(.+?) (\d+) adet$/));
  if (tur === 'diger' || !p.length || !p.every(e => e && modelleriAyir(e[1], tur).length <= 1 && !/\d+\s*adet/i.test(e[1]))) return null;
  for (const e of p) ekle(markaAyir(e[1], tur).marka, +e[2]);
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
  const no = ziyaretNumaralari(kayitlar), kafeler = sonuncu(secilen), pc = l => l.reduce((t, k) => t + (parseInt(k.pc, 10) || 0), 0);
  const iller = new Map(), aylar = new Map(), firma = new Map();
  for (const k of secilen) { const i = ilBul(k.sehir); (iller.get(i) ?? iller.set(i, []).get(i)).push(k); 
    if (k.tarih) { const a = k.tarih.slice(0, 7), o = aylar.get(a) ?? { ilk: 0, tekrar: 0 }; o[no.get(k.id) > 1 ? 'tekrar' : 'ilk']++; aylar.set(a, o); } }
  const kafeSay = new Map();
  for (const k of [...secilen].sort(ziyaretSirasi)) { const a = kafeAnahtari(k), o = kafeSay.get(a) ?? { sayi: 0 }; kafeSay.set(a, { ad: `${k.kafe.trim()} (${yerAdi(k)})`, sayi: o.sayi + 1, son: k.tarih || o.son || '' }); }
  for (const k of kafeler) for (const f of new Map(firmalariAyir(k.firmalar).map(f => [anahtar(f), f])).entries()) { const o = firma.get(f[0]) ?? { ad: f[1], sayi: 0 }; o.sayi++; firma.set(f[0], o); }
  const sirala = l => l.sort((a, b) => b.sayi - a.sayi || a.ad.localeCompare(b.ad, 'tr'));
  const donanim = tur => {
    const m = new Map();
    for (const k of kafeler) for (const [a, o] of modeller(k, tur)) { const t = m.get(a) ?? { ad: o.ad, sayi: 0, adet: null }; t.sayi++; if (o.adet != null) t.adet = (t.adet ?? 0) + o.adet; m.set(a, t); }
    return sirala([...m.values()]);
  };
  return {
    ...markaRaporu(kafeler), secilen, ziyaret: secilen.length, kafe: kafeler.length, il: iller.size, pc: pc(kafeler), tarihsiz: secilen.filter(k => !k.tarih).length,
    iller: sirala([...iller].map(([ad, l]) => { const s = sonuncu(l); return { ad, sayi: l.length, kafe: s.length, pc: pc(s) }; })),
aylar: ayListesi(aylar), kafeler: sirala([...kafeSay.values()]),
    ekran: donanim('ekran'), anakart: donanim('anakart'), monitor: donanim('monitor'), klavye: donanim('klavye'), mouse: donanim('mouse'), diger: donanim('diger'), firmalar: sirala([...firma.values()]),
    eskiler: sonuncu(ildeki).filter(k => k.tarih).sort((a, b) => a.tarih.localeCompare(b.tarih)).slice(0, 10),
  };
}

// Aradaki boş ayları da gösterir
function ayListesi(m) {
  const l = [...m.keys()].sort(), s = [];
  if (!l.length) return s;
  for (let [y, a] = l[0].split('-').map(Number), i = 0; i < 1200; i++) {
    const k = `${y}-${String(a).padStart(2, '0')}`, o = m.get(k) ?? { ilk: 0, tekrar: 0 }, d = new Date(k + '-15T12:00');
    s.push({ ay: k, ad: d.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' }), kisa: d.toLocaleDateString('tr-TR', { month: 'short' }), ...o, sayi: o.ilk + o.tekrar });
    if (k >= l.at(-1)) break;
    if (++a > 12) { a = 1; y++; }
  }
  return s;
}

export function csv(kayitlar) {
  const h = v => { v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
  const s = [['Sıra No', 'Şehir', 'İlçe', 'Kafe', 'Yetkili', 'Ziyaret Tarihi', 'Telefon', 'Adres', 'Bilgisayar', 'Monitör', 'Anakart', 'Ekran Kartı', 'Notlar', 'Firmalar', 'Mail', 'Klavye', 'Mouse', 'Diğer Ürünler', 'Monitör Markası', 'Anakart Markası', 'Ekran Kartı Markası', 'Klavye Markası', 'Mouse Markası', 'Diğer Ürün Markası', 'Ziyareti Yapan']];
  for (const k of kayitlar) s.push([k.siraNo, yerAyir(k).il, yerAyir(k).ilce, k.kafe, k.yetkili, k.tarih ? k.tarih.split('-').reverse().join('.') : k.tarihMetin, telYaz(k.telefon), k.adres, k.pc, k.monitor, k.anakart, k.ekran, k.notlar, k.firmalar, k.mail, k.klavye, k.mouse, k.diger, ...['monitor', 'anakart', 'ekran', 'klavye', 'mouse', 'diger'].map(t => markalariBul(k, t).join(', ')), k.yapan]);
  return '\ufeff' + s.map(r => r.map(h).join(';')).join('\r\n');
}

// ---- İlk ziyaret ile sonrakileri karşılaştırma ----
const siraTarihi = k => k.tarih || (String(k.tarihMetin ?? '').match(/(\d{1,2})\D+(\d{1,2})\D+(\d{4})/)?.slice(1).reverse().map(x => x.padStart(2, '0')).join('-') ?? '');
const ziyaretSirasi = (x, y) => siraTarihi(x).localeCompare(siraTarihi(y)) || (+x.siraNo || 1e9) - (+y.siraNo || 1e9) || (x.guncelleme ?? 0) - (y.guncelleme ?? 0);
export const KARSILASTIR = [['pc', 'Bilgisayar'], ['ekran', 'Ekran kartı'], ['anakart', 'Anakart'], ['monitor', 'Monitör'], ['klavye', 'Klavye'], ['mouse', 'Mouse'], ['diger', 'Diğer ürünler'], ['firmalar', 'Firmalar'], ['yetkili', 'Yetkili'], ['telefon', 'Telefon'], ['adres', 'Adres'], ['mail', 'Mail'], ['notlar', 'Notlar'], ['yapan', 'Ziyareti yapan']];

// Birden fazla ziyaret edilen kafeler; ziyaretler eskiden yeniye sıralı
export function tekrarlar(kayitlar, il = '') {
  const m = new Map();
  for (const k of kayitlar) if (!il || ilBul(k.sehir) === il) { const a = kafeAnahtari(k); (m.get(a) ?? m.set(a, []).get(a)).push(k); }
  return [...m].filter(([, l]) => l.length > 1).map(([a, l]) => {
    l.sort(ziyaretSirasi);
    return { anahtar: a, ad: `${l.at(-1).kafe.trim()} (${yerAdi(l.at(-1))})`, ziyaretler: l };
  }).sort((x, y) => x.ad.localeCompare(y.ad, 'tr'));
}
// Birden fazla gidilen kafelerden ilk ve son ziyaret arasında donanımı değişenler; yetkili, not gibi bilgiler sayılmaz
const DONANIM = ['pc', 'ekran', 'anakart', 'monitor', 'klavye', 'mouse', 'diger'], YALNIZ_ADET = 'Adet ya da yazım değişmiş';
export function degisenKafeler(liste) {
  const kafeler = [], say = new Map();
  for (const x of liste) {
    const f = karsilastir(x.ziyaretler[0], x.ziyaretler.at(-1)).filter(s => s.degisti && DONANIM.includes(s.alan));
    if (!f.length) continue;
    for (const s of f) say.set(s.ad, (say.get(s.ad) ?? 0) + 1);
    const adet = f.filter(s => s.fark === YALNIZ_ADET).map(s => s.ad.toLocaleLowerCase('tr'));
    kafeler.push({ anahtar: x.anahtar, ad: x.ad, farklar: [...f.filter(s => s.fark !== YALNIZ_ADET).map(s => s.alan === 'pc' && s.ilk && s.sonra ? `Bilgisayar: ${s.ilk} → ${s.sonra}` : `${s.ad}: ${s.fark}`), ...(adet.length ? [`Adedi ya da yazımı değişen: ${adet.join(', ')}`] : [])] });
  }
  return { kafeler, say: [...say].sort((a, b) => b[1] - a[1]), ayni: liste.length - kafeler.length };
}
export function karsilastir(ilk, sonra) {
  return KARSILASTIR.map(([alan, ad]) => {
    const yaz = x => alan === 'telefon' ? telYaz(x[alan]) : String(x[alan] ?? '').trim();      // yalnız boşluk farkı değişiklik sayılmaz
    const a = yaz(ilk), b = yaz(sonra), s = { alan, ad, ilk: a, sonra: b, degisti: anahtar(a) !== anahtar(b), fark: '' };
    if (!s.degisti) return s;
    if (!a || !b) { s.fark = a ? 'Sonraki ziyarette yazılmamış' : 'Yeni bilgi'; return s; }
    if (alan === 'pc') { const f = (parseInt(b, 10) || 0) - (parseInt(a, 10) || 0); s.fark = (f > 0 ? '+' : f < 0 ? '−' : '') + Math.abs(f); }
    else if (sade[alan]) {
      const x = modeller(ilk, alan), y = modeller(sonra, alan), ekli = [...y].filter(([q]) => !x.has(q)).map(([, o]) => o.ad), giden = [...x].filter(([q]) => !y.has(q)).map(([, o]) => o.ad);
      s.fark = ekli.length && giden.length ? `${giden.join(', ')} → ${ekli.join(', ')}` : ekli.length ? 'Yeni: ' + ekli.join(', ') : giden.length ? 'Artık yazılmamış: ' + giden.join(', ') : YALNIZ_ADET;
    } else s.fark = 'Değişmiş';
    return s;
  });
}
