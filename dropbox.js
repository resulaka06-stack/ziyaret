// Dropbox girişi (PKCE, gizli anahtar yok) ve dosya işlemleri. Uygulama yalnızca kendi klasörünü görür.
import { ayarOku, ayarYaz, DENEME } from './db.js';
import { DosyaDegisti } from './senkron.js';

const ANAHTAR = 'obkywpuh1ib6m36';        // App key: gizli değildir
/* Gelen kutusu ayrı bir Dropbox uygulamasıdır ve yalnızca kendi klasörünü görür. Kullanıcı izinleri buradan verilir;
   böylece kullanıcının izni Excel'e, fotoğraflara ve kullanıcı listesine hiçbir şekilde ulaşmaz. */
export const GELEN_ANAHTAR = '1fq96c2le1d3ke8';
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
  return g && adres(g.dogrulayici);
}
const adres = async (dogrulayici, ek = {}, anahtar = ANAHTAR) => 'https://www.dropbox.com/oauth2/authorize?' + new URLSearchParams({
  client_id: anahtar, response_type: 'code', token_access_type: 'offline',
  code_challenge_method: 'S256', code_challenge: b64(await ozet(new TextEncoder().encode(dogrulayici))), ...ek,
});

// ---- Gelen kutusunun yönetici izni: bir kez alınır, şifreli olarak yöneticinin klasöründe saklanır ----
export async function gelenBaslat() {
  const g = await ayarOku('gelenGiris') ?? { dogrulayici: rastgele() };
  await ayarYaz('gelenGiris', g);
  return adres(g.dogrulayici, {}, GELEN_ANAHTAR);
}
export async function gelenTamamla(kod) {
  const v = await kodKullan('gelenGiris', kod), izinler = (v.scope ?? '').split(' ');
  const eksik = ['files.metadata.read', 'files.content.read', 'files.content.write'].filter(i => !izinler.includes(i));
  if (eksik.length || !v.refresh_token) {
    await iptal(v.access_token);
    throw new Error(`Gelen kutusu uygulamasında izin eksik: ${eksik.join(', ')}. Dropbox’ta o uygulamanın Permissions sekmesinde işaretleyip Submit’e basın.`);
  }
  return v.refresh_token;
}
async function kodKullan(ad, kod) {
  const g = await ayarOku(ad);
  if (!g) throw new Error('Önce Dropbox sayfasını açın.');
  let v;
  try { v = await jeton({ grant_type: 'authorization_code', code: kod.replace(/\s/g, ''), code_verifier: g.dogrulayici }, GELEN_ANAHTAR); } catch (e) {
    throw e instanceof GirisGerekli ? new Error('Kod kabul edilmedi. Dropbox sayfasını açıp yeni kod alın.') : e;
  }
  await ayarYaz(ad, null);
  return v;
}

// ---- Kullanıcıya verilen sınırlı izin: gelen kutusuna dosya bırakır, dosya içeriği okuyamaz ----
const YALNIZ_YAZ = 'files.content.write';
// Dropbox yazma izninin yanına bunları kendisi ekler: dosya adları (yalnızca gelen kutusunda) ve hesap bilgisi
const EKLENEN = [YALNIZ_YAZ, 'files.metadata.read', 'account_info.read'];
export async function sinirliBaslat() {
  const g = await ayarOku('sinirli') ?? { dogrulayici: rastgele() };
  await ayarYaz('sinirli', g);
  return adres(g.dogrulayici, { scope: YALNIZ_YAZ }, GELEN_ANAHTAR);
}
export async function sinirliTamamla(kod) {
  const v = await kodKullan('sinirli', kod);
  const izinler = (v.scope ?? '').split(' ').filter(Boolean);
  // Beklenenden geniş izin asla kullanıcıya gitmez
  if (!izinler.includes(YALNIZ_YAZ) || izinler.some(i => !EKLENEN.includes(i)) || !v.refresh_token) {
    await iptal(v.access_token);
    throw new Error(`Dropbox beklenenden farklı bir izin verdi, kullanılmadı ve iptal edildi. Verilen izin: ${izinler.join(', ') || 'boş'}${v.refresh_token ? '' : ' (kalıcı değil)'}.`);
  }
  return v.refresh_token;
}
async function iptal(erisimJetonu) {
  const y = await fetch('https://api.dropboxapi.com/2/auth/token/revoke', { method: 'POST', headers: { Authorization: 'Bearer ' + erisimJetonu } });
  if (!y.ok && y.status !== 401) throw new Error('Dropbox izni kapatılamadı (' + y.status + '). Yeniden deneyin.');
}
export async function izinKapat(yenileme) {
  let v;
  try { v = await jeton({ grant_type: 'refresh_token', refresh_token: yenileme }, GELEN_ANAHTAR); } catch (e) { if (e.kesin) return; throw e; }   // zaten kapalı
  await iptal(v.access_token);
}
async function jeton(govde, anahtar = ANAHTAR) {
  const y = await fetch('https://api.dropboxapi.com/oauth2/token', { method: 'POST', body: new URLSearchParams({ client_id: anahtar, ...govde }) });
  const v = await y.json().catch(() => ({}));
  if (y.status === 400 || y.status === 401) throw Object.assign(new GirisGerekli('Dropbox girişi yenilenmeli.'), { kesin: v.error === 'invalid_grant' });
  if (!y.ok) throw new Error('Dropbox yanıt vermedi (' + y.status + ').');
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
  ANA.izin = v.refresh_token;
  ANA.erisim = { jeton: v.access_token, son: Date.now() + (v.expires_in - 120) * 1000 };
}
// Giriş yapılınca izin şifrenin arkasından çıkarılıp yalnızca bellekte tutulur
const ANA = { anahtar: ANAHTAR, izin: null, erisim: null }, GELEN = { anahtar: GELEN_ANAHTAR, izin: null, erisim: null };
let birincil = ANA;                                    // kullanıcıda gelen kutusu, yöneticide asıl klasör
export const izinVer = (y, kullanici = false) => { ANA.izin = ANA.erisim = GELEN.izin = GELEN.erisim = null; birincil = kullanici ? GELEN : ANA; birincil.izin = y ?? null; };
export const gelenIzinVer = y => { GELEN.izin = y; GELEN.erisim = null; };
export const gelenVar = () => !!GELEN.izin;
export const gelenDene = () => izinDene(GELEN);
export const izinAl = () => ANA.izin;
const yenilemeOku = async (b = birincil) => b.izin ?? (b === ANA ? (await ayarOku('dropbox'))?.yenileme : null);
export const bagliMi = async () => !!await yenilemeOku();
export async function cikis() {
  try { await istek('https://api.dropboxapi.com/2/auth/token/revoke', { method: 'POST' }, birincil); } catch { /* internetsiz de çıkılabilsin */ }
  izinVer(null); await ayarYaz('dropbox', null);
}

// İzin kapatıldıysa GirisGerekli fırlatır
export async function izinDene(b = birincil) {
  if (b.erisim && Date.now() <= b.erisim.son) return;
  const y = await yenilemeOku(b);
  if (!y) throw new GirisGerekli('Dropbox’a bağlı değil.');
  const v = await jeton({ grant_type: 'refresh_token', refresh_token: y }, b.anahtar);
  b.erisim = { jeton: v.access_token, son: Date.now() + (v.expires_in - 120) * 1000 };
}
async function istek(adres, secenek, b = ANA, yenidenMi = false) {
  await izinDene(b);
  const y = await fetch(adres, { ...secenek, headers: { ...secenek.headers, Authorization: 'Bearer ' + b.erisim.jeton } });
  if (y.ok) return y;
  if (y.status === 401 && !yenidenMi) { b.erisim = null; return istek(adres, secenek, b, true); }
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
async function yukle(yol, buf, mode, b) {
  const beklenen = await icerikOzeti(buf);           // Dropbox bozuk ulaşan dosyayı kaydetmeden reddeder
  const y = await istek('https://content.dropboxapi.com/2/files/upload', { method: 'POST', body: buf,
    headers: { 'Content-Type': 'application/octet-stream', 'Dropbox-API-Arg': arg({ path: yol, mode, autorename: false, mute: true, strict_conflict: true, content_hash: beklenen }) } }, b);
  const v = await y.json();
  if (v.content_hash !== beklenen) throw new Error('Yüklenen dosya doğrulanamadı.');
  return v;
}
export const FOTO_KOK = (DENEME ? '/Deneme' : '') + '/Kafe Fotoğrafları/';
// Yalnızca sizin hesabınızla açılan bağlantı; klasör paylaşılmaz.
export const webAdresi = klasor => 'https://www.dropbox.com/home' + ('/Apps/KafeZiyaret-4821' + FOTO_KOK + klasor).split('/').map(encodeURIComponent).join('/');
const rpc = async (ad, govde, b) => (await istek('https://api.dropboxapi.com/2/files/' + ad, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(govde) }, b)).json();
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
// Kullanıcı zarflarının gidip geldiği ayrı klasör
export const gelenDepo = {
  yukle: (yol, buf, mode) => yukle(yol, buf, mode, GELEN),
  sil: yol => rpc('delete_v2', { path: yol }, GELEN),
  indir: async yol => (await istek('https://content.dropboxapi.com/2/files/download', { method: 'POST', headers: { 'Dropbox-API-Arg': arg({ path: yol }) } }, GELEN)).arrayBuffer(),
  tasi: (nereden, nereye) => rpc('move_v2', { from_path: nereden, to_path: nereye, autorename: false }, GELEN),
  agac: yol => agac(yol, GELEN),
};
export async function agac(yol, b) {                     // alt klasörlerle birlikte bütün dosyalar
  const hepsi = [];
  try {
    let y = await rpc('list_folder', { path: yol, recursive: true }, b);
    for (;;) { hepsi.push(...y.entries); if (!y.has_more) break; y = await rpc('list_folder/continue', { cursor: y.cursor }, b); }
  } catch (e) { if (!(e instanceof DosyaYok)) throw e; }
  return hepsi.filter(e => e['.tag'] === 'file').map(e => ({ yol: e.path_lower, zaman: e.server_modified, boy: e.size }));
}
export const dosyaYaz = (yol, buf, surum) => yukle(yol, buf, surum ? { '.tag': 'update', update: surum } : 'add');
export async function dosyaOku(yol) {
  const y = await istek('https://content.dropboxapi.com/2/files/download', { method: 'POST', headers: { 'Dropbox-API-Arg': arg({ path: yol }) } });
  const bilgi = JSON.parse(y.headers.get('dropbox-api-result')), buf = await y.arrayBuffer();
  if (bilgi.content_hash !== await icerikOzeti(buf)) throw new Error('Dosya eksik indi.');
  return { buf, surum: bilgi.rev };
}
export const excelDepo = {
  indir: () => dosyaOku(EXCEL),
  yukle: (buf, surum) => yukle(EXCEL, buf, { '.tag': 'update', update: surum }),
  ilkYukleme: buf => yukle(EXCEL, buf, 'add'),
};
export async function alanBilgisi() {
  const v = await (await istek('https://api.dropboxapi.com/2/users/get_space_usage', { method: 'POST' })).json();
  return { dolu: v.used, toplam: v.allocation?.allocated ?? 0 };
}
