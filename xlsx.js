// Excel dosyasını tarayıcıda okur ve yalnızca gereken hücreleri değiştirir. Dış kütüphane kullanmaz.
export const ALANLAR = ['siraNo','sehir','kafe','yetkili','tarih','telefon','adres','pc','monitor','anakart','ekran','notlar','firmalar','mail'];
const BASLIKLAR = ['Sıra No','ŞEHİR','İnternet Cafe','Yetkili İsmi','Ziyaret Tarihi','Telefon Numarası','Adres','Kaç Adet Bilgisayar Var','Mönitör Tipi','Kullandığı Anakart','Kullandığı Ekran Kartı','Kısa Notlar','Hangi Firmalar ile çalışıyor','Mail Adresi'];

// Sona eklenen sütunlar: yeri başlığından bulunur, ilk kullanımda ilk boş sütuna açılır. Mevcut sütunlar kaymaz.
const EK = { foto: 'Fotoğraflar', klavye: 'Klavye', mouse: 'Mouse', diger: 'Diğer Ürünler',
  monitorMarka: 'Monitör Markası', anakartMarka: 'Anakart Markası', ekranMarka: 'Ekran Kartı Markası', klavyeMarka: 'Klavye Markası', mouseMarka: 'Mouse Markası', digerMarka: 'Diğer Ürün Markası' };
const YAZILAN = [...ALANLAR.slice(1), 'klavye', 'mouse', 'diger', 'monitorMarka', 'anakartMarka', 'ekranMarka', 'klavyeMarka', 'mouseMarka', 'digerMarka'];

const SUTUN = i => String.fromCharCode(65 + i);

async function zipDosyalari(buf) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf);
  let e = buf.byteLength - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Bu dosya geçerli bir Excel (.xlsx) dosyası değil.');
  const dosyalar = new Map();
  let p = dv.getUint32(e + 16, true);
  for (let i = dv.getUint16(e + 10, true); i > 0; i--) {
    const yontem = dv.getUint16(p + 10, true), boy = dv.getUint32(p + 20, true);
    const adBoy = dv.getUint16(p + 28, true), yer = dv.getUint32(p + 42, true);
    const ad = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + adBoy));
    const bas = yer + 30 + dv.getUint16(yer + 26, true) + dv.getUint16(yer + 28, true);
    dosyalar.set(ad, { yontem, veri: u8.subarray(bas, bas + boy), crc: dv.getUint32(p + 16, true), acik: dv.getUint32(p + 24, true) });
    p += 46 + adBoy + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
  }
  return dosyalar;
}
function okuyucu(dosyalar) {
  return async ad => {
    const d = dosyalar.get(ad);
    if (!d) return null;
    if (d.yontem === 0) return new TextDecoder().decode(d.veri);
    return new Response(new Blob([d.veri]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  };
}

const xml = s => new DOMParser().parseFromString(s, 'application/xml');
const metin = el => [...el.getElementsByTagName('t')].filter(t => t.parentNode.nodeName !== 'rPh').map(t => t.textContent).join('');

export function seriTarih(n, d1904) {
  return new Date(Date.UTC(1899, 11, 30) + (Math.floor(n) + (d1904 ? 1462 : 0)) * 864e5).toISOString().slice(0, 10);
}

async function kitapAc(buf) {
  const dosyalar = await zipDosyalari(buf), oku = okuyucu(dosyalar);
  const kitapXml = await oku('xl/workbook.xml');
  if (!kitapXml) throw new Error('Bu dosya geçerli bir Excel (.xlsx) dosyası değil.');
  const kitap = xml(kitapXml);
  const sayfa = [...kitap.getElementsByTagName('sheet')].find(s => s.getAttribute('name') === 'Sayfa1');
  if (!sayfa) throw new Error('"Sayfa1" sayfası bulunamadı.');
  const iliski = [...xml(await oku('xl/_rels/workbook.xml.rels')).getElementsByTagName('Relationship')]
    .find(r => r.getAttribute('Id') === sayfa.getAttribute('r:id')).getAttribute('Target');
  const yol = iliski.startsWith('/') ? iliski.slice(1) : 'xl/' + iliski;
  const d1904 = ['1', 'true'].includes(kitap.getElementsByTagName('workbookPr')[0]?.getAttribute('date1904'));
  const ortakXml = await oku('xl/sharedStrings.xml');
  const ortak = ortakXml ? [...xml(ortakXml).getElementsByTagName('si')].map(metin) : [];
  const sayfaXml = await oku(yol);

  const satirlar = [];
  const ekSutun = {};
  let ilkBos = 14;
  for (const satir of xml(sayfaXml).getElementsByTagName('row')) {
    const h = {};
    for (const c of satir.getElementsByTagName('c')) {
      const tur = c.getAttribute('t'), v = c.getElementsByTagName('v')[0]?.textContent;
      const deger = tur === 's' ? ortak[+v] : tur === 'inlineStr' ? metin(c) : v;
      if (deger != null && deger !== '') h[c.getAttribute('r').replace(/\d+/, '')] = { deger, sayi: !tur || tur === 'n', stil: c.getAttribute('s') };
    }
    const k = { satir: +satir.getAttribute('r') };
    ALANLAR.forEach((ad, i) => { k[ad] = h[SUTUN(i)]?.deger ?? ''; });
    if (k.satir === 1) {
      for (let i = 14; i < 26; i++) if (h[SUTUN(i)]) {
        ilkBos = i + 1;
        for (const a in EK) if (ekSutun[a] == null && h[SUTUN(i)].deger.trim() === EK[a]) ekSutun[a] = i;
      }
    } else {
      for (const a in EK) k[a] = h[SUTUN(ekSutun[a] ?? -1)]?.deger ?? '';
      if (h.E?.sayi) { k.tarih = seriTarih(+k.tarih, d1904); k.tarihStil = h.E.stil; }
      else { k.tarihMetin = k.tarih; k.tarih = ''; }
    }
    satirlar.push(k);
  }
  const bas = satirlar.find(k => k.satir === 1);
  if (!bas) throw new Error('Başlık satırı bulunamadı.');
  const yanlis = ALANLAR.findIndex((a, i) => bas[a].trim() !== BASLIKLAR[i]);
  if (yanlis >= 0) throw new Error(`Excel başlıkları beklenenden farklı: "${BASLIKLAR[yanlis]}" sütunu yerinde değil.`);

  // Kayıt kimlikleri Excel'in belge özelliklerinde durur: "kafe:<kimlik>" = Sıra No
  const ozelXml = await oku('docProps/custom.xml');
  const kimlikler = new Map();
  if (ozelXml) for (const p of xml(ozelXml).getElementsByTagName('property')) {
    const ad = p.getAttribute('name') ?? '';
    if (ad.startsWith('kafe:')) kimlikler.set(ad.slice(5), p.textContent.trim());
  }
  return { dosyalar, oku, yol, sayfaXml, d1904, satirlar: satirlar.filter(k => k.satir > 1), kimlikler, ozelXml, ekSutun, ilkBos };
}

export async function excelOku(buf) {
  const { satirlar, kimlikler } = await kitapAc(buf);
  const sahip = new Map([...kimlikler].map(([id, no]) => [no, id]));
  return satirlar.filter(k => k.kafe.trim()).map(({ tarihStil, ...k }) => sahip.has(k.siraNo) ? { ...k, kimlik: sahip.get(k.siraNo) } : k);
}

// ---- Yazma ----
const kacis = s => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r/g, '&#13;');
const tarihSeri = (iso, d1904) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5) - (d1904 ? 1462 : 0);
const satirDesen = no => new RegExp(`<row\\b[^>]*?\\sr="${no}"[^>]*?(?:/>|>[\\s\\S]*?</row>)`);
const hucreDesen = /<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g;

function hucreYaz(satirXml, no, sutun, alan, deger, d1904, tarihStil, yeniStil) {
  if (sutun > 13) satirXml = satirXml.replace(/^(<row\b[^>]*?)\sspans="[^"]*"/, '$1');
  const ref = SUTUN(sutun) + no;
  const hucreler = [...satirXml.matchAll(hucreDesen)].map(m => ({ x: m[0], yer: m.index, ref: m[0].match(/\sr="([A-Z]+)\d+"/)[1] }));
  const eski = hucreler.find(h => h.ref === SUTUN(sutun));
  const stil = alan === 'tarih' && tarihStil ? tarihStil : eski?.x.match(/^<c\b[^>]*?\ss="(\d+)"/)?.[1] ?? yeniStil;
  const bas = `<c r="${ref}"${stil ? ` s="${stil}"` : ''}`;
  let yeni;
  if (deger === '') yeni = bas + '/>';
  else if (alan === 'tarih') yeni = `${bas}><v>${tarihSeri(deger, d1904)}</v></c>`;
  else if (alan === 'pc' || alan === 'siraNo') yeni = `${bas}><v>${Number(deger)}</v></c>`;
  else yeni = `${bas} t="inlineStr"><is><t xml:space="preserve">${kacis(deger)}</t></is></c>`;
  if (eski) return satirXml.slice(0, eski.yer) + yeni + satirXml.slice(eski.yer + eski.x.length);
  const sonraki = hucreler.find(h => h.ref.length > 1 || h.ref > SUTUN(sutun));
  if (sonraki) return satirXml.slice(0, sonraki.yer) + yeni + satirXml.slice(sonraki.yer);
  return /\/>$/.test(satirXml) && !hucreler.length ? satirXml.replace(/\/>$/, `>${yeni}</row>`) : satirXml.replace(/<\/row>$/, yeni + '</row>');
}

/* kayitlar: cihazdaki bekleyen kayıtlar. Dönen sonuçlar: tamam | cakisma | hata.
   Aynı kimlik dosyada varsa yeni satır açılmaz, o satır güncellenir. */
export async function excelYaz(buf, kayitlar, fotoAdresi) {
  const k0 = await kitapAc(buf);
  const { satirlar, kimlikler, d1904 } = k0;
  let sx = k0.sayfaXml, degisti = false;
  const ekSutun = { ...k0.ekSutun };
  let { ilkBos } = k0;
  const baglar = [];
  const yeniKimlik = [], sonuclar = [], dokunulan = new Set();
  const tarihStil = satirlar.find(s => s.tarihStil)?.tarihStil;
  for (const k of kayitlar) {
    const yeniMi = k.kaynak === 'yeni' && !k.siraNo;
    let no = yeniMi ? kimlikler.get(k.id) : k.siraNo, hedef, alanlar;
    if (no) {
      const uyan = satirlar.filter(s => s.siraNo === String(no));
      if (uyan.length !== 1) { sonuclar.push({ id: k.id, durum: 'hata', mesaj: `Excel'de Sıra No ${no} ${uyan.length ? 'birden fazla' : 'bulunamadı'}.` }); continue; }
      [hedef] = uyan;
      alanlar = yeniMi ? YAZILAN : k.degisen;
      const cakisan = yeniMi ? [] : alanlar.filter(a => {
        const simdi = a === 'tarih' ? hedef.tarih || hedef.tarihMetin : hedef[a];
        return k.asil && a in k.asil && simdi !== k.asil[a] && simdi !== (k[a] ?? '');
      });
      if (cakisan.length) { sonuclar.push({ id: k.id, durum: 'cakisma', alanlar: cakisan }); continue; }
    } else {
      hedef = satirlar.find(s => YAZILAN.every(a => !s[a].trim()) && !s.tarihMetin?.trim() && s.siraNo);
      if (!hedef) {                          // hazır satırlar bittiyse son satırın biçimiyle yeni satır
        const son = satirlar.at(-1), sonXml = sx.match(satirDesen(son.satir))[0], n = son.satir + 1;
        hedef = { satir: n, siraNo: String(Math.max(...satirlar.map(s => +s.siraNo || 0)) + 1) };
        [...YAZILAN, 'foto'].forEach(a => { hedef[a] = ''; });
        let bos = sonXml.replace(hucreDesen, c => c.match(/^<c\b[^>]*?(?=\/?>)/)[0].replace(/\st="[^"]*"/, '') + '/>')
          .replaceAll(`r="${son.satir}"`, `r="${n}"`).replace(/r="([A-Z]+)\d+"/g, `r="$1${n}"`);
        bos = hucreYaz(bos, n, 0, 'siraNo', hedef.siraNo, d1904);
        sx = sx.replace('</sheetData>', () => bos + '</sheetData>').replace(/(<dimension ref="[A-Z]+\d+:[A-Z]+)\d+"/, `$1${n}"`);
        satirlar.push(hedef);
      }
      no = hedef.siraNo;
      alanlar = YAZILAN.filter(a => k[a]);
      yeniKimlik.push([k.id, no]); kimlikler.set(k.id, no); degisti = true;
    }
    const m = sx.match(satirDesen(hedef.satir));
    let rx = m[0];
    for (const a of alanlar) {
      const d = k[a] ?? '';
      if (hedef[a] === d) continue;
      if (a === 'tarih' && !d) continue;
      if (EK[a]) {
        if (ekSutun[a] == null) {
          const i = ekSutun[a] = ilkBos++;
          if (i > 25) throw new Error(`Excel’de "${EK[a]}" sütunu için yer yok.`);
          const b = sx.match(satirDesen(1));
          const stil = b[0].match(/<c\b(?=[^>]*\sr="N1")[^>]*\ss="(\d+)"/)?.[1];
          const yb = hucreYaz(b[0], 1, i, a, EK[a], d1904, null, stil);
          sx = sx.slice(0, b.index) + yb + sx.slice(b.index + b[0].length);
          sx = sx.replace(/(<dimension ref="[A-Z]+\d+:)([A-Z]+)(\d+")/, (_, x, h, y) => x + (h.length > 1 || h > SUTUN(i) ? h : SUTUN(i)) + y);
          m.index += yb.length - b[0].length;   // başlık satırı uzadı, hedef satır kaydı
        }
        rx = hucreYaz(rx, hedef.satir, ekSutun[a], a, d, d1904, null, rx.match(/<c\b(?=[^>]*\sr="N\d+")[^>]*\ss="(\d+)"/)?.[1]);
        if (a === 'foto') baglar.push([SUTUN(ekSutun.foto) + hedef.satir, fotoAdresi(d)]);
      } else rx = hucreYaz(rx, hedef.satir, ALANLAR.indexOf(a), a, d, d1904, tarihStil);
      hedef[a] = d; degisti = true;
      if (a === 'tarih') hedef.tarihMetin = '';
    }
    sx = sx.slice(0, m.index) + rx + sx.slice(m.index + m[0].length);
    dokunulan.add(hedef.satir);
    sonuclar.push({ id: k.id, durum: 'tamam', siraNo: no, satir: hedef.satir });
  }
  if (!degisti) return { buf, sonuclar, degisti };

  const yeni = new Map();
  if (baglar.length) sx = await bagEkle(k0, sx, baglar, yeni);
  yeni.set(k0.yol, sx);
  if (yeniKimlik.length) await kimlikEkle(k0, yeniKimlik, yeni);
  const cikti = await zipYaz(k0.dosyalar, yeni);
  await dogrula(buf, cikti, satirlar, dokunulan);
  return { buf: cikti, sonuclar, degisti };
}

// Tıklanabilir bağlantılar
async function bagEkle({ oku, yol }, sx, baglar, yeni) {
  const relYol = yol.replace(/([^/]+)$/, '_rels/$1.rels'), NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  let rel = await oku(relYol) ?? '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
  rel = rel.replace(/<Relationships\b([^>]*)\/>/, '<Relationships$1></Relationships>');
  let n = Math.max(0, ...[...rel.matchAll(/Id="rIdKafe(\d+)"/g)].map(m => +m[1])), ekle = '';
  for (const [ref, adres] of baglar) {
    const eski = sx.match(new RegExp(`<hyperlink\\b[^>]*?\\sref="${ref}"[^>]*?/>`));
    if (eski) {
      const id = eski[0].match(/\s\w+:id="([^"]+)"/)?.[1];
      sx = sx.replace(eski[0], '');
      if (id?.startsWith('rIdKafe') && !sx.includes(`"${id}"`)) rel = rel.replace(new RegExp(`<Relationship\\b[^>]*\\bId="${id}"[^>]*/>`), '');
    }
    const id = 'rIdKafe' + ++n;
    ekle += `<hyperlink xmlns:r="${NS}" ref="${ref}" r:id="${id}"/>`;
    rel = rel.replace('</Relationships>', () => `<Relationship Id="${id}" Type="${NS}/hyperlink" Target="${kacis(adres)}" TargetMode="External"/></Relationships>`);
  }
  yeni.set(relYol, rel);
  if (/<hyperlinks\b[^>]*>/.test(sx) && sx.includes('</hyperlinks>')) return sx.replace('</hyperlinks>', () => ekle + '</hyperlinks>');
  const son = sx.search(/<(?:printOptions|pageMargins|pageSetup|headerFooter|rowBreaks|colBreaks|customProperties|cellWatches|ignoredErrors|smartTags|drawing|legacyDrawing|legacyDrawingHF|picture|oleObjects|controls|webPublishItems|tableParts|extLst)\b|<\/worksheet>/);
  return sx.slice(0, son) + `<hyperlinks>${ekle}</hyperlinks>` + sx.slice(son);
}

async function kimlikEkle({ oku, ozelXml }, ekler, yeni) {
  let ox = ozelXml ?? '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"></Properties>';
  ox = ox.replace(/<Properties\b([^>]*)\/>/, '<Properties$1></Properties>');
  let pid = Math.max(1, ...[...ox.matchAll(/\spid="(\d+)"/g)].map(m => +m[1]));
  const vt = 'xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"';
  ox = ox.replace('</Properties>', () => ekler.map(([id, no]) =>
    `<property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="${++pid}" name="kafe:${kacis(id)}"><vt:lpwstr ${vt}>${no}</vt:lpwstr></property>`).join('') + '</Properties>');
  yeni.set('docProps/custom.xml', ox);
  if (ozelXml) return;
  yeni.set('[Content_Types].xml', (await oku('[Content_Types].xml')).replace('</Types>', '<Override PartName="/docProps/custom.xml" ContentType="application/vnd.openxmlformats-officedocument.custom-properties+xml"/></Types>'));
  yeni.set('_rels/.rels', (await oku('_rels/.rels')).replace('</Relationships>', '<Relationship Id="rIdKafe" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/custom-properties" Target="docProps/custom.xml"/></Relationships>'));
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc32 = u => { let c = ~0; for (const b of u) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return ~c >>> 0; };
async function zipYaz(dosyalar, yeni) {
  const tum = new Map(dosyalar);
  for (const [ad, s] of yeni) {
    const u = new TextEncoder().encode(s);
    const veri = new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    tum.set(ad, { yontem: 8, veri, crc: crc32(u), acik: u.length });
  }
  const parcalar = [], merkez = [];
  let yer = 0;
  for (const [ad, d] of tum) {
    const a = new TextEncoder().encode(ad);
    const ortak = v => { v.setUint16(0, 20, true); v.setUint16(2, 0x800, true); v.setUint16(4, d.yontem, true); v.setUint16(8, 33, true);
      v.setUint32(10, d.crc, true); v.setUint32(14, d.veri.length, true); v.setUint32(18, d.acik, true); v.setUint16(22, a.length, true); };
    const y = new Uint8Array(30), yv = new DataView(y.buffer); yv.setUint32(0, 0x04034b50, true); ortak(new DataView(y.buffer, 4));
    const c = new Uint8Array(46), cv = new DataView(c.buffer); cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); ortak(new DataView(c.buffer, 6)); cv.setUint32(42, yer, true);
    parcalar.push(y, a, d.veri); merkez.push(c, a);
    yer += 30 + a.length + d.veri.length;
  }
  const mBoy = merkez.reduce((t, x) => t + x.length, 0), e = new Uint8Array(22), ev = new DataView(e.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, tum.size, true); ev.setUint16(10, tum.size, true); ev.setUint32(12, mBoy, true); ev.setUint32(16, yer, true);
  return new Blob([...parcalar, ...merkez, e]).arrayBuffer();
}

// Yüklemeden önce son kontrol: dokunulmayan her satır eskisiyle aynı, yazılanlar beklendiği gibi olmalı.
async function dogrula(eskiBuf, yeniBuf, beklenen, dokunulan) {
  const eski = new Map((await kitapAc(eskiBuf)).satirlar.map(s => [s.satir, s]));
  const son = (await kitapAc(yeniBuf)).satirlar, bek = new Map(beklenen.map(s => [s.satir, s]));
  const ayni = (a, b) => ['siraNo', ...YAZILAN, 'foto'].every(x => a[x] === kaciksiz(b[x])) && (a.tarihMetin || '') === (b.tarihMetin || '');
  if (son.length !== beklenen.length || son.some(s => !ayni(s, (dokunulan.has(s.satir) ? bek : eski).get(s.satir))))
    throw new Error('Excel yazma kontrolü başarısız oldu, dosya gönderilmedi.');
}
const kaciksiz = s => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '');
