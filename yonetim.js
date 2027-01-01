// Yönetici: kişi davet etme ve hesap kapatma ekranı
import * as db from './db.js';
import * as dbx from './dropbox.js';
import { defterOku, gelenAc, gelenBagla, davetEt, kullaniciKapat, davetPaylas } from './hesap.js';

const $ = s => document.querySelector(s);
const el = (ad, oz = {}, ...c) => { const e = Object.assign(document.createElement(ad), oz); e.append(...c); return e; };
const p = (m, sinif = '') => el('p', { textContent: m, className: sinif });
const gun = t => new Date(t).toLocaleDateString('tr-TR');

export async function yonetimGoster(o, { sor, bildir }) {
  if (!o.takimGizli) return;
  const kap = $('#kullanicilar'), hata = p('', 'hata'); hata.hidden = true; hata.setAttribute('role', 'alert');
  const goster = (...ic) => kap.replaceChildren(...ic, hata);
  const dugme = (m, is, sinif = '') => el('button', { type: 'button', textContent: m, className: sinif, onclick: async e => {
    const d = e.currentTarget; hata.hidden = true; d.disabled = true;
    try { await is(); } catch (x) { console.warn(x); hata.textContent = x instanceof TypeError ? 'İnternet bağlantısı kurulamadı.' : x.message; hata.hidden = false; }
    d.disabled = false;
  } });
  // Kullanıcıların kayıt bıraktığı ayrı klasör bir kez bağlanır
  const gelenAdimi = async sonra => {
    kap.dataset.adim = 'onay';
    const k = el('input', { autocapitalize: 'off', spellcheck: false });
    goster(el('h3', { textContent: 'Gelen kutusunu bağlayın (bir kez)' }), p('Kullanıcıların kayıtları bu ayrı klasöre gelir. Kullanıcılar Excel’inize ve fotoğraflarınıza ulaşamaz.'), p('1. Dropbox sayfasını açıp izin verin.'),
      el('a', { id: 'gelenAc', className: 'dugme', target: '_blank', rel: 'noopener', textContent: 'Dropbox sayfasını aç', href: await dbx.gelenBaslat() }),
      el('label', {}, '2. Dropbox’ın gösterdiği kodu yapıştırın', k), el('div', { className: 'dugmeler' }, dugme('Gelen kutusunu bağla', async () => {
        if (!k.value.trim()) throw new Error('Kod boş.');
        try { await gelenBagla(o, k.value); } catch (x) {
          if (await db.ayarOku('gelenGiris')) throw x;
          await gelenAdimi(sonra);
          throw new Error((x instanceof TypeError ? 'İnternet bağlantısı kesildi.' : x.message) + ' Sonra Dropbox sayfasını açıp yeni kod alın.');
        }
        delete kap.dataset.adim; bildir('Gelen kutusu bağlandı.'); await sonra();
      }, 'ana')));
  };
  const liste = async () => {
    if (!await dbx.bagliMi()) return goster(p('Önce Dropbox’a bağlanın.'));
    if (!dbx.GELEN_ANAHTAR) return goster(p('Gelen kutusu henüz hazır değil. Hazır olunca buradan kullanıcı ekleyeceksiniz.'));
    if (!kap.children.length) goster(p('Kullanıcılar alınıyor…'));
    let l;
    try { if (!await gelenAc(o)) return kap.dataset.adim === 'onay' ? undefined : gelenAdimi(basla); l = (await defterOku(o)).liste; } catch (e) { console.warn(e); return goster(p(e instanceof TypeError ? 'Kullanıcı listesi için internet gerekir.' : e.message), dugme('Yeniden dene', liste)); }
    if (kap.dataset.adim === 'onay') return;           // liste gelirken onaya başlanmış
    goster(...(l.length ? [el('ul', { className: 'kisiler' }, ...l.map(k => el('li', {}, el('div', {}, el('strong', { textContent: k.gorunen }), el('small', { textContent: k.ad + (k.durum === 'etkin' ? `, eklendi: ${gun(k.onay)}` : `, kapatıldı: ${gun(k.kapanis)}`) })),
      dugme('Yeni davet', async () => { const b = { ad: k.ad, gorunen: k.gorunen }; await db.ayarYaz('onayda', b); await izinAdimi(b); }),
      ...(k.durum === 'etkin' ? [dugme('Kapat', async () => {
        if (await sor(`${k.gorunen} (${k.ad}) artık kayıt gönderemesin mi? Gönderdiği kayıtlar silinmez.`, [['Vazgeç', ''], ['Hesabı kapat', 'kapat', 'tehlike']]) !== 'kapat') return;
        await kullaniciKapat(o, k.ad); bildir('Hesap kapatıldı.'); await liste();
      }, 'tehlike')] : []))))] : [p('Henüz kullanıcı yok.')]), dugme('Kullanıcı ekle', async () => kisiAl(), 'ana'));
  };
  const birak = async () => { delete kap.dataset.adim; await db.ayarYaz('onayda', null); await liste(); };
  const kisiAl = () => {
    kap.dataset.adim = 'onay';
    const a = el('input', { autocomplete: 'off', autocapitalize: 'words', maxLength: 60 });
    goster(el('label', {}, 'Kişinin adı soyadı', a), el('div', { className: 'dugmeler' }, dugme('Devam et', async () => {
      const gorunen = a.value.replace(/\s+/g, ' ').trim(); if (!gorunen) throw new Error('Ad soyad yazın.');
      const b = { gorunen }; await db.ayarYaz('onayda', b); await izinAdimi(b);
    }, 'ana'), dugme('Vazgeç', birak)));
    a.focus();
  };
  const izinAdimi = async b => {
    kap.dataset.adim = 'onay';
    const k = el('input', { autocapitalize: 'off', spellcheck: false });
    goster(p(b.gorunen, 'uyari'), p('1. Dropbox sayfasını açıp izin verin. Bu izin yalnızca gelen kutusuna kayıt bırakmaya yarar.'),
      el('a', { id: 'sinirliAc', className: 'dugme', target: '_blank', rel: 'noopener', textContent: 'Dropbox sayfasını aç', href: await dbx.sinirliBaslat() }),
      el('label', {}, '2. Dropbox’ın gösterdiği kodu yapıştırın', k), el('div', { className: 'dugmeler' }, dugme('Daveti hazırla', async () => {
        if (!k.value.trim()) throw new Error('Kod boş.');
        let link;
        try { link = await davetEt(o, b, k.value); } catch (x) {
          if (await db.ayarOku('sinirli')) throw x;      // kod henüz kullanılmadı, ekran aynı kalır
          await izinAdimi(b);                            // kod harcandı: yeni bağlantı ve boş kutu, hata yazısı altta kalır
          throw new Error((x instanceof TypeError ? 'İnternet bağlantısı kesildi.' : x.message) + ' Yeniden denemek için Dropbox sayfasını açıp yeni kod alın.');
        }
        await db.ayarYaz('onayda', null);
        goster(el('h3', { textContent: `${b.gorunen} için davet hazır` }), p('Kişi bu bağlantıya dokunup şifresini belirleyince girer.'), davetPaylas(link, b.gorunen),
          p('Bağlantı anahtar gibidir: yalnızca bu kişiye gönderin. Yanlış kişiye giderse hesabı Kapat ile kapatın.', 'uyari'), dugme('Bitti', birak));
      }, 'ana'), dugme('Vazgeç', birak)));
  };
  if (kap.dataset.adim) return;
  const basla = async () => {
    let yarim = await db.ayarOku('onayda'); if (yarim?.kutu) yarim = null;            // Dropbox sayfasına gidince uygulama yeniden açılmış olabilir
    // Yarım davet ancak gelen kutusu hazırsa sürer; değilse liste() önce onu bağlatır
    return yarim && await dbx.bagliMi() && await gelenAc(o).catch(() => false) ? izinAdimi(yarim) : liste();
  };
  return basla();
}
