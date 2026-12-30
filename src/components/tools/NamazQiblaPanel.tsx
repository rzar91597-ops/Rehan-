import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  Compass,
  MapPin,
  MoonStar,
  RefreshCw,
  Volume2,
} from 'lucide-react';
import { apiFetch } from '../../lib/apiBase';
import type { LocationSnapshot } from '../../types/assistant';

interface NamazQiblaPanelProps {
  currentLocation: LocationSnapshot | null;
  onRefreshLocation: () => void;
  onAddAlarm?: (label: string, timeHHMM: string) => void;
  onSpeak: (text: string) => void;
}

interface NamazTimings {
  Fajr: string;
  Sunrise: string;
  Dhuhr: string;
  Asr: string;
  Maghrib: string;
  Isha: string;
}

interface NamazResponse {
  ok: boolean;
  city: string;
  timezone: string;
  method: string;
  school: string;
  readableDate: string;
  hijriDate: string;
  timings: NamazTimings;
  error?: string;
}

const PRAYER_ORDER: Array<{ key: keyof NamazTimings; label: string; alarmable: boolean }> = [
  { key: 'Fajr', label: 'Fajr', alarmable: true },
  { key: 'Sunrise', label: 'Sunrise', alarmable: false },
  { key: 'Dhuhr', label: 'Dhuhr (Zohar)', alarmable: true },
  { key: 'Asr', label: 'Asr', alarmable: true },
  { key: 'Maghrib', label: 'Maghrib', alarmable: true },
  { key: 'Isha', label: 'Isha', alarmable: true },
];

const KAABA_LAT = 21.4225;
const KAABA_LNG = 39.8262;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

function computeQiblaBearing(lat: number, lng: number): number {
  const phi1 = toRad(lat);
  const phi2 = toRad(KAABA_LAT);
  const dLambda = toRad(KAABA_LNG - lng);
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function parseMinutes(hhmm: string): number | null {
  const m = hhmm.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function format12h(hhmm: string): string {
  const m = hhmm.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return hhmm;
  const h = Number(m[1]);
  const min = m[2];
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${min} ${suffix}`;
}

export function NamazQiblaPanel({
  currentLocation,
  onRefreshLocation,
  onAddAlarm,
  onSpeak,
}: NamazQiblaPanelProps) {
  const [city, setCity] = useState(currentLocation?.city || 'Lucknow');
  const [school, setSchool] = useState<'1' | '0'>('1'); // 1 = Hanafi (India default)
  const [data, setData] = useState<NamazResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alarmToast, setAlarmToast] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => new Date());

  // Compass heading state
  const [heading, setHeading] = useState<number | null>(null);
  const [compassActive, setCompassActive] = useState(false);
  const [compassStatus, setCompassStatus] = useState<string>(
    'Compass button dabakar apna phone seedha rakhein.'
  );

  const qiblaDeg = useMemo(() => {
    const lat = currentLocation?.lat ?? 26.8467; // Lucknow default
    const lng = currentLocation?.lng ?? 80.9462;
    return computeQiblaBearing(lat, lng);
  }, [currentLocation]);

  const fetchTimings = useCallback(
    async (opts?: { useGps?: boolean; nextSchool?: '1' | '0'; nextCity?: string }) => {
      const targetSchool = opts?.nextSchool ?? school;
      const targetCity = (opts?.nextCity ?? city).trim() || 'Delhi';
      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams({ school: targetSchool });
        if (opts?.useGps && currentLocation) {
          qs.set('lat', String(currentLocation.lat));
          qs.set('lng', String(currentLocation.lng));
          if (currentLocation.city) qs.set('city', currentLocation.city);
        } else {
          qs.set('city', targetCity);
          qs.set('country', 'India');
        }
        const res = await apiFetch(`/api/namaz?${qs.toString()}`);
        const json = (await res.json()) as NamazResponse;
        if (!res.ok || !json.ok) {
          throw new Error(json.error || 'Namaz timings nahi mil paye.');
        }
        setData(json);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load Namaz timings.');
      } finally {
        setLoading(false);
      }
    },
    [city, currentLocation, school]
  );

  useEffect(() => {
    void fetchTimings({ useGps: Boolean(currentLocation) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!compassActive) return;
    const handleOrientation = (event: DeviceOrientationEvent) => {
      const webkitHeading = (event as DeviceOrientationEvent & { webkitCompassHeading?: number })
        .webkitCompassHeading;
      let nextHeading: number | null = null;
      if (typeof webkitHeading === 'number' && Number.isFinite(webkitHeading)) {
        nextHeading = webkitHeading;
      } else if (typeof event.alpha === 'number' && Number.isFinite(event.alpha)) {
        nextHeading = (360 - event.alpha) % 360;
      }
      if (nextHeading !== null) {
        setHeading(nextHeading);
        setCompassStatus(`Live compass active · Phone Heading ${Math.round(nextHeading)}°`);
      }
    };
    window.addEventListener('deviceorientation', handleOrientation, true);
    return () => window.removeEventListener('deviceorientation', handleOrientation, true);
  }, [compassActive]);

  const toggleCompass = async () => {
    if (compassActive) {
      setCompassActive(false);
      setCompassStatus('Compass paused.');
      return;
    }
    const devOri = DeviceOrientationEvent as typeof DeviceOrientationEvent & {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof devOri?.requestPermission === 'function') {
      try {
        const perm = await devOri.requestPermission();
        if (perm !== 'granted') {
          setCompassStatus('Compass permission denied.');
          return;
        }
      } catch {
        setCompassStatus('Compass sensor unavailable on this device.');
        return;
      }
    }
    setCompassActive(true);
    setCompassStatus('Phone flat pakad kar ghumayein — sensor sync ho raha hai...');
  };

  const nextPrayerInfo = useMemo(() => {
    if (!data?.timings) return null;
    const nowMin = nowTick.getHours() * 60 + nowTick.getMinutes();
    for (const p of PRAYER_ORDER) {
      if (!p.alarmable) continue;
      const pm = parseMinutes(data.timings[p.key]);
      if (pm !== null && pm > nowMin) {
        const diff = pm - nowMin;
        return {
          label: p.label,
          time: data.timings[p.key],
          diffText: `${Math.floor(diff / 60)}h ${diff % 60}m baki`,
        };
      }
    }
    return {
      label: 'Fajr (Kal)',
      time: data.timings.Fajr,
      diffText: 'Next day Fajr',
    };
  }, [data, nowTick]);

  const relativeArrowAngle = heading !== null ? (qiblaDeg - heading + 360) % 360 : qiblaDeg;
  const alignedWithQibla =
    heading !== null &&
    (Math.min(relativeArrowAngle, 360 - relativeArrowAngle) <= 12);

  const handleSetAlarm = (label: string, timeHHMM: string) => {
    if (!onAddAlarm) return;
    onAddAlarm(`${label} Namaz`, timeHHMM);
    setAlarmToast(`${label} (${format12h(timeHHMM)}) ka daily alarm set ho gaya!`);
    window.setTimeout(() => setAlarmToast(null), 2800);
  };

  const handleSpeakTimings = () => {
    if (!data?.timings) return;
    const summary = `${data.city} ke aaj ke Namaz ke waqt (${data.school}): Fajr ${format12h(
      data.timings.Fajr
    )}, Dhuhr ${format12h(data.timings.Dhuhr)}, Asr ${format12h(
      data.timings.Asr
    )}, Maghrib ${format12h(data.timings.Maghrib)}, aur Isha ${format12h(
      data.timings.Isha
    )}. Agli Namaz ${nextPrayerInfo?.label || ''} hai.`;
    onSpeak(summary);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Prayer Timings */}
      <div className="lg:col-span-7 p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100 flex items-center gap-2">
              <MoonStar className="w-4 h-4 text-emerald-500" />
              Namaz Timings & Hijri Date
            </h3>
            {data && (
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {data.readableDate} {data.hijriDate ? `· ${data.hijriDate}` : ''} · {data.school}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSchool('1');
                void fetchTimings({ nextSchool: '1', useGps: Boolean(currentLocation) });
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                school === '1'
                  ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-700 dark:text-emerald-300'
                  : 'border-zinc-200 dark:border-sky-500/20 text-zinc-500'
              }`}
            >
              Hanafi
            </button>
            <button
              type="button"
              onClick={() => {
                setSchool('0');
                void fetchTimings({ nextSchool: '0', useGps: Boolean(currentLocation) });
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                school === '0'
                  ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-700 dark:text-emerald-300'
                  : 'border-zinc-200 dark:border-sky-500/20 text-zinc-500'
              }`}
            >
              Shafi
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Shehar ka naam (e.g. Lucknow, Delhi, Mumbai)"
            className="flex-1 min-w-[150px] px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
          />
          <button
            type="button"
            onClick={() => {
              onRefreshLocation();
              if (currentLocation?.city) setCity(currentLocation.city);
              void fetchTimings({ useGps: true });
            }}
            className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 text-xs text-zinc-700 dark:text-sky-200 flex items-center gap-1"
          >
            <MapPin className="w-3.5 h-3.5" />
            GPS
          </button>
          <button
            type="button"
            onClick={() => void fetchTimings({ useGps: false, nextCity: city })}
            disabled={loading}
            className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-1 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Update
          </button>
          {data && (
            <button
              type="button"
              onClick={handleSpeakTimings}
              className="px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium flex items-center gap-1"
            >
              <Volume2 className="w-3.5 h-3.5" />
              Sunao
            </button>
          )}
        </div>

        {error && (
          <p className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        {nextPrayerInfo && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-emerald-700 dark:text-emerald-300 font-semibold">
                Agli Namaz
              </p>
              <p className="text-base font-display font-bold text-zinc-900 dark:text-emerald-100">
                {nextPrayerInfo.label} · {format12h(nextPrayerInfo.time)}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold tabular-nums">
              {nextPrayerInfo.diffText}
            </span>
          </div>
        )}

        {data?.timings && (
          <div className="space-y-2">
            {PRAYER_ORDER.map((p) => {
              const rawTime = data.timings[p.key];
              const isNext = nextPrayerInfo?.label.startsWith(p.key);
              return (
                <div
                  key={p.key}
                  className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border ${
                    isNext
                      ? 'bg-emerald-500/10 border-emerald-500/40'
                      : 'bg-zinc-50 dark:bg-[#060B14] border-zinc-200/80 dark:border-sky-500/15'
                  }`}
                >
                  <div>
                    <p className="text-sm font-medium text-zinc-900 dark:text-sky-100">
                      {p.label}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="text-sm font-display font-semibold tabular-nums text-zinc-900 dark:text-emerald-200">
                      {format12h(rawTime)}
                    </span>
                    {p.alarmable && onAddAlarm && (
                      <button
                        type="button"
                        onClick={() => handleSetAlarm(p.key, rawTime)}
                        className="px-2.5 py-1 rounded-lg border border-sky-500/35 text-sky-700 dark:text-sky-300 text-[11px] font-medium flex items-center gap-1 hover:bg-sky-500/10"
                      >
                        <AlarmClock className="w-3 h-3" />
                        Alarm
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {alarmToast && <p className="text-xs text-emerald-500 font-medium">{alarmToast}</p>}
      </div>

      {/* Qibla Compass */}
      <div className="lg:col-span-5 p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 flex flex-col items-center justify-between gap-4">
        <div className="w-full flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100 flex items-center gap-2">
              <Compass className="w-4 h-4 text-emerald-500" />
              Qibla Direction Compass
            </h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {currentLocation?.city || 'Default Lucknow'} · Bearing {Math.round(qiblaDeg)}° (from North)
            </p>
          </div>
        </div>

        <div className="relative flex items-center justify-center w-56 h-56">
          <svg viewBox="0 0 220 220" className="w-full h-full">
            <circle
              cx="110"
              cy="110"
              r="98"
              className="fill-zinc-50 dark:fill-[#060B14] stroke-zinc-300 dark:stroke-sky-500/30"
              strokeWidth="2"
            />
            <circle
              cx="110"
              cy="110"
              r="82"
              fill="none"
              className="stroke-zinc-200 dark:stroke-sky-500/15"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
            <g transform={`rotate(${heading !== null ? -heading : 0} 110 110)`}>
              <text x="110" y="26" textAnchor="middle" className="fill-rose-500 text-[12px] font-bold">
                N
              </text>
              <text x="196" y="114" textAnchor="middle" className="fill-zinc-400 text-[11px] font-semibold">
                E
              </text>
              <text x="110" y="203" textAnchor="middle" className="fill-zinc-400 text-[11px] font-semibold">
                S
              </text>
              <text x="24" y="114" textAnchor="middle" className="fill-zinc-400 text-[11px] font-semibold">
                W
              </text>
            </g>

            {/* Qibla needle */}
            <g transform={`rotate(${relativeArrowAngle} 110 110)`}>
              <line
                x1="110"
                y1="110"
                x2="110"
                y2="38"
                stroke={alignedWithQibla ? '#10b981' : '#0ea5e9'}
                strokeWidth="4"
                strokeLinecap="round"
              />
              <polygon
                points="110,24 101,44 119,44"
                fill={alignedWithQibla ? '#10b981' : '#0ea5e9'}
              />
              <rect x="103" y="48" width="14" height="14" rx="2" fill="#0f172a" stroke="#f59e0b" strokeWidth="1.5" />
            </g>
            <circle cx="110" cy="110" r="6" fill="#10b981" />
          </svg>
        </div>

        <div className="w-full space-y-2 text-center">
          <p
            className={`text-xs font-semibold ${
              alignedWithQibla ? 'text-emerald-500' : 'text-zinc-600 dark:text-sky-200'
            }`}
          >
            {alignedWithQibla
              ? 'MashaAllah! Aap seedha Qibla (Kaaba) ki taraf dekh rahe hain.'
              : compassStatus}
          </p>
          <button
            type="button"
            onClick={() => void toggleCompass()}
            className={`w-full py-2.5 rounded-xl text-xs font-semibold transition-colors ${
              compassActive
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
          >
            {compassActive ? 'Stop Live Compass' : 'Start Live Qibla Compass'}
          </button>
          <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
            Tip: Agar mobile sensor compass na chale to North (0°) se {Math.round(qiblaDeg)}° West/East ki taraf Qibla hai.
          </p>
        </div>
      </div>
    </div>
  );
}
