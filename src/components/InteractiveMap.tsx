import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Crosshair,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Navigation,
  Plus,
  Route,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/apiBase';
import { isSafeExternalWebUrl } from '../lib/visionEngine';
import type { LocationSnapshot } from '../types/assistant';

type MapLayerId = 'street' | 'satellite' | 'dark' | 'terrain';

interface SearchResultPlace {
  id: string;
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  type: string;
  distanceMeters?: number;
  googleMapsUrl: string;
}

interface InteractiveMapProps {
  location: LocationSnapshot;
  compact?: boolean;
  onRefresh?: () => void;
}

const LAYER_OPTIONS: Array<{ id: MapLayerId; label: string }> = [
  { id: 'street', label: 'Street' },
  { id: 'satellite', label: 'Satellite' },
  { id: 'dark', label: 'Dark HUD' },
  { id: 'terrain', label: 'Terrain' },
];

function createTileLayerGroup(layerId: MapLayerId): L.LayerGroup {
  if (layerId === 'satellite') {
    const imagery = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: 'Tiles &copy; Esri',
      }
    );
    const labels = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
      }
    );
    return L.layerGroup([imagery, labels]);
  }
  if (layerId === 'dark') {
    return L.layerGroup([
      L.tileLayer(
        'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
        {
          maxZoom: 20,
          subdomains: 'abcd',
          attribution: '&copy; OpenStreetMap &copy; CARTO',
        }
      ),
    ]);
  }
  if (layerId === 'terrain') {
    return L.layerGroup([
      L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
        maxZoom: 17,
        attribution: '&copy; OpenStreetMap &copy; OpenTopoMap',
      }),
    ]);
  }
  return L.layerGroup([
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }),
  ]);
}

function formatDist(meters?: number): string {
  if (typeof meters !== 'number' || !Number.isFinite(meters)) return '';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function buildSafePopupElement(
  title: string,
  subtitle: string,
  distanceMeters?: number,
  directionsUrl?: string
): HTMLDivElement {
  const box = document.createElement('div');
  box.style.minWidth = '160px';
  box.style.maxWidth = '240px';
  box.style.fontFamily = 'inherit';

  const h = document.createElement('div');
  h.textContent = title;
  h.style.fontWeight = '700';
  h.style.fontSize = '12px';
  h.style.marginBottom = '2px';
  box.appendChild(h);

  if (subtitle) {
    const p = document.createElement('div');
    p.textContent = subtitle;
    p.style.fontSize = '11px';
    p.style.opacity = '0.8';
    p.style.lineHeight = '1.35';
    box.appendChild(p);
  }

  const footer = document.createElement('div');
  footer.style.display = 'flex';
  footer.style.alignItems = 'center';
  footer.style.justifyContent = 'space-between';
  footer.style.gap = '8px';
  footer.style.marginTop = '6px';

  if (typeof distanceMeters === 'number' && Number.isFinite(distanceMeters)) {
    const dist = document.createElement('span');
    dist.textContent = formatDist(distanceMeters);
    dist.style.fontSize = '11px';
    dist.style.fontWeight = '600';
    dist.style.color = '#0284c7';
    footer.appendChild(dist);
  }

  if (directionsUrl && isSafeExternalWebUrl(directionsUrl)) {
    const a = document.createElement('a');
    a.href = directionsUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = 'Directions ↗';
    a.style.fontSize = '11px';
    a.style.fontWeight = '600';
    a.style.color = '#0ea5e9';
    a.style.textDecoration = 'none';
    footer.appendChild(a);
  }

  if (footer.childNodes.length > 0) {
    box.appendChild(footer);
  }
  return box;
}

function createUserLocationIcon(headingDeg?: number | null): L.DivIcon {
  const arrowHtml =
    typeof headingDeg === 'number' && Number.isFinite(headingDeg)
      ? `<div style="position:absolute;top:50%;left:50%;width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:14px solid rgba(14,165,233,0.9);transform:translate(-50%,-100%) rotate(${headingDeg}deg);transform-origin:50% 100%;margin-top:-12px;"></div>`
      : '';
  return L.divIcon({
    className: 'jarvis-user-marker',
    html: `<div style="position:relative;width:28px;height:28px;">
      <div class="jarvis-gps-ring" style="position:absolute;top:50%;left:50%;width:24px;height:24px;border-radius:9999px;background:rgba(14,165,233,0.45);"></div>
      ${arrowHtml}
      <div style="position:absolute;top:50%;left:50%;width:15px;height:15px;border-radius:9999px;background:#0284c7;border:3px solid #ffffff;box-shadow:0 2px 8px rgba(2,132,199,0.65);transform:translate(-50%,-50%);"></div>
    </div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function createPinIcon(color: string, size = 18): L.DivIcon {
  return L.divIcon({
    className: 'jarvis-place-marker',
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px 9999px 9999px 0;background:${color};border:2.5px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.45);transform:rotate(-45deg);"></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size],
  });
}

export function InteractiveMap({
  location,
  compact = false,
  onRefresh,
}: InteractiveMapProps) {
  const isDarkDefault =
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('dark');

  const [layerId, setLayerId] = useState<MapLayerId>(
    isDarkDefault ? 'dark' : 'street'
  );
  const [showLayerMenu, setShowLayerMenu] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [autoFollow, setAutoFollow] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResultPlace[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState<SearchResultPlace | null>(null);
  const [trailCount, setTrailCount] = useState(1);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileGroupRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const nearbyGroupRef = useRef<L.LayerGroup | null>(null);
  const trailLineRef = useRef<L.Polyline | null>(null);
  const trailPointsRef = useRef<Array<[number, number]>>([]);
  const searchMarkerRef = useRef<L.Marker | null>(null);
  const autoFollowRef = useRef(true);

  useEffect(() => {
    autoFollowRef.current = autoFollow;
  }, [autoFollow]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [location.lat, location.lng],
      zoom: compact ? 15 : 16,
      zoomControl: false,
      attributionControl: true,
    });

    const initialLayer = createTileLayerGroup(layerId).addTo(map);
    tileGroupRef.current = initialLayer;

    nearbyGroupRef.current = L.layerGroup().addTo(map);

    trailPointsRef.current = [[location.lat, location.lng]];
    trailLineRef.current = L.polyline(trailPointsRef.current, {
      color: '#0ea5e9',
      weight: 3.5,
      opacity: 0.75,
      dashArray: '6 6',
    }).addTo(map);

    const acc =
      typeof location.accuracyMeters === 'number' && location.accuracyMeters > 0
        ? Math.min(location.accuracyMeters, 500)
        : 25;
    accuracyCircleRef.current = L.circle([location.lat, location.lng], {
      radius: acc,
      color: '#38bdf8',
      weight: 1.5,
      fillColor: '#0ea5e9',
      fillOpacity: 0.14,
    }).addTo(map);

    userMarkerRef.current = L.marker([location.lat, location.lng], {
      icon: createUserLocationIcon(location.headingDeg),
      zIndexOffset: 1000,
    })
      .bindPopup(
        buildSafePopupElement(
          'Aap yahan hain',
          location.formattedAddress,
          undefined,
          `https://www.google.com/maps/search/?api=1&query=${location.lat},${location.lng}`
        )
      )
      .addTo(map);

    map.on('dragstart', () => {
      setAutoFollow(false);
    });

    mapRef.current = map;

    const ro = new ResizeObserver(() => {
      map.invalidateSize();
    });
    ro.observe(containerRef.current);

    window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      tileGroupRef.current = null;
      userMarkerRef.current = null;
      accuracyCircleRef.current = null;
      nearbyGroupRef.current = null;
      trailLineRef.current = null;
      searchMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch tile layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileGroupRef.current) {
      map.removeLayer(tileGroupRef.current);
    }
    tileGroupRef.current = createTileLayerGroup(layerId).addTo(map);
  }, [layerId]);

  // Update live GPS position, accuracy circle, and trail
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const pos: [number, number] = [location.lat, location.lng];

    if (userMarkerRef.current) {
      userMarkerRef.current.setLatLng(pos);
      userMarkerRef.current.setIcon(createUserLocationIcon(location.headingDeg));
      userMarkerRef.current.setPopupContent(
        buildSafePopupElement(
          'Aap yahan hain',
          location.formattedAddress,
          undefined,
          `https://www.google.com/maps/search/?api=1&query=${location.lat},${location.lng}`
        )
      );
    }

    if (accuracyCircleRef.current) {
      accuracyCircleRef.current.setLatLng(pos);
      const acc =
        typeof location.accuracyMeters === 'number' && location.accuracyMeters > 0
          ? Math.min(location.accuracyMeters, 500)
          : 25;
      accuracyCircleRef.current.setRadius(acc);
    }

    const last = trailPointsRef.current[trailPointsRef.current.length - 1];
    if (
      !last ||
      Math.abs(last[0] - pos[0]) > 0.00005 ||
      Math.abs(last[1] - pos[1]) > 0.00005
    ) {
      trailPointsRef.current = [...trailPointsRef.current.slice(-199), pos];
      trailLineRef.current?.setLatLngs(trailPointsRef.current);
      setTrailCount(trailPointsRef.current.length);
    }

    if (autoFollowRef.current) {
      map.flyTo(pos, Math.max(map.getZoom(), compact ? 15 : 16), {
        duration: 0.6,
      });
    }
  }, [
    location.lat,
    location.lng,
    location.accuracyMeters,
    location.headingDeg,
    location.formattedAddress,
    compact,
  ]);

  // Render nearby place pins
  useEffect(() => {
    const group = nearbyGroupRef.current;
    if (!group) return;
    group.clearLayers();
    const places = location.nearbyPlaces || [];
    for (const place of places) {
      const dirUrl = `https://www.google.com/maps/dir/?api=1&origin=${location.lat},${location.lng}&destination=${place.lat},${place.lng}`;
      L.marker([place.lat, place.lng], {
        icon: createPinIcon('#0f766e', 18),
      })
        .bindPopup(
          buildSafePopupElement(
            place.name,
            place.address || place.category || '',
            place.distanceMeters,
            dirUrl
          )
        )
        .addTo(group);
    }
  }, [location.nearbyPlaces, location.lat, location.lng]);

  // Resize map smoothly on expand toggle
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const t = window.setTimeout(() => map.invalidateSize(), 200);
    return () => window.clearTimeout(t);
  }, [expanded]);

  const handleRecenter = () => {
    setAutoFollow(true);
    const map = mapRef.current;
    if (map) {
      map.flyTo([location.lat, location.lng], Math.max(map.getZoom(), 16), {
        duration: 0.65,
      });
      userMarkerRef.current?.openPopup();
    }
    onRefresh?.();
  };

  const handleClearTrail = () => {
    trailPointsRef.current = [[location.lat, location.lng]];
    trailLineRef.current?.setLatLngs(trailPointsRef.current);
    setTrailCount(1);
  };

  const handleSearchPlaces = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setIsSearching(true);
    try {
      const qs = new URLSearchParams({
        q,
        lat: String(location.lat),
        lng: String(location.lng),
      });
      const res = await apiFetch(`/api/location/search?${qs.toString()}`);
      const data = (await res.json()) as { results?: SearchResultPlace[] };
      setSearchResults(Array.isArray(data.results) ? data.results : []);
    } catch {
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSelectPlace = (place: SearchResultPlace) => {
    setSelectedPlace(place);
    setSearchResults([]);
    setAutoFollow(false);
    const map = mapRef.current;
    if (!map) return;

    if (searchMarkerRef.current) {
      map.removeLayer(searchMarkerRef.current);
    }
    const dirUrl = `https://www.google.com/maps/dir/?api=1&origin=${location.lat},${location.lng}&destination=${place.lat},${place.lng}`;
    searchMarkerRef.current = L.marker([place.lat, place.lng], {
      icon: createPinIcon('#e11d48', 22),
      zIndexOffset: 900,
    })
      .bindPopup(
        buildSafePopupElement(
          place.name,
          place.displayName,
          place.distanceMeters,
          dirUrl
        )
      )
      .addTo(map);

    map.flyTo([place.lat, place.lng], 16, { duration: 0.7 });
    searchMarkerRef.current.openPopup();
  };

  const clearSelectedPlace = () => {
    setSelectedPlace(null);
    setSearchQuery('');
    setSearchResults([]);
    if (searchMarkerRef.current && mapRef.current) {
      mapRef.current.removeLayer(searchMarkerRef.current);
      searchMarkerRef.current = null;
    }
  };

  return (
    <div
      className={`relative w-full overflow-hidden bg-zinc-100 dark:bg-[#050A12] transition-all duration-200 ${
        expanded
          ? 'h-[70vh] min-h-[420px]'
          : compact
            ? 'h-56 sm:h-64'
            : 'h-80 sm:h-[420px]'
      }`}
    >
      {/* Leaflet Canvas */}
      <div ref={containerRef} className="w-full h-full z-0" />

      {/* Top Search Bar Overlay (non-compact mode) */}
      {!compact && (
        <div className="absolute top-3 left-3 right-14 z-[450] max-w-sm">
          <form
            onSubmit={(e) => void handleSearchPlaces(e)}
            className="flex items-center gap-1.5 rounded-xl bg-white/95 dark:bg-[#091222]/95 border border-zinc-200 dark:border-sky-500/35 shadow-lg px-2.5 py-1.5 backdrop-blur-md"
          >
            <Search className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search place, road, or landmark..."
              aria-label="Search map location"
              className="flex-1 min-w-0 bg-transparent text-xs text-zinc-900 dark:text-sky-100 placeholder:text-zinc-400 focus:outline-none"
            />
            {isSearching ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500 shrink-0" />
            ) : searchQuery ? (
              <button
                type="button"
                onClick={clearSelectedPlace}
                aria-label="Clear search"
                className="p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </form>

          {searchResults.length > 0 && (
            <div className="mt-1.5 rounded-xl bg-white/98 dark:bg-[#091222]/98 border border-zinc-200 dark:border-sky-500/30 shadow-xl overflow-hidden max-h-56 overflow-y-auto backdrop-blur-md">
              {searchResults.map((place) => (
                <button
                  key={place.id}
                  type="button"
                  onClick={() => handleSelectPlace(place)}
                  className="w-full text-left px-3 py-2 border-b last:border-b-0 border-zinc-100 dark:border-sky-500/15 hover:bg-sky-50 dark:hover:bg-sky-500/15 transition-colors flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-sky-100 truncate">
                      {place.name}
                    </div>
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                      {place.displayName}
                    </div>
                  </div>
                  {typeof place.distanceMeters === 'number' && (
                    <span className="text-[10px] font-mono text-sky-600 dark:text-sky-400 shrink-0 pt-0.5">
                      {formatDist(place.distanceMeters)}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Right Floating Map Controls */}
      <div className="absolute top-3 right-3 z-[450] flex flex-col gap-1.5">
        {/* Layer Switcher */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowLayerMenu((v) => !v)}
            title="Map Layers (Street / Satellite / Dark / Terrain)"
            aria-label="Map Layers"
            className="w-9 h-9 rounded-xl bg-white/95 dark:bg-[#091222]/95 border border-zinc-200 dark:border-sky-500/35 shadow-md flex items-center justify-center text-zinc-700 dark:text-sky-200 hover:bg-sky-50 dark:hover:bg-sky-500/20"
          >
            <Layers className="w-4 h-4" />
          </button>
          {showLayerMenu && (
            <div className="absolute right-11 top-0 rounded-xl bg-white/95 dark:bg-[#091222]/95 border border-zinc-200 dark:border-sky-500/30 shadow-xl p-1.5 flex flex-col gap-1 min-w-[110px] backdrop-blur-md">
              {LAYER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setLayerId(opt.id);
                    setShowLayerMenu(false);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium text-left transition-colors ${
                    layerId === opt.id
                      ? 'bg-sky-600 text-white'
                      : 'text-zinc-700 dark:text-sky-100 hover:bg-zinc-100 dark:hover:bg-sky-500/15'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Expand / Collapse */}
        {!compact && (
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            title={expanded ? 'Shrink Map' : 'Expand Map'}
            aria-label={expanded ? 'Shrink Map' : 'Expand Map'}
            className="w-9 h-9 rounded-xl bg-white/95 dark:bg-[#091222]/95 border border-zinc-200 dark:border-sky-500/35 shadow-md flex items-center justify-center text-zinc-700 dark:text-sky-200 hover:bg-sky-50 dark:hover:bg-sky-500/20"
          >
            {expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        )}

        {/* Zoom In / Out */}
        <div className="rounded-xl bg-white/95 dark:bg-[#091222]/95 border border-zinc-200 dark:border-sky-500/35 shadow-md overflow-hidden flex flex-col">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            aria-label="Zoom in"
            className="w-9 h-8 flex items-center justify-center text-zinc-700 dark:text-sky-200 hover:bg-sky-50 dark:hover:bg-sky-500/20 border-b border-zinc-200/70 dark:border-sky-500/20"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            aria-label="Zoom out"
            className="w-9 h-8 flex items-center justify-center text-zinc-700 dark:text-sky-200 hover:bg-sky-50 dark:hover:bg-sky-500/20"
          >
            <Minus className="w-4 h-4" />
          </button>
        </div>

        {/* My Location Re-center */}
        <button
          type="button"
          onClick={handleRecenter}
          title="Meri exact location par center karein"
          aria-label="Center on my location"
          className={`w-9 h-9 rounded-xl border shadow-md flex items-center justify-center transition-colors ${
            autoFollow
              ? 'bg-sky-600 border-sky-500 text-white'
              : 'bg-white/95 dark:bg-[#091222]/95 border-zinc-200 dark:border-sky-500/35 text-sky-600 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-500/20'
          }`}
        >
          <Crosshair className="w-4 h-4" />
        </button>

        {/* Clear Trail Button (only when path recorded) */}
        {trailCount > 1 && !compact && (
          <button
            type="button"
            onClick={handleClearTrail}
            title="Clear movement trail"
            aria-label="Clear trail"
            className="w-9 h-9 rounded-xl bg-white/95 dark:bg-[#091222]/95 border border-zinc-200 dark:border-sky-500/35 shadow-md flex items-center justify-center text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Selected Search Destination Card */}
      {selectedPlace && !compact && (
        <div className="absolute bottom-8 left-3 right-3 sm:right-auto sm:max-w-xs z-[450] p-2.5 rounded-xl bg-white/95 dark:bg-[#091222]/95 border border-rose-500/35 shadow-xl backdrop-blur-md flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-zinc-900 dark:text-sky-100 truncate">
              {selectedPlace.name}
            </div>
            <div className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
              <Route className="w-3 h-3 text-rose-500 shrink-0" />
              <span>
                {typeof selectedPlace.distanceMeters === 'number'
                  ? `${formatDist(selectedPlace.distanceMeters)} away`
                  : 'Destination pinned'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <a
              href={`https://www.google.com/maps/dir/?api=1&origin=${location.lat},${location.lng}&destination=${selectedPlace.lat},${selectedPlace.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium"
            >
              <Navigation className="w-3 h-3" />
              <span>Go</span>
            </a>
            <button
              type="button"
              onClick={clearSelectedPlace}
              aria-label="Remove destination"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Compact Coordinates Pill */}
      <div className="pointer-events-none absolute bottom-2 left-2.5 z-[440] px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-sm border border-sky-500/25 text-[10px] font-mono text-sky-200 flex items-center gap-1.5">
        <span>
          {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
        </span>
        <span aria-hidden="true">·</span>
        <span className="capitalize">{layerId}</span>
        {trailCount > 1 && (
          <>
            <span aria-hidden="true">·</span>
            <span>{trailCount} pts</span>
          </>
        )}
      </div>
    </div>
  );
}
