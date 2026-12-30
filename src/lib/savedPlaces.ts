import type { SavedPlace } from '../types/assistant';
import { haversineMeters } from './locationTimeline';

export const SAVED_PLACES_KEY = 'jarvis_saved_places_v1';
export const SAVED_PLACES_EVENT = 'jarvis_saved_places_updated';
const GEOFENCE_COOLDOWN_KEY = 'jarvis_geofence_cooldown_v1';
const ARRIVAL_COOLDOWN_MS = 45 * 60_000; // 45 min between duplicate alerts

function emitSavedPlacesUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SAVED_PLACES_EVENT));
  }
}

export function loadSavedPlaces(): SavedPlace[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_PLACES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is SavedPlace =>
        p &&
        typeof p.id === 'string' &&
        typeof p.name === 'string' &&
        typeof p.lat === 'number' &&
        typeof p.lng === 'number'
    );
  } catch {
    return [];
  }
}

export function saveSavedPlaces(places: SavedPlace[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SAVED_PLACES_KEY, JSON.stringify(places));
    emitSavedPlacesUpdated();
  } catch {
    // Ignore storage quota errors
  }
}

export function addSavedPlace(
  input: Omit<SavedPlace, 'id' | 'createdAt' | 'googleMapsUrl'>
): SavedPlace {
  const place: SavedPlace = {
    ...input,
    id: `pl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: input.name.trim(),
    radiusMeters: Math.max(50, Math.min(2000, Math.round(input.radiusMeters || 150))),
    reminderText: input.reminderText?.trim() || undefined,
    googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${input.lat},${input.lng}`,
    createdAt: Date.now(),
  };
  saveSavedPlaces([place, ...loadSavedPlaces()]);
  return place;
}

export function deleteSavedPlace(id: string): void {
  saveSavedPlaces(loadSavedPlaces().filter((p) => p.id !== id));
}

export function findMatchingSavedPlace(
  lat: number,
  lng: number
): { place: SavedPlace; distanceMeters: number } | null {
  const places = loadSavedPlaces();
  let best: { place: SavedPlace; distanceMeters: number } | null = null;
  for (const p of places) {
    const dist = haversineMeters(lat, lng, p.lat, p.lng);
    if (dist <= (p.radiusMeters || 150)) {
      if (!best || dist < best.distanceMeters) {
        best = { place: p, distanceMeters: Math.round(dist) };
      }
    }
  }
  return best;
}

/**
 * Returns true if this geofence arrival alert should fire (not alerted in last 45 min).
 */
export function shouldTriggerGeofenceAlert(placeId: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(GEOFENCE_COOLDOWN_KEY);
    const map: Record<string, number> = raw ? JSON.parse(raw) : {};
    const last = map[placeId] || 0;
    const now = Date.now();
    if (now - last < ARRIVAL_COOLDOWN_MS) return false;
    map[placeId] = now;
    window.localStorage.setItem(GEOFENCE_COOLDOWN_KEY, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}
