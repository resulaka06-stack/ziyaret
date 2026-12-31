// Fotoğrafları buluta gönderir; şehir, kafe adı veya tarih değişince klasörü, adları ve şeridi yeniler.
import { DosyaDegisti } from './senkron.js';
import { klasorAdi, dosyaAdi, siraNumarasi, hazirla, seritsiz, notOku } from './foto.js';

/* Adı boş olan ilk numaraya yükler, var olanın üzerine yazmaz. Aynı fotoğraf zaten oradaysa yeniden yüklemez.
   eskiId: taşınan dosyanın bulut kimliği. Yalnızca büyük/küçük harf değiştiyse hedef aynı dosyadır, içi yenilenir. */
async function yerlestir(depo, klasor, k, no, buf, fotoId, eskiId) {
  for (let i = 0; i < 200; i++, no++) {
    const yol = klasor + '/' + dosyaAdi(k, no);
    try { await depo.yukle(yol, buf, 'add'); return { no, ayni: false }; } catch (e) {
      if (!(e instanceof DosyaDegisti)) throw e;
      const b = await depo.bilgi(yol);
      if (eskiId && b.id === eskiId) { await depo.yukle(yol, buf, { '.tag': 'update', update: b.rev }); return { no, ayni: true }; }
      if (notOku(await depo.indir(yol))?.f === fotoId) return { no, ayni: false };
    }
  }
  throw new Error('Fotoğrafa boş ad bulunamadı.');
}

async function tasi(depo, kok, k, yerel, seritli) {
  const eski = kok + k.foto, yeni = kok + klasorAdi(k);
  let kalan = 0;
  for (const d of await depo.listele(eski)) {
    const buf = d.dosyaMi && /\.jpe?g$/i.test(d.ad) ? await depo.indir(d.yol) : null, not = buf && notOku(buf);
    if (!not || not.n !== k.siraNo) { kalan++; continue; }       // başka kaydın ya da elle konmuş dosya: dokunma
    const temiz = yerel.get(not.f)?.veri ?? (not.s ? await seritsiz(buf, not.s) : buf);
    const { ayni } = await yerlestir(depo, yeni, k, siraNumarasi(d.ad) || 1, await hazirla(temiz, k, not.f, seritli), not.f, d.id);
    if (ayni) kalan++; else await depo.sil(d.yol);
  }
  if (!kalan && !(await depo.listele(eski)).length) await depo.sil(eski).catch(() => {});
}

/* kayitlar: Excel'e yazılmış, bekleyen değişikliği olmayan kayıtlar. baglantiYaz(k, klasor): Excel'e yazılacakları toplar. */
export async function fotolariGonder({ depo, kok, kayitlar, fotolar, seritli, gonderildi, baglantiYaz }) {
  const yerel = new Map(fotolar.map(f => [f.id, f]));
  for (const k of kayitlar) {
    if (k.foto && k.foto !== klasorAdi(k)) { await tasi(depo, kok, k, yerel, seritli); baglantiYaz(k, klasorAdi(k)); }
  }
  for (const k of kayitlar) {
    const giden = fotolar.filter(f => f.kayitId === k.id && f.durum === 'bekliyor').sort((a, b) => a.eklenme - b.eklenme);
    if (!giden.length) continue;
    const klasor = kok + klasorAdi(k);
    let no = Math.max(0, ...(await depo.listele(klasor)).map(d => siraNumarasi(d.ad)));
    // Önceki deneme yanıt alamadan kesildiyse aynı fotoğraf ikinci kez yüklenmesin
    if (no && giden.some(f => f.denendi)) for (const d of await depo.listele(klasor)) {
      const f = yerel.get(notOku(await depo.indir(d.yol))?.f);
      if (f?.durum === 'bekliyor') { f.durum = 'gonderildi'; await gonderildi(f); baglantiYaz(k, klasorAdi(k)); }
    }
    for (const f of giden) {
      if (f.durum !== 'bekliyor') continue;
      const buf = await hazirla(f.veri, k, f.id, seritli);
      f.denendi = true; await gonderildi(f);
      no = (await yerlestir(depo, klasor, k, no + 1, buf, f.id)).no;
      f.durum = 'gonderildi'; await gonderildi(f); baglantiYaz(k, klasorAdi(k));
    }
  }
}
