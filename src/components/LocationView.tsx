import React, { useEffect, useRef } from 'react';
import {
  Activity,
  Compass,
  LocateFixed,
  MapPin,
  MessageSquare,
  Radio,
  RefreshCw,
  Share2,
  ShieldAlert,
} from 'lucide-react';
import { LocationCard } from './LocationCard';
import type {
  BrowserPermissionState,
  LocationSnapshot,
  PermissionAccessLevel,
} from '../types/assistant';

interface LocationViewProps {
  location: LocationSnapshot | null;
  isLocating: boolean;
  isSearchingNearby: boolean;
  activeNearbyCategory: string | null;
  locationError: string | null;
  liveTrackingEnabled: boolean;
  geolocationPolicyLevel: PermissionAccessLevel;
  browserGeolocationState: BrowserPermissionState;
  onRefreshLocation: () => void;
  onToggleLiveTracking: () => void;
  onSearchNearby: (category: string) => void;
  onShareLocation: () => void;
  onAskJarvisHere: () => void;
  onOpenPermissions: () => void;
}

const NEARBY_CATEGORIES = [
  { id: 'hospital', label: 'Hospital' },
  { id: 'atm', label: 'ATM' },
  { id: 'fuel', label: 'Petrol Pump' },
  { id: 'pharmacy', label: 'Medical / Pharmacy' },
  { id: 'restaurant', label: 'Restaurants' },
  { id: 'police', label: 'Police Station' },
  { id: 'metro', label: 'Metro / Railway' },
];

export function LocationView({
  location,
  isLocating,
  isSearchingNearby,
  activeNearbyCategory,
  locationError,
  liveTrackingEnabled,
  geolocationPolicyLevel,
  browserGeolocationState,
  onRefreshLocation,
  onToggleLiveTracking,
  onSearchNearby,
  onShareLocation,
  onAskJarvisHere,
  onOpenPermissions,
}: LocationViewProps) {
  const isPolicyDenied = geolocationPolicyLevel === 'deny';
  const autoLocatedRef = useRef(false);

  useEffect(() => {
    if (
      !autoLocatedRef.current &&
      !location &&
      !isLocating &&
      !locationError &&
      !isPolicyDenied &&
      browserGeolocationState !== 'denied'
    ) {
      autoLocatedRef.current = true;
      onRefreshLocation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-sky-500/20 pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-wide text-zinc-900 dark:text-sky-100 flex items-center gap-2">
              <Compass className="w-5 h-5 text-sky-600 dark:text-sky-400" />
              <span>Live GPS Location &amp; Radar</span>
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Jahan bhi jaayein, ek tap ya voice command (&ldquo;Mai kahan hoon?&rdquo;) se apna exact address, map, aur aas-paas ki jagah jaanein.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefreshLocation}
              disabled={isLocating || isPolicyDenied}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLocating ? 'animate-spin' : ''}`}
              />
              <span>{isLocating ? 'Finding GPS...' : 'Where Am I?'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleLiveTracking}
              disabled={isPolicyDenied}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-50 ${
                liveTrackingEnabled
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                  : 'border-zinc-200 dark:border-sky-500/25 bg-white dark:bg-[#09101B] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-sky-500/10'
              }`}
            >
              <Radio
                className={`w-3.5 h-3.5 ${liveTrackingEnabled ? 'animate-pulse' : ''}`}
              />
              <span>
                {liveTrackingEnabled ? 'Live Tracking ON' : 'Live Tracking OFF'}
              </span>
            </button>
          </div>
        </div>

        {/* Policy / Browser Permission Notice */}
        {(isPolicyDenied || browserGeolocationState === 'denied') && (
          <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  {isPolicyDenied
                    ? 'Location Permission Jarvis Security me Blocked hai'
                    : 'Browser / Device Location Permission Blocked hai'}
                </p>
                <p className="mt-0.5 opacity-90">
                  {isPolicyDenied
                    ? 'Security tab me jaakar Location (GPS) ko Allow karein.'
                    : 'Apne browser address bar ya phone settings me Location access Allow karein, phir retry karein.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenPermissions}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium shrink-0 self-start sm:self-center"
            >
              Open Security
            </button>
          </div>
        )}

        {/* Location Fetch Error */}
        {locationError && (
          <div className="p-3.5 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/80 dark:bg-red-950/30 flex items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300">
            <span>{locationError}</span>
            <button
              type="button"
              onClick={onRefreshLocation}
              className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white font-medium shrink-0"
            >
              Retry GPS
            </button>
          </div>
        )}

        {/* Telemetry Readout */}
        {location && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20">
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Coordinates
              </div>
              <div className="font-mono font-semibold text-zinc-900 dark:text-sky-200 mt-1 tabular-nums">
                {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20">
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                GPS Accuracy
              </div>
              <div className="font-mono font-semibold text-zinc-900 dark:text-sky-200 mt-1 tabular-nums">
                {typeof location.accuracyMeters === 'number'
                  ? `±${location.accuracyMeters} meters`
                  : 'Standard'}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20">
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Speed / Heading
              </div>
              <div className="font-mono font-semibold text-zinc-900 dark:text-sky-200 mt-1 tabular-nums">
                {typeof location.speedMps === 'number'
                  ? `${(location.speedMps * 3.6).toFixed(1)} km/h`
                  : 'Stationary'}
                {typeof location.headingDeg === 'number'
                  ? ` · ${location.headingDeg}°`
                  : ''}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20">
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Altitude
              </div>
              <div className="font-mono font-semibold text-zinc-900 dark:text-sky-200 mt-1 tabular-nums">
                {typeof location.altitudeMeters === 'number'
                  ? `${location.altitudeMeters} m`
                  : 'N/A'}
              </div>
            </div>
          </div>
        )}

        {/* Main Interactive Map & Address Card */}
        {location ? (
          <LocationCard
            location={location}
            isRefreshing={isLocating}
            isSearchingNearby={isSearchingNearby}
            activeNearbyCategory={activeNearbyCategory}
            onRefresh={onRefreshLocation}
            onSearchNearby={onSearchNearby}
            onShare={onShareLocation}
          />
        ) : (
          <div className="p-8 rounded-2xl border border-dashed border-zinc-300 dark:border-sky-500/30 bg-white/70 dark:bg-[#09101B]/75 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-600 dark:text-sky-400">
              <LocateFixed
                className={`w-6 h-6 ${isLocating ? 'animate-pulse' : ''}`}
              />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h3 className="font-display text-base font-semibold text-zinc-900 dark:text-sky-100">
                {isLocating
                  ? 'Aapki current location search ho rahi hai...'
                  : 'Current Location Check Karein'}
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                &ldquo;Where Am I?&rdquo; par click karein ya Jarvis se poochein &ldquo;Mai abhi kahan hoon?&rdquo;
              </p>
            </div>
            <button
              type="button"
              onClick={onRefreshLocation}
              disabled={isLocating || isPolicyDenied}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium disabled:opacity-50 transition-colors"
            >
              <LocateFixed className="w-4 h-4" />
              <span>{isLocating ? 'Locating...' : 'Detect My Location'}</span>
            </button>
          </div>
        )}

        {/* Nearby Places Explorer & Quick Assistant Actions */}
        <div className="p-4 rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]/90 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-display font-semibold tracking-wide text-zinc-800 dark:text-sky-200">
              <MapPin className="w-4 h-4 text-sky-500" />
              <span>Aas-Paas Ki Jagah Dhoondein (Nearby Places)</span>
            </div>
            {isSearchingNearby && (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-sky-600 dark:text-sky-400">
                <Activity className="w-3.5 h-3.5 animate-pulse" />
                <span>Searching nearby...</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {NEARBY_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                disabled={isSearchingNearby || isPolicyDenied}
                onClick={() => onSearchNearby(cat.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors disabled:opacity-50 ${
                  activeNearbyCategory === cat.id
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'bg-zinc-50 dark:bg-[#060C16] border-zinc-200 dark:border-sky-500/20 text-zinc-700 dark:text-zinc-200 hover:border-sky-500/50'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {location && (
            <div className="pt-2 border-t border-zinc-200/70 dark:border-sky-500/15 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onShareLocation}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share My Coordinates</span>
              </button>
              <button
                type="button"
                onClick={onAskJarvisHere}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600/10 hover:bg-sky-600/20 border border-sky-500/30 text-xs font-medium text-sky-700 dark:text-sky-300 transition-colors"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Ask Jarvis About This Area</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
