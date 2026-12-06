export function slugifyFilename(title: string, fallback = 'jarvis-graphic'): string {
  const clean = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return clean || fallback;
}

export function svgToDataUrl(svg: string): string {
  const utf8Bytes = new TextEncoder().encode(svg);
  let binary = '';
  for (let i = 0; i < utf8Bytes.length; i++) {
    binary += String.fromCharCode(utf8Bytes[i]);
  }
  const base64 = btoa(binary);
  return `data:image/svg+xml;base64,${base64}`;
}

export async function rasterizeSvgToPng(
  svg: string,
  width: number,
  height: number,
  scale = 2
): Promise<string> {
  const safeW = Math.max(128, Math.min(2560, Math.round(width * scale)));
  const safeH = Math.max(128, Math.min(2560, Math.round(height * scale)));
  const svgUrl = svgToDataUrl(svg);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = safeW;
        canvas.height = safeH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas 2D context is unavailable.'));
          return;
        }
        ctx.clearRect(0, 0, safeW, safeH);
        ctx.drawImage(img, 0, 0, safeW, safeH);
        resolve(canvas.toDataURL('image/png'));
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Failed to render PNG.'));
      }
    };
    img.onerror = () => {
      reject(new Error('Could not decode SVG markup into PNG.'));
    };
    img.src = svgUrl;
  });
}

export function downloadSvgFile(svg: string, title: string): void {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slugifyFilename(title)}.svg`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadPngFile(pngDataUrl: string, title: string): void {
  const a = document.createElement('a');
  a.href = pngDataUrl;
  a.download = `${slugifyFilename(title)}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
