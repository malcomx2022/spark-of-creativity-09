/**
 * Dernière position GPS de l'utilisateur : gardée quelques minutes pour éviter une nouvelle
 * demande, en `sessionStorage` (onglet courant) et jamais au-delà du compte connecté.
 */
export const GEOLOCATION_STORAGE_KEY = 'domicares-last-position';
/** Ancienne clé en `localStorage` (position conservée sans limite de compte) : effacée. */
const LEGACY_GEOLOCATION_KEY = 'last_geolocation_position';

export interface StoredPosition {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
}

export function readStoredPosition(maxAgeMs: number): StoredPosition | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(GEOLOCATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredPosition>;
    const valid = [parsed.latitude, parsed.longitude, parsed.accuracy, parsed.timestamp].every(value => typeof value === 'number' && Number.isFinite(value));
    if (!valid || Date.now() - (parsed.timestamp as number) >= maxAgeMs) return null;
    return parsed as StoredPosition;
  } catch {
    return null;
  }
}

export function storePosition(position: StoredPosition) {
  if (typeof window === 'undefined') return;
  const { latitude, longitude, accuracy, timestamp } = position;
  try { window.sessionStorage.setItem(GEOLOCATION_STORAGE_KEY, JSON.stringify({ latitude, longitude, accuracy, timestamp })); } catch { /* Stockage indisponible. */ }
}

export function clearStoredPosition() {
  if (typeof window === 'undefined') return;
  try { window.sessionStorage.removeItem(GEOLOCATION_STORAGE_KEY); } catch { /* Stockage indisponible. */ }
  try { window.localStorage.removeItem(LEGACY_GEOLOCATION_KEY); } catch { /* Stockage indisponible. */ }
}
