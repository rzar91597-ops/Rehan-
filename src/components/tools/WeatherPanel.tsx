import React, { useCallback, useEffect, useState } from 'react';
import {
  CloudRain,
  Droplets,
  MapPin,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Wind,
} from 'lucide-react';
import { apiFetch } from '../../lib/apiBase';
import type { LocationSnapshot } from '../../types/assistant';

interface WeatherDay {
  dateIso: string;
  condition: string;
  isRainy: boolean;
  tempMax: number;
  tempMin: number;
  rainChance: number;
}

interface WeatherData {
  ok: boolean;
  city: string;
  current: {
    tempC: number;
    feelsLikeC: number;
    humidity: number;
    windKmh: number;
    precipitationMm: number;
    condition: string;
    isRainy: boolean;
    isStorm: boolean;
  };
  days: WeatherDay[];
  siteAlert: string;
  alertLevel: 'ok' | 'warn' | 'danger';
  updatedAt: number;
}

const CITY_PRESETS = [
  { name: 'Lucknow', lat: 26.8467, lng: 80.9462 },
  { name: 'Delhi', lat: 28.6139, lng: 77.209 },
  { name: 'Mumbai', lat: 19.076, lng: 72.8777 },
  { name: 'Jaipur', lat: 26.9124, lng: 75.7873 },
  { name: 'Patna', lat: 25.5941, lng: 85.1376 },
  { name: 'Kolkata', lat: 22.5726, lng: 88.3639 },
  { name: 'Kanpur', lat: 26.4499, lng: 80.3319 },
];

interface WeatherPanelProps {
  currentLocation: LocationSnapshot | null;
  onRefreshLocation: () => void;
}

export function WeatherPanel({ currentLocation, onRefreshLocation }: WeatherPanelProps) {
  const [data, setData] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedCity, setSelectedCity] = useState<string>('gps');

  const fetchWeather = useCallback(async (lat: number, lng: number, city: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(
        `/api/weather?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}&city=${encodeURIComponent(city)}`
      );
      const json = (await res.json()) as WeatherData & { error?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Weather load nahi ho saka.');
      }
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Weather fetch failed.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedCity === 'gps') {
      if (currentLocation) {
        void fetchWeather(
          currentLocation.lat,
          currentLocation.lng,
          currentLocation.city || currentLocation.shortLabel
        );
      } else {
        void fetchWeather(26.8467, 80.9462, 'Lucknow');
      }
    } else {
      const preset = CITY_PRESETS.find((c) => c.name === selectedCity);
      if (preset) {
        void fetchWeather(preset.lat, preset.lng, preset.name);
      }
    }
  }, [selectedCity, currentLocation, fetchWeather]);

  const formatDayLabel = (dateIso: string, idx: number) => {
    if (idx === 0) return 'Aaj';
    if (idx === 1) return 'Kal';
    try {
      const [y, m, d] = dateIso.split('-').map(Number);
      return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
      });
    } catch {
      return dateIso;
    }
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-sky-100 flex items-center gap-2">
              <CloudRain className="w-4 h-4 text-sky-500" />
              <span>Live Weather &amp; Site Rain Alert</span>
            </h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Exterior paint, POP aur plywood kaam ke liye real-time mausam forecast.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-800 dark:text-zinc-100"
            >
              <option value="gps">
                {currentLocation ? `GPS: ${currentLocation.city || 'Current'}` : 'GPS (Lucknow fallback)'}
              </option>
              {CITY_PRESETS.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                if (selectedCity === 'gps' && !currentLocation) onRefreshLocation();
                if (data) void fetchWeather(
                  selectedCity === 'gps' && currentLocation ? currentLocation.lat : (CITY_PRESETS.find((c) => c.name === selectedCity)?.lat ?? 26.8467),
                  selectedCity === 'gps' && currentLocation ? currentLocation.lng : (CITY_PRESETS.find((c) => c.name === selectedCity)?.lng ?? 80.9462),
                  selectedCity === 'gps' && currentLocation ? (currentLocation.city || 'Current') : (selectedCity === 'gps' ? 'Lucknow' : selectedCity)
                );
              }}
              className="p-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 text-zinc-600 dark:text-sky-300 hover:bg-sky-500/10"
              aria-label="Refresh weather"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
            {error}
          </div>
        )}

        {data && (
          <>
            {/* Site Safety Alert Banner */}
            <div
              className={`p-3.5 rounded-xl border flex items-start gap-2.5 text-xs ${
                data.alertLevel === 'danger'
                  ? 'bg-red-500/10 border-red-500/40 text-red-700 dark:text-red-200'
                  : data.alertLevel === 'warn'
                    ? 'bg-amber-500/10 border-amber-500/40 text-amber-800 dark:text-amber-200'
                    : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-800 dark:text-emerald-200'
              }`}
            >
              {data.alertLevel === 'ok' ? (
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-semibold">Rehan Interiors Site Advisory</div>
                <p className="mt-0.5 opacity-90">{data.siteAlert}</p>
              </div>
            </div>

            {/* Current Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#060C16] border border-zinc-200/80 dark:border-sky-500/15">
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <MapPin className="w-3 h-3 text-sky-500" />
                  <span className="truncate">{data.city}</span>
                </div>
                <div className="text-2xl font-display font-bold text-zinc-900 dark:text-sky-100 mt-1 tabular-nums">
                  {data.current.tempC}°C
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {data.current.condition}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#060C16] border border-zinc-200/80 dark:border-sky-500/15">
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <Sun className="w-3 h-3 text-amber-500" />
                  <span>Feels Like</span>
                </div>
                <div className="text-xl font-display font-semibold text-zinc-900 dark:text-zinc-100 mt-1 tabular-nums">
                  {data.current.feelsLikeC}°C
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#060C16] border border-zinc-200/80 dark:border-sky-500/15">
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <Droplets className="w-3 h-3 text-sky-500" />
                  <span>Humidity</span>
                </div>
                <div className="text-xl font-display font-semibold text-zinc-900 dark:text-zinc-100 mt-1 tabular-nums">
                  {data.current.humidity}%
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#060C16] border border-zinc-200/80 dark:border-sky-500/15">
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <Wind className="w-3 h-3 text-teal-500" />
                  <span>Wind Speed</span>
                </div>
                <div className="text-xl font-display font-semibold text-zinc-900 dark:text-zinc-100 mt-1 tabular-nums">
                  {data.current.windKmh} km/h
                </div>
              </div>
            </div>

            {/* 4-Day Forecast */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {data.days.map((day, idx) => (
                <div
                  key={day.dateIso}
                  className={`p-3 rounded-xl border text-xs space-y-1 ${
                    day.rainChance >= 40
                      ? 'border-sky-500/40 bg-sky-500/10'
                      : 'border-zinc-200 dark:border-sky-500/15 bg-zinc-50/70 dark:bg-[#060C16]/80'
                  }`}
                >
                  <div className="font-semibold text-zinc-900 dark:text-sky-100">
                    {formatDayLabel(day.dateIso, idx)}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {day.condition}
                  </div>
                  <div className="font-mono font-semibold text-zinc-800 dark:text-zinc-100 tabular-nums">
                    {day.tempMax}° / {day.tempMin}°C
                  </div>
                  <div className="text-[11px] text-sky-600 dark:text-sky-300 font-medium">
                    Rain: {day.rainChance}%
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
