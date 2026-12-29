import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Camera,
  CheckCircle2,
  FileText,
  IndianRupee,
  MapPin,
  Navigation,
  Phone,
  Plus,
  Receipt,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch } from '../../lib/apiBase';
import {
  buildClientReportWhatsAppText,
  printClientProgressReportPdf,
} from '../../lib/clientReport';
import { formatInr, formatWhatsAppPhone } from '../../lib/contractorCalc';
import {
  compareVendorRates,
  saveVendorRatesFromBill,
  type VendorRateAlert,
} from '../../lib/vendorRates';
import type {
  ContractorBusinessProfile,
  ContractorSite,
  ContractorWorker,
  DailyWorkReportItem,
  ExpenseType,
  HazriRecord,
  LocationSnapshot,
  MaterialStockItem,
  ScannedBillResult,
  SiteExpenseItem,
  SitePhotoItem,
  SiteStatus,
  SnagItem,
} from '../../types/assistant';

interface SitesAndBillsTabProps {
  sites: ContractorSite[];
  siteExpenses: SiteExpenseItem[];
  businessProfile: ContractorBusinessProfile;
  workers: ContractorWorker[];
  hazriRecords: HazriRecord[];
  dailyReports: DailyWorkReportItem[];
  sitePhotos: SitePhotoItem[];
  snags: SnagItem[];
  currentLocation?: LocationSnapshot | null;
  onAddSite: (site: Omit<ContractorSite, 'id' | 'createdAt'>) => void;
  onUpdateSite: (id: string, patch: Partial<ContractorSite>) => void;
  onDeleteSite: (id: string) => void;
  onAddSiteExpense: (exp: Omit<SiteExpenseItem, 'id' | 'createdAt'>) => void;
  onDeleteSiteExpense: (id: string) => void;
  onAddStock: (item: Omit<MaterialStockItem, 'id' | 'updatedAt'>) => void;
  onAddExpenseToHisab: (entry: {
    amount: number;
    type: ExpenseType;
    category: string;
    note: string;
    dateIso: string;
  }) => void;
}

const SITE_CATEGORIES = [
  'Plywood / Laminate',
  'Hardware',
  'Paint & Putty',
  'Electrical',
  'Plumbing',
  'POP / Ceiling',
  'Tiles / Marble',
  'Labour / Transport',
  'Other',
];

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function SitesAndBillsTab({
  sites,
  siteExpenses,
  businessProfile,
  workers,
  hazriRecords,
  dailyReports,
  sitePhotos,
  snags,
  currentLocation,
  onAddSite,
  onUpdateSite,
  onDeleteSite,
  onAddSiteExpense,
  onDeleteSiteExpense,
  onAddStock,
  onAddExpenseToHisab,
}: SitesAndBillsTabProps) {
  const [projectName, setProjectName] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [address, setAddress] = useState('');
  const [budget, setBudget] = useState('');
  const [receivedAmount, setReceivedAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [paymentDraft, setPaymentDraft] = useState<Record<string, string>>({});

  // Bill scanner state
  const billInputRef = useRef<HTMLInputElement | null>(null);
  const [scanSiteId, setScanSiteId] = useState<string>('');
  const [billFile, setBillFile] = useState<{
    name: string;
    mimeType: string;
    dataBase64: string;
    previewUrl?: string;
  } | null>(null);
  const [scanLoading, setScanLoading] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scannedBill, setScannedBill] = useState<ScannedBillResult | null>(null);
  const [rateAlerts, setRateAlerts] = useState<VendorRateAlert[]>([]);
  const [alsoGlobalHisab, setAlsoGlobalHisab] = useState(true);
  const [alsoAddStock, setAlsoAddStock] = useState(true);
  const [selectedSiteFilter, setSelectedSiteFilter] = useState<string>('all');

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  };

  const totals = useMemo(() => {
    const totalBudget = sites.reduce((s, x) => s + (x.budget || 0), 0);
    const totalReceived = sites.reduce((s, x) => s + (x.receivedAmount || 0), 0);
    const totalSpent = siteExpenses.reduce((s, x) => s + (x.amount || 0), 0);
    return {
      totalBudget,
      totalReceived,
      totalPending: Math.max(0, totalBudget - totalReceived),
      totalSpent,
    };
  }, [sites, siteExpenses]);

  const spentBySite = useMemo(() => {
    const map: Record<string, number> = {};
    for (const exp of siteExpenses) {
      map[exp.siteId] = (map[exp.siteId] || 0) + (exp.amount || 0);
    }
    return map;
  }, [siteExpenses]);

  const visibleExpenses = useMemo(() => {
    if (selectedSiteFilter === 'all') return siteExpenses;
    return siteExpenses.filter((e) => e.siteId === selectedSiteFilter);
  }, [siteExpenses, selectedSiteFilter]);

  const handleCreateSite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectName.trim() || !clientName.trim()) {
      flash('Project name and client name are required.');
      return;
    }
    onAddSite({
      projectName: projectName.trim(),
      clientName: clientName.trim(),
      clientPhone: clientPhone.trim() || undefined,
      address: address.trim() || undefined,
      budget: Math.max(0, Number(budget) || 0),
      receivedAmount: Math.max(0, Number(receivedAmount) || 0),
      progressPct: 0,
      status: 'active',
      notes: notes.trim() || undefined,
    });
    setProjectName('');
    setClientName('');
    setClientPhone('');
    setAddress('');
    setBudget('');
    setReceivedAmount('');
    setNotes('');
    flash('New site added!');
  };

  const handlePickBillFile = (file?: File) => {
    if (!file) return;
    setScanError(null);
    setScannedBill(null);
    setRateAlerts([]);
    if (file.size > 8 * 1024 * 1024) {
      setScanError('Bill file must be 8 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.slice(result.indexOf(',') + 1) : result;
      const mimeType = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
      setBillFile({
        name: file.name,
        mimeType,
        dataBase64: base64,
        previewUrl: mimeType.startsWith('image/') ? result : undefined,
      });
    };
    reader.onerror = () => setScanError('Could not read bill file.');
    reader.readAsDataURL(file);
  };

  const handleScanBill = async () => {
    if (!billFile) return;
    setScanLoading(true);
    setScanError(null);
    setRateAlerts([]);
    try {
      const res = await apiFetch('/api/contractor/scan-bill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dataBase64: billFile.dataBase64,
          mimeType: billFile.mimeType,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.bill) {
        throw new Error(data.error || 'Failed to read bill.');
      }
      const nextBill = data.bill as ScannedBillResult;
      setScannedBill(nextBill);
      setRateAlerts(compareVendorRates(nextBill.items, nextBill.vendor));
      if (!scanSiteId && sites[0]) {
        setScanSiteId(sites[0].id);
      }
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Bill scan failed.');
    } finally {
      setScanLoading(false);
    }
  };

  const handleSaveScannedBill = () => {
    if (!scannedBill) return;
    const targetSiteId = scanSiteId || sites[0]?.id || 'general';
    const siteObj = sites.find((s) => s.id === targetSiteId);
    const itemsSummary = scannedBill.items
      .map((i) => `${i.name}${i.qty ? ` (${i.qty})` : ''}`)
      .join(', ');
    const noteText = [scannedBill.vendor, scannedBill.notes, itemsSummary]
      .filter(Boolean)
      .join(' · ')
      .slice(0, 180);

    onAddSiteExpense({
      siteId: targetSiteId,
      vendor: scannedBill.vendor || 'Store',
      category: scannedBill.category || 'Other',
      amount: Math.max(0, Number(scannedBill.totalAmount) || 0),
      dateIso: scannedBill.dateIso || todayIso(),
      note: scannedBill.notes || 'Scanned bill',
      itemsSummary: itemsSummary || undefined,
    });
    if (alsoGlobalHisab && scannedBill.totalAmount > 0) {
      onAddExpenseToHisab({
        amount: Math.round(scannedBill.totalAmount),
        type: 'expense',
        category: scannedBill.category || 'Shopping',
        note: `${siteObj ? `[${siteObj.projectName}] ` : ''}${noteText}`,
        dateIso: scannedBill.dateIso || todayIso(),
      });
    }
    if (alsoAddStock && scannedBill.items.length > 0) {
      for (const it of scannedBill.items) {
        const parsedNum =
          typeof it.qtyNum === 'number' && it.qtyNum > 0
            ? it.qtyNum
            : parseFloat(String(it.qty || '').replace(/[^0-9.]/g, '')) || 1;
        onAddStock({
          siteId: targetSiteId !== 'general' ? targetSiteId : undefined,
          itemName: it.name,
          category: scannedBill.category || 'Material',
          qty: Math.max(1, Math.round(parsedNum * 10) / 10),
          unit: it.unit || 'pcs',
          minAlertQty: 2,
          supplierName: scannedBill.vendor || undefined,
        });
      }
    }
    saveVendorRatesFromBill({
      vendor: scannedBill.vendor || 'Store',
      dateIso: scannedBill.dateIso || todayIso(),
      items: scannedBill.items,
    });
    setScannedBill(null);
    setRateAlerts([]);
    setBillFile(null);
    flash(
      alsoAddStock && scannedBill.items.length > 0
        ? 'Bill saved to Site Hisab, Material Stock & Rate History!'
        : 'Bill saved to Site Hisab!'
    );
  };

  return (
    <div className="space-y-4">
      {/* Portfolio KPI Summary */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200/80 bg-white/90 p-3 dark:border-sky-500/20 dark:bg-[#0B1220]/90">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Total Budget</p>
          <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums">
            {formatInr(totals.totalBudget)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white/90 p-3 dark:border-sky-500/20 dark:bg-[#0B1220]/90">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Received</p>
          <p className="mt-0.5 text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {formatInr(totals.totalReceived)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white/90 p-3 dark:border-sky-500/20 dark:bg-[#0B1220]/90">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Pending</p>
          <p className="mt-0.5 text-sm font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {formatInr(totals.totalPending)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white/90 p-3 dark:border-sky-500/20 dark:bg-[#0B1220]/90">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Site Expenses</p>
          <p className="mt-0.5 text-sm font-bold text-sky-600 dark:text-sky-400 tabular-nums">
            {formatInr(totals.totalSpent)}
          </p>
        </div>
      </div>

      {/* Add Site Form */}
      <form
        onSubmit={handleCreateSite}
        className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90"
      >
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
          <Building2 className="h-4 w-4 text-sky-500" />
          Add New Client Site / Project
        </h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
          <input
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="Project / Site (e.g. Sharma Ji 3BHK)"
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-4"
          />
          <input
            type="text"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            placeholder="Client Name"
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-3"
          />
          <input
            type="tel"
            value={clientPhone}
            onChange={(e) => setClientPhone(e.target.value)}
            placeholder="Phone (10 digit)"
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-2"
          />
          <input
            type="number"
            min={0}
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            placeholder="Budget ₹"
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-3"
          />
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Site Address / Area"
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-5"
          />
          <input
            type="number"
            min={0}
            value={receivedAmount}
            onChange={(e) => setReceivedAmount(e.target.value)}
            placeholder="Advance Received ₹"
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-3"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Work scope note (optional)"
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-4"
          />
        </div>
        <div className="mt-3 flex items-center justify-between">
          <span className="text-xs text-emerald-600 dark:text-emerald-400">
            {toast || ''}
          </span>
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-600"
          >
            <Plus className="h-3.5 w-3.5" />
            Save Site
          </button>
        </div>
      </form>

      {/* Active Sites List */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {sites.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            No sites yet. Add your first client project above to track budget, payments, expenses, and progress.
          </div>
        ) : (
          sites.map((site) => {
            const spent = spentBySite[site.id] || 0;
            const pending = Math.max(0, site.budget - site.receivedAmount);
            const profitEst = site.receivedAmount - spent;
            const waPhone = formatWhatsAppPhone(site.clientPhone);
            return (
              <div
                key={site.id}
                className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                      {site.projectName}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {site.clientName}
                      {site.address ? ` · ${site.address}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <select
                      value={site.status}
                      onChange={(e) =>
                        onUpdateSite(site.id, { status: e.target.value as SiteStatus })
                      }
                      className="rounded-md border border-slate-300 bg-slate-50 px-1.5 py-1 text-[10px] font-semibold uppercase text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-sky-300"
                    >
                      <option value="planning">Planning</option>
                      <option value="active">Active</option>
                      <option value="on_hold">On Hold</option>
                      <option value="completed">Done</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => onDeleteSite(site.id)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                      title="Delete site"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center dark:bg-slate-900/70">
                  <div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">Budget</p>
                    <p className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatInr(site.budget)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">Pending</p>
                    <p className="text-xs font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                      {formatInr(pending)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">Spent</p>
                    <p className="text-xs font-bold text-sky-600 dark:text-sky-400 tabular-nums">
                      {formatInr(spent)}
                    </p>
                  </div>
                </div>

                <div className="mt-3 space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Work Progress</span>
                    <span className="font-semibold text-sky-600 dark:text-sky-300 tabular-nums">
                      {site.progressPct}% · Cashflow {formatInr(profitEst)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={site.progressPct}
                    onChange={(e) =>
                      onUpdateSite(site.id, { progressPct: Number(e.target.value) })
                    }
                    className="w-full accent-sky-500"
                  />
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <div className="flex flex-1 items-center gap-1 min-w-[160px]">
                    <input
                      type="number"
                      min={0}
                      value={paymentDraft[site.id] || ''}
                      onChange={(e) =>
                        setPaymentDraft((p) => ({ ...p, [site.id]: e.target.value }))
                      }
                      placeholder="Add payment ₹"
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const add = Math.max(0, Number(paymentDraft[site.id]) || 0);
                        if (!add) return;
                        onUpdateSite(site.id, {
                          receivedAmount: site.receivedAmount + add,
                        });
                        setPaymentDraft((p) => ({ ...p, [site.id]: '' }));
                        flash(`Added ${formatInr(add)} received for ${site.projectName}`);
                      }}
                      className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                    >
                      <IndianRupee className="h-3 w-3 inline" /> Add
                    </button>
                  </div>
                  {waPhone && (
                    <a
                      href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
                        buildClientReportWhatsAppText({
                          site,
                          businessProfile,
                          siteExpenses,
                          hazriRecords,
                          workers,
                          dailyReports,
                          snags,
                          photos: sitePhotos,
                        })
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                    >
                      <Phone className="h-3 w-3" /> Report WA
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      printClientProgressReportPdf({
                        site,
                        businessProfile,
                        siteExpenses,
                        hazriRecords,
                        workers,
                        dailyReports,
                        snags,
                        photos: sitePhotos,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300"
                  >
                    <FileText className="h-3 w-3" /> Report PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (currentLocation) {
                        onUpdateSite(site.id, {
                          gpsLat: currentLocation.lat,
                          gpsLng: currentLocation.lng,
                          gpsRadiusMeters: site.gpsRadiusMeters || 150,
                        });
                        flash(`Pinned GPS for ${site.projectName}!`);
                      } else if (navigator.geolocation) {
                        navigator.geolocation.getCurrentPosition(
                          (pos) => {
                            onUpdateSite(site.id, {
                              gpsLat: pos.coords.latitude,
                              gpsLng: pos.coords.longitude,
                              gpsRadiusMeters: site.gpsRadiusMeters || 150,
                            });
                            flash(`Pinned GPS for ${site.projectName}!`);
                          },
                          () => flash('Allow GPS permission to pin site location.')
                        );
                      }
                    }}
                    title={
                      typeof site.gpsLat === 'number'
                        ? `GPS pinned (${site.gpsLat.toFixed(4)}, ${site.gpsLng?.toFixed(4)})`
                        : 'Pin current GPS for auto arrival briefing'
                    }
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
                      typeof site.gpsLat === 'number'
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                    }`}
                  >
                    <Navigation className="h-3 w-3" />
                    {typeof site.gpsLat === 'number' ? 'GPS Saved' : 'Pin GPS'}
                  </button>
                  {site.address && (
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(site.address)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2 py-1.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300"
                    >
                      <MapPin className="h-3 w-3" /> Map
                    </a>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Bill / Kacchi Parchi Scanner */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
          <Receipt className="h-4 w-4 text-emerald-500" />
          Bill / Kacchi Parchi Scanner → Site Hisab
        </h2>
        <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
          Hardware, plywood, paint ya transport ki printed/handwritten parchi ki photo upload karein — AI amount, vendor aur items nikal kar site expense me save kar dega.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={billInputRef}
            type="file"
            accept="image/*,application/pdf"
            capture="environment"
            className="hidden"
            onChange={(e) => handlePickBillFile(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => billInputRef.current?.click()}
            className="flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
          >
            <Camera className="h-3.5 w-3.5" />
            {billFile ? billFile.name : 'Click / Upload Bill Photo'}
          </button>
          <select
            value={scanSiteId}
            onChange={(e) => setScanSiteId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white"
          >
            <option value="">General Site</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.projectName}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void handleScanBill()}
            disabled={!billFile || scanLoading}
            className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {scanLoading ? 'Reading Bill...' : 'Scan Bill with AI'}
          </button>
        </div>

        {billFile?.previewUrl && (
          <img
            src={billFile.previewUrl}
            alt="Bill preview"
            className="mt-3 max-h-40 rounded-xl border border-slate-200 object-contain dark:border-slate-700"
          />
        )}
        {scanError && (
          <p className="mt-2 text-xs text-rose-500">{scanError}</p>
        )}

        {scannedBill && (
          <div className="mt-3 space-y-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3">
            <div className="flex items-center justify-between text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <span className="flex items-center gap-1">
                <CheckCircle2 className="h-4 w-4" /> Extracted Bill Details (Edit if needed)
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <input
                type="text"
                value={scannedBill.vendor}
                onChange={(e) =>
                  setScannedBill({ ...scannedBill, vendor: e.target.value })
                }
                placeholder="Vendor"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-4"
              />
              <input
                type="number"
                value={scannedBill.totalAmount}
                onChange={(e) =>
                  setScannedBill({
                    ...scannedBill,
                    totalAmount: Number(e.target.value) || 0,
                  })
                }
                placeholder="Total ₹"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-2"
              />
              <select
                value={scannedBill.category}
                onChange={(e) =>
                  setScannedBill({ ...scannedBill, category: e.target.value })
                }
                className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-3"
              >
                {SITE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={scannedBill.dateIso}
                onChange={(e) =>
                  setScannedBill({ ...scannedBill, dateIso: e.target.value })
                }
                className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-3"
              />
            </div>
            {scannedBill.items.length > 0 && (
              <ul className="space-y-0.5 text-[11px] text-slate-700 dark:text-slate-200">
                {scannedBill.items.map((it, i) => (
                  <li key={i}>
                    • {it.name}
                    {it.qty ? ` (${it.qty})` : ''}
                    {it.unitRate ? ` @ ₹${it.unitRate}/${it.unit || 'unit'}` : ''}
                    {it.amount ? ` — ${formatInr(it.amount)}` : ''}
                  </li>
                ))}
              </ul>
            )}
            {rateAlerts.length > 0 && (
              <div className="rounded-lg border border-amber-500/50 bg-amber-500/15 p-2.5 space-y-1">
                <p className="flex items-center gap-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Vendor Rate Alert (Pichle Bill se Zyada Rate!)
                </p>
                {rateAlerts.map((al, idx) => (
                  <p key={idx} className="text-[11px] text-amber-800 dark:text-amber-200">
                    • {al.itemName}: Abhi ₹{al.currentRate}/{al.unit} — Pichli baar{' '}
                    <strong>{al.bestPastVendor}</strong> par ₹{al.bestPastRate}/{al.unit} tha (+{al.pctHigher}% zyada)
                  </p>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={alsoGlobalHisab}
                    onChange={(e) => setAlsoGlobalHisab(e.target.checked)}
                  />
                  Add to main Hisab
                </label>
                <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={alsoAddStock}
                    onChange={(e) => setAlsoAddStock(e.target.checked)}
                  />
                  Auto-add to Material Stock
                </label>
              </div>
              <button
                type="button"
                onClick={handleSaveScannedBill}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Upload className="h-3.5 w-3.5" />
                Save Expense
              </button>
            </div>
          </div>
        )}

        {/* Recent Site Expenses */}
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Recent Site Expenses ({visibleExpenses.length})
            </h3>
            <select
              value={selectedSiteFilter}
              onChange={(e) => setSelectedSiteFilter(e.target.value)}
              className="rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <option value="all">All Sites</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.projectName}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            {visibleExpenses.length === 0 ? (
              <p className="py-2 text-center text-xs text-slate-500 dark:text-slate-400">
                No scanned material expenses yet.
              </p>
            ) : (
              visibleExpenses.slice(0, 20).map((exp) => {
                const sName =
                  sites.find((s) => s.id === exp.siteId)?.projectName || 'General';
                return (
                  <div
                    key={exp.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {exp.vendor} · {exp.category}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {sName} · {exp.dateIso}
                        {exp.itemsSummary ? ` · ${exp.itemsSummary}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                        {formatInr(exp.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteSiteExpense(exp.id)}
                        className="text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
