import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Coins,
  ExternalLink,
  Fuel,
  Plane,
  Plus,
  RefreshCw,
  TrainFront,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../../lib/apiBase';
import type { TravelTrackItem } from '../../types/assistant';

const STORAGE_KEY = 'jarvis_travel_tracks_v1';

interface LiveRatesResponse {
  ok: boolean;
  updatedAt: number;
  usdInr: number | null;
  gold24k10gInr: number | null;
  gold22k10gInr: number | null;
  silver1kgInr: number | null;
  source: string;
  note: string;
  fuelReference: Array<{ city: string; petrol: number; diesel: number }>;
}

function loadTracks(): TravelTrackItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function TravelRatesPanel() {
  const [rates, setRates] = useState<LiveRatesResponse | null>(null);
  const [ratesLoading, setRatesLoading] = useState(false);
  const [ratesError, setRatesError] = useState<string | null>(null);

  // Fuel trip calculator
  const [selectedCity, setSelectedCity] = useState('Lucknow');
  const [fuelType, setFuelType] = useState<'petrol' | 'diesel'>('petrol');
  const [distanceKm, setDistanceKm] = useState('120');
  const [mileageKmL, setMileageKmL] = useState('18');

  // PNR / Train / Flight tracker
  const [tracks, setTracks] = useState<TravelTrackItem[]>(loadTracks);
  const [kind, setKind] = useState<'pnr' | 'train' | 'flight'>('pnr');
  const [code, setCode] = useState('');
  const [label, setLabel] = useState('');
  const [dateIso, setDateIso] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tracks));
    } catch {
      // ignore
    }
  }, [tracks]);

  const fetchRates = useCallback(async () => {
    setRatesLoading(true);
    setRatesError(null);
    try {
      const res = await apiFetch('/api/rates/live');
      const data = (await res.json()) as LiveRatesResponse;
      if (!res.ok || !data.ok) {
        throw new Error('Live rates load nahi ho paye.');
      }
      setRates(data);
    } catch (err) {
      setRatesError(err instanceof Error ? err.message : 'Unable to fetch rates.');
    } finally {
      setRatesLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchRates();
  }, [fetchRates]);

  const fuelCity = useMemo(() => {
    return (
      rates?.fuelReference?.find((c) => c.city === selectedCity) ||
      rates?.fuelReference?.[0] || { city: 'Delhi', petrol: 94.77, diesel: 87.67 }
    );
  }, [rates, selectedCity]);

  const fuelCost = useMemo(() => {
    const dist = Math.max(0, Number(distanceKm) || 0);
    const mil = Math.max(1, Number(mileageKmL) || 15);
    const liters = dist / mil;
    const price = fuelType === 'petrol' ? fuelCity.petrol : fuelCity.diesel;
    return {
      liters: Math.round(liters * 100) / 100,
      cost: Math.round(liters * price),
      price,
    };
  }, [distanceKm, mileageKmL, fuelType, fuelCity]);

  const handleAddTrack = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) return;
    const entry: TravelTrackItem = {
      id: `trk_${Date.now()}`,
      kind,
      code: cleanCode,
      label: label.trim() || (kind === 'pnr' ? 'PNR Status' : kind === 'train' ? 'Train Live' : 'Flight Live'),
      dateIso: dateIso || undefined,
      createdAt: Date.now(),
    };
    setTracks((prev) => [entry, ...prev].slice(0, 30));
    setCode('');
    setLabel('');
  };

  const getOfficialUrl = (t: TravelTrackItem): string => {
    if (t.kind === 'pnr') {
      return `https://www.indianrail.gov.in/enquiry/PNR/PnrEnquiry.html?locale=en`;
    }
    if (t.kind === 'train') {
      return `https://enquiry.indianrail.gov.in/mntes/`;
    }
    return `https://www.flightradar24.com/${encodeURIComponent(t.code.replace(/\s+/g, ''))}`;
  };

  const getSecondarySearchUrl = (t: TravelTrackItem): string => {
    if (t.kind === 'pnr') {
      return `https://www.confirmtkt.com/pnr-status/${encodeURIComponent(t.code)}`;
    }
    if (t.kind === 'train') {
      return `https://www.confirmtkt.com/train-running-status/${encodeURIComponent(t.code)}`;
    }
    return `https://www.google.com/search?q=${encodeURIComponent(`${t.code} flight status live`)}`;
  };

  return (
    <div className="space-y-4">
      {/* Live Gold, Silver & FX Rates */}
      <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100 flex items-center gap-2">
              <Coins className="w-4 h-4 text-amber-500" />
              Live Gold, Silver & USD/INR Rates
            </h3>
            {rates && (
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {rates.source} · {new Date(rates.updatedAt).toLocaleTimeString('en-IN')}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void fetchRates()}
            disabled={ratesLoading}
            className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${ratesLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {ratesError && <p className="text-xs text-rose-500">{ratesError}</p>}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25">
            <p className="text-[11px] text-amber-700 dark:text-amber-300 font-medium">Gold 24K (10g)</p>
            <p className="text-lg font-display font-bold tabular-nums text-zinc-900 dark:text-amber-100 mt-0.5">
              {rates?.gold24k10gInr ? `₹${rates.gold24k10gInr.toLocaleString('en-IN')}` : '—'}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
            <p className="text-[11px] text-amber-700 dark:text-amber-300 font-medium">Gold 22K (10g)</p>
            <p className="text-lg font-display font-bold tabular-nums text-zinc-900 dark:text-amber-100 mt-0.5">
              {rates?.gold22k10gInr ? `₹${rates.gold22k10gInr.toLocaleString('en-IN')}` : '—'}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-zinc-100 dark:bg-slate-800/60 border border-zinc-300/60 dark:border-slate-700">
            <p className="text-[11px] text-zinc-600 dark:text-slate-300 font-medium">Silver (1 kg)</p>
            <p className="text-lg font-display font-bold tabular-nums text-zinc-900 dark:text-white mt-0.5">
              {rates?.silver1kgInr ? `₹${rates.silver1kgInr.toLocaleString('en-IN')}` : '—'}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/25">
            <p className="text-[11px] text-sky-700 dark:text-sky-300 font-medium">USD / INR</p>
            <p className="text-lg font-display font-bold tabular-nums text-zinc-900 dark:text-sky-100 mt-0.5">
              {rates?.usdInr ? `₹${rates.usdInr.toFixed(2)}` : '—'}
            </p>
          </div>
        </div>
        {rates?.note && (
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{rates.note}</p>
        )}
      </div>

      {/* Petrol / Diesel & Trip Cost Calculator */}
      <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 space-y-3">
        <h3 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100 flex items-center gap-2">
          <Fuel className="w-4 h-4 text-sky-500" />
          Petrol / Diesel City Rate & Trip Fuel Calculator
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <label className="text-[11px] text-zinc-500 dark:text-zinc-400">
            City
            <select
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              className="mt-1 w-full px-2.5 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
            >
              {(rates?.fuelReference || [{ city: 'Lucknow', petrol: 94.69, diesel: 87.81 }]).map(
                (c) => (
                  <option key={c.city} value={c.city}>
                    {c.city}
                  </option>
                )
              )}
            </select>
          </label>
          <label className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Fuel Type
            <select
              value={fuelType}
              onChange={(e) => setFuelType(e.target.value as 'petrol' | 'diesel')}
              className="mt-1 w-full px-2.5 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
            >
              <option value="petrol">Petrol (₹{fuelCity.petrol}/L)</option>
              <option value="diesel">Diesel (₹{fuelCity.diesel}/L)</option>
            </select>
          </label>
          <label className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Distance (km)
            <input
              type="number"
              min={0}
              value={distanceKm}
              onChange={(e) => setDistanceKm(e.target.value)}
              className="mt-1 w-full px-2.5 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
            />
          </label>
          <label className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Mileage (km/L)
            <input
              type="number"
              min={1}
              value={mileageKmL}
              onChange={(e) => setMileageKmL(e.target.value)}
              className="mt-1 w-full px-2.5 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
            />
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-sky-500/10 border border-sky-500/25 text-xs">
          <span className="text-zinc-700 dark:text-sky-100">
            Fuel needed: <strong>{fuelCost.liters} L</strong> @ ₹{fuelCost.price}/L ({fuelCity.city})
          </span>
          <span className="text-base font-display font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            Total ₹{fuelCost.cost.toLocaleString('en-IN')}
          </span>
        </div>
      </div>

      {/* Live Train / PNR / Flight Tracker */}
      <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100 flex items-center gap-2">
              <TrainFront className="w-4 h-4 text-sky-500" />
              Live Train, PNR & Flight Tracker
            </h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Apna PNR, Train No. ya Flight No. save karein — 1-tap me live official status khol sakte hain.
            </p>
          </div>
          <div className="flex gap-1.5">
            <a
              href="https://www.irctc.co.in/"
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-sky-500/25 text-[11px] text-sky-700 dark:text-sky-300 flex items-center gap-1"
            >
              IRCTC <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="https://enquiry.indianrail.gov.in/mntes/"
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-sky-500/25 text-[11px] text-sky-700 dark:text-sky-300 flex items-center gap-1"
            >
              NTES Live <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        <form onSubmit={handleAddTrack} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as 'pnr' | 'train' | 'flight')}
            className="sm:col-span-2 px-2.5 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
          >
            <option value="pnr">PNR</option>
            <option value="train">Train No.</option>
            <option value="flight">Flight No.</option>
          </select>
          <input
            type="text"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={kind === 'pnr' ? '10-digit PNR' : kind === 'train' ? 'e.g. 12229' : 'e.g. 6E204'}
            className="sm:col-span-3 px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100 uppercase"
          />
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Label (e.g. Lucknow → Delhi)"
            className="sm:col-span-3 px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
          />
          <input
            type="date"
            value={dateIso}
            onChange={(e) => setDateIso(e.target.value)}
            className="sm:col-span-2 px-2 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
          />
          <button
            type="submit"
            className="sm:col-span-2 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium flex items-center justify-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Save
          </button>
        </form>

        {tracks.length === 0 ? (
          <p className="text-xs text-zinc-500 py-3 text-center">
            Abhi koi PNR, Train ya Flight saved nahi hai. Upar se add karein!
          </p>
        ) : (
          <div className="space-y-2">
            {tracks.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-zinc-50 dark:bg-[#060B14] border border-zinc-200/80 dark:border-sky-500/15"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {t.kind === 'flight' ? (
                    <Plane className="w-4 h-4 text-sky-500 shrink-0" />
                  ) : (
                    <TrainFront className="w-4 h-4 text-emerald-500 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-zinc-900 dark:text-sky-100 truncate">
                      {t.kind.toUpperCase()}: {t.code} · {t.label}
                    </p>
                    {t.dateIso && (
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Journey Date: {t.dateIso}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <a
                    href={getSecondarySearchUrl(t)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium flex items-center gap-1"
                  >
                    Live Status <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href={getOfficialUrl(t)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2 py-1 rounded-lg border border-zinc-300 dark:border-sky-500/25 text-[11px] text-zinc-700 dark:text-sky-200"
                  >
                    Official
                  </a>
                  <button
                    type="button"
                    onClick={() => setTracks((prev) => prev.filter((x) => x.id !== t.id))}
                    className="p-1 text-zinc-400 hover:text-rose-500"
                    aria-label="Delete saved trip"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
