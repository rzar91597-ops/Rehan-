import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Car,
  Fuel,
  Plus,
  Trash2,
  Wrench,
} from 'lucide-react';
import type { FuelLogEntry, VehicleRecord } from '../../types/assistant';

const VEHICLES_KEY = 'jarvis_vehicles_v1';
const FUEL_LOGS_KEY = 'jarvis_vehicle_fuel_logs_v1';

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function daysUntil(iso?: string): number | null {
  if (!iso) return null;
  const target = new Date(`${iso}T00:00:00`).getTime();
  if (!Number.isFinite(target)) return null;
  const now = new Date(`${todayIso()}T00:00:00`).getTime();
  return Math.round((target - now) / 86_400_000);
}

function loadJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function VehicleLogPanel() {
  const [vehicles, setVehicles] = useState<VehicleRecord[]>(() =>
    loadJson<VehicleRecord[]>(VEHICLES_KEY, [])
  );
  const [logs, setLogs] = useState<FuelLogEntry[]>(() =>
    loadJson<FuelLogEntry[]>(FUEL_LOGS_KEY, [])
  );

  // Add vehicle form
  const [vName, setVName] = useState('');
  const [vType, setVType] = useState<VehicleRecord['type']>('bike');
  const [vPlate, setVPlate] = useState('');
  const [vInsurance, setVInsurance] = useState('');
  const [vService, setVService] = useState('');

  // Fuel log form
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [odo, setOdo] = useState('');
  const [liters, setLiters] = useState('');
  const [cost, setCost] = useState('');
  const [fuelDate, setFuelDate] = useState(todayIso());

  const persistVehicles = (next: VehicleRecord[]) => {
    setVehicles(next);
    try {
      window.localStorage.setItem(VEHICLES_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const persistLogs = (next: FuelLogEntry[]) => {
    setLogs(next);
    try {
      window.localStorage.setItem(FUEL_LOGS_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const activeVehicleId = selectedVehicleId || vehicles[0]?.id || '';

  const handleAddVehicle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vName.trim()) return;
    const item: VehicleRecord = {
      id: `veh_${Date.now()}`,
      name: vName.trim(),
      type: vType,
      plateNumber: vPlate.trim().toUpperCase(),
      insuranceExpiryIso: vInsurance || undefined,
      nextServiceDateIso: vService || undefined,
      createdAt: Date.now(),
    };
    const next = [item, ...vehicles];
    persistVehicles(next);
    setSelectedVehicleId(item.id);
    setVName('');
    setVPlate('');
    setVInsurance('');
    setVService('');
  };

  const handleDeleteVehicle = (id: string) => {
    persistVehicles(vehicles.filter((v) => v.id !== id));
    persistLogs(logs.filter((l) => l.vehicleId !== id));
  };

  const handleAddFuel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVehicleId) return;
    const odoVal = Number(odo);
    const literVal = Number(liters);
    const costVal = Number(cost);
    if (!Number.isFinite(costVal) || costVal <= 0 || !Number.isFinite(literVal) || literVal <= 0) {
      return;
    }
    const entry: FuelLogEntry = {
      id: `fuel_${Date.now()}`,
      vehicleId: activeVehicleId,
      dateIso: fuelDate || todayIso(),
      odometerKm: Number.isFinite(odoVal) && odoVal > 0 ? odoVal : 0,
      liters: Math.round(literVal * 100) / 100,
      costInr: Math.round(costVal),
      createdAt: Date.now(),
    };
    persistLogs([entry, ...logs]);
    setOdo('');
    setLiters('');
    setCost('');
  };

  const statsByVehicle = useMemo(() => {
    const map = new Map<string, { totalSpend: number; totalLiters: number; avgMileage: number | null }>();
    for (const v of vehicles) {
      const vLogs = logs
        .filter((l) => l.vehicleId === v.id)
        .sort((a, b) => a.odometerKm - b.odometerKm);
      const totalSpend = vLogs.reduce((s, l) => s + l.costInr, 0);
      const totalLiters = vLogs.reduce((s, l) => s + l.liters, 0);
      const withOdo = vLogs.filter((l) => l.odometerKm > 0);
      let avgMileage: number | null = null;
      if (withOdo.length >= 2) {
        const kmDiff = withOdo[withOdo.length - 1].odometerKm - withOdo[0].odometerKm;
        const usedLiters = withOdo.slice(1).reduce((s, l) => s + l.liters, 0);
        if (kmDiff > 0 && usedLiters > 0) {
          avgMileage = Math.round((kmDiff / usedLiters) * 10) / 10;
        }
      }
      map.set(v.id, { totalSpend, totalLiters: Math.round(totalLiters * 10) / 10, avgMileage });
    }
    return map;
  }, [vehicles, logs]);

  const activeLogs = logs
    .filter((l) => l.vehicleId === activeVehicleId)
    .sort((a, b) => b.createdAt - a.createdAt);

  return (
    <div className="space-y-4">
      {/* Add Vehicle */}
      <form
        onSubmit={handleAddVehicle}
        className="p-4 rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] space-y-3"
      >
        <div className="flex items-center gap-2 text-sm font-display font-semibold text-zinc-900 dark:text-sky-100">
          <Car className="w-4 h-4 text-sky-500" />
          <span>Vehicle Fuel &amp; Service Tracker</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="text"
            value={vName}
            onChange={(e) => setVName(e.target.value)}
            placeholder="Gaadi ka naam (e.g. Splendor / Swift)"
            className="px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
          />
          <select
            value={vType}
            onChange={(e) => setVType(e.target.value as VehicleRecord['type'])}
            className="px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
          >
            <option value="bike">Bike</option>
            <option value="scooty">Scooty</option>
            <option value="car">Car</option>
            <option value="van">Loading Van</option>
          </select>
          <input
            type="text"
            value={vPlate}
            onChange={(e) => setVPlate(e.target.value)}
            placeholder="Number Plate (UP32 AB 1234)"
            className="px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100 uppercase"
          />
          <label className="text-[11px] text-zinc-500 dark:text-zinc-400 space-y-1">
            <span>Insurance Expiry</span>
            <input
              type="date"
              value={vInsurance}
              onChange={(e) => setVInsurance(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100 dark:[color-scheme:dark]"
            />
          </label>
          <label className="text-[11px] text-zinc-500 dark:text-zinc-400 space-y-1">
            <span>Next Service Date</span>
            <input
              type="date"
              value={vService}
              onChange={(e) => setVService(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100 dark:[color-scheme:dark]"
            />
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Vehicle</span>
            </button>
          </div>
        </div>
      </form>

      {/* Vehicles List */}
      {vehicles.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {vehicles.map((v) => {
            const st = statsByVehicle.get(v.id);
            const insDays = daysUntil(v.insuranceExpiryIso);
            const srvDays = daysUntil(v.nextServiceDateIso);
            const selected = v.id === activeVehicleId;
            return (
              <div
                key={v.id}
                onClick={() => setSelectedVehicleId(v.id)}
                className={`p-3.5 rounded-xl border cursor-pointer space-y-2 transition-colors ${
                  selected
                    ? 'border-sky-500/60 bg-sky-500/10'
                    : 'border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-zinc-900 dark:text-sky-100">
                      {v.name} {v.plateNumber && <span className="font-mono opacity-75">· {v.plateNumber}</span>}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 capitalize">
                      {v.type} · Fuel Spend: ₹{(st?.totalSpend || 0).toLocaleString('en-IN')} ({st?.totalLiters || 0}L)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteVehicle(v.id);
                    }}
                    className="p-1 text-zinc-400 hover:text-red-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 text-[11px]">
                  {st?.avgMileage !== null && st?.avgMileage !== undefined && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-medium">
                      Avg: {st.avgMileage} km/L
                    </span>
                  )}
                  {insDays !== null && (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium ${
                        insDays <= 15
                          ? 'bg-red-500/15 text-red-600 dark:text-red-300'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {insDays <= 15 && <AlertTriangle className="w-3 h-3" />}
                      Insurance: {insDays < 0 ? `${Math.abs(insDays)}d overdue` : `${insDays}d left`}
                    </span>
                  )}
                  {srvDays !== null && (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium ${
                        srvDays <= 10
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      <Wrench className="w-3 h-3" />
                      Service: {srvDays < 0 ? `${Math.abs(srvDays)}d overdue` : `${srvDays}d left`}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Fuel Fill-Up Log */}
      {vehicles.length > 0 && (
        <div className="p-4 rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] space-y-3">
          <div className="flex items-center gap-2 text-xs font-display font-semibold text-zinc-900 dark:text-sky-100">
            <Fuel className="w-4 h-4 text-amber-500" />
            <span>Petrol / Diesel Fill-Up Log</span>
          </div>
          <form onSubmit={handleAddFuel} className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <input
              type="date"
              value={fuelDate}
              onChange={(e) => setFuelDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100 dark:[color-scheme:dark]"
            />
            <input
              type="number"
              step="0.1"
              value={liters}
              onChange={(e) => setLiters(e.target.value)}
              placeholder="Liters"
              className="px-2.5 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
            />
            <input
              type="number"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
              placeholder="Cost (₹)"
              className="px-2.5 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
            />
            <input
              type="number"
              value={odo}
              onChange={(e) => setOdo(e.target.value)}
              placeholder="Meter km"
              className="px-2.5 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
            />
            <button
              type="submit"
              className="col-span-2 sm:col-span-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
            >
              Log Fuel
            </button>
          </form>

          {activeLogs.length > 0 && (
            <div className="space-y-1.5 max-h-[220px] overflow-y-auto pt-1">
              {activeLogs.map((l) => (
                <div
                  key={l.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#060C16] border border-zinc-200/70 dark:border-sky-500/15 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                    <span className="font-mono text-zinc-500 dark:text-zinc-400">{l.dateIso}</span>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      ₹{l.costInr.toLocaleString('en-IN')}
                    </span>
                    <span className="text-sky-600 dark:text-sky-300">{l.liters} L</span>
                    {l.odometerKm > 0 && (
                      <span className="text-zinc-500 dark:text-zinc-400 font-mono">
                        {l.odometerKm.toLocaleString('en-IN')} km
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => persistLogs(logs.filter((x) => x.id !== l.id))}
                    className="text-zinc-400 hover:text-red-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
