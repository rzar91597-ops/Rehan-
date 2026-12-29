import React, { useMemo, useRef, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Copy,
  FileText,
  MessageSquare,
  Mic,
  MicOff,
  Plus,
  Printer,
  Ruler,
  Trash2,
} from 'lucide-react';
import {
  calcQuoteTotals,
  escapeHtml,
  formatInr,
  formatWhatsAppPhone,
} from '../../lib/contractorCalc';
import type {
  ContractorBusinessProfile,
  ContractorDueItem,
  ContractorQuotation,
  ContractorSite,
  MeasurementNote,
  QuotationLineItem,
} from '../../types/assistant';

interface QuotesAndDuesTabProps {
  sites: ContractorSite[];
  businessProfile: ContractorBusinessProfile;
  onSaveBusinessProfile: (next: ContractorBusinessProfile) => void;
  draftItems: QuotationLineItem[];
  onChangeDraftItems: (next: QuotationLineItem[]) => void;
  quotations: ContractorQuotation[];
  onSaveQuotation: (quote: ContractorQuotation) => void;
  onDeleteQuotation: (id: string) => void;
  measurements: MeasurementNote[];
  onAddMeasurement: (item: Omit<MeasurementNote, 'id' | 'createdAt'>) => void;
  onDeleteMeasurement: (id: string) => void;
  dues: ContractorDueItem[];
  onAddDue: (item: Omit<ContractorDueItem, 'id' | 'createdAt'>) => void;
  onUpdateDue: (id: string, patch: Partial<ContractorDueItem>) => void;
  onDeleteDue: (id: string) => void;
}

const QUICK_TEMPLATES: Omit<QuotationLineItem, 'id'>[] = [
  { title: 'Modular Kitchen (BWP Ply + Acrylic)', qty: 60, unit: 'sqft', rate: 1650 },
  { title: 'Wardrobe (Commercial Ply + Laminate)', qty: 56, unit: 'sqft', rate: 1400 },
  { title: 'False Ceiling (Gypsum / POP)', qty: 180, unit: 'sqft', rate: 95 },
  { title: 'Interior Painting (2 Coat + Putty)', qty: 650, unit: 'sqft', rate: 22 },
  { title: 'Electrical Wiring & Point Shifting', qty: 1, unit: 'LS', rate: 18000 },
  { title: 'TV Unit with Louvers & LED', qty: 1, unit: 'unit', rate: 28000 },
  { title: 'Floor Tiles / Laying Work', qty: 200, unit: 'sqft', rate: 85 },
  { title: 'Plumbing & Sanitary Fitting', qty: 1, unit: 'LS', rate: 15000 },
];

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function QuotesAndDuesTab({
  sites,
  businessProfile,
  onSaveBusinessProfile,
  draftItems,
  onChangeDraftItems,
  quotations,
  onSaveQuotation,
  onDeleteQuotation,
  measurements,
  onAddMeasurement,
  onDeleteMeasurement,
  dues,
  onAddDue,
  onUpdateDue,
  onDeleteDue,
}: QuotesAndDuesTabProps) {
  const today = todayIso();
  const [toast, setToast] = useState<string | null>(null);
  const [showBizEdit, setShowBizEdit] = useState(false);
  const [bizDraft, setBizDraft] = useState(businessProfile);

  // Quote builder state
  const [quoteSiteId, setQuoteSiteId] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [projectTitle, setProjectTitle] = useState('Full Home Interior Work');
  const [discount, setDiscount] = useState('0');
  const [gstPercent, setGstPercent] = useState('0');
  const [estimatedCostDraft, setEstimatedCostDraft] = useState('');
  const [terms, setTerms] = useState(
    '50% advance with order, 30% on material delivery, 20% on completion.'
  );

  // Measurement state
  const [mSiteId, setMSiteId] = useState('');
  const [mRoom, setMRoom] = useState('Master Bedroom');
  const [mDims, setMDims] = useState('');
  const [mText, setMText] = useState('');
  const [micActive, setMicActive] = useState(false);
  const recRef = useRef<{ stop: () => void } | null>(null);

  // Due tracker state
  const [dueKind, setDueKind] = useState<'client_receivable' | 'supplier_payable'>(
    'client_receivable'
  );
  const [dueParty, setDueParty] = useState('');
  const [duePhone, setDuePhone] = useState('');
  const [dueAmount, setDueAmount] = useState('');
  const [dueDate, setDueDate] = useState(today);
  const [dueSiteId, setDueSiteId] = useState('');
  const [dueNote, setDueNote] = useState('');
  const [dueFilter, setDueFilter] = useState<'all' | 'client_receivable' | 'supplier_payable'>('all');

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2600);
  };

  const totals = useMemo(
    () => calcQuoteTotals(draftItems, Number(discount), Number(gstPercent)),
    [draftItems, discount, gstPercent]
  );

  const dueTotals = useMemo(() => {
    let receivable = 0;
    let payable = 0;
    for (const d of dues) {
      if (d.settled) continue;
      const rem = Math.max(0, d.amount - (d.paidAmount || 0));
      if (d.kind === 'client_receivable') receivable += rem;
      else payable += rem;
    }
    return { receivable, payable };
  }, [dues]);

  const visibleDues = useMemo(
    () => (dueFilter === 'all' ? dues : dues.filter((d) => d.kind === dueFilter)),
    [dues, dueFilter]
  );

  const handleSelectQuoteSite = (siteId: string) => {
    setQuoteSiteId(siteId);
    const s = sites.find((x) => x.id === siteId);
    if (s) {
      setClientName(s.clientName);
      setClientPhone(s.clientPhone || '');
      setProjectTitle(s.projectName);
    }
  };

  const handleAddRow = (tpl?: Omit<QuotationLineItem, 'id'>) => {
    const row: QuotationLineItem = tpl
      ? { ...tpl, id: `qi_${Date.now()}_${Math.random().toString(36).slice(2, 5)}` }
      : {
          id: `qi_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          title: '',
          qty: 1,
          unit: 'sqft',
          rate: 0,
        };
    onChangeDraftItems([...draftItems, row]);
  };

  const handleUpdateRow = (id: string, patch: Partial<QuotationLineItem>) => {
    onChangeDraftItems(
      draftItems.map((it) => (it.id === id ? { ...it, ...patch } : it))
    );
  };

  const handleRemoveRow = (id: string) => {
    onChangeDraftItems(draftItems.filter((it) => it.id !== id));
  };

  const buildWhatsAppQuoteText = (q: {
    quoteNumber: string;
    clientName: string;
    projectTitle: string;
    items: QuotationLineItem[];
    discount: number;
    gstPercent: number;
    totalAmount: number;
    terms: string;
  }) => {
    const lines = q.items.map(
      (it, i) =>
        `${i + 1}. ${it.title} (${it.qty} ${it.unit} × ${formatInr(it.rate)}) = ${formatInr(
          Math.round(it.qty * it.rate)
        )}`
    );
    return [
      `*${businessProfile.companyName || 'Interior Quotation'}*`,
      `Quote: ${q.quoteNumber} | Date: ${today}`,
      `Client: ${q.clientName || 'Client'}`,
      `Project: ${q.projectTitle}`,
      '',
      ...lines,
      '',
      q.discount > 0 ? `Discount: -${formatInr(q.discount)}` : '',
      q.gstPercent > 0 ? `GST: ${q.gstPercent}%` : '',
      `*Grand Total: ${formatInr(q.totalAmount)}*`,
      '',
      q.terms ? `Terms: ${q.terms}` : '',
      businessProfile.phone ? `Contact: ${businessProfile.phone}` : '',
    ]
      .filter((l) => l !== '')
      .join('\n');
  };

  const printQuoteViaIframe = (q: ContractorQuotation) => {
    const calc = calcQuoteTotals(q.items, q.discount, q.gstPercent);
    const rowsHtml = q.items
      .map(
        (it, i) => `
      <tr>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${i + 1}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;">
          <strong>${escapeHtml(it.title)}</strong>
          ${it.description ? `<div style="font-size:11px;color:#475569;">${escapeHtml(it.description)}</div>` : ''}
        </td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;">${escapeHtml(String(it.qty))} ${escapeHtml(it.unit)}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;">${escapeHtml(formatInr(it.rate))}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;"><strong>${escapeHtml(formatInr(Math.round(it.qty * it.rate)))}</strong></td>
      </tr>`
      )
      .join('');

    const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(q.quoteNumber)} - ${escapeHtml(q.clientName)}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; }
  h1 { margin: 0; color: #0284c7; font-size: 22px; }
  table { width: 100%; border-collapse: collapse; margin-top: 18px; font-size: 13px; }
  th { background: #0f172a; color: #fff; text-align: left; padding: 9px 8px; }
  .totals { margin-top: 16px; width: 280px; margin-left: auto; font-size: 13px; }
  .totals div { display: flex; justify-content: space-between; padding: 4px 0; }
  .grand { font-size: 16px; font-weight: bold; border-top: 2px solid #0f172a; padding-top: 8px; color: #0284c7; }
</style>
</head>
<body>
  <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0284c7;padding-bottom:12px;">
    <div>
      <h1>${escapeHtml(businessProfile.companyName || 'Interior Design & Contracting')}</h1>
      <div style="font-size:12px;color:#475569;margin-top:4px;">
        ${escapeHtml(businessProfile.ownerName || '')} ${businessProfile.phone ? `· ${escapeHtml(businessProfile.phone)}` : ''}
      </div>
      ${businessProfile.address ? `<div style="font-size:12px;color:#475569;">${escapeHtml(businessProfile.address)}</div>` : ''}
      ${businessProfile.gstin ? `<div style="font-size:12px;color:#475569;">GSTIN: ${escapeHtml(businessProfile.gstin)}</div>` : ''}
    </div>
    <div style="text-align:right;font-size:12px;">
      <div style="font-weight:bold;font-size:15px;">QUOTATION</div>
      <div>No: ${escapeHtml(q.quoteNumber)}</div>
      <div>Date: ${escapeHtml(q.dateIso)}</div>
    </div>
  </div>
  <div style="margin-top:14px;font-size:13px;">
    <strong>Client:</strong> ${escapeHtml(q.clientName || 'Client')}
    ${q.clientPhone ? ` (${escapeHtml(q.clientPhone)})` : ''}<br/>
    <strong>Project:</strong> ${escapeHtml(q.projectTitle)}
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:36px;">#</th>
        <th>Work Description</th>
        <th style="text-align:right;">Qty</th>
        <th style="text-align:right;">Rate</th>
        <th style="text-align:right;">Amount</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="totals">
    <div><span>Subtotal:</span><span>${escapeHtml(formatInr(calc.subtotal))}</span></div>
    ${calc.discountApplied > 0 ? `<div><span>Discount:</span><span>-${escapeHtml(formatInr(calc.discountApplied))}</span></div>` : ''}
    ${q.gstPercent > 0 ? `<div><span>GST (${escapeHtml(String(q.gstPercent))}%):</span><span>${escapeHtml(formatInr(calc.gstAmount))}</span></div>` : ''}
    <div class="grand"><span>Grand Total:</span><span>${escapeHtml(formatInr(calc.grandTotal))}</span></div>
  </div>
  ${q.terms ? `<div style="margin-top:24px;font-size:12px;color:#334155;"><strong>Terms & Conditions:</strong><br/>${escapeHtml(q.terms)}</div>` : ''}
</body>
</html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.srcdoc = html;
    document.body.appendChild(iframe);
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        window.setTimeout(() => {
          iframe.remove();
        }, 1500);
      }
    };
  };

  const handleSaveQuote = () => {
    const validItems = draftItems.filter((i) => i.title.trim());
    if (validItems.length === 0) {
      flash('Add at least one item row first.');
      return;
    }
    const quoteNumber = `QT-${new Date().getFullYear()}-${String(quotations.length + 1).padStart(3, '0')}`;
    const q: ContractorQuotation = {
      id: `qt_${Date.now()}`,
      quoteNumber,
      siteId: quoteSiteId || undefined,
      clientName: clientName.trim() || 'Client',
      clientPhone: clientPhone.trim() || undefined,
      projectTitle: projectTitle.trim() || 'Interior Work',
      dateIso: today,
      items: validItems,
      discount: Number(discount) || 0,
      gstPercent: Number(gstPercent) || 0,
      terms: terms.trim(),
      totalAmount: totals.grandTotal,
      createdAt: Date.now(),
    };
    onSaveQuotation(q);
    flash(`Quotation ${quoteNumber} saved!`);
  };

  // ---- Voice Measurement Book ----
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
      flash('Voice dictation is not supported on this browser.');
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
        setMText((prev) => `${prev}${prev ? ' ' : ''}${chunk.trim()}`);
      }
    };
    rec.onerror = () => setMicActive(false);
    rec.onend = () => setMicActive(false);
    recRef.current = rec;
    setMicActive(true);
    rec.start();
  };

  const handleSaveMeasurement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mText.trim()) return;
    onAddMeasurement({
      siteId: mSiteId || undefined,
      room: mRoom.trim() || 'Room',
      dimensions: mDims.trim() || undefined,
      text: mText.trim(),
    });
    setMText('');
    setMDims('');
    flash('Measurement note saved!');
  };

  const handleAddDueSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dueParty.trim() || !(Number(dueAmount) > 0)) return;
    onAddDue({
      kind: dueKind,
      partyName: dueParty.trim(),
      phone: duePhone.trim() || undefined,
      siteId: dueSiteId || undefined,
      amount: Math.round(Number(dueAmount)),
      paidAmount: 0,
      dueDateIso: dueDate || today,
      note: dueNote.trim() || undefined,
      settled: false,
    });
    setDueParty('');
    setDuePhone('');
    setDueAmount('');
    setDueNote('');
    flash('Payment due saved!');
  };

  return (
    <div className="space-y-4">
      {toast && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          {toast}
        </div>
      )}

      {/* Quotation / Estimate Generator */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
            <FileText className="h-4 w-4 text-sky-500" />
            Quotation / Estimate Generator (PDF & WhatsApp)
          </h2>
          <button
            type="button"
            onClick={() => {
              setBizDraft(businessProfile);
              setShowBizEdit((v) => !v);
            }}
            className="text-xs font-semibold text-sky-600 hover:underline dark:text-sky-300"
          >
            {showBizEdit ? 'Hide Business Header' : 'Edit Firm Name / GSTIN'}
          </button>
        </div>

        {showBizEdit && (
          <div className="mb-3 grid grid-cols-1 gap-2 rounded-xl border border-sky-500/25 bg-sky-500/5 p-3 sm:grid-cols-12">
            <input type="text" value={bizDraft.companyName} onChange={(e) => setBizDraft({ ...bizDraft, companyName: e.target.value })} placeholder="Firm / Brand Name" className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-4" />
            <input type="text" value={bizDraft.ownerName} onChange={(e) => setBizDraft({ ...bizDraft, ownerName: e.target.value })} placeholder="Owner Name" className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-3" />
            <input type="text" value={bizDraft.phone} onChange={(e) => setBizDraft({ ...bizDraft, phone: e.target.value })} placeholder="Phone" className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-2" />
            <input type="text" value={bizDraft.gstin || ''} onChange={(e) => setBizDraft({ ...bizDraft, gstin: e.target.value })} placeholder="GSTIN (Optional)" className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-3" />
            <input type="text" value={bizDraft.address || ''} onChange={(e) => setBizDraft({ ...bizDraft, address: e.target.value })} placeholder="Office / City Address" className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-9" />
            <button type="button" onClick={() => { onSaveBusinessProfile(bizDraft); setShowBizEdit(false); flash('Business header updated!'); }} className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white sm:col-span-3">
              Save Header
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
          <select value={quoteSiteId} onChange={(e) => handleSelectQuoteSite(e.target.value)} className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-3">
            <option value="">Link Site (optional)</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>{s.projectName}</option>
            ))}
          </select>
          <input type="text" value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Client Name" className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-3" />
          <input type="tel" value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} placeholder="Client Phone" className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-2" />
          <input type="text" value={projectTitle} onChange={(e) => setProjectTitle(e.target.value)} placeholder="Project Title" className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-4" />
        </div>

        {/* Quick Template Buttons */}
        <div className="mt-2.5 flex flex-wrap gap-1">
          {QUICK_TEMPLATES.map((tpl) => (
            <button
              key={tpl.title}
              type="button"
              onClick={() => handleAddRow(tpl)}
              className="rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-[10px] font-medium text-slate-700 hover:border-sky-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              + {tpl.title.split('(')[0].trim()}
            </button>
          ))}
        </div>

        {/* Line Items */}
        <div className="mt-3 space-y-2">
          {draftItems.map((it) => (
            <div key={it.id} className="grid grid-cols-12 gap-1.5 items-center">
              <input type="text" value={it.title} onChange={(e) => handleUpdateRow(it.id, { title: e.target.value })} placeholder="Work item" className="col-span-5 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              <input type="number" value={it.qty} onChange={(e) => handleUpdateRow(it.id, { qty: Number(e.target.value) || 0 })} placeholder="Qty" className="col-span-2 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              <input type="text" value={it.unit} onChange={(e) => handleUpdateRow(it.id, { unit: e.target.value })} placeholder="Unit" className="col-span-1 rounded-lg border border-slate-300 bg-slate-50 px-1.5 py-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              <input type="number" value={it.rate} onChange={(e) => handleUpdateRow(it.id, { rate: Number(e.target.value) || 0 })} placeholder="Rate" className="col-span-2 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              <div className="col-span-2 flex items-center justify-end gap-1">
                <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                  {formatInr(Math.round(it.qty * it.rate))}
                </span>
                <button type="button" onClick={() => handleRemoveRow(it.id)} className="text-slate-400 hover:text-rose-500">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
          <button type="button" onClick={() => handleAddRow()} className="flex items-center gap-1 text-xs font-semibold text-sky-600 dark:text-sky-300">
            <Plus className="h-3.5 w-3.5" /> Add Custom Row
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-12 items-end">
          <label className="text-[11px] text-slate-500 dark:text-slate-400 sm:col-span-2">
            Discount ₹
            <input type="number" min={0} value={discount} onChange={(e) => setDiscount(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
          </label>
          <label className="text-[11px] text-slate-500 dark:text-slate-400 sm:col-span-2">
            GST %
            <select value={gstPercent} onChange={(e) => setGstPercent(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white">
              <option value="0">0% (No GST)</option>
              <option value="5">5%</option>
              <option value="12">12%</option>
              <option value="18">18%</option>
            </select>
          </label>
          <label className="text-[11px] text-slate-500 dark:text-slate-400 sm:col-span-5">
            Payment Terms
            <input type="text" value={terms} onChange={(e) => setTerms(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
          </label>
          <div className="text-right sm:col-span-3">
            <p className="text-[10px] text-slate-500 dark:text-slate-400">Grand Total</p>
            <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {formatInr(totals.grandTotal)}
            </p>
          </div>
        </div>

        {/* Margin Protector */}
        {totals.taxableAmount > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/60">
            <label className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
              <span>Estimated Material + Labour Cost ₹:</span>
              <input
                type="number"
                min={0}
                value={estimatedCostDraft}
                onChange={(e) => setEstimatedCostDraft(e.target.value)}
                placeholder={String(Math.round(totals.taxableAmount * 0.72))}
                className="w-28 rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </label>
            {(() => {
              const estCost = Number(estimatedCostDraft);
              const costUsed =
                estimatedCostDraft.trim() !== '' && Number.isFinite(estCost) && estCost >= 0
                  ? estCost
                  : Math.round(totals.taxableAmount * 0.72);
              const netProfit = totals.taxableAmount - costUsed;
              const marginPct = Math.round((netProfit / totals.taxableAmount) * 100);
              const lowMargin = marginPct < 15;
              return (
                <div
                  className={`flex items-center gap-2 font-semibold ${
                    lowMargin
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  <span>
                    Net Margin: {formatInr(netProfit)} ({marginPct}%)
                  </span>
                  {lowMargin && (
                    <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px]">
                      LOW MARGIN ALERT (&lt;15%)
                    </span>
                  )}
                </div>
              );
            })()}
          </div>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={handleSaveQuote} className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-600">
            <FileText className="h-3.5 w-3.5" /> Save Quotation
          </button>
          <button
            type="button"
            onClick={() =>
              printQuoteViaIframe({
                id: 'draft',
                quoteNumber: `DRAFT-${today}`,
                clientName: clientName || 'Client',
                clientPhone,
                projectTitle,
                dateIso: today,
                items: draftItems,
                discount: Number(discount) || 0,
                gstPercent: Number(gstPercent) || 0,
                terms,
                totalAmount: totals.grandTotal,
                createdAt: Date.now(),
              })
            }
            disabled={draftItems.length === 0}
            className="flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 text-xs font-semibold text-sky-700 dark:text-sky-300 disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" /> Print / Save PDF
          </button>
          <a
            href={`https://wa.me/${formatWhatsAppPhone(clientPhone)}?text=${encodeURIComponent(
              buildWhatsAppQuoteText({
                quoteNumber: `EST-${today}`,
                clientName: clientName || 'Client',
                projectTitle,
                items: draftItems,
                discount: Number(discount) || 0,
                gstPercent: Number(gstPercent) || 0,
                totalAmount: totals.grandTotal,
                terms,
              })
            )}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <MessageSquare className="h-3.5 w-3.5" /> Share on WhatsApp
          </a>
        </div>

        {/* Saved Quotations History */}
        {quotations.length > 0 && (
          <div className="mt-4 space-y-1.5 border-t border-slate-200 pt-3 dark:border-slate-800">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Saved Quotations ({quotations.length})
            </h3>
            {quotations.slice(0, 10).map((q) => (
              <div key={q.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                    {q.quoteNumber} · {q.clientName} ({formatInr(q.totalAmount)})
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {q.projectTitle} · {q.dateIso} · {q.items.length} items
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => printQuoteViaIframe(q)} className="rounded bg-sky-500/15 px-2 py-1 text-[11px] font-semibold text-sky-600 dark:text-sky-300">PDF</button>
                  <a
                    href={`https://wa.me/${formatWhatsAppPhone(q.clientPhone)}?text=${encodeURIComponent(buildWhatsAppQuoteText(q))}`}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300"
                  >
                    WhatsApp
                  </a>
                  <button type="button" onClick={() => onDeleteQuotation(q.id)} className="text-slate-400 hover:text-rose-500">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Voice Measurement Book */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
          <Ruler className="h-4 w-4 text-sky-500" />
          Voice Measurement Book (Nap-Taul Notes)
        </h2>
        <form onSubmit={handleSaveMeasurement} className="space-y-2">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <select value={mSiteId} onChange={(e) => setMSiteId(e.target.value)} className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-4">
              <option value="">General Site</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>{s.projectName}</option>
              ))}
            </select>
            <input type="text" value={mRoom} onChange={(e) => setMRoom(e.target.value)} placeholder="Room (e.g. Master Bedroom)" className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-4" />
            <input type="text" value={mDims} onChange={(e) => setMDims(e.target.value)} placeholder="Size (e.g. 7x8x2 ft)" className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-4" />
          </div>
          <div className="flex gap-2">
            <input type="text" value={mText} onChange={(e) => setMText(e.target.value)} placeholder="Bolkar ya likhkar save karein: e.g. Sliding wardrobe 2 drawer, walnut laminate" className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
            <button type="button" onClick={toggleMic} className={`flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-semibold ${micActive ? 'border-rose-500 bg-rose-500/15 text-rose-500' : 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'}`}>
              {micActive ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            </button>
            <button type="submit" className="rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-600">
              Save
            </button>
          </div>
        </form>
        <div className="mt-3 space-y-1.5">
          {measurements.length === 0 ? (
            <p className="py-2 text-center text-xs text-slate-500 dark:text-slate-400">No measurements recorded yet.</p>
          ) : (
            measurements.map((m) => {
              const sName = sites.find((s) => s.id === m.siteId)?.projectName;
              return (
                <div key={m.id} className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      {m.room}{m.dimensions ? ` · ${m.dimensions}` : ''}{sName ? ` (${sName})` : ''}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{m.text}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(`${m.room} ${m.dimensions || ''}: ${m.text}`);
                        flash('Measurement copied!');
                      }}
                      className="rounded p-1 text-slate-400 hover:text-sky-500"
                      title="Copy"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => onDeleteMeasurement(m.id)} className="rounded p-1 text-slate-400 hover:text-rose-500">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Client Installment & Supplier Due Tracker */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
            <BellRing className="h-4 w-4 text-amber-500" />
            Client Installment & Supplier Due Tracker
          </h2>
          <div className="flex items-center gap-2 text-[11px] font-semibold">
            <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-600 dark:text-emerald-300">
              Lena: {formatInr(dueTotals.receivable)}
            </span>
            <span className="rounded bg-rose-500/15 px-2 py-0.5 text-rose-600 dark:text-rose-300">
              Dena: {formatInr(dueTotals.payable)}
            </span>
          </div>
        </div>

        <form onSubmit={handleAddDueSubmit} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
          <select value={dueKind} onChange={(e) => setDueKind(e.target.value as 'client_receivable' | 'supplier_payable')} className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-3">
            <option value="client_receivable">Client se Lena</option>
            <option value="supplier_payable">Supplier ko Dena</option>
          </select>
          <input type="text" value={dueParty} onChange={(e) => setDueParty(e.target.value)} placeholder="Party / Vendor Name" className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-3" />
          <input type="number" min={1} value={dueAmount} onChange={(e) => setDueAmount(e.target.value)} placeholder="Amount ₹" className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-2" />
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-2" />
          <input type="tel" value={duePhone} onChange={(e) => setDuePhone(e.target.value)} placeholder="Phone" className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-2" />
          <select value={dueSiteId} onChange={(e) => setDueSiteId(e.target.value)} className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-4">
            <option value="">General Site</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>{s.projectName}</option>
            ))}
          </select>
          <input type="text" value={dueNote} onChange={(e) => setDueNote(e.target.value)} placeholder="Note (e.g. 2nd installment after ceiling)" className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-5" />
          <button type="submit" className="rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-600 sm:col-span-3">
            + Add Due
          </button>
        </form>

        <div className="mt-3 flex gap-1">
          {(['all', 'client_receivable', 'supplier_payable'] as const).map((f) => (
            <button key={f} type="button" onClick={() => setDueFilter(f)} className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${dueFilter === f ? 'bg-sky-500 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
              {f === 'all' ? 'All' : f === 'client_receivable' ? 'Client Lena' : 'Supplier Dena'}
            </button>
          ))}
        </div>

        <div className="mt-2.5 space-y-2">
          {visibleDues.length === 0 ? (
            <p className="py-2 text-center text-xs text-slate-500 dark:text-slate-400">No due entries yet.</p>
          ) : (
            visibleDues.map((d) => {
              const remaining = Math.max(0, d.amount - (d.paidAmount || 0));
              const isOverdue = !d.settled && d.dueDateIso < today;
              const waPhone = formatWhatsAppPhone(d.phone);
              const reminderText =
                d.kind === 'client_receivable'
                  ? `Namaste ${d.partyName} ji, gentle reminder hai ki ${d.note || 'interior work'} ke ${formatInr(remaining)} due hain (Due date: ${d.dueDateIso}). Kripya jab convenient ho payment kar dijiyega. Dhanyawad!`
                  : `Namaste ${d.partyName} ji, ${d.note || 'material'} payment ${formatInr(remaining)} note kar liya hai (Due: ${d.dueDateIso}). Jaldi clear kar denge.`;
              return (
                <div key={d.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 ${isOverdue ? 'border-rose-500/40 bg-rose-500/10' : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60'}`}>
                  <div className="min-w-0">
                    <p className={`text-xs font-bold ${d.settled ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                      {d.partyName} · {d.kind === 'client_receivable' ? 'Lena' : 'Dena'}{' '}
                      <span className={d.kind === 'client_receivable' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                        {formatInr(remaining)}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Due: {d.dueDateIso} {isOverdue ? '· OVERDUE' : ''} {d.note ? `· ${d.note}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {!d.settled && (
                      <button
                        type="button"
                        onClick={() => onUpdateDue(d.id, { settled: true, paidAmount: d.amount })}
                        className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Paid
                      </button>
                    )}
                    {waPhone && !d.settled && (
                      <a
                        href={`https://wa.me/${waPhone}?text=${encodeURIComponent(reminderText)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                      >
                        Remind
                      </a>
                    )}
                    <button type="button" onClick={() => onDeleteDue(d.id)} className="text-slate-400 hover:text-rose-500">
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
  );
}
