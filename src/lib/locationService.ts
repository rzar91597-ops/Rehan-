import { apiFetch } from './apiBase';
import type { LocationSnapshot, NearbyPlaceItem } from '../types/assistant';

export interface RawGpsCoords {
  lat: number;
  lng: number;
  accuracyMeters: number | null;
  altitudeMeters: number | null;
  speedMps: number | null;
  headingDeg: number | null;
  timestamp: number;
}

export function distanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatGeolocationError(err: GeolocationPositionError): string {
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return 'Location permission denied. Browser ya phone settings me GPS Location allow karein.';
    case err.POSITION_UNAVAILABLE:
      return 'GPS signal abhi unavailable hai. Please outdoor ya better network par retry karein.';
    case err.TIMEOUT:
      return 'GPS location fetch hone me timeout ho gaya. Dobara retry karein.';
    default:
      return err.message || 'Unable to read GPS location.';
  }
}

export async function getBrowserCoordinates(options?: {
  highAccuracy?: boolean;
  timeoutMs?: number;
  maximumAgeMs?: number;
}): Promise<RawGpsCoords> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Geolocation is not supported in this browser.');
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyMeters:
            typeof pos.coords.accuracy === 'number'
              ? Math.round(pos.coords.accuracy)
              : null,
          altitudeMeters:
            typeof pos.coords.altitude === 'number'
              ? Math.round(pos.coords.altitude)
              : null,
          speedMps:
            typeof pos.coords.speed === 'number'
              ? Math.round(pos.coords.speed * 10) / 10
              : null,
          headingDeg:
            typeof pos.coords.heading === 'number'
              ? Math.round(pos.coords.heading)
              : null,
          timestamp: pos.timestamp || Date.now(),
        });
      },
      (err) => {
        reject(new Error(formatGeolocationError(err)));
      },
      {
        enableHighAccuracy: options?.highAccuracy !== false,
        timeout: options?.timeoutMs ?? 12000,
        maximumAge: options?.maximumAgeMs ?? 5000,
      }
    );
  });
}

export async function reverseGeocodeLocation(
  coords: RawGpsCoords
): Promise<LocationSnapshot> {
  const fallbackGoogleUrl = `https://www.google.com/maps/search/?api=1&query=${coords.lat},${coords.lng}`;
  const fallbackOsmUrl = `https://www.openstreetmap.org/?mlat=${coords.lat}&mlon=${coords.lng}#map=17/${coords.lat}/${coords.lng}`;

  try {
    const resp = await apiFetch('/api/location/reverse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lat: coords.lat,
        lng: coords.lng,
        accuracyMeters: coords.accuracyMeters,
        altitudeMeters: coords.altitudeMeters,
        speedMps: coords.speedMps,
        headingDeg: coords.headingDeg,
      }),
    });
    if (!resp.ok) {
      throw new Error('Reverse geocoding failed.');
    }
    const data = (await resp.json()) as Partial<LocationSnapshot>;
    return {
      lat: coords.lat,
      lng: coords.lng,
      accuracyMeters: coords.accuracyMeters,
      altitudeMeters: coords.altitudeMeters,
      speedMps: coords.speedMps,
      headingDeg: coords.headingDeg,
      formattedAddress:
        data.formattedAddress ||
        `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`,
      shortLabel:
        data.shortLabel ||
        `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`,
      street: data.street,
      area: data.area,
      city: data.city,
      district: data.district,
      state: data.state,
      postalCode: data.postalCode,
      country: data.country,
      landmark: data.landmark,
      plusCode: data.plusCode,
      provider: data.provider || 'openstreetmap',
      googleMapsUrl: data.googleMapsUrl || fallbackGoogleUrl,
      osmUrl: data.osmUrl || fallbackOsmUrl,
      updatedAt: Date.now(),
    };
  } catch {
    return {
      lat: coords.lat,
      lng: coords.lng,
      accuracyMeters: coords.accuracyMeters,
      altitudeMeters: coords.altitudeMeters,
      speedMps: coords.speedMps,
      headingDeg: coords.headingDeg,
      formattedAddress: `GPS ${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`,
      shortLabel: `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`,
      provider: 'gps_only',
      googleMapsUrl: fallbackGoogleUrl,
      osmUrl: fallbackOsmUrl,
      updatedAt: Date.now(),
    };
  }
}

export async function detectFullCurrentLocation(options?: {
  highAccuracy?: boolean;
}): Promise<LocationSnapshot> {
  const coords = await getBrowserCoordinates({
    highAccuracy: options?.highAccuracy,
  });
  return await reverseGeocodeLocation(coords);
}

export async function fetchNearbyPlaces(
  lat: number,
  lng: number,
  category: string
): Promise<NearbyPlaceItem[]> {
  const resp = await apiFetch('/api/location/nearby', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lat, lng, category }),
  });
  if (!resp.ok) {
    throw new Error('Unable to search nearby places.');
  }
  const data = (await resp.json()) as { places?: NearbyPlaceItem[] };
  return Array.isArray(data.places) ? data.places : [];
}

export function buildWhereAmISummary(loc: LocationSnapshot): string {
  const parts = [loc.street, loc.area, loc.city, loc.state, loc.postalCode]
    .filter(Boolean)
    .join(', ');
  const placeText = parts || loc.formattedAddress;
  const accText =
    typeof loc.accuracyMeters === 'number' ? ` (±${loc.accuracyMeters}m)` : '';
  const landmarkText = loc.landmark ? ` — Landmark: ${loc.landmark}` : '';
  return `Aap abhi **${placeText}** par hain${landmarkText}${accText}. GPS: ${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}`;
}
