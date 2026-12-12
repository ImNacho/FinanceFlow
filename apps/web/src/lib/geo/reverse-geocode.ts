import { LRUCache } from 'lru-cache';

/**
 * Geocodificación con Nominatim de OpenStreetMap.
 *
 * - `reverseGeocode`: coordenadas del iPhone → dirección legible.
 * - `searchPlace`: nombre del comercio + ciudad → punto aproximado (estimación).
 * - Solo se envían coordenadas o el nombre del comercio y la ciudad; nunca montos ni datos del usuario.
 * - Caché LRU para no repetir consultas del mismo lugar.
 * - Política de Nominatim: máx. 1 solicitud por segundo e identificarse con User-Agent. Las solicitudes
 *   esperan su turno (hasta 1,5 s); si no alcanza, la app usa las coordenadas o la ciudad.
 * - Se desactiva con GEOCODING_PROVIDER=off; NOMINATIM_URL permite usar un servidor propio.
 */

export interface ReverseGeocodeResult {
  label: string;
  neighborhood: string | null;
  city: string | null;
}

export interface PlaceSearchResult {
  lat: number;
  lon: number;
  label: string;
  city: string | null;
}

interface NominatimAddress {
  road?: string;
  pedestrian?: string;
  house_number?: string;
  neighbourhood?: string;
  suburb?: string;
  quarter?: string;
  city_district?: string;
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  state?: string;
}

const reverseCache = new LRUCache<string, ReverseGeocodeResult>({ max: 2000, ttl: 1000 * 60 * 60 * 24 * 30 });
const searchCache = new LRUCache<string, PlaceSearchResult | false>({ max: 2000, ttl: 1000 * 60 * 60 * 24 * 7 });
const NOMINATIM_HEADERS = { 'User-Agent': 'FinanceFlow/0.1 (finanzas personales Colombia)' };
let nextSlotAt = 0;

function isEnabled(): boolean {
  return (process.env.GEOCODING_PROVIDER ?? 'nominatim') !== 'off';
}

function nominatimUrl(path: string): URL {
  return new URL(path, process.env.NOMINATIM_URL || 'https://nominatim.openstreetmap.org');
}

/** Turno de 1 solicitud por segundo; espera hasta 1,5 s si llegan varias juntas. */
async function takeSlot(): Promise<boolean> {
  const now = Date.now();
  const slot = Math.max(now, nextSlotAt);
  if (slot - now > 1500) return false;
  nextSlotAt = slot + 1000;
  if (slot > now) await new Promise((resolve) => setTimeout(resolve, slot - now));
  return true;
}

/** OSM nombra áreas urbanas como «Perímetro Urbano Medellín» o «Bogotá ciudad»: se deja solo la ciudad. */
function cleanCity(raw: string | null | undefined): string | null {
  return raw ? raw.replace(/^per[ií]metro urbano\s+/i, '').replace(/\s+ciudad$/i, '') : null;
}

function cityOf(a: NominatimAddress): string | null {
  return cleanCity(a.city ?? a.town ?? a.village ?? a.municipality ?? null);
}

export function isValidCoordinate(lat: unknown, lon: unknown): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180 &&
    !(lat === 0 && lon === 0)
  );
}

export async function reverseGeocode(lat: number, lon: number): Promise<ReverseGeocodeResult | null> {
  if (!isEnabled()) return null;

  const key = `${lat.toFixed(4)},${lon.toFixed(4)}`;
  const cached = reverseCache.get(key);
  if (cached) return cached;
  if (!(await takeSlot())) return null;

  const url = nominatimUrl('/reverse');
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('lat', String(lat));
  url.searchParams.set('lon', String(lon));
  url.searchParams.set('zoom', '18');
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('accept-language', 'es');

  try {
    const res = await fetch(url, { headers: NOMINATIM_HEADERS, signal: AbortSignal.timeout(2500), cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as { address?: NominatimAddress; name?: string };
    const a = data.address ?? {};

    const street = [a.road ?? a.pedestrian, a.house_number].filter(Boolean).join(' ') || data.name || null;
    // «UPZs de Bogotá» y similares son zonas administrativas, no barrios: se omiten
    const rawNeighborhood = a.neighbourhood ?? a.suburb ?? a.quarter ?? a.city_district ?? null;
    const neighborhood = rawNeighborhood && !/^upzs?\b/i.test(rawNeighborhood) ? rawNeighborhood : null;
    const city = cityOf(a);
    const label = [street, neighborhood, city].filter(Boolean).join(', ');
    if (!label) return null;

    const result: ReverseGeocodeResult = { label, neighborhood, city };
    reverseCache.set(key, result);
    return result;
  } catch {
    return null;
  }
}

/**
 * Busca un comercio por nombre dentro de una ciudad colombiana. Es una estimación: el lugar más
 * probable con ese nombre en esa ciudad (una cadena puede tener varias sedes).
 */
export async function searchPlace(merchant: string, city: string): Promise<PlaceSearchResult | null> {
  if (!isEnabled()) return null;
  const name = merchant
    .replace(/\(.*?\)/g, '')
    .replace(new RegExp(`\\b${city.normalize('NFD').replace(/[̀-ͯ]/g, '')}\\b`, 'i'), '')
    .replace(/\s+/g, ' ')
    .trim();
  if (name.length < 3) return null;

  const key = `${name.toLowerCase()}|${city.toLowerCase()}`;
  const cached = searchCache.get(key);
  if (cached !== undefined) return cached || null;
  if (!(await takeSlot())) return null;

  const url = nominatimUrl('/search');
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('q', `${name}, ${city}`);
  url.searchParams.set('countrycodes', 'co');
  url.searchParams.set('limit', '1');
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('accept-language', 'es');

  try {
    const res = await fetch(url, { headers: NOMINATIM_HEADERS, signal: AbortSignal.timeout(2500), cache: 'no-store' });
    if (!res.ok) return null;
    const results = (await res.json()) as Array<{ lat: string; lon: string; name?: string; address?: NominatimAddress }>;
    const first = results[0];
    if (!first) {
      searchCache.set(key, false);
      return null;
    }
    const lat = Number(first.lat);
    const lon = Number(first.lon);
    if (!isValidCoordinate(lat, lon)) return null;

    const a = first.address ?? {};
    const street = [a.road ?? a.pedestrian, a.house_number].filter(Boolean).join(' ') || a.neighbourhood || a.suburb;
    const foundCity = cityOf(a) ?? city;
    const result: PlaceSearchResult = {
      lat,
      lon,
      label: [first.name || name, street, foundCity].filter(Boolean).join(', '),
      city: foundCity,
    };
    searchCache.set(key, result);
    return result;
  } catch {
    return null;
  }
}
