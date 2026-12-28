import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Hammer,
  MessageSquare,
  Minus,
  Package,
  Plus,
  Trash2,
} from 'lucide-react';
import { formatInr, formatWhatsAppPhone } from '../../lib/contractorCalc';
import type {
  ContractorSite,
  MaterialStockItem,
  SubContractItem,
  SubContractTrade,
} from '../../types/assistant';

interface StockAndThekaTabProps {
  sites: ContractorSite[];
  stockItems: MaterialStockItem[];
  onAddStock: (item: Omit<MaterialStockItem, 'id' | 'updatedAt'>) => void;
  onUpdateStockQty: (id: string, nextQty: number) => void;
  onDeleteStock: (id: string) => void;
  subContracts: SubContractItem[];
  onAddSubContract: (item: Omit<SubContractItem, 'id' | 'createdAt'>) => void;
  onUpdateSubContract: (id: string, patch: Partial<SubContractItem>) => void;
  onDeleteSubContract: (id: string) => void;
}

const STOCK_CATEGORIES = [
  'Plywood',
  'Laminate',
  'Fevicol / Adhesive',
  'Hardware / Hinges',
  'Screws / Nails',
  'Paint / Putty',
  'Electrical',
  'Plumbing',
  'POP / Channels',
  'Other',
];

const TRADES: SubContractTrade[] = [
  'POP / Ceiling',
  'Electrical',
  'Plumbing',
  'Painting',
  'Tiles / Marble',
  'Glass / Aluminium',
  'Fabrication',
  'Other',
];

export function StockAndThekaTab({
  sites,
  stockItems,
  onAddStock,
  onUpdateStockQty,
  onDeleteStock,
  subContracts,
  onAddSubContract,
  onUpdateSubContract,
  onDeleteSubContract,
}: StockAndThekaTabProps) {
  // Stock state
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState('Plywood');
  const [qty, setQty] = useState('10');
  const [unit, setUnit] = useState('sheets');
  const [minAlertQty, setMinAlertQty] = useState('3');
  const [supplierName, setSupplierName] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');
  const [stockSiteId, setStockSiteId] = useState('');
  const [poVendorPhone, setPoVendorPhone] = useState('');

  // Sub-contract state
  const [teamName, setTeamName] = useState('');
  const [trade, setTrade] = useState<SubContractTrade>('POP / Ceiling');
  const [scPhone, setScPhone] = useState('');
  const [scSiteId, setScSiteId] = useState('');
  const [contractType, setContractType] = useState<'lump_sum' | 'per_sqft'>('lump_sum');
  const [areaOrQty, setAreaOrQty] = useState('1');
  const [rate, setRate] = useState('');
  const [paidInit, setPaidInit] = useState('0');
  const [stageNote, setStageNote] = useState('');
  const [payDraft, setPayDraft] = useState<Record<string, string>>({});

  const lowStockItems = useMemo(
    () => stockItems.filter((s) => s.qty <= s.minAlertQty),
    [stockItems]
  );

  const poText = useMemo(() => {
    const target = lowStockItems.length > 0 ? lowStockItems : stockItems;
    if (target.length === 0) return '';
    const lines = target.map(
      (it, i) =>
        `${i + 1}. ${it.itemName} (${it.category}) — Current: ${it.qty} ${it.unit} (Order needed)`
    );
    return ['*Material Purchase Order (PO)*', '', ...lines, '', 'Kripya rate aur delivery time confirm kar dijiyega.'].join('\n');
  }, [lowStockItems, stockItems]);

  const handleSubmitStock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) return;
    onAddStock({
      siteId: stockSiteId || undefined,
      itemName: itemName.trim(),
      category,
      qty: Math.max(0, Number(qty) || 0),
      unit: unit.trim() || 'pcs',
      minAlertQty: Math.max(0, Number(minAlertQty) || 0),
      supplierName: supplierName.trim() || undefined,
      supplierPhone: supplierPhone.trim() || undefined,
    });
    setItemName('');
  };

  const handleSubmitSubContract = (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim()) return;
    const q = contractType === 'lump_sum' ? 1 : Math.max(1, Number(areaOrQty) || 1);
    const r = Math.max(0, Number(rate) || 0);
    const total = Math.round(q * r);
    onAddSubContract({
      siteId: scSiteId || undefined,
      teamName: teamName.trim(),
      trade,
      phone: scPhone.trim() || undefined,
      contractType,
      areaOrQty: q,
      rate: r,
      totalAmount: total,
      paidAmount: Math.max(0, Number(paidInit) || 0),
      stageNote: stageNote.trim() || undefined,
      completed: false,
    });
    setTeamName('');
    setScPhone('');
    setRate('');
    setPaidInit('0');
    setStageNote('');
  };

  return (
    <div className="space-y-4">
      {/* Material Stock & PO */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
            <Package className="h-4 w-4 text-sky-500" />
            Material Stock & Purchase Order (PO)
          </h2>
          {lowStockItems.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-300">
              <AlertTriangle className="h-3 w-3" /> {lowStockItems.length} Low Stock
            </span>
          )}
        </div>

        <form onSubmit={handleSubmitStock} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
          <input type="text" value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Item (e.g. 18mm BWP Ply)" className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-4" />
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-3">
            {STOCK_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          <input type="number" min={0} value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Qty" className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-2" />
          <input type="text" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="Unit" className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-3" />
          <input type="number" min={0} value={minAlertQty} onChange={(e) => setMinAlertQty(e.target.value)} placeholder="Low alert at" className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-3" />
          <select value={stockSiteId} onChange={(e) => setStockSiteId(e.target.value)} className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-3">
            <option value="">Godown / General</option>
            {sites.map((s) => <option key={s.id} value={s.id}>{s.projectName}</option>)}
          </select>
          <input type="text" value={supplierName} onChange={(e) => setSupplierName(e.target.value)} placeholder="Supplier (opt)" className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-3" />
          <button type="submit" className="flex items-center justify-center gap-1 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-600 sm:col-span-3">
            <Plus className="h-3.5 w-3.5" /> Add Stock
          </button>
        </form>

        {stockItems.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5">
            <input type="tel" value={poVendorPhone} onChange={(e) => setPoVendorPhone(e.target.value)} placeholder="Vendor phone (optional)" className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
            <a
              href={`https://wa.me/${formatWhatsAppPhone(poVendorPhone)}?text=${encodeURIComponent(poText)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <MessageSquare className="h-3.5 w-3.5" /> Send {lowStockItems.length > 0 ? 'Low-Stock' : 'Full'} PO on WhatsApp
            </a>
          </div>
        )}

        <div className="mt-3 space-y-2">
          {stockItems.length === 0 ? (
            <p className="py-3 text-center text-xs text-slate-500 dark:text-slate-400">
              No stock items tracked yet.
            </p>
          ) : (
            stockItems.map((it) => {
              const isLow = it.qty <= it.minAlertQty;
              const sName = sites.find((s) => s.id === it.siteId)?.projectName;
              return (
                <div
                  key={it.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                    isLow
                      ? 'border-amber-500/40 bg-amber-500/10'
                      : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                      {it.itemName}{' '}
                      <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        ({it.category}{sName ? ` · ${sName}` : ''})
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      Alert ≤ {it.minAlertQty} {it.unit}
                      {it.supplierName ? ` · ${it.supplierName}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onUpdateStockQty(it.id, Math.max(0, it.qty - 1))}
                      className="rounded-lg border border-slate-300 bg-white p-1 text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[60px] text-center text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                      {it.qty} {it.unit}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateStockQty(it.id, it.qty + 1)}
                      className="rounded-lg border border-slate-300 bg-white p-1 text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => onDeleteStock(it.id)} className="ml-1 text-slate-400 hover:text-rose-500">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Sub-Contractor (Theka) Tracker */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
          <Hammer className="h-4 w-4 text-sky-500" />
          Sub-Contractor (Theka / Petty Contract) Tracker
        </h2>
        <form onSubmit={handleSubmitSubContract} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
          <input type="text" value={teamName} onChange={(e) => setTeamName(e.target.value)} placeholder="Team / Contractor Name" className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-4" />
          <select value={trade} onChange={(e) => setTrade(e.target.value as SubContractTrade)} className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-3">
            {TRADES.map((t) => <option key={t}>{t}</option>)}
          </select>
          <select value={scSiteId} onChange={(e) => setScSiteId(e.target.value)} className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-3">
            <option value="">General Site</option>
            {sites.map((s) => <option key={s.id} value={s.id}>{s.projectName}</option>)}
          </select>
          <input type="tel" value={scPhone} onChange={(e) => setScPhone(e.target.value)} placeholder="Phone" className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-2" />
          <select value={contractType} onChange={(e) => setContractType(e.target.value as 'lump_sum' | 'per_sqft')} className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-3">
            <option value="lump_sum">Lump-sum Theka</option>
            <option value="per_sqft">Per Sq.ft Rate</option>
          </select>
          {contractType === 'per_sqft' && (
            <input type="number" min={1} value={areaOrQty} onChange={(e) => setAreaOrQty(e.target.value)} placeholder="Area sqft" className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-2" />
          )}
          <input type="number" min={0} value={rate} onChange={(e) => setRate(e.target.value)} placeholder={contractType === 'lump_sum' ? 'Total ₹' : 'Rate ₹/sqft'} className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-2" />
          <input type="number" min={0} value={paidInit} onChange={(e) => setPaidInit(e.target.value)} placeholder="Paid ₹" className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-2" />
          <input type="text" value={stageNote} onChange={(e) => setStageNote(e.target.value)} placeholder="Stage note" className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-3" />
          <button type="submit" className="flex items-center justify-center gap-1 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-600 sm:col-span-2">
            <Plus className="h-3.5 w-3.5" /> Save
          </button>
        </form>

        <div className="mt-3 space-y-2">
          {subContracts.length === 0 ? (
            <p className="py-3 text-center text-xs text-slate-500 dark:text-slate-400">
              No sub-contracts added yet.
            </p>
          ) : (
            subContracts.map((sc) => {
              const balance = Math.max(0, sc.totalAmount - sc.paidAmount);
              const sName = sites.find((s) => s.id === sc.siteId)?.projectName;
              const waPhone = formatWhatsAppPhone(sc.phone);
              return (
                <div key={sc.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {sc.teamName} · <span className="text-sky-600 dark:text-sky-300">{sc.trade}</span>
                        {sName ? ` (${sName})` : ''}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        Total {formatInr(sc.totalAmount)} · Paid {formatInr(sc.paidAmount)} · Balance{' '}
                        <strong className="text-amber-600 dark:text-amber-400">{formatInr(balance)}</strong>
                        {sc.stageNote ? ` · ${sc.stageNote}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdateSubContract(sc.id, { completed: !sc.completed })}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${
                          sc.completed
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                            : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" /> {sc.completed ? 'Done' : 'Active'}
                      </button>
                      <button type="button" onClick={() => onDeleteSubContract(sc.id)} className="text-slate-400 hover:text-rose-500">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      value={payDraft[sc.id] || ''}
                      onChange={(e) => setPayDraft((p) => ({ ...p, [sc.id]: e.target.value }))}
                      placeholder="Pay stage ₹"
                      className="w-28 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const add = Math.max(0, Number(payDraft[sc.id]) || 0);
                        if (!add) return;
                        onUpdateSubContract(sc.id, { paidAmount: sc.paidAmount + add });
                        setPayDraft((p) => ({ ...p, [sc.id]: '' }));
                      }}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      + Pay
                    </button>
                    {waPhone && (
                      <a
                        href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
                          `Namaste ${sc.teamName} ji, ${sc.trade} kaam ka hisab: Total ${formatInr(sc.totalAmount)}, Paid ${formatInr(sc.paidAmount)}, Balance ${formatInr(balance)}.`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                      >
                        WhatsApp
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
