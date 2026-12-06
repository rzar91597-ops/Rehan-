import type { VisionDetectedObject } from '../types/assistant';

export interface FrameVisionMetrics {
  brightnessPct: number;
  motionPct: number;
  edgeDensityPct: number;
  nextLumaBuffer: Uint8Array;
}

let analysisCanvas: HTMLCanvasElement | null = null;
function getAnalysisCanvas(width: number, height: number): HTMLCanvasElement {
  if (!analysisCanvas) {
    analysisCanvas = document.createElement('canvas');
  }
  analysisCanvas.width = width;
  analysisCanvas.height = height;
  return analysisCanvas;
}

/**
 * Computes real pixel-level brightness, spatial edge density (Sobel-like gradient),
 * and frame-to-frame motion percentage from a live <video> element.
 */
export function analyzeVideoFrameMetrics(
  videoEl: HTMLVideoElement,
  prevLumaBuffer: Uint8Array | null
): FrameVisionMetrics | null {
  if (videoEl.readyState < 2 || videoEl.videoWidth === 0 || videoEl.videoHeight === 0) {
    return null;
  }

  const w = 64;
  const h = 48;
  const canvas = getAnalysisCanvas(w, heightForAspect(w, videoEl.videoWidth, videoEl.videoHeight, h));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const pixelCount = canvas.width * canvas.height;
  const luma = new Uint8Array(pixelCount);

  let lumaSum = 0;
  let motionDiffCount = 0;

  for (let i = 0; i < pixelCount; i++) {
    const idx = i * 4;
    const y = Math.round(
      0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2]
    );
    luma[i] = y;
    lumaSum += y;
    if (prevLumaBuffer && prevLumaBuffer.length === pixelCount) {
      if (Math.abs(y - prevLumaBuffer[i]) > 18) {
        motionDiffCount += 1;
      }
    }
  }

  let edgeCount = 0;
  const cw = canvas.width;
  const ch = canvas.height;
  for (let row = 1; row < ch - 1; row++) {
    for (let col = 1; col < cw - 1; col++) {
      const p = row * cw + col;
      const gx = Math.abs(luma[p + 1] - luma[p - 1]);
      const gy = Math.abs(luma[p + cw] - luma[p - cw]);
      if (gx + gy > 42) {
        edgeCount += 1;
      }
    }
  }

  const brightnessPct = Math.round((lumaSum / (pixelCount * 255)) * 100);
  const motionPct =
    prevLumaBuffer && prevLumaBuffer.length === pixelCount
      ? Math.min(100, Math.round((motionDiffCount / pixelCount) * 100))
      : 0;
  const edgeDensityPct = Math.min(
    100,
    Math.round((edgeCount / Math.max(1, (cw - 2) * (ch - 2))) * 100)
  );

  return {
    brightnessPct,
    motionPct,
    edgeDensityPct,
    nextLumaBuffer: luma,
  };
}

function heightForAspect(
  targetW: number,
  srcW: number,
  srcH: number,
  fallbackH: number
): number {
  if (srcW <= 0 || srcH <= 0) return fallbackH;
  return Math.max(24, Math.min(72, Math.round((targetW * srcH) / srcW)));
}

export function captureJpegFrameFromVideo(
  videoEl: HTMLVideoElement,
  maxWidth = 960,
  quality = 0.82
): { base64: string; dataUrl: string; width: number; height: number } | null {
  if (videoEl.readyState < 2 || videoEl.videoWidth === 0 || videoEl.videoHeight === 0) {
    return null;
  }

  const scale = Math.min(1, maxWidth / videoEl.videoWidth);
  const w = Math.max(160, Math.round(videoEl.videoWidth * scale));
  const h = Math.max(120, Math.round(videoEl.videoHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(videoEl, 0, 0, w, h);
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
  return { base64, dataUrl, width: w, height: h };
}

export async function detectBarcodesInSource(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement
): Promise<string[]> {
  const win = window as Window & {
    BarcodeDetector?: new (opts?: { formats?: string[] }) => {
      detect: (
        img: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement
      ) => Promise<Array<{ rawValue?: string }>>;
    };
  };
  if (!win.BarcodeDetector) return [];

  try {
    const detector = new win.BarcodeDetector({
      formats: ['qr_code', 'ean_13', 'code_128', 'upc_a'],
    });
    const results = await detector.detect(source);
    return results
      .map((r) => r.rawValue?.trim() || '')
      .filter((val) => val.length > 0);
  } catch {
    return [];
  }
}

export function drawVisionDetectionsOverlay(
  canvas: HTMLCanvasElement,
  objects: VisionDetectedObject[],
  width: number,
  height: number
): void {
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, width, height);
  if (objects.length === 0) return;

  for (let i = 0; i < objects.length; i++) {
    const obj = objects[i];
    if (!Array.isArray(obj.box2d) || obj.box2d.length !== 4) continue;
    const [ymin, xmin, ymax, xmax] = obj.box2d;
    const x1 = Math.max(0, (xmin / 1000) * width);
    const y1 = Math.max(0, (ymin / 1000) * height);
    const boxW = Math.max(12, ((xmax - xmin) / 1000) * width);
    const boxH = Math.max(12, ((ymax - ymin) / 1000) * height);

    const stroke = i === 0 ? '#38bdf8' : '#22d3ee';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.strokeRect(x1, y1, boxW, boxH);

    // Corner reticles
    const tick = Math.min(14, boxW / 3, boxH / 3);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x1, y1 + tick);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x1 + tick, y1);
    ctx.moveTo(x1 + boxW - tick, y1);
    ctx.lineTo(x1 + boxW, y1);
    ctx.lineTo(x1 + boxW, y1 + tick);
    ctx.moveTo(x1, y1 + boxH - tick);
    ctx.lineTo(x1, y1 + boxH);
    ctx.lineTo(x1 + tick, y1 + boxH);
    ctx.moveTo(x1 + boxW - tick, y1 + boxH);
    ctx.lineTo(x1 + boxW, y1 + boxH);
    ctx.lineTo(x1 + boxW, y1 + boxH - tick);
    ctx.stroke();

    const confPct = Math.round(Math.max(0, Math.min(1, obj.confidence)) * 100);
    const labelText = `${obj.label} ${confPct}%`;
    ctx.font = '600 12px "JetBrains Mono", monospace';
    const textW = ctx.measureText(labelText).width;
    const labelX = Math.min(width - textW - 12, Math.max(2, x1));
    const labelY = y1 > 22 ? y1 - 22 : y1 + 2;

    ctx.fillStyle = 'rgba(2, 10, 20, 0.86)';
    ctx.fillRect(labelX, labelY, textW + 10, 20);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillText(labelText, labelX + 5, labelY + 14);
  }
}

export function isSafeExternalWebUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}
