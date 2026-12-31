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

export const ILLER = 'Adana,Adıyaman,Afyonkarahisar,Ağrı,Aksaray,Amasya,Ankara,Antalya,Ardahan,Artvin,Aydın,Balıkesir,Bartın,Batman,Bayburt,Bilecik,Bingöl,Bitlis,Bolu,Burdur,Bursa,Çanakkale,Çankırı,Çorum,Denizli,Diyarbakır,Düzce,Edirne,Elazığ,Erzincan,Erzurum,Eskişehir,Gaziantep,Giresun,Gümüşhane,Hakkari,Hatay,Iğdır,Isparta,İstanbul,İzmir,Kahramanmaraş,Karabük,Karaman,Kars,Kastamonu,Kayseri,Kırıkkale,Kırklareli,Kırşehir,Kilis,Kocaeli,Konya,Kütahya,Malatya,Manisa,Mardin,Mersin,Muğla,Muş,Nevşehir,Niğde,Ordu,Osmaniye,Rize,Sakarya,Samsun,Siirt,Sinop,Sivas,Şanlıurfa,Şırnak,Tekirdağ,Tokat,Trabzon,Tunceli,Uşak,Van,Yalova,Yozgat,Zonguldak'.split(',');

export const HAZIR_LISTE = {
  monitor: ['Asus VG279QM', 'Asus VG259QM', 'Asus XG27VQ', 'AOC 27 240Hz', 'AOC 24 165Hz', 'BenQ 27 240Hz', 'Samsung 27 240Hz'],
  anakart: ['Asus H310M-K', 'Asus H510M-K', 'Asus H610M-K', 'Asus B650M-K', 'Asus B650M-R', 'Asus Prime B450M-K', 'Asus Prime B760M-K'],
  ekran: ['GTX 1050 Ti', 'GTX 1060', 'GTX 1650', 'GTX 1660 Super', 'RTX 2060', 'RTX 3050', 'RTX 3060', 'RTX 3060 Ti', 'RTX 3070', 'RTX 4060', 'RTX 4060 Ti', 'RTX 4070', 'RTX 5060', 'RTX 5060 Ti', 'RTX 5070'],
  klavye: ['Logitech G213', 'Logitech G413', 'HyperX Alloy Core', 'HyperX Alloy Origins', 'SteelSeries Apex 3', 'Razer Cynosa', 'Razer BlackWidow', 'Asus TUF Gaming K1', 'Asus ROG Strix Scope'],
  mouse: ['Logitech G102', 'Logitech G203', 'Logitech G Pro', 'Razer DeathAdder Essential', 'Razer Viper', 'SteelSeries Rival 3', 'HyperX Pulsefire Core', 'Zowie EC2', 'Asus TUF Gaming M3'],
  firmalar: [],
};

export function onerileriKur(kayitlar, liste) {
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
  const markalar = Object.fromEntries(Object.keys(MARKALAR).map(t => ['marka_' + t, topla(MARKALAR[t], kayitlar.flatMap(k => modeller(k, t).map(m => markaAyir(m, t).marka)))]));
  return { ...markalar, ...modelOneri() };
  function modeller(k, ad) {
    if (ad === 'diger') return (k.satirlar?.diger ?? []).map(s => tamAd({ ...s, urun: '' })).filter(Boolean);
    return k.satirlar?.[ad]?.map(tamAd) ?? modelleriAyir(k[ad], ad); }
  function modelOneri() { return {
    sehir: topla(ILLER, kayitlar.map(k => bosluk(k.sehir))),
    monitor: topla(liste.monitor, kayitlar.flatMap(k => modeller(k, 'monitor'))),
    anakart: topla(liste.anakart, kayitlar.flatMap(k => modeller(k, 'anakart'))),
    ekran: topla(liste.ekran.map(guzelEkran), kayitlar.flatMap(k => modeller(k, 'ekran')).map(guzelEkran)),
    urun: topla(URUNLER, kayitlar.flatMap(k => (k.satirlar?.diger ?? []).map(s => s.urun ?? ''))),
    diger: topla([], kayitlar.flatMap(k => modeller(k, 'diger'))),
    klavye: topla(liste.klavye, kayitlar.flatMap(k => modeller(k, 'klavye'))),
    mouse: topla(liste.mouse, kayitlar.flatMap(k => modeller(k, 'mouse'))),
    firmalar: topla(liste.firmalar, kayitlar.flatMap(k => firmalariAyir(k.firmalar))),
  }; }
}

export function oneriAra(liste, yazi, adet = 8) {
  const a = anahtar(yazi);
  return liste.filter(o => o.a.includes(a))
    .sort((p, q) => (q.a.startsWith(a) - p.a.startsWith(a)) || q.sayi - p.sayi || p.metin.localeCompare(q.metin, 'tr'))
    .slice(0, adet);
}

// Excel'de tek hücrede durur: "Asus VG279QM 20 adet"
export const tamAd = s => [s.urun, s.marka, s.model].filter(Boolean).join(' ');
export const birlestir = satirlar => satirlar.map(s => s.adet ? `${tamAd(s)} ${s.adet} adet` : tamAd(s)).join(', ');

// Formdaki marka önerileri; listede olmayan marka da yazılabilir ve sonra önerilir
const MARKALAR = {
  monitor: ['Asus', 'AOC', 'BenQ', 'Samsung', 'LG', 'MSI', 'Dell', 'Acer', 'ViewSonic', 'Philips', 'Gigabyte', 'GamePower', 'GameBooster', 'Zowie', 'Monster', 'HP'],
  anakart: ['Asus', 'MSI', 'Gigabyte', 'ASRock', 'Biostar'],
  ekran: ['Asus', 'MSI', 'Gigabyte', 'Zotac', 'Palit', 'Inno3D', 'Galax', 'PNY', 'Gainward', 'Sapphire', 'XFX', 'PowerColor', 'Colorful'],
  klavye: ['Logitech', 'Razer', 'HyperX', 'SteelSeries', 'Asus', 'Corsair', 'Redragon', 'Rampage', 'Everest', 'Bloody', 'A4Tech', 'MSI', 'GamePower', 'GameBooster', 'Monster'],
  mouse: ['Logitech', 'Razer', 'HyperX', 'SteelSeries', 'Zowie', 'Asus', 'Corsair', 'Redragon', 'Rampage', 'Everest', 'Bloody', 'A4Tech', 'MSI', 'GamePower', 'GameBooster', 'Monster'],
  diger: ['HyperX', 'Logitech', 'Razer', 'SteelSeries', 'Corsair', 'Asus', 'MSI', 'Kingston', 'Intel', 'AMD', 'Samsung', 'Cooler Master', 'Rampage', 'Everest', 'GamePower', 'GameBooster'],
};
const URUNLER = ['Kulaklık', 'Mouse pad', 'Oyuncu koltuğu', 'Masa', 'Kasa', 'Güç kaynağı', 'İşlemci', 'RAM', 'SSD', 'Soğutucu', 'Mikrofon', 'Kamera'];
const yazilanMarka = Object.fromEntries(Object.keys(MARKALAR).map(t => [t, new Set()]));
export function markaAyir(metin, tur) {
  const m = bosluk(String(metin ?? '')), a = m.replace(/[ıİ]/g, 'i').toLowerCase();
  const b = [...MARKALAR[tur], ...yazilanMarka[tur]].sort((x, y) => y.length - x.length)
    .find(x => { const k = x.replace(/[ıİ]/g, 'i').toLowerCase(); return a === k || a.startsWith(k + ' '); });
  return b ? { marka: m.slice(0, b.length), model: m.slice(b.length).trim() } : { marka: '', model: m };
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
  const s = new Map();
  for (const o of liste) {
    const x = markaAyir(o.metin, tur), a = anahtar(x.model);
    if (!a || (x.marka && anahtar(x.marka) !== anahtar(marka))) continue;
    const e = s.get(a);
    if (e) e.sayi += o.sayi; else s.set(a, { a, metin: x.model, sayi: o.sayi });
  }
  return [...s.values()];
}
