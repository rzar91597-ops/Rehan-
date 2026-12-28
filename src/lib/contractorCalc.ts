import type { QuotationLineItem } from '../types/assistant';

export interface CeilingCalcInput {
  lengthFt: number;
  widthFt: number;
  ratePerSqft: number;
}

export interface CeilingCalcResult {
  areaSqft: number;
  gypsumBoards: number;
  perimeterFt: number;
  channelsCount: number;
  puttyKg: number;
  estimatedCost: number;
  quoteItem: Omit<QuotationLineItem, 'id'>;
}

export function calcFalseCeiling(input: CeilingCalcInput): CeilingCalcResult {
  const l = Math.max(0, Number(input.lengthFt) || 0);
  const w = Math.max(0, Number(input.widthFt) || 0);
  const rate = Math.max(0, Number(input.ratePerSqft) || 0);
  const areaSqft = round2(l * w);
  const gypsumBoards = Math.ceil((areaSqft * 1.08) / 24); // 6x4ft = 24 sqft
  const perimeterFt = round2(2 * (l + w));
  const channelsCount = Math.ceil((areaSqft / 12) + perimeterFt / 10);
  const puttyKg = Math.ceil(areaSqft * 0.25);
  const estimatedCost = Math.round(areaSqft * rate);

  return {
    areaSqft,
    gypsumBoards,
    perimeterFt,
    channelsCount,
    puttyKg,
    estimatedCost,
    quoteItem: {
      title: 'False Ceiling (Gypsum / POP)',
      description: `${l}×${w} ft room (~${gypsumBoards} boards, channels & finishing)`,
      qty: areaSqft,
      unit: 'sqft',
      rate,
    },
  };
}

export interface PaintCalcInput {
  lengthFt: number;
  widthFt: number;
  heightFt: number;
  coats: number;
  deductSqft: number;
  ratePerSqft: number;
  includeCeiling: boolean;
}

export interface PaintCalcResult {
  wallAreaSqft: number;
  paintableSqft: number;
  puttyKg: number;
  primerLiters: number;
  paintLiters: number;
  estimatedCost: number;
  quoteItem: Omit<QuotationLineItem, 'id'>;
}

export function calcPainting(input: PaintCalcInput): PaintCalcResult {
  const l = Math.max(0, Number(input.lengthFt) || 0);
  const w = Math.max(0, Number(input.widthFt) || 0);
  const h = Math.max(0, Number(input.heightFt) || 0);
  const coats = Math.max(1, Math.min(4, Math.round(Number(input.coats) || 2)));
  const deduct = Math.max(0, Number(input.deductSqft) || 0);
  const rate = Math.max(0, Number(input.ratePerSqft) || 0);

  const wallAreaSqft = round2(2 * (l + w) * h + (input.includeCeiling ? l * w : 0));
  const paintableSqft = Math.max(0, round2(wallAreaSqft - deduct));
  const puttyKg = Math.ceil(paintableSqft / 12); // ~12 sqft/kg for 2 coats putty
  const primerLiters = round1(paintableSqft / 120);
  const paintLiters = round1((paintableSqft * coats) / 130);
  const estimatedCost = Math.round(paintableSqft * rate);

  return {
    wallAreaSqft,
    paintableSqft,
    puttyKg,
    primerLiters,
    paintLiters,
    estimatedCost,
    quoteItem: {
      title: `Interior Painting (${coats} coats)`,
      description: `Putty ${puttyKg}kg, Primer ${primerLiters}L, Emulsion ${paintLiters}L`,
      qty: paintableSqft,
      unit: 'sqft',
      rate,
    },
  };
}

export interface PlyCalcInput {
  widthFt: number;
  heightFt: number;
  depthFt: number;
  wastagePct: number;
  ratePerSqft: number;
  unitLabel: string;
}

export interface PlyCalcResult {
  frontAreaSqft: number;
  totalBoxAreaSqft: number;
  plySheets8x4: number;
  laminateSheets: number;
  edgeBandMeters: number;
  estimatedCost: number;
  quoteItem: Omit<QuotationLineItem, 'id'>;
}

export function calcPlywoodUnit(input: PlyCalcInput): PlyCalcResult {
  const w = Math.max(0, Number(input.widthFt) || 0);
  const h = Math.max(0, Number(input.heightFt) || 0);
  const d = Math.max(0, Number(input.depthFt) || 2);
  const wastage = Math.max(0, Math.min(35, Number(input.wastagePct) || 12));
  const rate = Math.max(0, Number(input.ratePerSqft) || 0);

  const frontAreaSqft = round2(w * h);
  // Box estimate: back + shutters + 2 sides + top/bottom + 2 internal shelves/partitions
  const rawCarcassSqft = frontAreaSqft * 2 + 2 * (h * d) + 4 * (w * d);
  const totalBoxAreaSqft = round2(rawCarcassSqft * (1 + wastage / 100));
  const plySheets8x4 = Math.ceil(totalBoxAreaSqft / 32);
  const laminateSheets = Math.ceil((frontAreaSqft * 1.65 * (1 + wastage / 100)) / 32);
  const edgeBandMeters = Math.ceil((w + h) * 3.2 * 0.3048 * 1.15);
  const estimatedCost = Math.round(frontAreaSqft * rate);

  return {
    frontAreaSqft,
    totalBoxAreaSqft,
    plySheets8x4,
    laminateSheets,
    edgeBandMeters,
    estimatedCost,
    quoteItem: {
      title: input.unitLabel || 'Modular Wardrobe / Woodwork',
      description: `${w}×${h}×${d} ft (~${plySheets8x4} ply sheets, ${laminateSheets} laminate)`,
      qty: frontAreaSqft,
      unit: 'sqft',
      rate,
    },
  };
}

export interface TileCalcInput {
  lengthFt: number;
  widthFt: number;
  tileWidthFt: number;
  tileHeightFt: number;
  wastagePct: number;
  tilesPerBox: number;
  ratePerSqft: number;
}

export interface TileCalcResult {
  areaSqft: number;
  areaWithWastageSqft: number;
  tilesNeeded: number;
  boxesNeeded: number;
  adhesiveBags: number;
  estimatedCost: number;
  quoteItem: Omit<QuotationLineItem, 'id'>;
}

export function calcTiles(input: TileCalcInput): TileCalcResult {
  const l = Math.max(0, Number(input.lengthFt) || 0);
  const w = Math.max(0, Number(input.widthFt) || 0);
  const tw = Math.max(0.5, Number(input.tileWidthFt) || 2);
  const th = Math.max(0.5, Number(input.tileHeightFt) || 2);
  const wastage = Math.max(0, Math.min(30, Number(input.wastagePct) || 10));
  const perBox = Math.max(1, Math.round(Number(input.tilesPerBox) || 4));
  const rate = Math.max(0, Number(input.ratePerSqft) || 0);

  const areaSqft = round2(l * w);
  const areaWithWastageSqft = round2(areaSqft * (1 + wastage / 100));
  const tileSqft = tw * th;
  const tilesNeeded = Math.ceil(areaWithWastageSqft / tileSqft);
  const boxesNeeded = Math.ceil(tilesNeeded / perBox);
  const adhesiveBags = Math.ceil(areaSqft / 40); // ~40 sqft per 20kg bag
  const estimatedCost = Math.round(areaWithWastageSqft * rate);

  return {
    areaSqft,
    areaWithWastageSqft,
    tilesNeeded,
    boxesNeeded,
    adhesiveBags,
    estimatedCost,
    quoteItem: {
      title: `Flooring / Tiles (${tw}×${th} ft)`,
      description: `${tilesNeeded} tiles (${boxesNeeded} boxes incl. ${wastage}% wastage)`,
      qty: areaWithWastageSqft,
      unit: 'sqft',
      rate,
    },
  };
}

export function calcQuoteTotals(
  items: QuotationLineItem[],
  discount: number,
  gstPercent: number
): {
  subtotal: number;
  discountApplied: number;
  taxableAmount: number;
  gstAmount: number;
  grandTotal: number;
} {
  const subtotal = round2(
    items.reduce((sum, it) => sum + (Number(it.qty) || 0) * (Number(it.rate) || 0), 0)
  );
  const discountApplied = Math.min(subtotal, Math.max(0, Number(discount) || 0));
  const taxableAmount = round2(subtotal - discountApplied);
  const safeGst = Math.max(0, Math.min(28, Number(gstPercent) || 0));
  const gstAmount = round2((taxableAmount * safeGst) / 100);
  const grandTotal = Math.round(taxableAmount + gstAmount);
  return { subtotal, discountApplied, taxableAmount, gstAmount, grandTotal };
}

export function formatInr(amount: number): string {
  const n = Number(amount) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);
}

export function formatWhatsAppPhone(raw?: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function escapeHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
