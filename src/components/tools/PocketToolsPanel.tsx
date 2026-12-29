import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { PDFDocument } from 'pdf-lib';
import {
  ArrowLeftRight,
  Calculator,
  Calendar,
  Download,
  FileImage,
  FileText,
  Percent,
  QrCode,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';

type PocketToolId = 'emi' | 'gst' | 'age' | 'convert' | 'qr' | 'pdf';

const TOOLS_NAV: { id: PocketToolId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'emi', label: 'EMI / Loan', icon: Calculator },
  { id: 'gst', label: 'GST / Off', icon: Percent },
  { id: 'qr', label: 'QR Maker', icon: QrCode },
  { id: 'pdf', label: 'PDF & Photo', icon: FileText },
  { id: 'convert', label: 'Units & ₹', icon: ArrowLeftRight },
  { id: 'age', label: 'Age / Date', icon: Calendar },
];

const UNIT_GROUPS: Record<string, { label: string; units: Record<string, { label: string; toBase: number }> }> = {
  length: {
    label: 'Length',
    units: {
      ft: { label: 'Feet (ft)', toBase: 0.3048 },
      in: { label: 'Inch (in)', toBase: 0.0254 },
      m: { label: 'Meter (m)', toBase: 1 },
      cm: { label: 'cm', toBase: 0.01 },
      km: { label: 'km', toBase: 1000 },
      mi: { label: 'Mile', toBase: 1609.344 },
    },
  },
  area: {
    label: 'Area (Zameen)',
    units: {
      sqft: { label: 'Sq. Feet', toBase: 0.092903 },
      sqyd: { label: 'Sq. Yard (Gaj)', toBase: 0.836127 },
      sqm: { label: 'Sq. Meter', toBase: 1 },
      acre: { label: 'Acre', toBase: 4046.86 },
      bigha: { label: 'Bigha (UP avg)', toBase: 2529.29 },
    },
  },
  weight: {
    label: 'Weight',
    units: {
      kg: { label: 'kg', toBase: 1 },
      g: { label: 'Gram (g)', toBase: 0.001 },
      lb: { label: 'Pound (lb)', toBase: 0.453592 },
      q: { label: 'Quintal', toBase: 100 },
      t: { label: 'Ton', toBase: 1000 },
    },
  },
};

const FALLBACK_RATES: Record<string, number> = {
  USD: 1,
  INR: 84.5,
  EUR: 0.92,
  GBP: 0.79,
  AED: 3.67,
  SAR: 3.75,
  JPY: 153,
  CAD: 1.39,
  AUD: 1.52,
};

function fmtInr(n: number): string {
  if (!Number.isFinite(n)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);
}

function fileToImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

export function PocketToolsPanel() {
  const [activeTool, setActiveTool] = useState<PocketToolId>('emi');

  // EMI state
  const [loanAmount, setLoanAmount] = useState('500000');
  const [interestRate, setInterestRate] = useState('9.5');
  const [tenureMonths, setTenureMonths] = useState('60');

  // GST state
  const [gstAmount, setGstAmount] = useState('1000');
  const [gstRate, setGstRate] = useState(18);
  const [gstMode, setGstMode] = useState<'add' | 'remove'>('add');
  const [discountPct, setDiscountPct] = useState('0');

  // Age state
  const [dob, setDob] = useState('2000-01-01');
  const [targetDate, setTargetDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Converter state
  const [convTab, setConvTab] = useState<'currency' | 'length' | 'area' | 'weight' | 'temp'>('currency');
  const [convValue, setConvValue] = useState('1000');
  const [fromUnit, setFromUnit] = useState('INR');
  const [toUnit, setToUnit] = useState('USD');
  const [rates, setRates] = useState<Record<string, number>>(FALLBACK_RATES);
  const [rateSource, setRateSource] = useState<'live' | 'offline'>('offline');
  const [rateLoading, setRateLoading] = useState(false);

  // QR state
  const [qrKind, setQrKind] = useState<'text' | 'upi' | 'wifi' | 'wa'>('text');
  const [qrText, setQrText] = useState('https://example.com');
  const [upiId, setUpiId] = useState('');
  const [upiName, setUpiName] = useState('');
  const [upiAmount, setUpiAmount] = useState('');
  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPass, setWifiPass] = useState('');
  const [waPhone, setWaPhone] = useState('');
  const [waMsg, setWaMsg] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');

  // PDF & Photo Compressor state
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfStatus, setPdfStatus] = useState('');
  const [compressQuality, setCompressQuality] = useState(70);
  const [compressMaxWidth, setCompressMaxWidth] = useState(1280);
  const [compressedResult, setCompressedResult] = useState<{
    url: string;
    name: string;
    beforeKb: number;
    afterKb: number;
  } | null>(null);

  const fetchLiveRates = async () => {
    setRateLoading(true);
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/USD');
      if (!res.ok) throw new Error('rate fetch failed');
      const data = await res.json();
      if (data?.rates?.INR) {
        setRates({ ...FALLBACK_RATES, ...data.rates });
        setRateSource('live');
      }
    } catch {
      setRateSource('offline');
    } finally {
      setRateLoading(false);
    }
  };

  useEffect(() => {
    if (activeTool === 'convert' && convTab === 'currency' && rateSource === 'offline') {
      void fetchLiveRates();
    }
  }, [activeTool, convTab, rateSource]);

  useEffect(() => {
    if (convTab === 'currency') {
      setFromUnit('INR');
      setToUnit('USD');
    } else if (convTab === 'temp') {
      setFromUnit('C');
      setToUnit('F');
    } else {
      const keys = Object.keys(UNIT_GROUPS[convTab].units);
      setFromUnit(keys[0]);
      setToUnit(keys[1] || keys[0]);
    }
  }, [convTab]);

  // EMI calculation
  const emiResult = useMemo(() => {
    const P = Math.max(0, Number(loanAmount) || 0);
    const annual = Math.max(0, Number(interestRate) || 0);
    const n = Math.max(1, Math.round(Number(tenureMonths) || 1));
    const r = annual / 12 / 100;
    const emi = r === 0 ? P / n : (P * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
    const total = emi * n;
    const interest = Math.max(0, total - P);
    const principalPct = total > 0 ? (P / total) * 100 : 100;
    return { emi, total, interest, principalPct, P };
  }, [loanAmount, interestRate, tenureMonths]);

  // GST calculation
  const gstResult = useMemo(() => {
    const raw = Math.max(0, Number(gstAmount) || 0);
    const disc = Math.min(100, Math.max(0, Number(discountPct) || 0));
    const afterDisc = raw * (1 - disc / 100);
    const saved = raw - afterDisc;
    if (gstMode === 'add') {
      const tax = (afterDisc * gstRate) / 100;
      return { base: afterDisc, tax, total: afterDisc + tax, saved };
    }
    const base = afterDisc / (1 + gstRate / 100);
    const tax = afterDisc - base;
    return { base, tax, total: afterDisc, saved };
  }, [gstAmount, gstRate, gstMode, discountPct]);

  // Age calculation
  const ageResult = useMemo(() => {
    const d1 = new Date(`${dob}T00:00:00`);
    const d2 = new Date(`${targetDate}T00:00:00`);
    if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime()) || d2 < d1) {
      return null;
    }
    let years = d2.getFullYear() - d1.getFullYear();
    let months = d2.getMonth() - d1.getMonth();
    let days = d2.getDate() - d1.getDate();
    if (days < 0) {
      months -= 1;
      const prevMonthDays = new Date(d2.getFullYear(), d2.getMonth(), 0).getDate();
      days += prevMonthDays;
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }
    const totalDays = Math.floor((d2.getTime() - d1.getTime()) / 86400000);
    const nextBday = new Date(d2.getFullYear(), d1.getMonth(), d1.getDate());
    if (nextBday < d2) nextBday.setFullYear(d2.getFullYear() + 1);
    const daysToNext = Math.ceil((nextBday.getTime() - d2.getTime()) / 86400000);
    return { years, months, days, totalDays, daysToNext };
  }, [dob, targetDate]);

  // Unit & currency conversion
  const convResult = useMemo(() => {
    const v = Number(convValue);
    if (!Number.isFinite(v)) return '0';
    if (convTab === 'currency') {
      const fr = rates[fromUnit] || 1;
      const tr = rates[toUnit] || 1;
      return ((v / fr) * tr).toLocaleString('en-IN', { maximumFractionDigits: 4 });
    }
    if (convTab === 'temp') {
      if (fromUnit === toUnit) return v.toFixed(2);
      if (fromUnit === 'C' && toUnit === 'F') return ((v * 9) / 5 + 32).toFixed(2);
      if (fromUnit === 'F' && toUnit === 'C') return (((v - 32) * 5) / 9).toFixed(2);
      if (fromUnit === 'C' && toUnit === 'K') return (v + 273.15).toFixed(2);
      if (fromUnit === 'K' && toUnit === 'C') return (v - 273.15).toFixed(2);
      if (fromUnit === 'F' && toUnit === 'K') return ((((v - 32) * 5) / 9) + 273.15).toFixed(2);
      return (((v - 273.15) * 9) / 5 + 32).toFixed(2);
    }
    const group = UNIT_GROUPS[convTab].units;
    const base = v * (group[fromUnit]?.toBase || 1);
    const out = base / (group[toUnit]?.toBase || 1);
    return out.toLocaleString('en-IN', { maximumFractionDigits: 4 });
  }, [convValue, convTab, fromUnit, toUnit, rates]);

  // QR payload builder
  const qrPayload = useMemo(() => {
    if (qrKind === 'text') return qrText.trim();
    if (qrKind === 'upi') {
      if (!upiId.trim()) return '';
      const params = new URLSearchParams({ pa: upiId.trim() });
      if (upiName.trim()) params.set('pn', upiName.trim());
      if (Number(upiAmount) > 0) params.set('am', Number(upiAmount).toFixed(2));
      params.set('cu', 'INR');
      return `upi://pay?${params.toString()}`;
    }
    if (qrKind === 'wifi') {
      if (!wifiSsid.trim()) return '';
      return `WIFI:T:WPA;S:${wifiSsid};P:${wifiPass};;`;
    }
    const digits = waPhone.replace(/\D/g, '');
    if (!digits) return '';
    const full = digits.length === 10 ? `91${digits}` : digits;
    return `https://wa.me/${full}${waMsg.trim() ? `?text=${encodeURIComponent(waMsg.trim())}` : ''}`;
  }, [qrKind, qrText, upiId, upiName, upiAmount, wifiSsid, wifiPass, waPhone, waMsg]);

  useEffect(() => {
    let cancelled = false;
    if (!qrPayload) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(qrPayload, {
      width: 320,
      margin: 2,
      color: { dark: '#061224', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [qrPayload]);

  const handleBuildPdf = async () => {
    if (!selectedFiles.length) return;
    setPdfBusy(true);
    setPdfStatus('');
    try {
      const pdfDoc = await PDFDocument.create();
      for (const file of selectedFiles) {
        const imgEl = await fileToImage(file);
        const canvas = document.createElement('canvas');
        const maxSide = 1600;
        const scale = Math.min(1, maxSide / Math.max(imgEl.width, imgEl.height));
        canvas.width = Math.max(1, Math.round(imgEl.width * scale));
        canvas.height = Math.max(1, Math.round(imgEl.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(imgEl, 0, 0, canvas.width, canvas.height);
        const jpgBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/jpeg', 0.85)
        );
        if (!jpgBlob) continue;
        const bytes = new Uint8Array(await jpgBlob.arrayBuffer());
        const embedded = await pdfDoc.embedJpg(bytes);
        const page = pdfDoc.addPage([embedded.width, embedded.height]);
        page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
      }
      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([pdfBytes as BlobPart], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `jarvis-images-${Date.now()}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setPdfStatus(`PDF taiyar! (${selectedFiles.length} page · ${(blob.size / 1024).toFixed(0)} KB)`);
    } catch {
      setPdfStatus('PDF banane me dikkat aayi. Dusri JPG/PNG image try karein.');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleCompressPhoto = async () => {
    const file = selectedFiles[0];
    if (!file) return;
    setPdfBusy(true);
    setPdfStatus('');
    try {
      const imgEl = await fileToImage(file);
      const scale = Math.min(1, compressMaxWidth / imgEl.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(imgEl.width * scale));
      canvas.height = Math.max(1, Math.round(imgEl.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(imgEl, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', compressQuality / 100)
      );
      if (!blob) return;
      if (compressedResult?.url) URL.revokeObjectURL(compressedResult.url);
      const url = URL.createObjectURL(blob);
      setCompressedResult({
        url,
        name: `compressed-${file.name.replace(/\.[^.]+$/, '')}.jpg`,
        beforeKb: Math.round(file.size / 1024),
        afterKb: Math.round(blob.size / 1024),
      });
    } catch {
      setPdfStatus('Photo compress nahi ho payi.');
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Sub-tool Selector */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {TOOLS_NAV.map((t) => {
          const Icon = t.icon;
          const active = activeTool === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTool(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-display font-medium whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-200'
                  : 'border-zinc-200 dark:border-sky-500/15 bg-white dark:bg-[#09101B] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* EMI Calculator */}
      {activeTool === 'emi' && (
        <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 sm:p-5 space-y-4">
          <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-sky-100">
            EMI & Loan Calculator
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-zinc-600 dark:text-zinc-400">Loan Amount (₹)</span>
              <input
                type="number"
                value={loanAmount}
                onChange={(e) => setLoanAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100 tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-600 dark:text-zinc-400">Interest Rate (% / year)</span>
              <input
                type="number"
                step="0.1"
                value={interestRate}
                onChange={(e) => setInterestRate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100 tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-600 dark:text-zinc-400">Tenure (Months)</span>
              <input
                type="number"
                value={tenureMonths}
                onChange={(e) => setTenureMonths(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100 tabular-nums"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/30">
              <div className="text-[11px] text-sky-700 dark:text-sky-300">Monthly EMI</div>
              <div className="font-display font-bold text-xl text-sky-800 dark:text-sky-100 tabular-nums">
                {fmtInr(emiResult.emi)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30">
              <div className="text-[11px] text-amber-700 dark:text-amber-300">Total Interest</div>
              <div className="font-display font-bold text-xl text-amber-800 dark:text-amber-100 tabular-nums">
                {fmtInr(emiResult.interest)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
              <div className="text-[11px] text-emerald-700 dark:text-emerald-300">Total Payment</div>
              <div className="font-display font-bold text-xl text-emerald-800 dark:text-emerald-100 tabular-nums">
                {fmtInr(emiResult.total)}
              </div>
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="h-3 w-full rounded-full overflow-hidden flex bg-amber-500/50">
              <div
                className="h-full bg-sky-500 transition-all"
                style={{ width: `${Math.min(100, Math.max(0, emiResult.principalPct))}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
              <span>Principal: {emiResult.principalPct.toFixed(1)}%</span>
              <span>Interest: {(100 - emiResult.principalPct).toFixed(1)}%</span>
            </div>
          </div>
        </div>
      )}

      {/* GST & Discount Calculator */}
      {activeTool === 'gst' && (
        <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-sky-100">
              GST & Discount Calculator
            </h3>
            <div className="flex rounded-lg overflow-hidden border border-zinc-200 dark:border-sky-500/25 text-xs">
              <button
                type="button"
                onClick={() => setGstMode('add')}
                className={`px-3 py-1 ${gstMode === 'add' ? 'bg-sky-600 text-white' : 'text-zinc-600 dark:text-zinc-400'}`}
              >
                + Add GST
              </button>
              <button
                type="button"
                onClick={() => setGstMode('remove')}
                className={`px-3 py-1 ${gstMode === 'remove' ? 'bg-sky-600 text-white' : 'text-zinc-600 dark:text-zinc-400'}`}
              >
                − Remove GST
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-zinc-600 dark:text-zinc-400">Amount (₹)</span>
              <input
                type="number"
                value={gstAmount}
                onChange={(e) => setGstAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100 tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-600 dark:text-zinc-400">Discount (%)</span>
              <input
                type="number"
                value={discountPct}
                onChange={(e) => setDiscountPct(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100 tabular-nums"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            {[5, 12, 18, 28].map((slab) => (
              <button
                key={slab}
                type="button"
                onClick={() => setGstRate(slab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  gstRate === slab
                    ? 'border-sky-500 bg-sky-500/20 text-sky-700 dark:text-sky-200'
                    : 'border-zinc-200 dark:border-sky-500/20 text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {slab}% GST
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/15">
              <div className="text-zinc-500">Base Price</div>
              <div className="font-bold text-base text-zinc-900 dark:text-zinc-100 tabular-nums">
                {fmtInr(gstResult.base)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25">
              <div className="text-amber-700 dark:text-amber-300">CGST + SGST</div>
              <div className="font-bold text-base text-amber-800 dark:text-amber-100 tabular-nums">
                {fmtInr(gstResult.tax)}
              </div>
              <div className="text-[10px] opacity-80">
                {fmtInr(gstResult.tax / 2)} each
              </div>
            </div>
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
              <div className="text-emerald-700 dark:text-emerald-300">You Save</div>
              <div className="font-bold text-base text-emerald-800 dark:text-emerald-100 tabular-nums">
                {fmtInr(gstResult.saved)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-sky-500/15 border border-sky-500/35">
              <div className="text-sky-700 dark:text-sky-300">Final Total</div>
              <div className="font-bold text-base text-sky-900 dark:text-sky-100 tabular-nums">
                {fmtInr(gstResult.total)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* QR Code Generator */}
      {activeTool === 'qr' && (
        <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 sm:p-5">
          <div className="flex flex-col md:flex-row gap-5">
            <div className="flex-1 space-y-3">
              <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-sky-100">
                Free QR Code Generator
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'text', label: 'Text / Link' },
                  { id: 'upi', label: 'UPI Payment' },
                  { id: 'wifi', label: 'Wi-Fi Share' },
                  { id: 'wa', label: 'WhatsApp' },
                ].map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => setQrKind(k.id as typeof qrKind)}
                    className={`px-3 py-1 rounded-lg text-xs border ${
                      qrKind === k.id
                        ? 'border-sky-500 bg-sky-500/20 text-sky-700 dark:text-sky-200'
                        : 'border-zinc-200 dark:border-sky-500/20 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
              {qrKind === 'text' && (
                <textarea
                  rows={3}
                  value={qrText}
                  onChange={(e) => setQrText(e.target.value)}
                  placeholder="Koi bhi URL, text ya number likhein..."
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-xs text-zinc-900 dark:text-zinc-100"
                />
              )}
              {qrKind === 'upi' && (
                <div className="space-y-2 text-xs">
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="UPI ID (e.g. name@okaxis)"
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={upiName}
                      onChange={(e) => setUpiName(e.target.value)}
                      placeholder="Receiver Name"
                      className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100"
                    />
                    <input
                      type="number"
                      value={upiAmount}
                      onChange={(e) => setUpiAmount(e.target.value)}
                      placeholder="Amount ₹ (optional)"
                      className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                </div>
              )}
              {qrKind === 'wifi' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <input
                    type="text"
                    value={wifiSsid}
                    onChange={(e) => setWifiSsid(e.target.value)}
                    placeholder="Wi-Fi Name (SSID)"
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100"
                  />
                  <input
                    type="text"
                    value={wifiPass}
                    onChange={(e) => setWifiPass(e.target.value)}
                    placeholder="Wi-Fi Password"
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              )}
              {qrKind === 'wa' && (
                <div className="space-y-2 text-xs">
                  <input
                    type="tel"
                    value={waPhone}
                    onChange={(e) => setWaPhone(e.target.value)}
                    placeholder="WhatsApp Phone (e.g. 9876543210)"
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100"
                  />
                  <input
                    type="text"
                    value={waMsg}
                    onChange={(e) => setWaMsg(e.target.value)}
                    placeholder="Pre-filled message (optional)"
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-col items-center justify-center gap-3 sm:min-w-[200px]">
              <div className="w-44 h-44 rounded-2xl border border-zinc-200 dark:border-sky-500/25 bg-white p-2 flex items-center justify-center">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt="Generated QR code" className="w-full h-full object-contain" />
                ) : (
                  <span className="text-xs text-zinc-400 text-center px-3">Details bharein QR ban jayega</span>
                )}
              </div>
              {qrDataUrl && (
                <a
                  href={qrDataUrl}
                  download={`jarvis-qr-${qrKind}.png`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PNG
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Image-to-PDF & Photo Compressor */}
      {activeTool === 'pdf' && (
        <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-sky-100">
                Image-to-PDF & Photo Compressor (100% Offline)
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Aapki photos browser ke bahar nahi jati — seedhe phone/PC me PDF ya Chhoti JPG ban jayegi.
              </p>
            </div>
            {selectedFiles.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedFiles([]);
                  setPdfStatus('');
                  if (compressedResult?.url) URL.revokeObjectURL(compressedResult.url);
                  setCompressedResult(null);
                }}
                className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10"
                title="Clear files"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>

          <label className="flex flex-col items-center justify-center gap-2 p-6 rounded-2xl border-2 border-dashed border-sky-500/35 bg-sky-500/5 hover:bg-sky-500/10 cursor-pointer transition-colors">
            <Upload className="w-6 h-6 text-sky-500" />
            <span className="text-xs font-medium text-zinc-700 dark:text-sky-200">
              {selectedFiles.length > 0
                ? `${selectedFiles.length} photo selected — aur jodne ke liye tap karein`
                : 'JPG / PNG Photos chunein (multiple allowed)'}
            </span>
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                const list = Array.from(e.target.files || []);
                if (list.length) setSelectedFiles((prev) => [...prev, ...list].slice(0, 20));
                e.target.value = '';
              }}
            />
          </label>

          {selectedFiles.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2 text-[11px]">
                {selectedFiles.map((f, idx) => (
                  <span
                    key={`${f.name}-${idx}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/20 text-zinc-700 dark:text-zinc-300"
                  >
                    <FileImage className="w-3 h-3 text-sky-500" />
                    <span className="max-w-[140px] truncate">{f.name}</span>
                    <span className="opacity-60">{Math.round(f.size / 1024)} KB</span>
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-zinc-200 dark:border-sky-500/15">
                <label className="space-y-1">
                  <span className="text-zinc-600 dark:text-zinc-400">
                    Compress Quality: {compressQuality}%
                  </span>
                  <input
                    type="range"
                    min={25}
                    max={95}
                    value={compressQuality}
                    onChange={(e) => setCompressQuality(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-600 dark:text-zinc-400">
                    Max Width: {compressMaxWidth}px
                  </span>
                  <input
                    type="range"
                    min={480}
                    max={2000}
                    step={80}
                    value={compressMaxWidth}
                    onChange={(e) => setCompressMaxWidth(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={pdfBusy}
                  onClick={() => void handleBuildPdf()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium disabled:opacity-60"
                >
                  <FileText className="w-3.5 h-3.5" />
                  {pdfBusy ? 'Processing...' : `Make PDF (${selectedFiles.length} pages)`}
                </button>
                <button
                  type="button"
                  disabled={pdfBusy}
                  onClick={() => void handleCompressPhoto()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium disabled:opacity-60"
                >
                  <FileImage className="w-3.5 h-3.5" />
                  Compress 1st Photo
                </button>
              </div>
            </div>
          )}

          {pdfStatus && (
            <div className="text-xs text-emerald-600 dark:text-emerald-400">{pdfStatus}</div>
          )}

          {compressedResult && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs">
              <div>
                <div className="font-semibold text-emerald-800 dark:text-emerald-200">
                  {compressedResult.beforeKb} KB → {compressedResult.afterKb} KB
                </div>
                <div className="text-emerald-700/80 dark:text-emerald-300/80">
                  {Math.max(0, Math.round((1 - compressedResult.afterKb / Math.max(1, compressedResult.beforeKb)) * 100))}% size kam hua
                </div>
              </div>
              <a
                href={compressedResult.url}
                download={compressedResult.name}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-medium"
              >
                <Download className="w-3.5 h-3.5" />
                Download JPG
              </a>
            </div>
          )}
        </div>
      )}

      {/* Unit & Currency Converter */}
      {activeTool === 'convert' && (
        <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-sky-100">
              Unit & Currency Converter
            </h3>
            {convTab === 'currency' && (
              <button
                type="button"
                onClick={() => void fetchLiveRates()}
                className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg border border-sky-500/25 text-sky-600 dark:text-sky-300"
              >
                <RefreshCw className={`w-3 h-3 ${rateLoading ? 'animate-spin' : ''}`} />
                {rateSource === 'live' ? 'Live rates' : 'Offline avg'}
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'currency', label: 'Currency ₹' },
              { id: 'length', label: 'Length' },
              { id: 'area', label: 'Area (Gaj/Bigha)' },
              { id: 'weight', label: 'Weight' },
              { id: 'temp', label: 'Temp °C/°F' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setConvTab(tab.id as typeof convTab)}
                className={`px-3 py-1 rounded-lg text-xs border ${
                  convTab === tab.id
                    ? 'border-sky-500 bg-sky-500/20 text-sky-700 dark:text-sky-200'
                    : 'border-zinc-200 dark:border-sky-500/20 text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <input
              type="number"
              value={convValue}
              onChange={(e) => setConvValue(e.target.value)}
              className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100 tabular-nums"
            />
            <select
              value={fromUnit}
              onChange={(e) => setFromUnit(e.target.value)}
              className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100"
            >
              {convTab === 'currency'
                ? Object.keys(FALLBACK_RATES).map((c) => <option key={c} value={c}>{c}</option>)
                : convTab === 'temp'
                  ? ['C', 'F', 'K'].map((u) => <option key={u} value={u}>°{u}</option>)
                  : Object.entries(UNIT_GROUPS[convTab].units).map(([k, u]) => (
                      <option key={k} value={k}>{u.label}</option>
                    ))}
            </select>
            <select
              value={toUnit}
              onChange={(e) => setToUnit(e.target.value)}
              className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100"
            >
              {convTab === 'currency'
                ? Object.keys(FALLBACK_RATES).map((c) => <option key={c} value={c}>{c}</option>)
                : convTab === 'temp'
                  ? ['C', 'F', 'K'].map((u) => <option key={u} value={u}>°{u}</option>)
                  : Object.entries(UNIT_GROUPS[convTab].units).map(([k, u]) => (
                      <option key={k} value={k}>{u.label}</option>
                    ))}
            </select>
          </div>
          <div className="p-4 rounded-xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] text-sky-700 dark:text-sky-300">Result</div>
              <div className="font-display font-bold text-2xl text-sky-900 dark:text-sky-100 tabular-nums">
                {convResult} {convTab === 'temp' ? `°${toUnit}` : toUnit}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setFromUnit(toUnit);
                setToUnit(fromUnit);
              }}
              className="p-2.5 rounded-xl border border-sky-500/30 text-sky-600 dark:text-sky-300 hover:bg-sky-500/15"
              title="Swap"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Age & Date Diff */}
      {activeTool === 'age' && (
        <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 sm:p-5 space-y-4">
          <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-sky-100">
            Age & Date Difference Calculator
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-zinc-600 dark:text-zinc-400">Date of Birth / Start Date</span>
              <input
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-600 dark:text-zinc-400">Compare Date (Default: Today)</span>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100"
              />
            </label>
          </div>
          {ageResult ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/30">
                <div className="text-sky-700 dark:text-sky-300">Exact Age</div>
                <div className="font-display font-bold text-lg text-sky-900 dark:text-sky-100">
                  {ageResult.years}y {ageResult.months}m {ageResult.days}d
                </div>
              </div>
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                <div className="text-emerald-700 dark:text-emerald-300">Total Days</div>
                <div className="font-display font-bold text-lg text-emerald-900 dark:text-emerald-100 tabular-nums">
                  {ageResult.totalDays.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25">
                <div className="text-amber-700 dark:text-amber-300">Total Months</div>
                <div className="font-display font-bold text-lg text-amber-900 dark:text-amber-100 tabular-nums">
                  {ageResult.years * 12 + ageResult.months}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-violet-500/10 border border-violet-500/25">
                <div className="text-violet-700 dark:text-violet-300">Next Birthday</div>
                <div className="font-display font-bold text-lg text-violet-900 dark:text-violet-100 tabular-nums">
                  {ageResult.daysToNext} din
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-rose-500">Start date compare date se pehle honi chahiye.</div>
          )}
        </div>
      )}
    </div>
  );
}
