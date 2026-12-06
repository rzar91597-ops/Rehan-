import React, { useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
} from '@vis.gl/react-google-maps';
import {
  Check,
  Compass,
  Copy,
  ExternalLink,
  LocateFixed,
  MapPin,
  Navigation,
  RefreshCw,
  Share2,
} from 'lucide-react';
import { isSafeExternalWebUrl } from '../lib/visionEngine';
import type { LocationSnapshot } from '../types/assistant';

interface LocationCardProps {
  location: LocationSnapshot;
  compact?: boolean;
  isRefreshing?: boolean;
  isSearchingNearby?: boolean;
  activeNearbyCategory?: string | null;
  onRefresh?: () => void;
  onSearchNearby?: (category: string) => void;
  onShare?: () => void;
  onOpenLocationTab?: () => void;
}

const NEARBY_QUICK_ITEMS = [
  { id: 'hospital', label: 'Hospital' },
  { id: 'atm', label: 'ATM' },
  { id: 'fuel', label: 'Petrol Pump' },
  { id: 'pharmacy', label: 'Medical' },
  { id: 'restaurant', label: 'Food' },
];

function formatDistance(meters?: number): string {
  if (typeof meters !== 'number' || !Number.isFinite(meters)) return '';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function formatTimeAgo(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  return new Date(ts).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function buildOsmEmbedUrl(lat: number, lng: number): string {
  const delta = 0.0045;
  const minLng = (lng - delta).toFixed(6);
  const minLat = (lat - delta).toFixed(6);
  const maxLng = (lng + delta).toFixed(6);
  const maxLat = (lat + delta).toFixed(6);
  return `https://www.openstreetmap.org/export/embed.html?bbox=${minLng}%2C${minLat}%2C${maxLng}%2C${maxLat}&layer=mapnik&marker=${lat.toFixed(6)}%2C${lng.toFixed(6)}`;
}

export function LocationCard({
  location,
  compact = false,
  isRefreshing = false,
  isSearchingNearby = false,
  activeNearbyCategory = null,
  onRefresh,
  onSearchNearby,
  onShare,
  onOpenLocationTab,
}: LocationCardProps) {
  const [copied, setCopied] = useState(false);

  const viteMapsKey = (
    import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''
  ).trim();
  const safeGoogleUrl = isSafeExternalWebUrl(location.googleMapsUrl)
    ? location.googleMapsUrl
    : `https://www.google.com/maps/search/?api=1&query=${location.lat},${location.lng}`;
  const safeOsmUrl = isSafeExternalWebUrl(location.osmUrl)
    ? location.osmUrl
    : `https://www.openstreetmap.org/?mlat=${location.lat}&mlon=${location.lng}#map=17/${location.lat}/${location.lng}`;
  const osmEmbedUrl = buildOsmEmbedUrl(location.lat, location.lng);

  const handleCopyAddress = async () => {
    const copyText = `${location.formattedAddress}\nGPS: ${location.lat.toFixed(6)}, ${location.lng.toFixed(6)}\nMap: ${safeGoogleUrl}`;
    try {
      await navigator.clipboard.writeText(copyText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard restricted
    }
  };

  const detailFields = [
    { label: 'Street / Road', value: location.street },
    { label: 'Area / Locality', value: location.area },
    { label: 'City / Town', value: location.city },
    { label: 'State', value: location.state },
    { label: 'Pincode', value: location.postalCode },
    { label: 'Country', value: location.country },
    { label: 'Landmark', value: location.landmark },
    { label: 'Plus Code', value: location.plusCode },
  ].filter((f) => Boolean(f.value));

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-sky-500/25 bg-white dark:bg-[#09101B]/95 overflow-hidden hud-corners backdrop-blur-md">
      {/* Header Summary Bar */}
      <div className="px-4 py-3 border-b border-zinc-200/80 dark:border-sky-500/20 flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs font-display font-semibold tracking-wide text-sky-700 dark:text-sky-300">
            <LocateFixed className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{location.shortLabel}</span>
            {typeof location.accuracyMeters === 'number' && (
              <span className="text-[11px] font-mono font-normal text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
                ±{location.accuracyMeters}m
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-zinc-700 dark:text-zinc-200 leading-relaxed break-words">
            {location.formattedAddress}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              title="Refresh GPS position"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-sky-500/25 text-xs font-medium text-zinc-700 dark:text-sky-200 hover:bg-zinc-100 dark:hover:bg-sky-500/15 disabled:opacity-50 transition-colors"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
              />
              <span>{isRefreshing ? 'Locating...' : 'Refresh'}</span>
            </button>
          )}
          {onOpenLocationTab && (
            <button
              type="button"
              onClick={onOpenLocationTab}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium transition-colors"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Radar</span>
            </button>
          )}
        </div>
      </div>

      {/* Explicit-Height Interactive Map Container */}
      <div
        className={`relative w-full bg-zinc-100 dark:bg-[#050A12] ${
          compact ? 'h-48 sm:h-56' : 'h-64 sm:h-80'
        }`}
      >
        {viteMapsKey ? (
          <APIProvider apiKey={viteMapsKey}>
            <GoogleMap
              mapId="DEMO_MAP_ID"
              center={{ lat: location.lat, lng: location.lng }}
              defaultZoom={16}
              gestureHandling="greedy"
              disableDefaultUI={compact}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              className="w-full h-full"
            >
              <AdvancedMarker
                position={{ lat: location.lat, lng: location.lng }}
                title={location.shortLabel}
              >
                <Pin
                  background="#0284c7"
                  glyphColor="#ffffff"
                  borderColor="#38bdf8"
                />
              </AdvancedMarker>
              {location.nearbyPlaces?.map((place) => (
                <AdvancedMarker
                  key={place.id}
                  position={{ lat: place.lat, lng: place.lng }}
                  title={place.name}
                >
                  <Pin
                    background="#0f766e"
                    glyphColor="#ffffff"
                    borderColor="#2dd4bf"
                    scale={0.85}
                  />
                </AdvancedMarker>
              ))}
            </GoogleMap>
          </APIProvider>
        ) : (
          <iframe
            title={`Map of ${location.shortLabel}`}
            src={osmEmbedUrl}
            loading="lazy"
            className="w-full h-full border-0"
          />
        )}

        <div className="pointer-events-none absolute top-2.5 left-2.5 px-2 py-1 rounded-md bg-black/75 backdrop-blur-sm border border-sky-500/30 text-[10px] font-mono text-sky-200 flex items-center gap-2">
          <span>
            {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {viteMapsKey || location.provider === 'google_maps'
              ? 'Google Maps'
              : location.provider === 'openstreetmap'
                ? 'OpenStreetMap'
                : 'Device GPS'}
          </span>
        </div>

        <div className="pointer-events-none absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-black/70 text-[10px] font-mono text-zinc-300">
          Updated {formatTimeAgo(location.updatedAt)}
        </div>
      </div>

      {/* Address Breakdown & Actions */}
      <div className="p-4 space-y-3">
        {detailFields.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            {detailFields.map((field) => (
              <div
                key={field.label}
                className="px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#060C16] border border-zinc-200/70 dark:border-sky-500/15"
              >
                <div className="text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  {field.label}
                </div>
                <div className="font-medium text-zinc-900 dark:text-zinc-100 truncate mt-0.5">
                  {field.value}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Action Buttons Row */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleCopyAddress}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Address</span>
              </>
            )}
          </button>

          {onShare && (
            <button
              type="button"
              onClick={onShare}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share Location</span>
            </button>
          )}

          <a
            href={safeGoogleUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-600/10 hover:bg-sky-600/20 border border-sky-500/30 text-xs font-medium text-sky-700 dark:text-sky-300 transition-colors"
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>Open in Google Maps</span>
            <ExternalLink className="w-3 h-3 opacity-75" />
          </a>

          {!viteMapsKey && (
            <a
              href={safeOsmUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <span>OSM</span>
              <ExternalLink className="w-3 h-3 opacity-75" />
            </a>
          )}
        </div>

        {/* Optional Nearby Quick Buttons in Compact/Card Mode */}
        {onSearchNearby && compact && (
          <div className="pt-2 border-t border-zinc-200/70 dark:border-sky-500/15 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 mr-1">
              Nearby:
            </span>
            {NEARBY_QUICK_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={isSearchingNearby}
                onClick={() => onSearchNearby(item.id)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                  activeNearbyCategory === item.id
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:border-sky-500/50'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {/* Nearby Places Results */}
        {location.nearbyPlaces && location.nearbyPlaces.length > 0 && (
          <div className="pt-2.5 border-t border-zinc-200/80 dark:border-sky-500/15 space-y-2">
            <div className="flex items-center justify-between text-xs font-display font-medium text-zinc-600 dark:text-sky-300">
              <span className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" />
                <span>
                  Nearby Places ({location.nearbyPlaces.length})
                </span>
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {location.nearbyPlaces.map((place) => {
                const placeUrl = isSafeExternalWebUrl(place.googleMapsUrl)
                  ? place.googleMapsUrl
                  : `https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lng}`;
                return (
                  <a
                    key={place.id}
                    href={placeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-start justify-between gap-2 p-2.5 rounded-lg bg-zinc-50 dark:bg-[#060C16] border border-zinc-200/80 dark:border-sky-500/15 hover:border-sky-500/50 transition-colors group"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate group-hover:text-sky-600 dark:group-hover:text-sky-300">
                        {place.name}
                      </div>
                      {place.address && (
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                          {place.address}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 text-[11px] font-mono text-sky-600 dark:text-sky-400 shrink-0">
                      <span>{formatDistance(place.distanceMeters)}</span>
                      <ExternalLink className="w-3 h-3 opacity-70" />
                    </div>
                  </a>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
