import { API_URL } from './apiConfig';

export type Venue = {
  id: string; code: string; name: string; address: string; city: string;
  delivery_fee?: number;
  is_open: boolean; accepting_orders: boolean;
  /** Optional display details. `hours` is "HH:MM-HH:MM" (may run past midnight) or "24h". */
  phone?: string; hours?: string; mapQuery?: string;
  /** Map position and delivery radius from the API (absent when not configured). */
  latitude?: number; longitude?: number; service_radius_km?: number;
};

/** Straight-line distance in km between two points (haversine). */
export function distanceKm(from: { latitude: number; longitude: number }, to: { latitude: number; longitude: number }): number {
  const rad = (value: number) => (value * Math.PI) / 180;
  const dLat = rad(to.latitude - from.latitude);
  const dLon = rad(to.longitude - from.longitude);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(from.latitude)) * Math.cos(rad(to.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// UI-preview branch list. Public details gathered 22 Nov 2026 from online listings; confirm with each branch:
// - CBD: address Cnr G.Silundika & 5th Str (confirmed by the team, 22 Nov 2026); listed as open 24 hours.
// - Borrowdale: menus.co.zw "Signatures Restaurant", 72 Ridgeway North, 10:00-21:00 (the source of the preview menu).
// - Hatfield: Facebook / listings, Seke Road, Hatfield; 11:00-05:00 daily.
// - Chitungwiza: no public listing found, so no address, phone or hours are shown.
export const previewVenues: Venue[] = [
  { id: 'preview-cbd', code: 'PREVIEW-CBD', name: 'Paramount Signature · CBD', address: 'Cnr G.Silundika & 5th Str', city: 'Harare', delivery_fee: 2.5, is_open: true, accepting_orders: true,
    phone: '+263 77 443 0419', hours: '24h', mapQuery: 'George Silundika Avenue & Fifth Street, Harare' },
  { id: 'preview-borrowdale', code: 'PREVIEW-BORROWDALE', name: 'Paramount Signature · Borrowdale', address: '72 Ridgeway North, Borrowdale', city: 'Harare', delivery_fee: 2.5, is_open: true, accepting_orders: true,
    hours: '10:00-21:00', mapQuery: '72 Ridgeway North, Borrowdale, Harare' },
  { id: 'preview-hatfield', code: 'PREVIEW-HATFIELD', name: 'Paramount Signature · Hatfield', address: 'Seke Road, Hatfield', city: 'Harare', delivery_fee: 2.5, is_open: true, accepting_orders: true,
    phone: '+263 77 259 1113', hours: '11:00-05:00', mapQuery: '-17.87651,31.06861' },
  { id: 'preview-chitungwiza', code: 'PREVIEW-CHITUNGWIZA', name: 'Paramount Signature · Chitungwiza', address: '', city: 'Chitungwiza', delivery_fee: 2.5, is_open: true, accepting_orders: true },
];

/** Human hours label and whether the branch is open at `now`. */
export function venueHours(hours: string | undefined, now = new Date()): { label: string; open: boolean | null } {
  if (!hours) return { label: '', open: null };
  if (hours === '24h') return { label: 'Open 24 hours', open: true };
  const match = /^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/.exec(hours);
  if (!match) return { label: hours, open: null };
  const start = Number(match[1]) * 60 + Number(match[2]);
  const end = Number(match[3]) * 60 + Number(match[4]);
  const minutes = now.getHours() * 60 + now.getMinutes();
  const open = end > start ? minutes >= start && minutes < end : minutes >= start || minutes < end;
  return { label: `${match[1]}:${match[2]} – ${match[3]}:${match[4]} daily`, open };
}

function numberField(item: object, key: string): number | undefined {
  const value = (item as Record<string, unknown>)[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

export async function getVenues(signal: AbortSignal): Promise<Venue[]> {
  const response = await fetch(`${API_URL}/branches`, { signal });
  if (!response.ok) throw new Error('Venues unavailable');
  const payload: unknown = await response.json();
  if (!payload || typeof payload !== 'object' || !('success' in payload) || payload.success !== true || !('data' in payload) || !Array.isArray(payload.data)) throw new Error('Invalid venue response');
  return payload.data.map((item: unknown) => {
    if (!item || typeof item !== 'object' || !('id' in item) || typeof item.id !== 'string' || !('code' in item) || typeof item.code !== 'string' || !('name' in item) || typeof item.name !== 'string' || !('is_open' in item) || typeof item.is_open !== 'boolean' || !('accepting_orders' in item) || typeof item.accepting_orders !== 'boolean') throw new Error('Invalid venue');
    return { delivery_fee: 'delivery_fee' in item ? Number(item.delivery_fee) : 2.5, id: item.id, code: item.code, name: item.name, address: 'address' in item && typeof item.address === 'string' ? item.address : '', city: 'city' in item && typeof item.city === 'string' ? item.city : '', is_open: item.is_open, accepting_orders: item.accepting_orders,
      ...(numberField(item, 'latitude') !== undefined && numberField(item, 'longitude') !== undefined
        ? { latitude: numberField(item, 'latitude'), longitude: numberField(item, 'longitude'), service_radius_km: numberField(item, 'service_radius_km') }
        : {}) };
  });
}

/** "Paramount Signature · CBD" → "CBD". The brand is already on screen, so show only the branch. */
export function branchName(name: string | null | undefined): string {
  if (!name) return '';
  const parts = name.split('·').map(part => part.trim()).filter(Boolean);
  return parts.length > 1 ? parts[parts.length - 1] : name.replace(/^(Paramount\s+)?Signatures?\s+/i, '').trim() || name;
}

/** Location line without repeating the branch name, e.g. "Harare" instead of "CBD · Harare". */
export function branchPlace(venue: { name: string; address?: string | null; city?: string | null } | null | undefined): string {
  if (!venue) return '';
  const short = branchName(venue.name).toLowerCase();
  return [venue.address, venue.city].filter((part): part is string => Boolean(part) && part!.trim().toLowerCase() !== short).join(' · ');
}

export type DishStatus = 'available' | 'sold_out' | 'not_on_menu';

export type NearbyBranch = {
  id: string; code: string; name: string; address: string | null; city: string | null; phone: string | null;
  isOpen: boolean; acceptingOrders: boolean;
  latitude: number | null; longitude: number | null; serviceRadiusKm: number | null;
  distanceKm: number | null; delivers: boolean; dishStatus?: DishStatus;
  prepMinutes: number; deliveryMinutes: number | null; pickupMinutes: number;
};

export type NearbyResult = {
  branches: NearbyBranch[];
  recommendedCode: string | null;
  recommendedFor: 'delivery' | 'pickup' | null;
};

/** Branches around a point, fastest first, with time estimates and (optionally) whether they carry a dish. */
export async function getNearby(here: { latitude: number; longitude: number }, dish?: string, signal?: AbortSignal): Promise<NearbyResult> {
  const response = await fetch(`${API_URL}/branches/nearby`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ latitude: here.latitude, longitude: here.longitude, ...(dish ? { dish } : {}) }),
    signal,
  });
  const payload = await response.json() as { success?: boolean; data?: NearbyResult; message?: string };
  if (!response.ok || !payload.success || !payload.data || !Array.isArray(payload.data.branches)) {
    throw new Error(payload.message ?? 'Could not find nearby branches.');
  }
  return payload.data;
}

/** The checkout's Venue shape for a nearby branch, so it can be chosen directly. */
export function nearbyToVenue(branch: NearbyBranch): Venue {
  return {
    id: branch.id, code: branch.code, name: branch.name, address: branch.address ?? '', city: branch.city ?? '',
    delivery_fee: 2.5, is_open: branch.isOpen, accepting_orders: branch.acceptingOrders,
    ...(branch.phone ? { phone: branch.phone } : {}),
    ...(branch.latitude !== null && branch.longitude !== null
      ? { latitude: branch.latitude, longitude: branch.longitude, ...(branch.serviceRadiusKm !== null ? { service_radius_km: branch.serviceRadiusKm } : {}) }
      : {}),
  };
}

/** "25 min" / "1 h 10 min". */
export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)} h ${rest} min` : `${Math.floor(minutes / 60)} h`;
}
