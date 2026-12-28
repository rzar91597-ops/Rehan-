import React, { useMemo, useState } from 'react';
import {
  MessageSquare,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { formatInr, formatWhatsAppPhone } from '../../lib/contractorCalc';
import type {
  ContractorSite,
  ContractorWorker,
  HazriRecord,
  HazriStatus,
  WorkerRole,
} from '../../types/assistant';

interface HazriTabProps {
  sites: ContractorSite[];
  workers: ContractorWorker[];
  hazriRecords: HazriRecord[];
  onAddWorker: (worker: Omit<ContractorWorker, 'id' | 'createdAt'>) => void;
  onDeleteWorker: (id: string) => void;
  onUpsertHazri: (record: {
    workerId: string;
    dateIso: string;
    status: HazriStatus;
    advance: number;
    siteId?: string;
    note?: string;
  }) => void;
}

const ROLES: WorkerRole[] = [
  'Carpenter',
  'Painter',
  'Electrician',
  'Plumber',
  'POP / Ceiling',
  'Tile Mason',
  'Helper',
  'Other',
];

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function HazriTab({
  sites,
  workers,
  hazriRecords,
  onAddWorker,
  onDeleteWorker,
  onUpsertHazri,
}: HazriTabProps) {
  const [selectedDate, setSelectedDate] = useState(todayIso());
  const [monthFilter, setMonthFilter] = useState(todayIso().slice(0, 7));
  const [name, setName] = useState('');
  const [role, setRole] = useState<WorkerRole>('Carpenter');
  const [dailyRate, setDailyRate] = useState('700');
  const [phone, setPhone] = useState('');
  const [siteId, setSiteId] = useState('');
  const [advDraft, setAdvDraft] = useState<Record<string, string>>({});

  const monthRecords = useMemo(
    () => hazriRecords.filter((r) => r.dateIso.startsWith(monthFilter)),
    [hazriRecords, monthFilter]
  );

  const workerSummary = useMemo(() => {
    const map: Record<string, { days: number; gross: number; advance: number; net: number }> = {};
    for (const w of workers) {
      const recs = monthRecords.filter((r) => r.workerId === w.id);
      const days = recs.reduce(
        (s, r) => s + (r.status === 'P' ? 1 : r.status === 'H' ? 0.5 : 0),
        0
      );
      const advance = recs.reduce((s, r) => s + (Number(r.advance) || 0), 0);
      const gross = Math.round(days * w.dailyRate);
      map[w.id] = { days, gross, advance, net: gross - advance };
    }
    return map;
  }, [workers, monthRecords]);

  const teamTotals = useMemo(() => {
    return Object.values(workerSummary).reduce(
      (acc, x) => ({
        gross: acc.gross + x.gross,
        advance: acc.advance + x.advance,
        net: acc.net + x.net,
      }),
      { gross: 0, advance: 0, net: 0 }
    );
  }, [workerSummary]);

  const handleSubmitWorker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddWorker({
      name: name.trim(),
      role,
      dailyRate: Math.max(100, Number(dailyRate) || 500),
      phone: phone.trim() || undefined,
      siteId: siteId || undefined,
    });
    setName('');
    setPhone('');
  };

  return (
    <div className="space-y-4">
      {/* Monthly Wage Summary */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-slate-200/80 bg-white/90 p-3 dark:border-sky-500/20 dark:bg-[#0B1220]/90">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Gross Wage</p>
          <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums">
            {formatInr(teamTotals.gross)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white/90 p-3 dark:border-sky-500/20 dark:bg-[#0B1220]/90">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Advance / Kharchi</p>
          <p className="mt-0.5 text-sm font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {formatInr(teamTotals.advance)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white/90 p-3 dark:border-sky-500/20 dark:bg-[#0B1220]/90">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Net Payable</p>
          <p className="mt-0.5 text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {formatInr(teamTotals.net)}
          </p>
        </div>
      </div>

      {/* Add Worker Form */}
      <form
        onSubmit={handleSubmitWorker}
        className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90"
      >
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
          <UserPlus className="h-4 w-4 text-sky-500" />
          Add Mistri / Labour
        </h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name (e.g. Ramesh Mistri)"
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-3"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as WorkerRole)}
            className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-2"
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={100}
            value={dailyRate}
            onChange={(e) => setDailyRate(e.target.value)}
            placeholder="Daily ₹"
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-2"
          />
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone"
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-2"
          />
          <select
            value={siteId}
            onChange={(e) => setSiteId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-3"
          >
            <option value="">Any Site</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.projectName}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-3 flex justify-end">
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-600"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Worker
          </button>
        </div>
      </form>

      {/* Date Controls & Daily Hazri */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
            <Users className="h-4 w-4 text-sky-500" />
            Daily Hazri Register
          </h2>
          <div className="flex items-center gap-2">
            <label className="text-[11px] text-slate-500 dark:text-slate-400">
              Date:
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  setSelectedDate(e.target.value);
                  setMonthFilter(e.target.value.slice(0, 7));
                }}
                className="ml-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </label>
            <label className="text-[11px] text-slate-500 dark:text-slate-400">
              Month:
              <input
                type="month"
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="ml-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </label>
          </div>
        </div>

        <div className="space-y-2.5">
          {workers.length === 0 ? (
            <p className="py-5 text-center text-xs text-slate-500 dark:text-slate-400">
              Add your carpenters, painters, electricians, and helpers above to mark daily hazri.
            </p>
          ) : (
            workers.map((w) => {
              const rec = hazriRecords.find(
                (r) => r.workerId === w.id && r.dateIso === selectedDate
              );
              const sum = workerSummary[w.id] || {
                days: 0,
                gross: 0,
                advance: 0,
                net: 0,
              };
              const waPhone = formatWhatsAppPhone(w.phone);
              const currentAdv = rec?.advance || 0;
              return (
                <div
                  key={w.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {w.name}{' '}
                        <span className="text-[11px] font-medium text-sky-600 dark:text-sky-300">
                          ({w.role} · {formatInr(w.dailyRate)}/day)
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {monthFilter}: <strong>{sum.days}</strong> din · Gross{' '}
                        {formatInr(sum.gross)} · Kharchi {formatInr(sum.advance)} ·{' '}
                        <strong className="text-emerald-600 dark:text-emerald-400">
                          Net {formatInr(sum.net)}
                        </strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { id: 'P', label: 'Full', cls: 'bg-emerald-600 text-white' },
                          { id: 'H', label: 'Half', cls: 'bg-amber-500 text-white' },
                          { id: 'A', label: 'Abs', cls: 'bg-rose-600 text-white' },
                        ] as const
                      ).map((b) => {
                        const active = rec?.status === b.id;
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() =>
                              onUpsertHazri({
                                workerId: w.id,
                                dateIso: selectedDate,
                                status: b.id,
                                advance: currentAdv,
                                siteId: w.siteId,
                              })
                            }
                            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                              active
                                ? b.cls
                                : 'border border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                            }`}
                          >
                            {b.label}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => onDeleteWorker(w.id)}
                        className="rounded p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                        title="Remove worker"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        value={advDraft[w.id] ?? (currentAdv ? String(currentAdv) : '')}
                        onChange={(e) =>
                          setAdvDraft((p) => ({ ...p, [w.id]: e.target.value }))
                        }
                        placeholder="Today kharchi ₹"
                        className="w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const amt = Math.max(0, Number(advDraft[w.id] ?? currentAdv) || 0);
                          onUpsertHazri({
                            workerId: w.id,
                            dateIso: selectedDate,
                            status: rec?.status || 'P',
                            advance: amt,
                            siteId: w.siteId,
                          });
                        }}
                        className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700"
                      >
                        Save Kharchi
                      </button>
                    </div>
                    {waPhone && (
                      <a
                        href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
                          `Namaste ${w.name} ji, ${monthFilter} ka hazri hisab: Total ${sum.days} din (${formatInr(sum.gross)}), Advance/Kharchi: ${formatInr(sum.advance)}, Net Payable: ${formatInr(sum.net)}.`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                      >
                        <MessageSquare className="h-3 w-3" /> Wage Slip
                      </a>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
