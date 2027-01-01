// Ayarlar, Model listesi: marka ve model ekleme, arama, silme. Hazır katalog değişmez; eklenenler cihazda saklanır.
import { anahtar, markaAyir, modelOnerileri, katalogdaMi } from './oneri.js';

const $ = s => document.querySelector(s);
const el = (ad, oz = {}, ...c) => { const e = Object.assign(document.createElement(ad), oz); e.append(...c); return e; };
const sade = s => s.replace(/\s+/g, ' ').trim();
const YENI = '+yeni', ILK = 15;

// oku() → { liste, oneriler }; kaydet(yeniListe) saklar ve önerileri yeniler. Dönen işlev ekranı yeniler.
export function modelEkrani(oku, kaydet) {
  let hepsi = false;
  const grup = $('#mGrup'), marka = $('#mMarka'), yeniMarka = $('#mYeniMarka'), model = $('#mModel'), not = $('#mNot');
  const firmaMi = () => grup.value === 'firmalar';
  const yaz = (m, hata) => { not.textContent = m; not.className = hata ? 'hata' : 'rNot'; };
  const markalar = () => {
    const secili = marka.value, l = firmaMi() ? [] : oku().oneriler['marka_' + grup.value].map(o => o.metin).sort((a, b) => a.localeCompare(b, 'tr'));
    marka.replaceChildren(el('option', { value: '', textContent: 'Tüm markalar' }), ...l.map(m => el('option', { value: m, textContent: m })), el('option', { value: YENI, textContent: '+ Yeni marka ekle' }));
    marka.value = secili === YENI || l.includes(secili) ? secili : '';
  };
  const liste = () => {
    const tur = grup.value, { oneriler, liste: benim } = oku(), ekli = new Map((benim[tur] ?? []).map(m => [anahtar(m), m]));
    const secili = marka.value === YENI ? '' : marka.value, ara = anahtar(model.value);
    const tam = m => secili ? secili + ' ' + m : m;
    const l = marka.value === YENI ? [] : (firmaMi() ? oneriler.firmalar : modelOnerileri(secili && tur !== 'ekran' ? oneriler[tur].filter(o => markaAyir(o.metin, tur).marka) : oneriler[tur], secili, tur)).filter(o => anahtar(o.metin).includes(ara) && (firmaMi() || markaAyir(o.metin, tur).model || secili))
      .map(o => { const asil = ekli.get(anahtar(tam(o.metin))) ?? ekli.get(o.a); return { ...o, asil: asil && !katalogdaMi(asil, tur) ? asil : null }; })
      .sort((a, b) => !!b.asil - !!a.asil || a.metin.localeCompare(b.metin, 'tr', { numeric: true }));
    $('#mSayi').textContent = marka.value === YENI ? '' : l.length ? `${l.length.toLocaleString('tr-TR')} ${firmaMi() ? 'firma' : 'model'}` : ara ? 'Listede yok. Eklemek için Ekle’ye basın.' : 'Henüz yok.';
    $('#mListe').replaceChildren(...(hepsi ? l : l.slice(0, ILK)).map(o => el('li', {}, el('div', {}, el('span', { textContent: o.metin }), ...(o.sayi ? [el('small', { textContent: `${o.sayi} kayıtta var` })] : [])),
      ...(o.asil ? [el('button', { type: 'button', className: 'tehlike', textContent: 'Sil', ariaLabel: o.metin + ' sil', onclick: () => sil(o.asil) })] : []))));
    const d = $('#mDaha'); d.hidden = hepsi || l.length <= ILK; d.textContent = `Tümünü göster (${l.length.toLocaleString('tr-TR')})`;
  };
  const goster = () => {
    $('#mMarkaKap').hidden = firmaMi(); $('#mYeniKap').hidden = firmaMi() || marka.value !== YENI;
    $('#mModelAd').textContent = firmaMi() ? 'Firma adı (arayın veya yenisini yazın)' : 'Model (arayın veya yenisini yazın)';
    liste();
  };
  const sil = async m => {
    const tur = grup.value, l = structuredClone(oku().liste), b = firmaMi() ? '' : markaAyir(m, tur).marka;
    l[tur] = l[tur].filter(x => x !== m);
    const eklenen = l.markalar?.[tur];                // son modeli silinen yeni marka da kalkar
    if (eklenen && !l[tur].some(x => anahtar(markaAyir(x, tur).marka) === anahtar(b))) l.markalar[tur] = eklenen.filter(x => anahtar(x) !== anahtar(b));
    await kaydet(l); markalar(); goster(); yaz(`${m} silindi.`);
  };
  const ekle = async () => {
    const tur = grup.value, { oneriler, liste: eski } = oku(), m = sade(model.value), yeni = marka.value === YENI;
    let b = firmaMi() ? '' : yeni ? sade(yeniMarka.value) : marka.value;
    if (yeni && !firmaMi() && !b) { yeniMarka.focus(); return yaz('Yeni markanın adını yazın.', true); }
    if (!anahtar(m)) { model.focus(); return yaz(firmaMi() ? 'Firma adını yazın.' : 'Model adını yazın.', true); }
    if (/[,;]/.test(m + b)) return yaz('Virgül ve noktalı virgül kullanmayın. Her modeli ayrı ekleyin.', true);
    let ad = m;                                       // marka modelin başına bir kez yazılır
    if (!firmaMi()) {
      const bilinen = oneriler['marka_' + tur].find(o => anahtar(o.metin) === anahtar(b)); if (bilinen) b = bilinen.metin;
      if (!b) b = markaAyir(m, tur).marka;
      if (!b && tur !== 'ekran') return yaz('Önce marka seçin. Listede yoksa “+ Yeni marka ekle”yi seçin.', true);
      if (b && m.toLocaleLowerCase('tr').startsWith(b.toLocaleLowerCase('tr') + ' ')) ad = b + ' ' + m.slice(b.length + 1); else if (b) ad = b + ' ' + m;
      if (anahtar(ad) === anahtar(b)) return yaz('Model adını yazın.', true);
    }
    if (oneriler[tur].some(o => o.a === anahtar(ad)) || (eski[tur] ?? []).some(x => anahtar(x) === anahtar(ad)) || (!firmaMi() && katalogdaMi(ad, tur))) return yaz(`${ad} zaten listede.`, true);
    const l = structuredClone(eski); l[tur] = [...(l[tur] ?? []), ad];
    if (b && yeni && !oneriler['marka_' + tur].some(o => anahtar(o.metin) === anahtar(b))) l.markalar = { ...l.markalar, [tur]: [...(l.markalar?.[tur] ?? []), b] };
    await kaydet(l); model.value = yeniMarka.value = ''; hepsi = false; markalar(); if (b) marka.value = b;
    goster(); yaz(`${ad} eklendi. Yeni ziyaret ekranında öneri olarak çıkar.`); model.focus();
  };
  const guvenli = is => () => is().catch(e => { console.warn(e); yaz('Kaydedilemedi: ' + e.message, true); });
  grup.onchange = () => { hepsi = false; marka.value = ''; model.value = ''; yaz(''); markalar(); goster(); };
  marka.onchange = () => { hepsi = false; yaz(''); goster(); if (marka.value === YENI) yeniMarka.focus(); };
  model.oninput = () => { hepsi = false; yaz(''); liste(); };
  $('#mEkle').onclick = guvenli(ekle);
  for (const g of [model, yeniMarka]) g.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('#mEkle').click(); } };
  $('#mDaha').onclick = () => { hepsi = true; liste(); };
  return () => { markalar(); goster(); };
}
