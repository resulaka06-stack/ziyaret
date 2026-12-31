// Buluttan bağımsız gönderme mantığı.
// depo.indir() -> { buf, surum };  depo.yukle(buf, surum) dosya o arada değiştiyse DosyaDegisti fırlatır.
import { excelYaz } from './xlsx.js';

export class DosyaDegisti extends Error {}
const bekle = ms => new Promise(r => setTimeout(r, ms));

export async function gonder(depo, kayitlar, { deneme = 6, ara = 500, fotoAdresi } = {}) {
  for (let i = 1; ; i++) {
    const { buf, surum } = await depo.indir();
    const s = await excelYaz(buf, kayitlar, fotoAdresi);
    if (!s.degisti) return { sonuclar: s.sonuclar, buf };
    try { await depo.yukle(s.buf, surum); return { sonuclar: s.sonuclar, buf: s.buf }; } catch (e) {
      if (!(e instanceof DosyaDegisti) || i >= deneme) throw e;
      await bekle(ara * i * (0.5 + Math.random()));   // iki cihaz aynı anda yeniden denemesin
    }
  }
}
