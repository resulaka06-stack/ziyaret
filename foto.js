// Fotoğraf küçültme, alt şerit ve adlandırma. Şerit fotoğrafın ALTINA eklenir, görüntüyü kapatmaz;
// yüksekliği dosyanın içine yazıldığı için başka cihazda da kesilip yenilenebilir.
const EN_BUYUK = 1600;

export const temizAd = s => String(s ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90).replace(/[. ]+$/, '');
export const klasorAdi = k => temizAd(k.sehir) + ' - ' + temizAd(k.kafe) + ' - ' + (k.tarih || 'tarihsiz');
export const dosyaAdi = (k, no) => `${temizAd(k.kafe)} - ${temizAd(k.sehir)} - ${k.tarih || 'tarihsiz'} - ${String(no).padStart(2, '0')}.jpg`;
export const siraNumarasi = ad => +(ad.match(/ - (\d+)\.jpg$/i)?.[1] ?? 0);
export const etiket = k => [k.kafe.trim(), k.sehir.trim(), k.tarih ? k.tarih.split('-').reverse().join('.') : ''].filter(Boolean).join('  •  ');

const jpeg = (t, kalite) => new Promise((ok, hata) => t.toBlob(b => b ? b.arrayBuffer().then(ok, hata) : hata(new Error('Fotoğraf işlenemedi.')), 'image/jpeg', kalite));
function tuval(g, y) { const t = document.createElement('canvas'); t.width = g; t.height = y; return [t, t.getContext('2d')]; }
async function ac(blob) {
  try { return await createImageBitmap(blob); } catch { throw new Error('Bu dosya fotoğraf olarak açılamadı.'); }
}

export async function kucult(dosya) {
  const r = await ac(dosya), oran = Math.min(1, EN_BUYUK / Math.max(r.width, r.height));
  const [t, c] = tuval(Math.round(r.width * oran), Math.round(r.height * oran));
  c.fillStyle = '#fff'; c.fillRect(0, 0, t.width, t.height);
  c.drawImage(r, 0, 0, t.width, t.height); r.close();
  return jpeg(t, .82);
}

// Dosyaya görünmeyen küçük bir not ekler: hangi fotoğraf, hangi Sıra No, şerit yüksekliği
function notEkle(buf, not) {
  const m = new TextEncoder().encode('kafe:' + JSON.stringify(not)), u = new Uint8Array(buf), s = new Uint8Array(u.length + m.length + 4);
  s.set([0xff, 0xd8, 0xff, 0xfe, (m.length + 2) >> 8, (m.length + 2) & 255]); s.set(m, 6); s.set(u.subarray(2), 6 + m.length);
  return s.buffer;
}
export function notOku(buf) {
  const u = new Uint8Array(buf);
  if (u[0] !== 0xff || u[1] !== 0xd8 || u[2] !== 0xff || u[3] !== 0xfe) return null;
  const m = new TextDecoder().decode(u.subarray(6, 4 + (u[4] << 8 | u[5])));
  try { return m.startsWith('kafe:') ? JSON.parse(m.slice(5)) : null; } catch { return null; }
}

export async function hazirla(temiz, k, fotoId, seritli) {
  if (!seritli) return notEkle(temiz, { f: fotoId, n: k.siraNo, s: 0 });
  const r = await ac(new Blob([temiz], { type: 'image/jpeg' }));
  const h = Math.max(30, Math.round(r.width * .045));
  const [t, c] = tuval(r.width, r.height + h);
  c.drawImage(r, 0, 0); r.close();
  c.fillStyle = '#16221d'; c.fillRect(0, t.height - h, t.width, h);
  c.fillStyle = '#fff'; c.textBaseline = 'middle';
  let p = Math.round(h * .58);
  const yazi = etiket(k), yer = t.width - h;
  c.font = `${p}px system-ui, sans-serif`;
  const g = c.measureText(yazi).width;
  if (g > yer) c.font = `${Math.max(12, Math.floor(p * yer / g))}px system-ui, sans-serif`;
  c.fillText(yazi, h / 2, t.height - h / 2, yer);
  return notEkle(await jpeg(t, .85), { f: fotoId, n: k.siraNo, s: h });
}
export async function seritsiz(buf, serit) {
  const r = await ac(new Blob([buf], { type: 'image/jpeg' }));
  const [t, c] = tuval(r.width, r.height - serit);
  c.drawImage(r, 0, 0); r.close();
  return jpeg(t, .92);
}
