import React, { useMemo, useRef, useState } from 'react';
import {
  ClipboardList,
  MessageSquare,
  Mic,
  MicOff,
  Plus,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { formatInr, formatWhatsAppPhone } from '../../lib/contractorCalc';
import type {
  ContractorSite,
  ContractorWorker,
  DailyWorkReportItem,
  HazriRecord,
  SiteExpenseItem,
  SubContractItem,
} from '../../types/assistant';

interface PnlAndDprTabProps {
  sites: ContractorSite[];
  siteExpenses: SiteExpenseItem[];
  workers: ContractorWorker[];
  hazriRecords: HazriRecord[];
  subContracts: SubContractItem[];
  dailyReports: DailyWorkReportItem[];
  onAddDailyReport: (item: Omit<DailyWorkReportItem, 'id' | 'createdAt'>) => void;
  onDeleteDailyReport: (id: string) => void;
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function PnlAndDprTab({
  sites,
  siteExpenses,
  workers,
  hazriRecords,
  subContracts,
  dailyReports,
  onAddDailyReport,
  onDeleteDailyReport,
}: PnlAndDprTabProps) {
  const today = todayIso();
  const [dprSiteId, setDprSiteId] = useState(sites[0]?.id || '');
  const [dprDate, setDprDate] = useState(today);
  const [workDone, setWorkDone] = useState('');
  const [materialNeeded, setMaterialNeeded] = useState('');
  const [dprNote, setDprNote] = useState('');
  const [manualWorkers, setManualWorkers] = useState('');
  const [micActive, setMicActive] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const recRef = useRef<{ stop: () => void } | null>(null);

  const workerRateMap = useMemo(() => {
    const map: Record<string, { rate: number; siteId?: string }> = {};
    for (const w of workers) {
      map[w.id] = { rate: w.dailyRate, siteId: w.siteId };
    }
    return map;
  }, [workers]);

  // Calculate site-wise P&L
  const sitePnlRows = useMemo(() => {
    return sites.map((site) => {
      const materialCost = siteExpenses
        .filter((e) => e.siteId === site.id)
        .reduce((s, e) => s + (e.amount || 0), 0);

      const labourCost = hazriRecords.reduce((s, r) => {
        const meta = workerRateMap[r.workerId];
        if (!meta) return s;
        const belongsToSite = r.siteId === site.id || (!r.siteId && meta.siteId === site.id);
        if (!belongsToSite) return s;
        const dayMult = r.status === 'P' ? 1 : r.status === 'H' ? 0.5 : 0;
        return s + Math.round(dayMult * meta.rate);
      }, 0);

      const thekaCost = subContracts
        .filter((sc) => sc.siteId === site.id)
        .reduce((s, sc) => s + (sc.paidAmount || 0), 0);

      const totalCost = materialCost + labourCost + thekaCost;
      const revenue = site.receivedAmount || 0;
      const profit = revenue - totalCost;
      const marginPct = revenue > 0 ? Math.round((profit / revenue) * 100) : 0;
      const budgetMargin =
        site.budget > 0 ? Math.round(((site.budget - totalCost) / site.budget) * 100) : 0;

      return {
        site,
        revenue,
        materialCost,
        labourCost,
        thekaCost,
        totalCost,
        profit,
        marginPct,
        budgetMargin,
      };
    });
  }, [sites, siteExpenses, hazriRecords, workerRateMap, subContracts]);

  const grandPnl = useMemo(() => {
    const totalRevenue = sites.reduce((s, x) => s + (x.receivedAmount || 0), 0);
    const totalMaterial = siteExpenses.reduce((s, x) => s + (x.amount || 0), 0);
    const totalLabour = hazriRecords.reduce((s, r) => {
      const meta = workerRateMap[r.workerId];
      if (!meta) return s;
      const mult = r.status === 'P' ? 1 : r.status === 'H' ? 0.5 : 0;
      return s + Math.round(mult * meta.rate);
    }, 0);
    const totalTheka = subContracts.reduce((s, x) => s + (x.paidAmount || 0), 0);
    const totalCost = totalMaterial + totalLabour + totalTheka;
    const netProfit = totalRevenue - totalCost;
    const marginPct = totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 100) : 0;
    return {
      totalRevenue,
      totalMaterial,
      totalLabour,
      totalTheka,
      totalCost,
      netProfit,
      marginPct,
    };
  }, [sites, siteExpenses, hazriRecords, workerRateMap, subContracts]);

  const autoWorkerCountForDate = useMemo(() => {
    return hazriRecords.filter((r) => {
      if (r.dateIso !== dprDate || r.status === 'A') return false;
      if (!dprSiteId) return true;
      const meta = workerRateMap[r.workerId];
      return r.siteId === dprSiteId || (!r.siteId && meta?.siteId === dprSiteId);
    }).length;
  }, [hazriRecords, dprDate, dprSiteId, workerRateMap]);

  const toggleMic = () => {
    if (micActive && recRef.current) {
      recRef.current.stop();
      setMicActive(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setToast('Voice dictation is unavailable on this browser.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'en-IN';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const idx = ev.results.length - 1;
      const chunk = ev.results[idx]?.[0]?.transcript || '';
      if (chunk.trim()) {
        setWorkDone((prev) => `${prev}${prev ? ' ' : ''}${chunk.trim()}`);
      }
    };
    rec.onerror = () => setMicActive(false);
    rec.onend = () => setMicActive(false);
    recRef.current = rec;
    setMicActive(true);
    rec.start();
  };

  const handleSaveDpr = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workDone.trim()) return;
    const count =
      manualWorkers.trim() !== ''
        ? Math.max(0, Number(manualWorkers) || 0)
        : autoWorkerCountForDate;
    onAddDailyReport({
      siteId: dprSiteId || undefined,
      dateIso: dprDate || today,
      workerCount: count,
      workDone: workDone.trim(),
      materialNeededTomorrow: materialNeeded.trim() || undefined,
      notes: dprNote.trim() || undefined,
    });
    setWorkDone('');
    setMaterialNeeded('');
    setDprNote('');
    setManualWorkers('');
    setToast('Daily Work Report saved!');
    window.setTimeout(() => setToast(null), 2600);
  };

  const buildDprWhatsapp = (r: DailyWorkReportItem) => {
    const site = sites.find((s) => s.id === r.siteId);
    return [
      `*Daily Site Update — ${site?.projectName || 'Site'}*`,
      `Date: ${r.dateIso} | Team Present: ${r.workerCount} mistri/labour`,
      '',
      `*Aaj Ka Kaam:* ${r.workDone}`,
      r.materialNeededTomorrow ? `*Kal Zaroori Material:* ${r.materialNeededTomorrow}` : '',
      r.notes ? `*Note:* ${r.notes}` : '',
      site ? `Overall Progress: ${site.progressPct}%` : '',
    ]
      .filter(Boolean)
      .join('\n');
  };

  return (
    <div className="space-y-4">
      {/* Portfolio Profit & Loss */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
          <TrendingUp className="h-4 w-4 text-emerald-500" />
          Profit & Loss Report (Site-wise Margin)
        </h2>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-900/70">
            <p className="text-[10px] text-slate-500 dark:text-slate-400">Received</p>
            <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
              {formatInr(grandPnl.totalRevenue)}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-900/70">
            <p className="text-[10px] text-slate-500 dark:text-slate-400">Material Bills</p>
            <p className="text-sm font-bold text-sky-600 dark:text-sky-400 tabular-nums">
              {formatInr(grandPnl.totalMaterial)}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-900/70">
            <p className="text-[10px] text-slate-500 dark:text-slate-400">Labour Hazri</p>
            <p className="text-sm font-bold text-amber-600 dark:text-amber-400 tabular-nums">
              {formatInr(grandPnl.totalLabour)}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-900/70">
            <p className="text-[10px] text-slate-500 dark:text-slate-400">Theka Paid</p>
            <p className="text-sm font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
              {formatInr(grandPnl.totalTheka)}
            </p>
          </div>
          <div className="col-span-2 rounded-xl bg-emerald-500/10 p-2.5 sm:col-span-1">
            <p className="text-[10px] text-slate-600 dark:text-slate-300">Net Profit</p>
            <p
              className={`text-sm font-bold tabular-nums ${
                grandPnl.netProfit >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {formatInr(grandPnl.netProfit)} ({grandPnl.marginPct}%)
            </p>
          </div>
        </div>

        <div className="mt-3 space-y-2">
          {sitePnlRows.length === 0 ? (
            <p className="py-3 text-center text-xs text-slate-500 dark:text-slate-400">
              Add sites in &quot;Sites &amp; Bills&quot; to see site-wise profit margins here.
            </p>
          ) : (
            sitePnlRows.map((row) => (
              <div
                key={row.site.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      {row.site.projectName}{' '}
                      <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                        ({row.site.clientName})
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      Material {formatInr(row.materialCost)} · Labour {formatInr(row.labourCost)} · Theka{' '}
                      {formatInr(row.thekaCost)}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p
                      className={`text-xs font-bold ${
                        row.profit >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {row.profit >= 0 ? '+' : ''}
                      {formatInr(row.profit)}
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      Cash Margin: {row.marginPct}% · Budget Est: {row.budgetMargin}%
                    </p>
                  </div>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className={`h-full ${row.profit >= 0 ? 'bg-emerald-500' : 'bg-rose-500'}`}
                    style={{
                      width: `${Math.min(100, Math.max(4, Math.abs(row.marginPct)))}%`,
                    }}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Daily Work Report (DPR) */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
          <ClipboardList className="h-4 w-4 text-sky-500" />
          Daily Work Report (DPR) → Client WhatsApp
        </h2>
        <form onSubmit={handleSaveDpr} className="space-y-2">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <select
              value={dprSiteId}
              onChange={(e) => setDprSiteId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-5"
            >
              <option value="">General Site</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.projectName}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={dprDate}
              onChange={(e) => setDprDate(e.target.value)}
              className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-4"
            />
            <input
              type="number"
              min={0}
              value={manualWorkers}
              onChange={(e) => setManualWorkers(e.target.value)}
              placeholder={`Team (${autoWorkerCountForDate} auto)`}
              className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-3"
            />
          </div>
          <div className="flex gap-2">
            <textarea
              rows={2}
              value={workDone}
              onChange={(e) => setWorkDone(e.target.value)}
              placeholder="Aaj kya kaam hua (bolkar ya likhkar batayein)..."
              className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={toggleMic}
              className={`self-start rounded-lg border px-3 py-2 text-xs font-semibold ${
                micActive
                  ? 'border-rose-500 bg-rose-500/15 text-rose-500'
                  : 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
              }`}
              title="Voice dictate work done"
            >
              {micActive ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <input
              type="text"
              value={materialNeeded}
              onChange={(e) => setMaterialNeeded(e.target.value)}
              placeholder="Kal ke liye material chahiye (optional)"
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-6"
            />
            <input
              type="text"
              value={dprNote}
              onChange={(e) => setDprNote(e.target.value)}
              placeholder="Extra note / client approval pending"
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-4"
            />
            <button
              type="submit"
              className="flex items-center justify-center gap-1 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-600 sm:col-span-2"
            >
              <Plus className="h-3.5 w-3.5" /> Save DPR
            </button>
          </div>
        </form>
        {toast && <p className="mt-2 text-xs text-emerald-500">{toast}</p>}

        <div className="mt-3 space-y-2">
          {dailyReports.length === 0 ? (
            <p className="py-2 text-center text-xs text-slate-500 dark:text-slate-400">
              No daily reports saved yet.
            </p>
          ) : (
            dailyReports.slice(0, 15).map((r) => {
              const site = sites.find((s) => s.id === r.siteId);
              const waPhone = formatWhatsAppPhone(site?.clientPhone);
              return (
                <div
                  key={r.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {site?.projectName || 'General Site'} · {r.dateIso} ({r.workerCount} team)
                      </p>
                      <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-200">
                        {r.workDone}
                      </p>
                      {r.materialNeededTomorrow && (
                        <p className="mt-0.5 text-[11px] text-amber-600 dark:text-amber-300">
                          Kal material: {r.materialNeededTomorrow}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <a
                        href={`https://wa.me/${waPhone}?text=${encodeURIComponent(buildDprWhatsapp(r))}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        <MessageSquare className="h-3 w-3" /> Send
                      </a>
                      <button
                        type="button"
                        onClick={() => onDeleteDailyReport(r.id)}
                        className="text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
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
