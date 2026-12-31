// Dropbox girişi (PKCE, gizli anahtar yok) ve dosya işlemleri. Uygulama yalnızca kendi klasörünü görür.
import { ayarOku, ayarYaz, DENEME } from './db.js';
import { DosyaDegisti } from './senkron.js';

const ANAHTAR = 'obkywpuh1ib6m36';        // App key: gizli değildir
export const EXCEL = (DENEME ? '/Deneme' : '') + '/Kafe Ziyaretleri.xlsx';
export class GirisGerekli extends Error {}
export class DosyaYok extends Error {}

const b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rastgele = () => b64(crypto.getRandomValues(new Uint8Array(48)));
const ozet = async v => new Uint8Array(await crypto.subtle.digest('SHA-256', v));

// Dropbox'ın göstereceği kodu elle yapıştırma yöntemi: dönüş adresi gerekmez.
export async function girisBaslat() {
  const dogrulayici = rastgele();
  await ayarYaz('giris', { dogrulayici });
  return girisAdresi();
}
export async function girisAdresi() {
  const g = await ayarOku('giris');
  return g && 'https://www.dropbox.com/oauth2/authorize?' + new URLSearchParams({
    client_id: ANAHTAR, response_type: 'code', token_access_type: 'offline',
    code_challenge_method: 'S256', code_challenge: b64(await ozet(new TextEncoder().encode(g.dogrulayici))),
  });
}
async function jeton(govde) {
  const y = await fetch('https://api.dropboxapi.com/oauth2/token', { method: 'POST', body: new URLSearchParams({ client_id: ANAHTAR, ...govde }) });
  const v = await y.json().catch(() => ({}));
  if (!y.ok) throw y.status === 400 || y.status === 401 ? new GirisGerekli('Dropbox girişi yenilenmeli.') : new Error('Dropbox yanıt vermedi (' + y.status + ').');
  return v;
}
export async function girisTamamla(kod) {
  const g = await ayarOku('giris');
  if (!g) throw new Error('Önce Dropbox’a bağlan düğmesine basın.');
  let v;
  try { v = await jeton({ grant_type: 'authorization_code', code: kod.replace(/\s/g, ''), code_verifier: g.dogrulayici }); } catch (e) {
    throw e instanceof GirisGerekli ? new Error('Kod kabul edilmedi. Kodun tamamını kopyalayın ya da Dropbox sayfasını açıp yeni kod alın.') : e;
  }
  await ayarYaz('dropbox', { yenileme: v.refresh_token });
  await ayarYaz('giris', null);
  erisim = { jeton: v.access_token, son: Date.now() + (v.expires_in - 120) * 1000 };
}
export const bagliMi = async () => !!(await ayarOku('dropbox'))?.yenileme;
export async function cikis() {
  try { await istek('https://api.dropboxapi.com/2/auth/token/revoke', { method: 'POST' }); } catch { /* internetsiz de çıkılabilsin */ }
  erisim = null; await ayarYaz('dropbox', null);
}

let erisim = null;
async function istek(adres, secenek, yenidenMi = false) {
  if (!erisim || Date.now() > erisim.son) {
    const y = (await ayarOku('dropbox'))?.yenileme;
    if (!y) throw new GirisGerekli('Dropbox’a bağlı değil.');
    const v = await jeton({ grant_type: 'refresh_token', refresh_token: y });
    erisim = { jeton: v.access_token, son: Date.now() + (v.expires_in - 120) * 1000 };
  }
  const y = await fetch(adres, { ...secenek, headers: { ...secenek.headers, Authorization: 'Bearer ' + erisim.jeton } });
  if (y.ok) return y;
  if (y.status === 401 && !yenidenMi) { erisim = null; return istek(adres, secenek, true); }
  const m = await y.text();
  if (y.status === 409 && m.includes('not_found')) throw new DosyaYok('Dropbox’ta Excel dosyası yok.');
  if (y.status === 409 && m.includes('conflict')) throw new DosyaDegisti('Dosya başka yerde değişti.');
  if (m.includes('insufficient_space')) throw new Error('Dropbox alanı dolu.');
  if (/missing_scope|required scope/.test(m)) {
    const izin = m.match(/[a-z_]+\.[a-z_]+\.(?:read|write)|account_info\.read/)?.[0];
    throw new Error(`Dropbox izni eksik${izin ? ': ' + izin : ''}. Dropbox’ta Permissions sekmesinde izni işaretleyip Submit’e basın, sonra burada bağlantıyı kesip yeniden bağlanın.`);
  }
  if (y.status === 429) throw new Error('Dropbox yoğun, biraz sonra yeniden denenecek.');
  throw new Error(`Dropbox hatası (${y.status}): ${m.slice(0, 200)}`);
}
const arg = o => JSON.stringify(o).replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

async function icerikOzeti(buf) {
  const p = [];
  for (let i = 0; i < buf.byteLength; i += 4194304) p.push(await ozet(buf.slice(i, i + 4194304)));
  const t = await ozet(await new Blob(p).arrayBuffer());
  return [...t].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function yukle(yol, buf, mode) {
  const y = await istek('https://content.dropboxapi.com/2/files/upload', { method: 'POST', body: buf,
    headers: { 'Content-Type': 'application/octet-stream', 'Dropbox-API-Arg': arg({ path: yol, mode, autorename: false, mute: true, strict_conflict: true }) } });
  const v = await y.json();
  if (v.content_hash !== await icerikOzeti(buf)) throw new Error('Yüklenen dosya doğrulanamadı.');
  return v;
}
export const FOTO_KOK = (DENEME ? '/Deneme' : '') + '/Kafe Fotoğrafları/';
// Yalnızca sizin hesabınızla açılan bağlantı; klasör paylaşılmaz.
export const webAdresi = klasor => 'https://www.dropbox.com/home' + ('/Apps/KafeZiyaret-4821' + FOTO_KOK + klasor).split('/').map(encodeURIComponent).join('/');
const rpc = async (ad, govde) => (await istek('https://api.dropboxapi.com/2/files/' + ad, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(govde) })).json();
export const fotoDepo = {
  yukle,
  bilgi: yol => rpc('get_metadata', { path: yol }),
  sil: yol => rpc('delete_v2', { path: yol }),
  indir: async yol => (await istek('https://content.dropboxapi.com/2/files/download', { method: 'POST', headers: { 'Dropbox-API-Arg': arg({ path: yol }) } })).arrayBuffer(),
  async listele(yol) {
    const hepsi = [];
    try {
      let y = await rpc('list_folder', { path: yol });
      for (;;) { hepsi.push(...y.entries); if (!y.has_more) break; y = await rpc('list_folder/continue', { cursor: y.cursor }); }
    } catch (e) { if (!(e instanceof DosyaYok)) throw e; }
    return hepsi.map(e => ({ ad: e.name, yol: e.path_lower, id: e.id, dosyaMi: e['.tag'] === 'file' }));
  },
};
export const excelDepo = {
  async indir() {
    const y = await istek('https://content.dropboxapi.com/2/files/download', { method: 'POST', headers: { 'Dropbox-API-Arg': arg({ path: EXCEL }) } });
    const bilgi = JSON.parse(y.headers.get('dropbox-api-result')), buf = await y.arrayBuffer();
    if (bilgi.content_hash !== await icerikOzeti(buf)) throw new Error('Dosya eksik indi.');
    return { buf, surum: bilgi.rev };
  },
  yukle: (buf, surum) => yukle(EXCEL, buf, { '.tag': 'update', update: surum }),
  ilkYukleme: buf => yukle(EXCEL, buf, 'add'),
};
export async function alanBilgisi() {
  const v = await (await istek('https://api.dropboxapi.com/2/users/get_space_usage', { method: 'POST' })).json();
  return { dolu: v.used, toplam: v.allocation?.allocated ?? 0 };
}
