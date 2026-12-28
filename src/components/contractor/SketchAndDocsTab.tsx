import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  Download,
  FileSignature,
  Grid,
  Minus,
  PenTool,
  Printer,
  Square,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react';
import { escapeHtml, formatInr } from '../../lib/contractorCalc';
import type {
  ContractorBusinessProfile,
  ContractorSite,
} from '../../types/assistant';

interface SketchAndDocsTabProps {
  sites: ContractorSite[];
  businessProfile: ContractorBusinessProfile;
}

type DrawTool = 'pen' | 'line' | 'rect' | 'label';

interface Point {
  x: number;
  y: number;
}

type SketchAction =
  | { type: 'pen'; color: string; width: number; points: Point[] }
  | { type: 'line'; color: string; width: number; start: Point; end: Point }
  | { type: 'rect'; color: string; width: number; start: Point; end: Point }
  | { type: 'label'; color: string; pos: Point; text: string };

const COLORS = ['#38BDF8', '#F8FAFC', '#FBBF24', '#34D399', '#F87171'];

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function SketchAndDocsTab({
  sites,
  businessProfile,
}: SketchAndDocsTabProps) {
  // ---- Sketch Pad State ----
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<DrawTool>('rect');
  const [color, setColor] = useState(COLORS[0]);
  const [showGrid, setShowGrid] = useState(true);
  const [labelText, setLabelText] = useState('7ft × 8ft');
  const [actions, setActions] = useState<SketchAction[]>([]);
  const [draftAction, setDraftAction] = useState<SketchAction | null>(null);
  const drawingRef = useRef(false);

  // ---- Legal Docs State ----
  const [docSiteId, setDocSiteId] = useState(sites[0]?.id || '');
  const [docClientName, setDocClientName] = useState(sites[0]?.clientName || '');
  const [docProject, setDocProject] = useState(sites[0]?.projectName || 'Home Interior Work');
  const [docAddress, setDocAddress] = useState(sites[0]?.address || '');
  const [docAmount, setDocAmount] = useState(sites[0] ? String(sites[0].budget) : '250000');
  const [docStartDate, setDocStartDate] = useState(todayIso());
  const [docEndDate, setDocEndDate] = useState('');
  const [docScope, setDocScope] = useState(
    'Modular kitchen, wardrobes, POP false ceiling, interior painting, electrical & finishing as per approved design.'
  );
  const [docPaymentTerms, setDocPaymentTerms] = useState(
    '40% advance on signing, 30% on plywood/framing stage, 20% on laminate/ceiling stage, 10% on final handover.'
  );
  const [warrantyYears, setWarrantyYears] = useState('5');
  const [warrantyNote, setWarrantyNote] = useState(
    'Covers carpentry workmanship, hinge/channel alignment, and peeling defects under normal residential use. Excludes water seepage or physical misuse.'
  );

  // Render canvas whenever actions/draft/grid change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#060B14';
    ctx.fillRect(0, 0, w, h);

    if (showGrid) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= w; x += 30) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y <= h; y += 30) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    }

    const drawOne = (a: SketchAction) => {
      ctx.strokeStyle = a.color;
      ctx.fillStyle = a.color;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (a.type === 'pen') {
        if (a.points.length < 2) return;
        ctx.lineWidth = a.width;
        ctx.beginPath();
        ctx.moveTo(a.points[0].x, a.points[0].y);
        for (let i = 1; i < a.points.length; i++) {
          ctx.lineTo(a.points[i].x, a.points[i].y);
        }
        ctx.stroke();
      } else if (a.type === 'line') {
        ctx.lineWidth = a.width;
        ctx.beginPath();
        ctx.moveTo(a.start.x, a.start.y);
        ctx.lineTo(a.end.x, a.end.y);
        ctx.stroke();
      } else if (a.type === 'rect') {
        ctx.lineWidth = a.width;
        ctx.strokeRect(
          a.start.x,
          a.start.y,
          a.end.x - a.start.x,
          a.end.y - a.start.y
        );
      } else if (a.type === 'label') {
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText(a.text, a.pos.x, a.pos.y);
      }
    };

    actions.forEach(drawOne);
    if (draftAction) drawOne(draftAction);
  }, [actions, draftAction, showGrid]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    if (tool === 'label') {
      const txt = labelText.trim();
      if (!txt) return;
      setActions((prev) => [...prev, { type: 'label', color, pos: pt, text: txt }]);
      return;
    }
    drawingRef.current = true;
    if (tool === 'pen') {
      setDraftAction({ type: 'pen', color, width: 3, points: [pt] });
    } else if (tool === 'line') {
      setDraftAction({ type: 'line', color, width: 2.5, start: pt, end: pt });
    } else if (tool === 'rect') {
      setDraftAction({ type: 'rect', color, width: 2.5, start: pt, end: pt });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !draftAction) return;
    const pt = getCanvasPoint(e);
    if (draftAction.type === 'pen') {
      setDraftAction({ ...draftAction, points: [...draftAction.points, pt] });
    } else if (draftAction.type === 'line' || draftAction.type === 'rect') {
      setDraftAction({ ...draftAction, end: pt });
    }
  };

  const handlePointerUp = () => {
    if (!drawingRef.current || !draftAction) return;
    drawingRef.current = false;
    setActions((prev) => [...prev, draftAction]);
    setDraftAction(null);
  };

  const handleDownloadSketch = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `jarvis_layout_sketch_${todayIso()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handlePickDocSite = (id: string) => {
    setDocSiteId(id);
    const s = sites.find((x) => x.id === id);
    if (s) {
      setDocClientName(s.clientName);
      setDocProject(s.projectName);
      setDocAddress(s.address || '');
      setDocAmount(String(s.budget || 0));
    }
  };

  const printHtmlViaIframe = (html: string) => {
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
        window.setTimeout(() => iframe.remove(), 1500);
      }
    };
  };

  const handlePrintAgreement = () => {
    const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Work Agreement - ${escapeHtml(docClientName)}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 32px; line-height: 1.55; font-size: 13px; }
  h1 { margin: 0; color: #0284c7; font-size: 21px; }
  h2 { font-size: 14px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-top: 18px; }
  .box { background: #f8fafc; border: 1px solid #e2e8f0; padding: 12px; border-radius: 6px; margin-top: 12px; }
  .sig { display: flex; justify-content: space-between; margin-top: 56px; }
  .sig div { width: 42%; border-top: 1px solid #0f172a; padding-top: 6px; text-align: center; font-size: 12px; }
</style>
</head>
<body>
  <div style="border-bottom:2px solid #0284c7;padding-bottom:10px;">
    <h1>${escapeHtml(businessProfile.companyName || 'Interior Contracting')}</h1>
    <div>${escapeHtml(businessProfile.ownerName || '')} ${businessProfile.phone ? `· ${escapeHtml(businessProfile.phone)}` : ''} ${businessProfile.gstin ? `· GSTIN: ${escapeHtml(businessProfile.gstin)}` : ''}</div>
    ${businessProfile.address ? `<div style="color:#475569;font-size:12px;">${escapeHtml(businessProfile.address)}</div>` : ''}
  </div>
  <h2 style="text-align:center;border:none;font-size:17px;margin-top:16px;">INTERIOR WORK AGREEMENT</h2>
  <div class="box">
    <strong>Date:</strong> ${escapeHtml(todayIso())}<br/>
    <strong>Client Name:</strong> ${escapeHtml(docClientName || 'Client')}<br/>
    <strong>Project / Site:</strong> ${escapeHtml(docProject)}<br/>
    <strong>Site Address:</strong> ${escapeHtml(docAddress || '-')}<br/>
    <strong>Agreed Contract Value:</strong> ${escapeHtml(formatInr(Number(docAmount) || 0))}<br/>
    <strong>Timeline:</strong> Start ${escapeHtml(docStartDate)}${docEndDate ? ` to ${escapeHtml(docEndDate)}` : ''}
  </div>
  <h2>1. Scope of Work</h2>
  <p>${escapeHtml(docScope)}</p>
  <h2>2. Payment Schedule & Terms</h2>
  <p>${escapeHtml(docPaymentTerms)}</p>
  <h2>3. General Terms</h2>
  <ul>
    <li>Any extra work outside the approved scope will be charged additionally upon written/WhatsApp approval.</li>
    <li>Material brand/color changes after final order may affect cost and completion date.</li>
    <li>Client shall provide uninterrupted electricity and water supply at the site during working hours.</li>
  </ul>
  <div class="sig">
    <div><strong>${escapeHtml(businessProfile.ownerName || 'Contractor')}</strong><br/>Contractor Signature</div>
    <div><strong>${escapeHtml(docClientName || 'Client')}</strong><br/>Client Signature</div>
  </div>
</body>
</html>`;
    printHtmlViaIframe(html);
  };

  const handlePrintWarranty = () => {
    const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Warranty Certificate - ${escapeHtml(docClientName)}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 30px; }
  .cert { border: 4px double #0284c7; padding: 28px; border-radius: 10px; }
  h1 { color: #0284c7; margin: 0; font-size: 24px; text-align: center; }
  .sub { text-align: center; color: #475569; margin-top: 6px; font-size: 13px; }
  .badge { text-align: center; font-size: 18px; font-weight: bold; color: #059669; margin: 20px 0; border: 1px solid #059669; display: block; padding: 10px; border-radius: 6px; background: #ecfdf5; }
  .grid { font-size: 13px; line-height: 1.8; margin-top: 12px; }
  .sig { display: flex; justify-content: space-between; margin-top: 52px; font-size: 12px; }
  .sig div { width: 40%; border-top: 1px solid #0f172a; padding-top: 6px; text-align: center; }
</style>
</head>
<body>
  <div class="cert">
    <h1>WORKMANSHIP WARRANTY CERTIFICATE</h1>
    <div class="sub">${escapeHtml(businessProfile.companyName || 'Interior Design & Contracting')} · ${escapeHtml(businessProfile.phone || '')}</div>
    <div class="badge">${escapeHtml(warrantyYears)} YEAR WORKMANSHIP WARRANTY</div>
    <div class="grid">
      <strong>Issued To:</strong> ${escapeHtml(docClientName || 'Client')}<br/>
      <strong>Project / Site:</strong> ${escapeHtml(docProject)}<br/>
      <strong>Site Address:</strong> ${escapeHtml(docAddress || '-')}<br/>
      <strong>Issue / Handover Date:</strong> ${escapeHtml(todayIso())}<br/>
      <strong>Scope Covered:</strong> ${escapeHtml(docScope)}
    </div>
    <p style="margin-top:16px;font-size:12px;color:#334155;"><strong>Coverage & Exclusions:</strong><br/>${escapeHtml(warrantyNote)}</p>
    <div class="sig">
      <div><strong>${escapeHtml(businessProfile.ownerName || 'Authorized Signatory')}</strong><br/>Contractor</div>
      <div><strong>${escapeHtml(docClientName || 'Client')}</strong><br/>Client Acceptance</div>
    </div>
  </div>
</body>
</html>`;
    printHtmlViaIframe(html);
  };

  return (
    <div className="space-y-4">
      {/* 2D Rough Sketch Pad */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
            <PenTool className="h-4 w-4 text-sky-500" />
            2D Rough Layout Sketch Pad (Wardrobe / Kitchen)
          </h2>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => setShowGrid((g) => !g)} className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${showGrid ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-300' : 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'}`}>
              <Grid className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => setActions((p) => p.slice(0, -1))} className="rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300" title="Undo">
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => setActions([])} className="rounded-lg border border-rose-500/30 px-2 py-1 text-[11px] font-semibold text-rose-500" title="Clear">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={handleDownloadSketch} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white">
              <Download className="h-3.5 w-3.5" /> PNG
            </button>
          </div>
        </div>

        <div className="mb-2 flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'pen', label: 'Pen', icon: <PenTool className="h-3 w-3" /> },
              { id: 'line', label: 'Line', icon: <Minus className="h-3 w-3" /> },
              { id: 'rect', label: 'Box', icon: <Square className="h-3 w-3" /> },
              { id: 'label', label: 'Size Label', icon: <Type className="h-3 w-3" /> },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTool(t.id)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${
                tool === t.id
                  ? 'bg-sky-500 text-white'
                  : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
              }`}
            >
              {t.icon} {t.label}
            </button>
          ))}
          <div className="flex items-center gap-1">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`h-5 w-5 rounded-full border ${color === c ? 'ring-2 ring-sky-400 scale-110' : 'border-slate-500'}`}
                style={{ backgroundColor: c }}
                aria-label={`Color ${c}`}
              />
            ))}
          </div>
          {tool === 'label' && (
            <input
              type="text"
              value={labelText}
              onChange={(e) => setLabelText(e.target.value)}
              placeholder="Tap canvas to place text"
              className="w-36 rounded-lg border border-sky-500/40 bg-slate-50 px-2 py-1 text-xs dark:bg-slate-900 dark:text-white"
            />
          )}
        </div>

        <canvas
          ref={canvasRef}
          width={720}
          height={420}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full touch-none rounded-xl border border-sky-500/30 bg-[#060B14] cursor-crosshair"
        />
        <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          Tip: Boxes se wardrobe/kitchen structure banao, phir &quot;Size Label&quot; choose karke canvas par tap karo (e.g. 7ft × 8ft).
        </p>
      </div>

      {/* Work Agreement & Warranty Certificate PDF */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
          <FileSignature className="h-4 w-4 text-sky-500" />
          Work Agreement & Warranty Certificate PDF
        </h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
          <select value={docSiteId} onChange={(e) => handlePickDocSite(e.target.value)} className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-4">
            <option value="">Custom Client</option>
            {sites.map((s) => <option key={s.id} value={s.id}>{s.projectName}</option>)}
          </select>
          <input type="text" value={docClientName} onChange={(e) => setDocClientName(e.target.value)} placeholder="Client Name" className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-4" />
          <input type="number" min={0} value={docAmount} onChange={(e) => setDocAmount(e.target.value)} placeholder="Contract Value ₹" className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-4" />
          <input type="text" value={docProject} onChange={(e) => setDocProject(e.target.value)} placeholder="Project Title" className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-6" />
          <input type="text" value={docAddress} onChange={(e) => setDocAddress(e.target.value)} placeholder="Site Address" className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-6" />
          <label className="text-[11px] text-slate-500 dark:text-slate-400 sm:col-span-4">Start Date<input type="date" value={docStartDate} onChange={(e) => setDocStartDate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white" /></label>
          <label className="text-[11px] text-slate-500 dark:text-slate-400 sm:col-span-4">Completion Date<input type="date" value={docEndDate} onChange={(e) => setDocEndDate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white" /></label>
          <label className="text-[11px] text-slate-500 dark:text-slate-400 sm:col-span-4">Warranty (Years)
            <select value={warrantyYears} onChange={(e) => setWarrantyYears(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white">
              <option value="1">1 Year</option>
              <option value="2">2 Years</option>
              <option value="3">3 Years</option>
              <option value="5">5 Years</option>
              <option value="10">10 Years</option>
            </select>
          </label>
          <textarea rows={2} value={docScope} onChange={(e) => setDocScope(e.target.value)} placeholder="Scope of work" className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-12" />
          <textarea rows={2} value={docPaymentTerms} onChange={(e) => setDocPaymentTerms(e.target.value)} placeholder="Payment schedule" className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-12" />
          <textarea rows={2} value={warrantyNote} onChange={(e) => setWarrantyNote(e.target.value)} placeholder="Warranty coverage & exclusions" className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-12" />
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={handlePrintAgreement} className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-600">
            <Printer className="h-3.5 w-3.5" /> Print / Save Agreement PDF
          </button>
          <button type="button" onClick={handlePrintWarranty} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700">
            <Award className="h-3.5 w-3.5" /> Print / Save Warranty Card PDF
          </button>
        </div>
      </div>
    </div>
  );
}
