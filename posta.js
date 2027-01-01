/* Kullanıcı telefonu: kayıt ve fotoğrafları şifreli zarf olarak ayrı gelen kutusuna bırakır; asıl klasöre ulaşamaz.
   Yönetici: zarfları açar, doğrular; Excel ve fotoğraf klasörlerine işler. */
import * as db from './db.js';
import * as dbx from './dropbox.js';
import { DosyaDegisti } from './senkron.js';
import { paketle, paketAc, utf8Yaz, utf8Oku } from './kilit.js';

export const KOK = db.DENEME ? '/deneme' : '';
const GELEN = KOK + '/gelen/', ISLENEN = KOK + '/islenen/';
const UUID = '[0-9a-f-]{32,36}';
export const KULLANICI = /^[a-z0-9_-]{3,20}$/;
export const kimin = id => String(id).match(new RegExp(`^([a-z0-9_-]{3,20})\\.${UUID}$`))?.[1] ?? '';

async function birak(o, ad, veri) {
  const baglam = GELEN + o.ad + '/' + ad;
  const z = await paketle(veri, { takimAcik: o.takimAcik, kisi: o.kisi, kullanici: o.ad, baglam });
  // Ad tekrarlanmaz; "zaten var" ise önceki deneme ulaşmış ama yanıtı kaybolmuştur
  try { await dbx.gelenDepo.yukle(baglam, z.buffer, 'add'); } catch (e) { if (!(e instanceof DosyaDegisti)) throw e; }
}
export async function zarflariGonder(o) {
  const bekler = k => k.durum === 'bekliyor' || k.durum === 'hata';
  for (const k of (await db.tumKayitlar()).filter(bekler).sort((a, b) => a.guncelleme - b.guncelleme)) {
    const kayit = Object.fromEntries(db.ALAN.map(a => [a, k[a] ?? '']));
    await birak(o, `k-${k.id}-${k.guncelleme}.kz`, utf8Yaz.encode(JSON.stringify({ id: k.id, guncelleme: k.guncelleme, degisen: k.degisen ?? [], kayit })));
    await db.zarfGitti(k.id, k.guncelleme);
  }
  const giden = new Set((await db.tumKayitlar()).filter(k => !bekler(k)).map(k => k.id));
  for (const f of await db.tumFotolar()) {
    if (f.durum !== 'bekliyor' || !giden.has(f.kayitId)) continue;
    const bas = utf8Yaz.encode(JSON.stringify({ id: f.id, kayitId: f.kayitId, eklenme: f.eklenme }) + '\n'), u = new Uint8Array(bas.length + f.veri.byteLength);
    u.set(bas); u.set(new Uint8Array(f.veri), bas.length);
    await birak(o, `f-${f.id}.kz`, u);
    await db.fotoYaz({ ...f, durum: 'gonderildi' });
  }
}

// Gelen kutusunun kısa özeti: değiştiyse yeni kayıt vardır
export const kutuOzeti = async () => (await dbx.gelenDepo.agac(GELEN.slice(0, -1))).map(d => d.yol + d.zaman).sort().join('|');

const metin = v => typeof v === 'string' ? v.slice(0, 5000) : '';
// Zarfın içeriğine güvenilmez: yalnızca bilinen alanlar, beklenen biçimde alınır
function kayitTemizle(ad, dosya, n) {
  const m = dosya.match(new RegExp(`^k-(${UUID})-(\\d+)\\.kz$`));
  if (!m || n.id !== m[1] || String(n.guncelleme) !== m[2]) throw new Error('Zarf adı içeriğiyle uyuşmuyor.');
  const k = Object.fromEntries(db.ALAN.map(a => [a, metin(n.kayit?.[a])]));
  if (!k.sehir.trim() || !k.kafe.trim() || (k.tarih && !/^\d{4}-\d\d-\d\d$/.test(k.tarih)) || (k.pc && !/^\d{1,6}$/.test(k.pc))) throw new Error('Zarftaki kayıt eksik veya hatalı.');
  return { ...k, id: `${ad}.${m[1]}`, kaynak: 'yeni', siraNo: '', guncelleme: +m[2], yalniz: db.ALAN.filter(a => Array.isArray(n.degisen) && n.degisen.includes(a)) };
}
// Dönen: { kayitlar: [...], bitir(sonuclar), reddedilen }
export async function zarflariAl(o, kullanicilar) {
  const defter = new Map(kullanicilar.map(k => [k.ad, k])), islenmis = new Set(await db.ayarOku('islenen') ?? []);
  const kayitlar = [], zarf = new Map(), reddedilen = [], fotolar = new Map((await db.tumFotolar()).map(f => [f.id, f]));
  for (const d of await dbx.gelenDepo.agac(GELEN.slice(0, -1))) {
    const [ad, dosya, fazla] = d.yol.slice(GELEN.length).split('/'), kisi = defter.get(ad);
    if (!dosya || fazla !== undefined) continue;
    if (!kisi || (kisi.durum !== 'etkin' && !(kisi.kapanis && d.zaman < kisi.kapanis))) { reddedilen.push(`${ad}: onaylı kullanıcı değil`); continue; }
    try {
      if (dosya.startsWith('f-')) {
        const id = `${ad}.${dosya.slice(2, -3)}`, var_ = fotolar.get(id);
        if (var_?.durum === 'gonderildi') { await sil(d.yol); continue; }      // fotoğraf klasörüne yüklendiği doğrulandı
        if (var_) continue;
      } else if (islenmis.has(d.yol)) { await tasi(d.yol); continue; }
      if (d.boy > 40e6) throw new Error('Zarf çok büyük.');
      const u = await paketAc(new Uint8Array(await dbx.gelenDepo.indir(d.yol).catch(e => { if (!(e instanceof dbx.DosyaYok)) e.agHatasi = true; throw e; })), { baglam: d.yol, imzaAcik: kisi.imzaAcik, takimGizli: o.takimGizli });
      if (dosya.startsWith('f-')) {
        const n = u.indexOf(10), b = JSON.parse(utf8Oku.decode(u.slice(0, n))), veri = u.slice(n + 1);
        if (!new RegExp(`^${UUID}$`).test(b.id) || dosya !== `f-${b.id}.kz` || !new RegExp(`^${UUID}$`).test(b.kayitId) || veri[0] !== 0xff || veri[1] !== 0xd8) throw new Error('Fotoğraf zarfı hatalı.');
        await db.fotoYaz({ id: `${ad}.${b.id}`, kayitId: `${ad}.${b.kayitId}`, veri: veri.buffer, eklenme: +b.eklenme || Date.now(), durum: 'bekliyor', denendi: true });
      } else {
        const k = kayitTemizle(ad, dosya, JSON.parse(utf8Oku.decode(u)));
        k.yapan = metin(kisi.gorunen); if (!k.yalniz.includes('yapan')) k.yalniz.push('yapan');      // ad telefondan değil, yöneticinin listesinden alınır
        kayitlar.push(k); zarf.set(k, d.yol);
      }
    } catch (e) { if (e instanceof dbx.DosyaYok) continue; if (e.agHatasi) throw e; console.warn(d.yol, e); reddedilen.push(`${ad}: ${e.message}`); }
  }
  kayitlar.sort((a, b) => a.guncelleme - b.guncelleme);
  return { kayitlar, reddedilen,
    async bitir(sonuclar) {                       // yalnızca Excel'e yazıldığı doğrulananlar kaldırılır
      const tamam = kayitlar.filter((k, i) => sonuclar[i]?.id === k.id && sonuclar[i].durum === 'tamam').map(k => zarf.get(k));
      if (!tamam.length) return;
      await db.ayarYaz('islenen', [...islenmis, ...tamam].slice(-2000));
      for (const y of tamam) await tasi(y);
    } };
}
const sil = yol => dbx.gelenDepo.sil(yol).catch(e => { if (!(e instanceof dbx.DosyaYok)) throw e; });   // başka cihaz kaldırmış olabilir
async function tasi(yol) {
  try { await dbx.gelenDepo.tasi(yol, ISLENEN + yol.slice(GELEN.length)); } catch (e) { if (e instanceof DosyaDegisti) await sil(yol); else if (!(e instanceof dbx.DosyaYok)) throw e; }
}
