import React, { useEffect, useRef, useState } from 'react';
import {
  BatteryCharging,
  Compass,
  FlipHorizontal2,
  Gauge,
  Play,
  RotateCcw,
  ShieldAlert,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { haversineMeters } from '../../lib/locationTimeline';

interface BatteryManagerLike {
  level: number;
  charging: boolean;
  chargingTime: number;
  dischargingTime: number;
  addEventListener: (name: string, fn: () => void) => void;
  removeEventListener: (name: string, fn: () => void) => void;
}

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.14;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.18);
  } catch {
    // Ignore audio errors
  }
}

export function DriveHudPanel() {
  const [tracking, setTracking] = useState(false);
  const [mirrorMode, setMirrorMode] = useState(false);
  const [speedKmh, setSpeedKmh] = useState(0);
  const [maxSpeedKmh, setMaxSpeedKmh] = useState(0);
  const [distanceKm, setDistanceKm] = useState(0);
  const [heading, setHeading] = useState<number | null>(null);
  const [limitKmh, setLimitKmh] = useState(60);
  const [beepEnabled, setBeepEnabled] = useState(true);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [nowTime, setNowTime] = useState(() =>
    new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
  );

  // Battery Guard state
  const [battery, setBattery] = useState<{
    supported: boolean;
    level: number;
    charging: boolean;
    etaMin: number | null;
  }>({ supported: false, level: 100, charging: false, etaMin: null });

  const lastPosRef = useRef<{ lat: number; lng: number } | null>(null);
  const lastBeepRef = useRef<number>(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowTime(
        new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
      );
    }, 10_000);
    return () => window.clearInterval(timer);
  }, []);

  // Battery Status API
  useEffect(() => {
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManagerLike> };
    if (!nav.getBattery) return;
    let mgr: BatteryManagerLike | null = null;
    const sync = () => {
      if (!mgr) return;
      const secs = mgr.charging ? mgr.chargingTime : mgr.dischargingTime;
      setBattery({
        supported: true,
        level: Math.round(mgr.level * 100),
        charging: mgr.charging,
        etaMin: Number.isFinite(secs) && secs > 0 ? Math.round(secs / 60) : null,
      });
    };
    void nav
      .getBattery()
      .then((b) => {
        mgr = b;
        sync();
        b.addEventListener('levelchange', sync);
        b.addEventListener('chargingchange', sync);
      })
      .catch(() => {
        // Unsupported
      });
    return () => {
      if (mgr) {
        mgr.removeEventListener('levelchange', sync);
        mgr.removeEventListener('chargingchange', sync);
      }
    };
  }, []);

  useEffect(() => {
    if (!tracking) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('GPS unsupported on this device.');
      setTracking(false);
      return;
    }
    setGpsError(null);
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const mps = typeof pos.coords.speed === 'number' && pos.coords.speed >= 0 ? pos.coords.speed : 0;
        const kmh = Math.round(mps * 3.6);
        setSpeedKmh(kmh);
        setMaxSpeedKmh((prev) => Math.max(prev, kmh));
        setHeading(typeof pos.coords.heading === 'number' && !Number.isNaN(pos.coords.heading) ? Math.round(pos.coords.heading) : null);

        const prev = lastPosRef.current;
        if (prev) {
          const moved = haversineMeters(prev.lat, prev.lng, pos.coords.latitude, pos.coords.longitude);
          if (moved >= 5 && moved < 1500) {
            setDistanceKm((d) => d + moved / 1000);
          }
        }
        lastPosRef.current = { lat: pos.coords.latitude, lng: pos.coords.longitude };

        if (beepEnabled && kmh > limitKmh && Date.now() - lastBeepRef.current > 4000) {
          lastBeepRef.current = Date.now();
          playBeep();
        }
      },
      (err) => setGpsError(err.message || 'GPS signal lost.'),
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 12000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [tracking, beepEnabled, limitKmh]);

  const overSpeed = speedKmh > limitKmh && limitKmh > 0;

  return (
    <div className="space-y-4">
      {/* Main Speedometer / Windshield Mirror HUD */}
      <div
        className={`rounded-2xl border p-5 transition-all ${
          mirrorMode
            ? 'bg-black border-cyan-500/60 shadow-[0_0_40px_rgba(34,211,238,0.2)]'
            : 'bg-white dark:bg-[#09101B] border-zinc-200 dark:border-sky-500/20'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2 text-sm font-display font-semibold text-zinc-900 dark:text-sky-100">
            <Gauge className="w-4 h-4 text-cyan-500" />
            <span className={mirrorMode ? 'text-cyan-300' : ''}>
              {mirrorMode ? 'Windshield Mirror HUD (Phone Dashboard Par Rakhein)' : 'Smart Speedometer & Driving HUD'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMirrorMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium ${
                mirrorMode
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'border-zinc-200 dark:border-sky-500/25 text-zinc-700 dark:text-zinc-200'
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
              <span>{mirrorMode ? 'Normal View' : 'HUD Mirror'}</span>
            </button>
            <button
              type="button"
              onClick={() => setTracking((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white ${
                tracking ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {tracking ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{tracking ? 'Stop Trip' : 'Start Drive'}</span>
            </button>
          </div>
        </div>

        {/* Display Surface */}
        <div
          className={`flex flex-col items-center justify-center py-6 select-none ${
            mirrorMode ? '-scale-x-100' : ''
          }`}
        >
          <div
            className={`font-mono font-black tracking-tight tabular-nums leading-none ${
              mirrorMode ? 'text-8xl sm:text-9xl' : 'text-7xl sm:text-8xl'
            } ${
              overSpeed
                ? 'text-red-500 animate-pulse'
                : mirrorMode
                  ? 'text-cyan-300 drop-shadow-[0_0_24px_rgba(34,211,238,0.8)]'
                  : 'text-zinc-900 dark:text-sky-200'
            }`}
          >
            {speedKmh}
          </div>
          <div
            className={`text-sm font-mono uppercase tracking-[0.35em] mt-2 ${
              mirrorMode ? 'text-cyan-400' : 'text-zinc-500 dark:text-sky-400'
            }`}
          >
            KM/H {overSpeed ? '· OVERSPEED!' : ''}
          </div>
          <div
            className={`flex flex-wrap items-center justify-center gap-5 mt-5 text-xs font-mono ${
              mirrorMode ? 'text-cyan-200' : 'text-zinc-600 dark:text-zinc-300'
            }`}
          >
            <span>TRIP: {distanceKm.toFixed(2)} km</span>
            <span>MAX: {maxSpeedKmh} km/h</span>
            <span>TIME: {nowTime}</span>
            {heading !== null && (
              <span className="inline-flex items-center gap-1">
                <Compass className="w-3.5 h-3.5" /> {heading}°
              </span>
            )}
          </div>
        </div>

        {gpsError && (
          <div className="mb-3 p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-500">
            {gpsError}
          </div>
        )}

        {/* Controls */}
        <div className="pt-3 border-t border-zinc-200/70 dark:border-sky-500/15 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className={mirrorMode ? 'text-cyan-300' : 'text-zinc-500 dark:text-zinc-400'}>
              Speed Limit:
            </span>
            {[40, 60, 80, 100].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setLimitKmh(v)}
                className={`px-2.5 py-1 rounded-md border font-mono ${
                  limitKmh === v
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'border-zinc-300 dark:border-sky-500/20 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setBeepEnabled((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-300 dark:border-sky-500/25 text-zinc-600 dark:text-zinc-200"
            >
              {beepEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-500" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>{beepEnabled ? 'Alert ON' : 'Muted'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDistanceKm(0);
                setMaxSpeedKmh(0);
                lastPosRef.current = null;
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </div>

      {/* Smart Phone Battery & Care Guard */}
      <div className="p-4 rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-display font-semibold text-zinc-900 dark:text-sky-100">
            <BatteryCharging
              className={`w-4 h-4 ${
                battery.charging
                  ? 'text-emerald-500'
                  : battery.level <= 20
                    ? 'text-red-500'
                    : 'text-sky-500'
              }`}
            />
            <span>Smart Battery &amp; Phone Care Guard</span>
          </div>
          {battery.supported && (
            <span className="font-mono text-sm font-bold text-zinc-900 dark:text-sky-200">
              {battery.level}% {battery.charging ? '⚡ Charging' : ''}
            </span>
          )}
        </div>

        {battery.supported ? (
          <>
            <div className="h-2.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
              <div
                className={`h-full transition-all ${
                  battery.level <= 20
                    ? 'bg-red-500'
                    : battery.level <= 50
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                }`}
                style={{ width: `${battery.level}%` }}
              />
            </div>
            <div className="flex items-start gap-2 text-xs text-zinc-600 dark:text-zinc-300">
              {battery.level <= 20 && !battery.charging && (
                <ShieldAlert className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              )}
              <p>
                {battery.charging
                  ? battery.level >= 90
                    ? 'Battery 90%+ charge ho chuki hai — long battery health ke liye charger nikal dein!'
                    : `Fast charging chal rahi hai${battery.etaMin ? ` (~${battery.etaMin} min full hone me)` : ''}.`
                  : battery.level <= 20
                    ? 'Low Battery Alert! Charger lagayein aur HUD/brightness kam karein.'
                    : `Healthy level (${battery.level}%)${battery.etaMin ? ` · Approx ${Math.round(battery.etaMin / 60)}h ${battery.etaMin % 60}m backup.` : '.'}`}
              </p>
            </div>
          </>
        ) : (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Yeh browser live battery API share nahi karta — Android Chrome app me live % aur charging health alerts automatic dikhte hain. Tip: 20%–85% ke beech charging rakhne se battery life double rehti hai.
          </p>
        )}
      </div>
    </div>
  );
}
