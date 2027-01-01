/* Kayıt ve fotoğrafları cihazdan çıkmadan şifreler. Yalnızca tarayıcının kendi şifreleme işlevleri (WebCrypto) kullanılır.
   Takım anahtarı (RSA-OAEP 3072): açık yarısı herkeste, gizli yarısı yalnızca administrator ve serverda.
   Kullanıcı: kendi anahtarı (64 bayt) + imza anahtarı (ECDSA P-256); ikisi de parolasıyla kilitli saklanır.
   Paket: JSON başlık + \n + IV(16) + AES-256-CBC + HMAC-SHA256(32). Başlık da HMAC ve imzanın içindedir. */
const K = crypto.subtle, yaz = new TextEncoder(), oku = new TextDecoder();
export const TUR = 600000;
export const b64 = b => { let s = ''; for (const c of new Uint8Array(b)) s += String.fromCharCode(c); return btoa(s); };
export const b64c = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const birlestir = (...p) => { const o = new Uint8Array(p.reduce((t, x) => t + x.byteLength, 0)); let y = 0; for (const x of p) { o.set(new Uint8Array(x), y); y += x.byteLength; } return o; };
const rasgele = n => crypto.getRandomValues(new Uint8Array(n));
const OAEP = { name: 'RSA-OAEP', hash: 'SHA-256' }, EC = { name: 'ECDSA', namedCurve: 'P-256' }, IMZA = { name: 'ECDSA', hash: 'SHA-256' }, HMAC = { name: 'HMAC', hash: 'SHA-256' };

async function kapat(anahtar, veri, ek) {
  const iv = rasgele(16), a = await K.importKey('raw', anahtar.slice(0, 32), 'AES-CBC', false, ['encrypt']), m = await K.importKey('raw', anahtar.slice(32, 64), HMAC, false, ['sign']);
  const govde = birlestir(iv, await K.encrypt({ name: 'AES-CBC', iv }, a, veri));
  return birlestir(govde, await K.sign('HMAC', m, birlestir(yaz.encode(ek + '\n'), govde)));
}
async function ac(anahtar, veri, ek) {
  const m = await K.importKey('raw', anahtar.slice(32, 64), HMAC, false, ['verify']), govde = veri.slice(0, -32);
  if (veri.length < 64 || !await K.verify('HMAC', m, veri.slice(-32), birlestir(yaz.encode(ek + '\n'), govde))) throw new Error('Kilit açılamadı.');
  const a = await K.importKey('raw', anahtar.slice(0, 32), 'AES-CBC', false, ['decrypt']);
  return new Uint8Array(await K.decrypt({ name: 'AES-CBC', iv: govde.slice(0, 16) }, a, govde.slice(16)));
}
async function parolaAnahtari(parola, tuz, tur) {
  const p = await K.importKey('raw', yaz.encode(parola.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await K.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: tuz, iterations: tur }, p, 512));
}
// Parolayla kilitleme: parola hiçbir yere yazılmaz ve gönderilmez
export async function parolaylaKapat(parola, nesne) {
  const tuz = rasgele(16);
  return { tur: TUR, tuz: b64(tuz), veri: b64(await kapat(await parolaAnahtari(parola, tuz, TUR), yaz.encode(JSON.stringify(nesne)), 'parola')) };
}
export async function parolaylaAc(parola, k) {
  if (!(k.tur >= TUR)) throw new Error('Kilit açılamadı.');
  return JSON.parse(oku.decode(await ac(await parolaAnahtari(parola, b64c(k.tuz), k.tur), b64c(k.veri), 'parola')));
}
export async function takimKur() {
  const c = await K.generateKey({ ...OAEP, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['encrypt', 'decrypt']);
  return { acik: await K.exportKey('jwk', c.publicKey), gizli: await K.exportKey('jwk', c.privateKey) };
}
export async function kisiKur() {
  const c = await K.generateKey(EC, true, ['sign', 'verify']);
  return { anahtar: b64(rasgele(64)), imzaGizli: await K.exportKey('jwk', c.privateKey), imzaAcik: b64(await K.exportKey('raw', c.publicKey)) };
}
/* baglam: dosyanın yolu. Şifreli bir dosya başka bir kaydın yerine konursa açılmaz. */
export async function paketle(veri, { takimAcik, kisi, kullanici, baglam }) {
  const icerik = rasgele(64), t = await K.importKey('jwk', takimAcik, OAEP, false, ['encrypt']);
  const baslik = JSON.stringify({ s: 1, kullanici, baglam, t: b64(await K.encrypt(OAEP, t, icerik)), k: b64(await kapat(b64c(kisi.anahtar), icerik, 'icerik')) });
  const govde = await kapat(icerik, veri, baslik), i = await K.importKey('jwk', kisi.imzaGizli, EC, false, ['sign']);
  const imza = await K.sign(IMZA, i, birlestir(yaz.encode(baslik + '\n'), govde));
  return birlestir(yaz.encode(baslik + '\n'), govde, imza);
}
export async function paketAc(paket, { baglam, imzaAcik, kisi, takimGizli }) {
  const n = paket.indexOf(10), metin = oku.decode(paket.slice(0, n)), b = JSON.parse(metin), govde = paket.slice(n + 1, -64);
  const i = await K.importKey('raw', b64c(imzaAcik), EC, false, ['verify']);
  if (b.s !== 1 || b.baglam !== baglam || !await K.verify(IMZA, i, paket.slice(-64), paket.slice(0, -64))) throw new Error('Dosya değiştirilmiş veya başka birine ait.');
  const icerik = takimGizli ? new Uint8Array(await K.decrypt(OAEP, await K.importKey('jwk', takimGizli, OAEP, false, ['decrypt']), b64c(b.t))) : await ac(b64c(kisi.anahtar), b64c(b.k), 'icerik');
  return ac(icerik, govde, metin);
}

// ---- Kurtarma kodu: 125 bit rasgele, kâğıda yazılabilir ----
const HARF = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const kodUret = () => [...rasgele(25)].map(b => HARF[b & 31]).join('').replace(/.{5}(?!$)/g, '$&-');
const kodSade = k => k.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
async function kodAnahtari(kod) {
  const h = await K.importKey('raw', yaz.encode(kodSade(kod)), HMAC, false, ['sign']);
  return birlestir(await K.sign('HMAC', h, yaz.encode('kafe-sifre')), await K.sign('HMAC', h, yaz.encode('kafe-ozet')));
}
export const kodlaKapat = async (kod, nesne) => b64(await kapat(await kodAnahtari(kod), yaz.encode(JSON.stringify(nesne)), 'kod'));
export const kodlaAc = async (kod, v) => JSON.parse(oku.decode(await ac(await kodAnahtari(kod), b64c(v), 'kod')));

// ---- Davet bağlantısı: kişinin imza anahtarı, takımın açık anahtarı ve sınırlı gönderme izni. Bağlantı anahtar gibidir. ----
const url = v => b64(v).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), urlc = s => b64c(s.replace(/-/g, '+').replace(/_/g, '/'));
export async function davetAnahtari() { const { d, x, y } = (await kisiKur()).imzaGizli; return { d, x, y }; }
export const imzaAcikYap = ({ x, y }) => b64(birlestir(new Uint8Array([4]), urlc(x), urlc(y)));
export const davetYaz = ({ deneme, ad, gorunen, takimAcik, izin, anahtar: a }) => [deneme ? 'd1' : 'g1', ad, url(yaz.encode(gorunen)), takimAcik.n, a.d, a.x, a.y, url(yaz.encode(izin)), 'son'].join('.');
export function davetCoz(m) {
  const p = m.split('.'); if (p.length !== 9 || p[8] !== 'son' || !/^[dg]1$/.test(p[0])) throw new Error('Davet bağlantısı eksik kopyalanmış.');
  const [tur, ad, gorunen, n, d, x, y, izin] = p;
  try {
    if (urlc(n).length !== 384 || [d, x, y].some(v => urlc(v).length !== 32)) throw 0;
    return { deneme: tur === 'd1', ad, gorunen: oku.decode(urlc(gorunen)).slice(0, 60), izin: oku.decode(urlc(izin)),
      takimAcik: { kty: 'RSA', alg: 'RSA-OAEP-256', e: 'AQAB', ext: true, key_ops: ['encrypt'], n },
      kisi: { anahtar: b64(rasgele(64)), imzaGizli: { kty: 'EC', crv: 'P-256', ext: true, key_ops: ['sign'], d, x, y }, imzaAcik: imzaAcikYap({ x, y }) } };
  } catch { throw new Error('Davet bağlantısı eksik kopyalanmış.'); }
}
export { yaz as utf8Yaz, oku as utf8Oku };
