// Bulunulan yerin adresi. Yalnızca düğmeye basınca çalışır; dışarıya sadece enlem ve boylam gider.
// Hizmet: OpenStreetMap Nominatim. Kurallar: https://operations.osmfoundation.org/policies/nominatim/
const ADRES = 'https://nominatim.openstreetmap.org/reverse';
const bellek = new Map();

export const koordinatOku = m => { const e = String(m).trim().match(/^(-?\d{1,2}\.\d{3,}), (-?\d{1,3}\.\d{3,})$/); return e && { enlem: +e[1], boylam: +e[2] }; };
export const koordinatYaz = k => `${k.enlem.toFixed(5)}, ${k.boylam.toFixed(5)}`;

export function konumAl() {
  if (!navigator.geolocation) return Promise.reject(new Error('Bu cihaz konum bilgisini desteklemiyor.'));
  return new Promise((tamam, hata) => navigator.geolocation.getCurrentPosition(
    p => tamam({ enlem: p.coords.latitude, boylam: p.coords.longitude, sapma: Math.round(p.coords.accuracy) }),
    e => hata(new Error(e.code === 1 ? 'Konum izni verilmemiş. Telefonun ayarlarından bu uygulama için konum iznini açın.' : 'Konum bulunamadı. Konum servisinin açık olduğundan emin olup tekrar deneyin.')),
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }));
}
export function adresMetni(a = {}) {
  const sokak = [a.road ?? a.pedestrian, a.house_number && 'No: ' + a.house_number].filter(Boolean).join(' ');
  const ilce = a.town ?? a.city_district ?? a.county ?? a.district ?? a.municipality, il = a.province ?? a.state ?? a.city;
  const yer = [...new Set([ilce, il].filter(Boolean))].join('/');
  return [a.neighbourhood ?? a.quarter ?? a.suburb ?? a.village, sokak, [a.postcode, yer].filter(Boolean).join(' ')].filter(Boolean).join(', ');
}
// Aynı yer yeniden sorulmaz; sorgular arasında en az 1 saniye bırakılır
export async function adresBul(k) {
  const yer = koordinatYaz(k);
  if (bellek.has(yer)) return bellek.get(yer);
  // Son sorgu zamanı saklanır; uygulama kapanıp açılsa da sınır geçerli kalır
  const bekle = Math.min(1100, +(localStorage.getItem('sonAdresSorgusu') ?? 0) + 1100 - Date.now());
  if (bekle > 0) await new Promise(r => setTimeout(r, bekle));
  localStorage.setItem('sonAdresSorgusu', Date.now());
  const [lat, lon] = yer.split(', ');
  const y = await fetch(`${ADRES}?${new URLSearchParams({ format: 'jsonv2', lat, lon, zoom: 18, addressdetails: 1, 'accept-language': 'tr' })}`, { credentials: 'omit', signal: AbortSignal.timeout(12000) });
  if (!y.ok) throw new Error('Adres hizmeti yanıt vermedi (' + y.status + ').');
  const m = adresMetni((await y.json()).address);
  if (!m) throw new Error('Bu konum için adres bulunamadı.');
  bellek.set(yer, m);
  return m;
}
