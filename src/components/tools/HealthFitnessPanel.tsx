import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlarmClock,
  Calculator,
  Droplets,
  Footprints,
  Pause,
  Play,
  Plus,
} from 'lucide-react';
import type { HealthDailyLog } from '../../types/assistant';

interface HealthFitnessPanelProps {
  onAddAlarm?: (label: string, timeHHMM: string) => void;
}

const STORAGE_KEY = 'jarvis_health_logs_v1';
const STEP_GOAL = 8000;
const WATER_GOAL_ML = 3000;

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function loadLogs(): Record<string, HealthDailyLog> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function HealthFitnessPanel({ onAddAlarm }: HealthFitnessPanelProps) {
  const today = todayIso();
  const [logs, setLogs] = useState<Record<string, HealthDailyLog>>(loadLogs);
  const [pedometerOn, setPedometerOn] = useState(false);
  const [pedometerMsg, setPedometerMsg] = useState<string>('');
  const lastStepTsRef = useRef(0);

  // Medicine quick alarm
  const [medName, setMedName] = useState('');
  const [medTime, setMedTime] = useState('09:00');
  const [medToast, setMedToast] = useState<string | null>(null);

  // BMI & Calorie Calculator
  const [weightKg, setWeightKg] = useState('68');
  const [heightCm, setHeightCm] = useState('172');
  const [age, setAge] = useState('28');
  const [activityMult, setActivityMult] = useState('1.375');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(logs));
    } catch {
      // ignore
    }
  }, [logs]);

  const currentLog = logs[today] || { dateIso: today, steps: 0, waterMl: 0 };

  const updateToday = (patch: Partial<HealthDailyLog>) => {
    setLogs((prev) => {
      const base = prev[today] || { dateIso: today, steps: 0, waterMl: 0 };
      return {
        ...prev,
        [today]: {
          ...base,
          ...patch,
          dateIso: today,
        },
      };
    });
  };

  useEffect(() => {
    if (!pedometerOn) return;
    const onMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity;
      if (!acc) return;
      const mag = Math.sqrt(
        (acc.x || 0) * (acc.x || 0) +
          (acc.y || 0) * (acc.y || 0) +
          (acc.z || 0) * (acc.z || 0)
      );
      const now = Date.now();
      if (mag > 12.8 && now - lastStepTsRef.current > 360) {
        lastStepTsRef.current = now;
        setLogs((prev) => {
          const base = prev[today] || { dateIso: today, steps: 0, waterMl: 0 };
          return {
            ...prev,
            [today]: { ...base, steps: base.steps + 1, dateIso: today },
          };
        });
      }
    };
    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [pedometerOn, today]);

  const togglePedometer = async () => {
    if (pedometerOn) {
      setPedometerOn(false);
      setPedometerMsg('Motion step counter paused.');
      return;
    }
    const devMotion = DeviceMotionEvent as typeof DeviceMotionEvent & {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof devMotion?.requestPermission === 'function') {
      try {
        const perm = await devMotion.requestPermission();
        if (perm !== 'granted') {
          setPedometerMsg('Motion sensor permission denied.');
          return;
        }
      } catch {
        setPedometerMsg('Motion sensor not available.');
        return;
      }
    }
    setPedometerOn(true);
    setPedometerMsg('Live motion step counter ON — phone jeb me rakhkar chalein.');
  };

  const last7Days = useMemo(() => {
    const out: Array<{ label: string; steps: number; isToday: boolean }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      out.push({
        label: d.toLocaleDateString('en-IN', { weekday: 'short' }),
        steps: logs[iso]?.steps || 0,
        isToday: i === 0,
      });
    }
    return out;
  }, [logs]);

  const stepPct = Math.min(100, Math.round((currentLog.steps / STEP_GOAL) * 100));
  const waterPct = Math.min(100, Math.round((currentLog.waterMl / WATER_GOAL_ML) * 100));
  const distanceKm = (currentLog.steps * 0.00076).toFixed(2);
  const kcalBurned = Math.round(currentLog.steps * 0.04);

  const bmiStats = useMemo(() => {
    const w = Math.max(20, Number(weightKg) || 68);
    const h = Math.max(100, Number(heightCm) || 172);
    const a = Math.max(10, Number(age) || 28);
    const mult = Number(activityMult) || 1.375;
    const hm = h / 100;
    const bmi = w / (hm * hm);
    let label = 'Normal';
    let color = 'text-emerald-500';
    if (bmi < 18.5) {
      label = 'Underweight';
      color = 'text-sky-500';
    } else if (bmi >= 25 && bmi < 30) {
      label = 'Overweight';
      color = 'text-amber-500';
    } else if (bmi >= 30) {
      label = 'Obese';
      color = 'text-rose-500';
    }
    const bmr = 10 * w + 6.25 * h - 5 * a + 5;
    const tdee = Math.round(bmr * mult);
    return { bmi: bmi.toFixed(1), label, color, tdee };
  }, [weightKg, heightCm, age, activityMult]);

  const handleSetMedAlarm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddAlarm || !medName.trim()) return;
    onAddAlarm(`Dawai: ${medName.trim()}`, medTime);
    setMedToast(`"${medName.trim()}" ka daily alarm ${medTime} par set ho gaya!`);
    setMedName('');
    window.setTimeout(() => setMedToast(null), 2800);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Steps Tracker */}
        <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100 flex items-center gap-2">
              <Footprints className="w-4 h-4 text-emerald-500" />
              Daily Steps & Walking Tracker
            </h3>
            <button
              type="button"
              onClick={() => void togglePedometer()}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 ${
                pedometerOn
                  ? 'bg-rose-600 text-white'
                  : 'bg-emerald-600 text-white hover:bg-emerald-500'
              }`}
            >
              {pedometerOn ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              {pedometerOn ? 'Stop Sensor' : 'Auto Count'}
            </button>
          </div>

          <div className="flex items-center gap-4">
            <div className="relative w-24 h-24 shrink-0">
              <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  strokeWidth="9"
                  className="stroke-zinc-200 dark:stroke-slate-800"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  strokeWidth="9"
                  strokeLinecap="round"
                  stroke="#10b981"
                  strokeDasharray={`${2 * Math.PI * 42}`}
                  strokeDashoffset={`${2 * Math.PI * 42 * (1 - stepPct / 100)}`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-sm font-display font-bold tabular-nums text-zinc-900 dark:text-white">
                  {stepPct}%
                </span>
                <span className="text-[9px] text-zinc-500">Goal</span>
              </div>
            </div>
            <div className="space-y-1 flex-1 min-w-0">
              <p className="text-2xl font-display font-bold tabular-nums text-zinc-900 dark:text-emerald-200">
                {currentLog.steps.toLocaleString('en-IN')}{' '}
                <span className="text-xs font-normal text-zinc-500">/ {STEP_GOAL} steps</span>
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-300 tabular-nums">
                {distanceKm} km · ~{kcalBurned} kcal burned
              </p>
              {pedometerMsg && (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400">{pedometerMsg}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[250, 500, 1000].map((add) => (
              <button
                key={add}
                type="button"
                onClick={() => updateToday({ steps: currentLog.steps + add })}
                className="px-3 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/20 text-xs font-medium text-zinc-800 dark:text-sky-200 hover:border-emerald-500 flex items-center gap-1"
              >
                <Plus className="w-3 h-3 text-emerald-500" />
                {add} Steps
              </button>
            ))}
            <button
              type="button"
              onClick={() => updateToday({ steps: 0 })}
              className="px-2.5 py-1.5 rounded-lg text-xs text-zinc-500 hover:text-rose-500"
            >
              Reset
            </button>
          </div>

          {/* 7-day bar chart */}
          <div className="pt-2 border-t border-zinc-200 dark:border-sky-500/15">
            <p className="text-[10px] uppercase tracking-wider text-zinc-500 mb-2">
              Pichhle 7 Din
            </p>
            <div className="grid grid-cols-7 gap-1.5 items-end h-16">
              {last7Days.map((d, i) => {
                const h = Math.max(8, Math.min(100, Math.round((d.steps / STEP_GOAL) * 100)));
                return (
                  <div key={i} className="flex flex-col items-center gap-1 h-full justify-end">
                    <div
                      title={`${d.steps} steps`}
                      className={`w-full rounded-t-md ${
                        d.isToday ? 'bg-emerald-500' : 'bg-sky-500/50'
                      }`}
                      style={{ height: `${h}%` }}
                    />
                    <span className="text-[10px] text-zinc-500">{d.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Water + Medicine Alarm */}
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100 flex items-center gap-2">
                <Droplets className="w-4 h-4 text-sky-500" />
                Water Intake Tracker
              </h3>
              <span className="text-xs font-semibold tabular-nums text-sky-600 dark:text-sky-300">
                {currentLog.waterMl} / {WATER_GOAL_ML} ml
              </span>
            </div>
            <div className="h-3 rounded-full bg-zinc-100 dark:bg-[#060B14] overflow-hidden border border-zinc-200 dark:border-sky-500/20">
              <div
                className="h-full bg-sky-500 transition-all"
                style={{ width: `${waterPct}%` }}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => updateToday({ waterMl: currentLog.waterMl + 250 })}
                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium"
              >
                + 250 ml (1 Glass)
              </button>
              <button
                type="button"
                onClick={() => updateToday({ waterMl: currentLog.waterMl + 500 })}
                className="px-3 py-1.5 rounded-lg border border-sky-500/35 text-sky-700 dark:text-sky-300 text-xs font-medium"
              >
                + 500 ml (Bottle)
              </button>
              <button
                type="button"
                onClick={() => updateToday({ waterMl: 0 })}
                className="px-2.5 py-1.5 rounded-lg text-xs text-zinc-500 hover:text-rose-500"
              >
                Reset
              </button>
            </div>
          </div>

          {onAddAlarm && (
            <form
              onSubmit={handleSetMedAlarm}
              className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 space-y-2.5"
            >
              <h3 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100 flex items-center gap-2">
                <AlarmClock className="w-4 h-4 text-rose-500" />
                Quick Medicine Alarm
              </h3>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  required
                  value={medName}
                  onChange={(e) => setMedName(e.target.value)}
                  placeholder="Dawai ka naam (e.g. Vitamin D)"
                  className="flex-1 min-w-[140px] px-3 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
                />
                <input
                  type="time"
                  value={medTime}
                  onChange={(e) => setMedTime(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium"
                >
                  Set
                </button>
              </div>
              {medToast && <p className="text-xs text-emerald-500">{medToast}</p>}
            </form>
          )}
        </div>
      </div>

      {/* BMI & Daily Calorie Calculator */}
      <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 space-y-3">
        <h3 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100 flex items-center gap-2">
          <Calculator className="w-4 h-4 text-sky-500" />
          BMI & Daily Calorie Calculator
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <label className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Weight (kg)
            <input
              type="number"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              className="mt-1 w-full px-2.5 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
            />
          </label>
          <label className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Height (cm)
            <input
              type="number"
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              className="mt-1 w-full px-2.5 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
            />
          </label>
          <label className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Age
            <input
              type="number"
              value={age}
              onChange={(e) => setAge(e.target.value)}
              className="mt-1 w-full px-2.5 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
            />
          </label>
          <label className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Activity
            <select
              value={activityMult}
              onChange={(e) => setActivityMult(e.target.value)}
              className="mt-1 w-full px-2.5 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
            >
              <option value="1.2">Low (Desk)</option>
              <option value="1.375">Light Active</option>
              <option value="1.55">Moderate (Site Work)</option>
              <option value="1.725">Heavy Active</option>
            </select>
          </label>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 rounded-xl bg-sky-500/10 border border-sky-500/25">
          <div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">BMI Score</p>
            <p className={`text-lg font-display font-bold tabular-nums ${bmiStats.color}`}>
              {bmiStats.bmi} ({bmiStats.label})
            </p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Daily Maintenance</p>
            <p className="text-lg font-display font-bold tabular-nums text-zinc-900 dark:text-sky-100 flex items-center gap-1">
              <Activity className="w-4 h-4 text-sky-500" />
              {bmiStats.tdee} kcal
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Weight Loss Target</p>
            <p className="text-lg font-display font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {Math.max(1200, bmiStats.tdee - 450)} kcal/day
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
