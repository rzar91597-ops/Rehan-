export interface VendorRateRecord {
  id: string;
  itemKey: string;
  itemName: string;
  vendor: string;
  unit: string;
  unitRate: number;
  dateIso: string;
  createdAt: number;
}

export interface VendorRateAlert {
  itemName: string;
  currentRate: number;
  unit: string;
  bestPastRate: number;
  bestPastVendor: string;
  pctHigher: number;
}

const STORAGE_KEY = 'jarvis_vendor_rates_v1';

export function normalizeRateItemKey(name: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(pcs|pc|nos|no|sheet|sheets|kg|bag|bags|ltr|liter|sqft|ft|box|boxes)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function loadVendorRates(): VendorRateRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveVendorRatesFromBill(params: {
  vendor: string;
  dateIso: string;
  items: Array<{
    name: string;
    qtyNum?: number;
    unit?: string;
    unitRate?: number;
    amount?: number;
  }>;
}): VendorRateRecord[] {
  const existing = loadVendorRates();
  const added: VendorRateRecord[] = [];
  for (const it of params.items) {
    const key = normalizeRateItemKey(it.name);
    if (!key) continue;
    const rate =
      typeof it.unitRate === 'number' && it.unitRate > 0
        ? Math.round(it.unitRate)
        : typeof it.amount === 'number' &&
            it.amount > 0 &&
            typeof it.qtyNum === 'number' &&
            it.qtyNum > 0
          ? Math.round(it.amount / it.qtyNum)
          : 0;
    if (rate <= 0) continue;
    added.push({
      id: `vr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      itemKey: key,
      itemName: it.name.trim(),
      vendor: params.vendor.trim() || 'Supplier',
      unit: (it.unit || 'unit').trim(),
      unitRate: rate,
      dateIso: params.dateIso,
      createdAt: Date.now(),
    });
  }
  if (added.length === 0) return existing;
  const merged = [...added, ...existing].slice(0, 250);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage quota errors
  }
  return merged;
}

export function compareVendorRates(
  items: Array<{
    name: string;
    qtyNum?: number;
    unit?: string;
    unitRate?: number;
    amount?: number;
  }>,
  currentVendor: string
): VendorRateAlert[] {
  const history = loadVendorRates();
  if (history.length === 0) return [];
  const alerts: VendorRateAlert[] = [];
  const curVendorLower = currentVendor.trim().toLowerCase();

  for (const it of items) {
    const key = normalizeRateItemKey(it.name);
    if (!key) continue;
    const currentRate =
      typeof it.unitRate === 'number' && it.unitRate > 0
        ? Math.round(it.unitRate)
        : typeof it.amount === 'number' &&
            it.amount > 0 &&
            typeof it.qtyNum === 'number' &&
            it.qtyNum > 0
          ? Math.round(it.amount / it.qtyNum)
          : 0;
    if (currentRate <= 0) continue;

    const unit = (it.unit || 'unit').trim().toLowerCase();
    const matches = history.filter((h) => {
      const sameItem =
        h.itemKey === key ||
        h.itemKey.includes(key) ||
        key.includes(h.itemKey);
      const sameUnit =
        !unit ||
        unit === 'unit' ||
        h.unit.toLowerCase() === unit ||
        h.unit.toLowerCase() === 'unit';
      return sameItem && sameUnit && h.unitRate > 0;
    });

    if (matches.length === 0) continue;
    let best = matches[0];
    for (const m of matches) {
      if (m.unitRate < best.unitRate) best = m;
    }

    const pctHigher = Math.round(((currentRate - best.unitRate) / best.unitRate) * 100);
    if (
      pctHigher >= 10 &&
      (best.vendor.toLowerCase() !== curVendorLower || pctHigher >= 12)
    ) {
      alerts.push({
        itemName: it.name,
        currentRate,
        unit: it.unit || best.unit || 'unit',
        bestPastRate: best.unitRate,
        bestPastVendor: best.vendor,
        pctHigher,
      });
    }
  }
  return alerts;
}
