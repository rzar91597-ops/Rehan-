import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  Upload,
} from 'lucide-react';
import { usePersistentState } from '../../hooks/usePersistentState';
import type { ShoppingCategory, ShoppingItem, WarrantyItem } from '../../types/assistant';

const CATEGORIES: ShoppingCategory[] = [
  'Grocery',
  'Kitchen',
  'Medicine',
  'Hardware',
  'Personal',
  'Other',
];

function computeWarrantyStatus(purchaseDateIso: string, months: number) {
  const start = new Date(`${purchaseDateIso}T00:00:00`);
  if (Number.isNaN(start.getTime())) return { expiryIso: '', daysLeft: 0, state: 'active' as const };
  const expiry = new Date(start);
  expiry.setMonth(expiry.getMonth() + Math.max(1, months));
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const daysLeft = Math.ceil((expiry.getTime() - now.getTime()) / 86400000);
  const state = daysLeft < 0 ? ('expired' as const) : daysLeft <= 30 ? ('soon' as const) : ('active' as const);
  return { expiryIso: expiry.toISOString().slice(0, 10), daysLeft, state };
}

function makeThumbDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, 320 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('canvas unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.65));
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

export function ShopWarrantyPanel() {
  const [section, setSection] = useState<'shop' | 'warranty'>('shop');
  const [items, setItems] = usePersistentState<ShoppingItem[]>('jarvis_shopping_list_v1', []);
  const [warranties, setWarranties] = usePersistentState<WarrantyItem[]>('jarvis_warranty_locker_v1', []);

  // Shopping inputs
  const [itemName, setItemName] = useState('');
  const [itemQty, setItemQty] = useState('1');
  const [itemCat, setItemCat] = useState<ShoppingCategory>('Grocery');
  const [copiedList, setCopiedList] = useState(false);

  // Warranty inputs
  const [productName, setProductName] = useState('');
  const [brand, setBrand] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [warrantyMonths, setWarrantyMonths] = useState('12');
  const [amount, setAmount] = useState('');
  const [serial, setSerial] = useState('');
  const [billThumb, setBillThumb] = useState('');

  const pendingCount = useMemo(() => items.filter((i) => !i.checked).length, [items]);

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) return;
    const next: ShoppingItem = {
      id: `shop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: itemName.trim(),
      qty: itemQty.trim() || '1',
      category: itemCat,
      checked: false,
      createdAt: Date.now(),
    };
    setItems((prev) => [next, ...prev]);
    setItemName('');
    setItemQty('1');
  };

  const handleCopyList = async () => {
    const pending = items.filter((i) => !i.checked);
    const text = pending.length
      ? `Bazar / Shopping List:\n${pending.map((i) => `• ${i.name} (${i.qty}) [${i.category}]`).join('\n')}`
      : 'Shopping list khaali hai!';
    try {
      await navigator.clipboard.writeText(text);
      setCopiedList(true);
      setTimeout(() => setCopiedList(false), 2000);
    } catch {
      // safe ignore
    }
  };

  const handleAddWarranty = (e: React.FormEvent) => {
    e.preventDefault();
    if (!productName.trim()) return;
    const next: WarrantyItem = {
      id: `war-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productName: productName.trim(),
      brand: brand.trim() || undefined,
      purchaseDateIso: purchaseDate,
      warrantyMonths: Math.max(1, Number(warrantyMonths) || 12),
      amount: Number(amount) > 0 ? Number(amount) : undefined,
      serialOrInvoice: serial.trim() || undefined,
      billThumbDataUrl: billThumb || undefined,
      createdAt: Date.now(),
    };
    setWarranties((prev) => [next, ...prev]);
    setProductName('');
    setBrand('');
    setAmount('');
    setSerial('');
    setBillThumb('');
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setSection('shop')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-display font-medium ${
            section === 'shop'
              ? 'border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-200'
              : 'border-zinc-200 dark:border-sky-500/15 bg-white dark:bg-[#09101B] text-zinc-600 dark:text-zinc-400'
          }`}
        >
          <ShoppingCart className="w-3.5 h-3.5" />
          Bazar List {pendingCount > 0 ? `(${pendingCount})` : ''}
        </button>
        <button
          type="button"
          onClick={() => setSection('warranty')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-display font-medium ${
            section === 'warranty'
              ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-200'
              : 'border-zinc-200 dark:border-sky-500/15 bg-white dark:bg-[#09101B] text-zinc-600 dark:text-zinc-400'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          Warranty Locker ({warranties.length})
        </button>
      </div>

      {section === 'shop' && (
        <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 space-y-4">
          <form onSubmit={handleAddItem} className="grid grid-cols-1 sm:grid-cols-[1fr_100px_130px_auto] gap-2 text-xs">
            <input
              type="text"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="Saman ka naam (e.g. Chawal, Doodh, Wire)..."
              className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100"
            />
            <input
              type="text"
              value={itemQty}
              onChange={(e) => setItemQty(e.target.value)}
              placeholder="Qty (2kg)"
              className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100"
            />
            <select
              value={itemCat}
              onChange={(e) => setItemCat(e.target.value as ShoppingCategory)}
              className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100"
            >
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-zinc-500 dark:text-zinc-400">
              {pendingCount} lena baaki · {items.length - pendingCount} le liya
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleCopyList()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-sky-500/25 text-zinc-700 dark:text-sky-300"
              >
                {copiedList ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                {copiedList ? 'Copied!' : 'Copy for WhatsApp'}
              </button>
              {items.some((i) => i.checked) && (
                <button
                  type="button"
                  onClick={() => setItems((prev) => prev.filter((i) => !i.checked))}
                  className="px-2.5 py-1 rounded-lg border border-rose-500/25 text-rose-600 dark:text-rose-300"
                >
                  Clear Checked
                </button>
              )}
            </div>
          </div>

          {items.length === 0 ? (
            <div className="text-center py-8 text-xs text-zinc-500 dark:text-zinc-400">
              Abhi koi saman list me nahi hai — upar se add karein!
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-sky-500/10">
              {items.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setItems((prev) =>
                        prev.map((x) => (x.id === item.id ? { ...x, checked: !x.checked } : x))
                      )
                    }
                    className="flex items-center gap-3 text-left flex-1 min-w-0"
                  >
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                        item.checked
                          ? 'bg-emerald-500 border-emerald-500 text-white'
                          : 'border-zinc-300 dark:border-sky-500/35'
                      }`}
                    >
                      {item.checked && <Check className="w-3.5 h-3.5" />}
                    </span>
                    <span
                      className={`text-sm truncate ${
                        item.checked
                          ? 'line-through text-zinc-400 dark:text-zinc-500'
                          : 'text-zinc-900 dark:text-zinc-100'
                      }`}
                    >
                      {item.name}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-700 dark:text-sky-300 shrink-0">
                      {item.qty}
                    </span>
                    <span className="hidden sm:inline text-[11px] text-zinc-500 dark:text-zinc-400 shrink-0">
                      {item.category}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500"
                    aria-label="Delete item"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {section === 'warranty' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddWarranty}
            className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 space-y-3 text-xs"
          >
            <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-sky-100">
              Add Warranty / Bill Card
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="Product (e.g. Split AC, Phone)"
                className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100"
              />
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Brand (e.g. LG, Samsung)"
                className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100"
              />
              <input
                type="text"
                value={serial}
                onChange={(e) => setSerial(e.target.value)}
                placeholder="Serial / Bill No."
                className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100"
              />
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100"
              />
              <input
                type="number"
                value={warrantyMonths}
                onChange={(e) => setWarrantyMonths(e.target.value)}
                placeholder="Warranty (months)"
                className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100"
              />
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Price ₹ (optional)"
                className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-sky-500/25 text-zinc-700 dark:text-sky-300 cursor-pointer hover:bg-sky-500/10">
                <Upload className="w-3.5 h-3.5" />
                {billThumb ? 'Bill Photo Attached' : 'Attach Bill Photo'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      try {
                        setBillThumb(await makeThumbDataUrl(file));
                      } catch {
                        // ignore
                      }
                    }
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
                Save Warranty
              </button>
            </div>
          </form>

          {warranties.length === 0 ? (
            <div className="text-center py-8 text-xs text-zinc-500 dark:text-zinc-400 rounded-2xl border border-zinc-200 dark:border-sky-500/15 bg-white dark:bg-[#09101B]">
              Phone, AC, Fridge ya Laptop ke bill aur warranty date yahan save karein — kabhi khoega nahi!
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {warranties.map((w) => {
                const st = computeWarrantyStatus(w.purchaseDateIso, w.warrantyMonths);
                const badgeClass =
                  st.state === 'expired'
                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                    : st.state === 'soon'
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
                return (
                  <div
                    key={w.id}
                    className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-3.5 flex gap-3"
                  >
                    {w.billThumbDataUrl && (
                      <img
                        src={w.billThumbDataUrl}
                        alt={w.productName}
                        className="w-16 h-16 rounded-xl object-cover border border-zinc-200 dark:border-sky-500/20 shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0 space-y-1 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 truncate">
                          {w.productName}
                        </div>
                        <button
                          type="button"
                          onClick={() => setWarranties((prev) => prev.filter((x) => x.id !== w.id))}
                          className="text-zinc-400 hover:text-rose-500 shrink-0"
                          aria-label="Delete warranty"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="text-zinc-500 dark:text-zinc-400">
                        {[w.brand, w.amount ? `₹${w.amount.toLocaleString('en-IN')}` : '', w.serialOrInvoice]
                          .filter(Boolean)
                          .join(' · ') || 'No extra details'}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <span className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${badgeClass}`}>
                          {st.state === 'expired'
                            ? `Expired (${Math.abs(st.daysLeft)}d ago)`
                            : `${st.daysLeft} din baaki`}
                        </span>
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Till {st.expiryIso}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
