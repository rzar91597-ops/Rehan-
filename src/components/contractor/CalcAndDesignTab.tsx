import React, { useMemo, useRef, useState } from 'react';
import {
  Calculator,
  Download,
  Palette,
  Plus,
  Sparkles,
  Upload,
} from 'lucide-react';
import { apiFetch } from '../../lib/apiBase';
import {
  calcFalseCeiling,
  calcPainting,
  calcPlywoodUnit,
  calcTiles,
  formatInr,
} from '../../lib/contractorCalc';
import type {
  QuotationLineItem,
  RoomPreviewResult,
} from '../../types/assistant';
import { RoomPlanner2D } from './RoomPlanner2D';

interface CalcAndDesignTabProps {
  onAddEstimateToQuote: (item: Omit<QuotationLineItem, 'id'>) => void;
}

const ROOM_STYLES = [
  'Modern Luxury',
  'Minimal Warm',
  'Contemporary Indian',
  'Scandinavian Wood',
  'Neoclassical',
  'Industrial Loft',
];

const WALL_TONES = [
  'Warm Ivory',
  'Greige Beige',
  'Sage Green',
  'Pastel Sky Blue',
  'Charcoal Accent',
  'Terracotta Peach',
];

export function CalcAndDesignTab({
  onAddEstimateToQuote,
}: CalcAndDesignTabProps) {
  const [calcMode, setCalcMode] = useState<'ceiling' | 'paint' | 'ply' | 'tile'>(
    'ceiling'
  );
  const [calcToast, setCalcToast] = useState<string | null>(null);

  // Ceiling state
  const [cLen, setCLen] = useState('14');
  const [cWid, setCWid] = useState('12');
  const [cRate, setCRate] = useState('95');

  // Paint state
  const [pLen, setPLen] = useState('14');
  const [pWid, setPWid] = useState('12');
  const [pHei, setPHei] = useState('10');
  const [pCoats, setPCoats] = useState('2');
  const [pDeduct, setPDeduct] = useState('45');
  const [pRate, setPRate] = useState('22');
  const [pIncludeCeil, setPIncludeCeil] = useState(true);

  // Ply/Laminate state
  const [wLabel, setWLabel] = useState('Master Bedroom Wardrobe');
  const [wWid, setWWid] = useState('7');
  const [wHei, setWHei] = useState('8');
  const [wDep, setWDep] = useState('2');
  const [wWaste, setWWaste] = useState('12');
  const [wRate, setWRate] = useState('1450');

  // Tile state
  const [tLen, setTLen] = useState('14');
  const [tWid, setTWid] = useState('12');
  const [tSize, setTSize] = useState('2x4');
  const [tWaste, setTWaste] = useState('10');
  const [tRate, setTRate] = useState('85');

  // AI Room Preview state
  const roomInputRef = useRef<HTMLInputElement | null>(null);
  const [roomPhoto, setRoomPhoto] = useState<{
    dataUrl: string;
    dataBase64: string;
    mimeType: string;
    name: string;
  } | null>(null);
  const [roomType, setRoomType] = useState('Living Room');
  const [style, setStyle] = useState(ROOM_STYLES[0]);
  const [wallTone, setWallTone] = useState(WALL_TONES[0]);
  const [customNote, setCustomNote] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [preview, setPreview] = useState<RoomPreviewResult | null>(null);
  const [comparePct, setComparePct] = useState(65);
  const [selectedHex, setSelectedHex] = useState<string | null>(null);

  const ceilingRes = useMemo(
    () =>
      calcFalseCeiling({
        lengthFt: Number(cLen),
        widthFt: Number(cWid),
        ratePerSqft: Number(cRate),
      }),
    [cLen, cWid, cRate]
  );

  const paintRes = useMemo(
    () =>
      calcPainting({
        lengthFt: Number(pLen),
        widthFt: Number(pWid),
        heightFt: Number(pHei),
        coats: Number(pCoats),
        deductSqft: Number(pDeduct),
        ratePerSqft: Number(pRate),
        includeCeiling: pIncludeCeil,
      }),
    [pLen, pWid, pHei, pCoats, pDeduct, pRate, pIncludeCeil]
  );

  const plyRes = useMemo(
    () =>
      calcPlywoodUnit({
        unitLabel: wLabel,
        widthFt: Number(wWid),
        heightFt: Number(wHei),
        depthFt: Number(wDep),
        wastagePct: Number(wWaste),
        ratePerSqft: Number(wRate),
      }),
    [wLabel, wWid, wHei, wDep, wWaste, wRate]
  );

  const tileRes = useMemo(() => {
    const [tw, th] = tSize === '2x2' ? [2, 2] : tSize === '4x2' ? [4, 2] : [2, 4];
    const perBox = tSize === '2x2' ? 4 : 2;
    return calcTiles({
      lengthFt: Number(tLen),
      widthFt: Number(tWid),
      tileWidthFt: tw,
      tileHeightFt: th,
      wastagePct: Number(tWaste),
      tilesPerBox: perBox,
      ratePerSqft: Number(tRate),
    });
  }, [tLen, tWid, tSize, tWaste, tRate]);

  const sendToQuote = (item: Omit<QuotationLineItem, 'id'>) => {
    onAddEstimateToQuote(item);
    setCalcToast(`Added "${item.title}" to Quotation Builder!`);
    window.setTimeout(() => setCalcToast(null), 2600);
  };

  const handlePickRoomPhoto = (file?: File) => {
    if (!file) return;
    setPreviewError(null);
    setPreview(null);
    setSelectedHex(null);
    if (file.size > 8 * 1024 * 1024) {
      setPreviewError('Room photo must be 8 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const base64 = dataUrl.includes(',')
        ? dataUrl.slice(dataUrl.indexOf(',') + 1)
        : dataUrl;
      setRoomPhoto({
        dataUrl,
        dataBase64: base64,
        mimeType: file.type || 'image/jpeg',
        name: file.name,
      });
    };
    reader.onerror = () => setPreviewError('Could not read photo.');
    reader.readAsDataURL(file);
  };

  const handleGeneratePreview = async () => {
    if (!roomPhoto) return;
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const res = await apiFetch('/api/contractor/room-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dataBase64: roomPhoto.dataBase64,
          mimeType: roomPhoto.mimeType,
          style,
          wallTone,
          roomType,
          customNote,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.preview) {
        throw new Error(data.error || 'Could not analyze room photo.');
      }
      setPreview(data.preview as RoomPreviewResult);
      setSelectedHex(data.preview.tintHex || null);
    } catch (err) {
      setPreviewError(
        err instanceof Error ? err.message : 'Preview request failed.'
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDownloadConceptCard = () => {
    if (!roomPhoto || !preview) return;
    const img = new Image();
    img.onload = () => {
      const w = 1080;
      const h = 760;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#060B14';
      ctx.fillRect(0, 0, w, h);

      const imgH = 480;
      const ratio = Math.max(w / img.width, imgH / img.height);
      const dw = img.width * ratio;
      const dh = img.height * ratio;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, imgH);
      ctx.clip();
      ctx.drawImage(img, (w - dw) / 2, (imgH - dh) / 2, dw, dh);
      ctx.fillStyle = selectedHex || preview.tintHex;
      ctx.globalAlpha = preview.tintOpacity;
      ctx.fillRect(0, 0, w, imgH);
      ctx.restore();

      const finalizeCard = () => {
        ctx.fillStyle = '#38BDF8';
        ctx.font = 'bold 26px sans-serif';
        ctx.fillText(preview.styleTitle, 32, 530);
        ctx.fillStyle = '#E2E8F0';
        ctx.font = '18px sans-serif';
        ctx.fillText(`Budget: ${preview.estimatedBudgetInr}`, 32, 565);

        preview.palette.forEach((sw, i) => {
          const x = 32 + i * 204;
          ctx.fillStyle = sw.hex;
          ctx.fillRect(x, 595, 180, 62);
          ctx.strokeStyle = '#334155';
          ctx.strokeRect(x, 595, 180, 62);
          ctx.fillStyle = '#F8FAFC';
          ctx.font = 'bold 14px sans-serif';
          ctx.fillText(sw.name.slice(0, 20), x, 680);
          ctx.fillStyle = '#94A3B8';
          ctx.font = '12px sans-serif';
          ctx.fillText(`${sw.hex} · ${sw.finish}`, x, 700);
        });

        ctx.fillStyle = '#64748B';
        ctx.font = '14px sans-serif';
        ctx.fillText('JARVIS Interior Design Concept', 32, 740);

        const link = document.createElement('a');
        link.download = `${preview.styleTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_concept.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
      };

      if (preview.afterOverlaySvg) {
        const svgImg = new Image();
        const svgBlob = new Blob([preview.afterOverlaySvg], {
          type: 'image/svg+xml;charset=utf-8',
        });
        const svgUrl = URL.createObjectURL(svgBlob);
        svgImg.onload = () => {
          ctx.drawImage(svgImg, 0, 0, w, imgH);
          URL.revokeObjectURL(svgUrl);
          finalizeCard();
        };
        svgImg.onerror = () => {
          URL.revokeObjectURL(svgUrl);
          finalizeCard();
        };
        svgImg.src = svgUrl;
      } else {
        finalizeCard();
      }
    };
    img.src = roomPhoto.dataUrl;
  };

  return (
    <div className="space-y-4">
      {/* Material Calculator & BOQ Estimator */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
            <Calculator className="h-4 w-4 text-sky-500" />
            Material Calculator & BOQ Estimator
          </h2>
          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: 'ceiling', label: 'False Ceiling' },
                { id: 'paint', label: 'Painting' },
                { id: 'ply', label: 'Ply & Laminate' },
                { id: 'tile', label: 'Tiles' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setCalcMode(m.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  calcMode === m.id
                    ? 'bg-sky-500 text-white'
                    : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {calcMode === 'ceiling' && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <label className="text-[11px] text-slate-500 dark:text-slate-400">
                Length (ft)
                <input
                  type="number"
                  value={cLen}
                  onChange={(e) => setCLen(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </label>
              <label className="text-[11px] text-slate-500 dark:text-slate-400">
                Width (ft)
                <input
                  type="number"
                  value={cWid}
                  onChange={(e) => setCWid(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </label>
              <label className="text-[11px] text-slate-500 dark:text-slate-400">
                Rate ₹/sqft
                <input
                  type="number"
                  value={cRate}
                  onChange={(e) => setCRate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-sky-500/10 p-3 text-xs sm:grid-cols-5">
              <div><span className="text-slate-500 dark:text-slate-400">Area</span><p className="font-bold dark:text-white">{ceilingRes.areaSqft} sqft</p></div>
              <div><span className="text-slate-500 dark:text-slate-400">Gypsum Boards</span><p className="font-bold dark:text-white">{ceilingRes.gypsumBoards} pcs</p></div>
              <div><span className="text-slate-500 dark:text-slate-400">Channels</span><p className="font-bold dark:text-white">{ceilingRes.channelsCount} pcs</p></div>
              <div><span className="text-slate-500 dark:text-slate-400">Putty</span><p className="font-bold dark:text-white">{ceilingRes.puttyKg} kg</p></div>
              <div><span className="text-slate-500 dark:text-slate-400">Est. Cost</span><p className="font-bold text-emerald-600 dark:text-emerald-400">{formatInr(ceilingRes.estimatedCost)}</p></div>
            </div>
            <button
              type="button"
              onClick={() => sendToQuote(ceilingRes.quoteItem)}
              className="flex items-center gap-1 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-600"
            >
              <Plus className="h-3.5 w-3.5" /> Add to Quotation
            </button>
          </div>
        )}

        {calcMode === 'paint' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
              <label className="text-[11px] text-slate-500 dark:text-slate-400">L (ft)<input type="number" value={pLen} onChange={(e) => setPLen(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white" /></label>
              <label className="text-[11px] text-slate-500 dark:text-slate-400">W (ft)<input type="number" value={pWid} onChange={(e) => setPWid(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white" /></label>
              <label className="text-[11px] text-slate-500 dark:text-slate-400">H (ft)<input type="number" value={pHei} onChange={(e) => setPHei(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white" /></label>
              <label className="text-[11px] text-slate-500 dark:text-slate-400">Coats<input type="number" min={1} max={4} value={pCoats} onChange={(e) => setPCoats(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white" /></label>
              <label className="text-[11px] text-slate-500 dark:text-slate-400">Deduct sqft<input type="number" value={pDeduct} onChange={(e) => setPDeduct(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white" /></label>
              <label className="text-[11px] text-slate-500 dark:text-slate-400">Rate ₹/sqft<input type="number" value={pRate} onChange={(e) => setPRate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white" /></label>
            </div>
            <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              <input type="checkbox" checked={pIncludeCeil} onChange={(e) => setPIncludeCeil(e.target.checked)} />
              Include Ceiling Area
            </label>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-sky-500/10 p-3 text-xs sm:grid-cols-5">
              <div><span className="text-slate-500 dark:text-slate-400">Paintable</span><p className="font-bold dark:text-white">{paintRes.paintableSqft} sqft</p></div>
              <div><span className="text-slate-500 dark:text-slate-400">Putty</span><p className="font-bold dark:text-white">{paintRes.puttyKg} kg</p></div>
              <div><span className="text-slate-500 dark:text-slate-400">Primer</span><p className="font-bold dark:text-white">{paintRes.primerLiters} L</p></div>
              <div><span className="text-slate-500 dark:text-slate-400">Paint</span><p className="font-bold dark:text-white">{paintRes.paintLiters} L</p></div>
              <div><span className="text-slate-500 dark:text-slate-400">Est. Cost</span><p className="font-bold text-emerald-600 dark:text-emerald-400">{formatInr(paintRes.estimatedCost)}</p></div>
            </div>
            <button type="button" onClick={() => sendToQuote(paintRes.quoteItem)} className="flex items-center gap-1 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-600">
              <Plus className="h-3.5 w-3.5" /> Add to Quotation
            </button>
          </div>
        )}

        {calcMode === 'ply' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
              <label className="col-span-2 text-[11px] text-slate-500 dark:text-slate-400">Unit Name<input type="text" value={wLabel} onChange={(e) => setWLabel(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white" /></label>
              <label className="text-[11px] text-slate-500 dark:text-slate-400">Width (ft)<input type="number" value={wWid} onChange={(e) => setWWid(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white" /></label>
              <label className="text-[11px] text-slate-500 dark:text-slate-400">Height (ft)<input type="number" value={wHei} onChange={(e) => setWHei(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white" /></label>
              <label className="text-[11px] text-slate-500 dark:text-slate-400">Depth (ft)<input type="number" value={wDep} onChange={(e) => setWDep(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white" /></label>
              <label className="text-[11px] text-slate-500 dark:text-slate-400">Rate ₹/sqft<input type="number" value={wRate} onChange={(e) => setWRate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white" /></label>
            </div>
            <label className="block text-[11px] text-slate-500 dark:text-slate-400">
              Wastage: {wWaste}%
              <input type="range" min={5} max={25} value={wWaste} onChange={(e) => setWWaste(e.target.value)} className="ml-2 w-40 align-middle accent-sky-500" />
            </label>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-sky-500/10 p-3 text-xs sm:grid-cols-5">
              <div><span className="text-slate-500 dark:text-slate-400">Front Area</span><p className="font-bold dark:text-white">{plyRes.frontAreaSqft} sqft</p></div>
              <div><span className="text-slate-500 dark:text-slate-400">Ply (8×4)</span><p className="font-bold dark:text-white">{plyRes.plySheets8x4} sheets</p></div>
              <div><span className="text-slate-500 dark:text-slate-400">Laminate</span><p className="font-bold dark:text-white">{plyRes.laminateSheets} sheets</p></div>
              <div><span className="text-slate-500 dark:text-slate-400">Edge Band</span><p className="font-bold dark:text-white">{plyRes.edgeBandMeters} m</p></div>
              <div><span className="text-slate-500 dark:text-slate-400">Est. Cost</span><p className="font-bold text-emerald-600 dark:text-emerald-400">{formatInr(plyRes.estimatedCost)}</p></div>
            </div>
            <button type="button" onClick={() => sendToQuote(plyRes.quoteItem)} className="flex items-center gap-1 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-600">
              <Plus className="h-3.5 w-3.5" /> Add to Quotation
            </button>
          </div>
        )}

        {calcMode === 'tile' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <label className="text-[11px] text-slate-500 dark:text-slate-400">L (ft)<input type="number" value={tLen} onChange={(e) => setTLen(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white" /></label>
              <label className="text-[11px] text-slate-500 dark:text-slate-400">W (ft)<input type="number" value={tWid} onChange={(e) => setTWid(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white" /></label>
              <label className="text-[11px] text-slate-500 dark:text-slate-400">Tile Size
                <select value={tSize} onChange={(e) => setTSize(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white">
                  <option value="2x2">2×2 ft</option>
                  <option value="2x4">2×4 ft</option>
                  <option value="4x2">4×2 ft</option>
                </select>
              </label>
              <label className="text-[11px] text-slate-500 dark:text-slate-400">Wastage %<input type="number" value={tWaste} onChange={(e) => setTWaste(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white" /></label>
              <label className="text-[11px] text-slate-500 dark:text-slate-400">Rate ₹/sqft<input type="number" value={tRate} onChange={(e) => setTRate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white" /></label>
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-sky-500/10 p-3 text-xs sm:grid-cols-5">
              <div><span className="text-slate-500 dark:text-slate-400">Area (+waste)</span><p className="font-bold dark:text-white">{tileRes.areaWithWastageSqft} sqft</p></div>
              <div><span className="text-slate-500 dark:text-slate-400">Tiles</span><p className="font-bold dark:text-white">{tileRes.tilesNeeded} pcs</p></div>
              <div><span className="text-slate-500 dark:text-slate-400">Boxes</span><p className="font-bold dark:text-white">{tileRes.boxesNeeded}</p></div>
              <div><span className="text-slate-500 dark:text-slate-400">Adhesive</span><p className="font-bold dark:text-white">{tileRes.adhesiveBags} bags</p></div>
              <div><span className="text-slate-500 dark:text-slate-400">Est. Cost</span><p className="font-bold text-emerald-600 dark:text-emerald-400">{formatInr(tileRes.estimatedCost)}</p></div>
            </div>
            <button type="button" onClick={() => sendToQuote(tileRes.quoteItem)} className="flex items-center gap-1 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-600">
              <Plus className="h-3.5 w-3.5" /> Add to Quotation
            </button>
          </div>
        )}
        {calcToast && <p className="mt-2 text-xs text-emerald-500">{calcToast}</p>}
      </div>

      {/* AI Room Design Preview & Visualizer */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
          <Palette className="h-4 w-4 text-sky-500" />
          AI Room Design Preview & Color Visualizer
        </h2>
        <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
          Client ke khali room ki photo upload karke wall color palette, false ceiling plan, warm lighting idea, ₹ budget range aur before/after tint preview card turant banayein.
        </p>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
          <select
            value={roomType}
            onChange={(e) => setRoomType(e.target.value)}
            className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-3"
          >
            <option>Living Room</option>
            <option>Master Bedroom</option>
            <option>Modular Kitchen</option>
            <option>Kids Bedroom</option>
            <option>Office / Shop</option>
            <option>Bathroom</option>
          </select>
          <select
            value={style}
            onChange={(e) => setStyle(e.target.value)}
            className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-3"
          >
            {ROOM_STYLES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select
            value={wallTone}
            onChange={(e) => setWallTone(e.target.value)}
            className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-3"
          >
            {WALL_TONES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => roomInputRef.current?.click()}
            className="flex items-center justify-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-2 text-xs font-semibold text-sky-700 dark:text-sky-300 sm:col-span-3"
          >
            <Upload className="h-3.5 w-3.5" />
            {roomPhoto ? 'Change Photo' : 'Upload Room Photo'}
          </button>
          <input
            ref={roomInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handlePickRoomPhoto(e.target.files?.[0])}
          />
          <input
            type="text"
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            placeholder="Optional client requirement (e.g. TV unit + fluted louvers, budget ₹1L)"
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-9"
          />
          <button
            type="button"
            onClick={() => void handleGeneratePreview()}
            disabled={!roomPhoto || previewLoading}
            className="flex items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-600 disabled:opacity-50 sm:col-span-3"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {previewLoading ? 'Designing...' : 'Generate Concept'}
          </button>
        </div>

        {previewError && (
          <p className="mt-2 text-xs text-rose-500">{previewError}</p>
        )}

        {roomPhoto && (
          <div className="mt-3 space-y-2">
            <div className="relative overflow-hidden rounded-xl border border-slate-300 dark:border-slate-700">
              <img
                src={roomPhoto.dataUrl}
                alt="Room preview"
                className="max-h-72 w-full object-cover"
              />
              {preview && (
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    clipPath: `inset(0 0 0 ${100 - comparePct}%)`,
                  }}
                >
                  <div
                    className="absolute inset-0"
                    style={{
                      backgroundColor: selectedHex || preview.tintHex,
                      opacity: preview.tintOpacity,
                      mixBlendMode: 'multiply',
                    }}
                  />
                  {preview.afterOverlaySvg && (
                    <div
                      className="absolute inset-0 w-full h-full opacity-85 [&>svg]:w-full [&>svg]:h-full [&>svg]:object-cover"
                      dangerouslySetInnerHTML={{ __html: preview.afterOverlaySvg }}
                    />
                  )}
                </div>
              )}
              {preview && (
                <div
                  className="pointer-events-none absolute inset-y-0 w-0.5 bg-sky-400 shadow"
                  style={{ left: `${100 - comparePct}%` }}
                />
              )}
              {preview && (
                <>
                  <span className="pointer-events-none absolute top-2 left-2 rounded bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">
                    Before
                  </span>
                  <span className="pointer-events-none absolute top-2 right-2 rounded bg-sky-600/85 px-2 py-0.5 text-[10px] font-semibold text-white">
                    After Ready Look
                  </span>
                </>
              )}
            </div>
            {preview && (
              <div className="flex items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                <span>Before</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={comparePct}
                  onChange={(e) => setComparePct(Number(e.target.value))}
                  className="flex-1 accent-sky-500"
                />
                <span>After Ready Look ({selectedHex || preview.tintHex})</span>
              </div>
            )}
          </div>
        )}

        {preview && (
          <div className="mt-4 space-y-3 rounded-xl border border-sky-500/30 bg-sky-500/5 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-sky-100">
                  {preview.styleTitle}
                </h3>
                <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  Est. Budget: {preview.estimatedBudgetInr}
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadConceptCard}
                className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Download className="h-3.5 w-3.5" /> Download Concept PNG
              </button>
            </div>
            <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
              {preview.overview}
            </p>

            {/* Interactive Swatches */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {preview.palette.map((sw, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSelectedHex(sw.hex)}
                  className={`rounded-xl border p-1.5 text-left transition ${
                    selectedHex === sw.hex
                      ? 'border-sky-500 ring-2 ring-sky-500/30'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div
                    className="h-9 w-full rounded-lg border border-black/10"
                    style={{ backgroundColor: sw.hex }}
                  />
                  <p className="mt-1 truncate text-[11px] font-bold text-slate-900 dark:text-white">
                    {sw.name}
                  </p>
                  <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                    {sw.finish} · {sw.usage}
                  </p>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
              <div className="rounded-lg bg-white/80 p-2.5 dark:bg-slate-900/70">
                <p className="font-bold text-sky-600 dark:text-sky-300">Ceiling Plan</p>
                <p className="mt-0.5 text-slate-700 dark:text-slate-300">{preview.ceilingPlan}</p>
              </div>
              <div className="rounded-lg bg-white/80 p-2.5 dark:bg-slate-900/70">
                <p className="font-bold text-sky-600 dark:text-sky-300">Lighting Plan</p>
                <p className="mt-0.5 text-slate-700 dark:text-slate-300">{preview.lightingPlan}</p>
              </div>
              <div className="rounded-lg bg-white/80 p-2.5 dark:bg-slate-900/70">
                <p className="font-bold text-sky-600 dark:text-sky-300">Flooring</p>
                <p className="mt-0.5 text-slate-700 dark:text-slate-300">{preview.flooringSuggestion}</p>
              </div>
            </div>

            {preview.checklist.length > 0 && (
              <ul className="list-disc space-y-0.5 pl-4 text-xs text-slate-700 dark:text-slate-300">
                {preview.checklist.map((c, idx) => (
                  <li key={idx}>{c}</li>
                ))}
              </ul>
            )}

            {preview.boqBreakdown && preview.boqBreakdown.length > 0 && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    Suggested Makeover BOQ ({preview.boqBreakdown.length} items)
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      preview.boqBreakdown?.forEach((b) =>
                        onAddEstimateToQuote({
                          title: b.title,
                          qty: b.qty,
                          unit: b.unit,
                          rate: b.rate,
                        })
                      );
                      setCalcToast('Added all makeover BOQ items to Quotation Builder!');
                      window.setTimeout(() => setCalcToast(null), 2600);
                    }}
                    className="flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                  >
                    <Plus className="h-3 w-3" /> Push BOQ to Quote
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-1 text-[11px] text-slate-700 dark:text-slate-200 sm:grid-cols-2">
                  {preview.boqBreakdown.map((b, idx) => (
                    <div key={idx} className="flex justify-between gap-2">
                      <span className="truncate">{b.title} ({b.qty} {b.unit})</span>
                      <span className="font-semibold shrink-0">{formatInr(b.qty * b.rate)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2D Room & Interior Floorplan Helper */}
      <RoomPlanner2D />
    </div>
  );
}
