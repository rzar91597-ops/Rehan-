import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Maximize2,
  Trash2,
  X,
} from 'lucide-react';
import {
  downloadPngFile,
  downloadSvgFile,
  rasterizeSvgToPng,
  svgToDataUrl,
} from '../lib/svgToPng';
import type { GeneratedImageItem } from '../types/assistant';

interface GeneratedGraphicCardProps {
  item: GeneratedImageItem;
  onPngReady?: (id: string, pngDataUrl: string) => void;
  onDelete?: (id: string) => void;
}

export function GeneratedGraphicCard({
  item,
  onPngReady,
  onDelete,
}: GeneratedGraphicCardProps) {
  const [viewFormat, setViewFormat] = useState<'png' | 'svg'>('png');
  const [pngUrl, setPngUrl] = useState<string>(item.pngDataUrl || '');
  const [pngError, setPngError] = useState<string | null>(null);
  const [copiedSvg, setCopiedSvg] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  const svgDataUrl = useMemo(
    () => (item.svg ? svgToDataUrl(item.svg) : ''),
    [item.svg]
  );

  useEffect(() => {
    if (item.pngDataUrl) {
      setPngUrl(item.pngDataUrl);
      return;
    }
    if (!item.svg || item.isLoading || item.error) return;

    let cancelled = false;
    setPngError(null);
    void rasterizeSvgToPng(item.svg, item.width, item.height, 2)
      .then((dataUrl) => {
        if (cancelled) return;
        setPngUrl(dataUrl);
        onPngReady?.(item.id, dataUrl);
      })
      .catch((err) => {
        if (cancelled) return;
        setPngError(
          err instanceof Error ? err.message : 'PNG conversion unavailable'
        );
        setViewFormat('svg');
      });

    return () => {
      cancelled = true;
    };
  }, [item.id, item.svg, item.width, item.height, item.pngDataUrl, item.isLoading, item.error, onPngReady]);

  const activeSrc =
    viewFormat === 'png' && pngUrl ? pngUrl : svgDataUrl || pngUrl;
  const pngPxW = item.width * 2;
  const pngPxH = item.height * 2;

  const handleCopySvg = async () => {
    if (!item.svg) return;
    try {
      await navigator.clipboard.writeText(item.svg);
      setCopiedSvg(true);
      window.setTimeout(() => setCopiedSvg(false), 1800);
    } catch {
      // Clipboard restricted
    }
  };

  const handleDownloadPng = async () => {
    if (pngUrl) {
      downloadPngFile(pngUrl, item.title);
      return;
    }
    if (!item.svg) return;
    try {
      const generated = await rasterizeSvgToPng(
        item.svg,
        item.width,
        item.height,
        2
      );
      setPngUrl(generated);
      onPngReady?.(item.id, generated);
      downloadPngFile(generated, item.title);
    } catch {
      // Fallback handled by UI notice
    }
  };

  if (item.isLoading) {
    return (
      <div className="my-3 rounded-xl border border-zinc-200 dark:border-sky-500/25 bg-white dark:bg-[#09101B] overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-200/80 dark:border-sky-500/15 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100 truncate">
              {item.title || 'Generating SVG / PNG Graphic'}
            </div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
              Rendering vector artwork and HD PNG canvas...
            </div>
          </div>
        </div>
        <div
          className="w-full max-h-[360px] bg-zinc-100 dark:bg-[#050A12] animate-pulse flex items-center justify-center"
          style={{ aspectRatio: `${item.width} / ${item.height}` }}
        >
          <span className="text-xs font-mono text-zinc-400 dark:text-sky-300/60">
            Synthesizing SVG & PNG...
          </span>
        </div>
      </div>
    );
  }

  if (item.error) {
    return (
      <div className="my-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 p-3.5 text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
        <span>{item.error}</span>
        {onDelete && (
          <button
            type="button"
            onClick={() => onDelete(item.id)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-red-300 dark:border-red-800 text-xs font-medium hover:bg-red-100 dark:hover:bg-red-900/40 whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="my-3 rounded-xl border border-zinc-200 dark:border-sky-500/25 bg-white dark:bg-[#09101B] overflow-hidden">
        {/* Header Bar */}
        <div className="px-4 py-2.5 border-b border-zinc-200/80 dark:border-sky-500/15 flex items-center justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <h4 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100 truncate">
              {item.title}
            </h4>
            <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-zinc-500 dark:text-sky-300/70">
              <span>SVG Vector</span>
              <span aria-hidden="true">·</span>
              <span>
                PNG {pngPxW}×{pngPxH}
              </span>
              {item.style && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{item.style}</span>
                </>
              )}
            </div>
          </div>

          {/* Interactive Format Switcher */}
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-[#050A12] border border-zinc-200/70 dark:border-sky-500/20 shrink-0">
            <button
              type="button"
              onClick={() => setViewFormat('png')}
              disabled={!pngUrl}
              className={`px-2.5 py-1 text-[11px] font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                viewFormat === 'png'
                  ? 'bg-white dark:bg-sky-500/20 text-zinc-900 dark:text-sky-200 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200 disabled:opacity-40'
              }`}
            >
              PNG
            </button>
            <button
              type="button"
              onClick={() => setViewFormat('svg')}
              className={`px-2.5 py-1 text-[11px] font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                viewFormat === 'svg'
                  ? 'bg-white dark:bg-sky-500/20 text-zinc-900 dark:text-sky-200 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
              }`}
            >
              SVG
            </button>
          </div>
        </div>

        {/* Visual Viewport */}
        <div className="relative bg-zinc-100/70 dark:bg-[#04080F] flex items-center justify-center p-3 sm:p-4">
          {activeSrc ? (
            <img
              src={activeSrc}
              alt={item.title}
              referrerPolicy="no-referrer"
              className="max-h-[380px] w-auto max-w-full rounded-lg object-contain shadow-sm"
            />
          ) : (
            <div className="py-12 text-xs text-zinc-500">
              Preview unavailable
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsExpanded(true)}
            aria-label="Expand image preview"
            title="Expand preview"
            className="absolute top-3 right-3 p-2 rounded-lg bg-white/85 dark:bg-[#09101B]/85 border border-zinc-200/80 dark:border-sky-500/25 text-zinc-700 dark:text-sky-200 hover:bg-white dark:hover:bg-[#0D1726] transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {item.caption && (
          <div className="px-4 py-2 text-xs text-zinc-600 dark:text-zinc-400 border-t border-zinc-200/60 dark:border-sky-500/10">
            {item.caption}
          </div>
        )}

        {pngError && (
          <div className="px-4 py-1.5 text-[11px] text-amber-600 dark:text-amber-300 border-t border-zinc-200/60 dark:border-sky-500/10">
            Showing SVG vector preview ({pngError})
          </div>
        )}

        {/* Action Toolbar */}
        <div className="px-3 sm:px-4 py-2.5 border-t border-zinc-200/80 dark:border-sky-500/15 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => void handleDownloadPng()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PNG</span>
            </button>

            <button
              type="button"
              onClick={() => downloadSvgFile(item.svg, item.title)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-sky-500/30 bg-zinc-50 dark:bg-sky-500/10 hover:bg-zinc-100 dark:hover:bg-sky-500/20 text-zinc-800 dark:text-sky-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download SVG</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleCopySvg()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
            >
              {copiedSvg ? (
                <>
                  <Check className="w-3.5 h-3.5 text-sky-500" />
                  <span>Copied SVG</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy SVG</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowSource((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>{showSource ? 'Hide Code' : 'SVG Code'}</span>
            </button>

            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(item.id)}
                title="Delete SVG/PNG graphic"
                aria-label={`Delete ${item.title}`}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-zinc-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            )}
          </div>
        </div>

        {showSource && (
          <pre className="p-3.5 bg-zinc-950 text-zinc-200 text-[11px] font-mono overflow-x-auto max-h-64 border-t border-zinc-800">
            {item.svg}
          </pre>
        )}
      </div>

      {/* Fullscreen Preview Lightbox */}
      {isExpanded && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
          onClick={() => setIsExpanded(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[90vh] rounded-2xl border border-zinc-700 bg-[#09101B] text-zinc-100 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-display font-semibold truncate">
                  {item.title}
                </div>
                <div className="text-xs font-mono tabular-nums text-zinc-400">
                  {viewFormat.toUpperCase()} · {pngPxW}×{pngPxH}px
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleDownloadPng()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadSvgFile(item.svg, item.title)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-700 hover:bg-zinc-800 text-xs font-medium whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>SVG</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsExpanded(false)}
                  aria-label="Close expanded preview"
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-6 flex items-center justify-center bg-[#04080F]">
              {activeSrc && (
                <img
                  src={activeSrc}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  className="max-h-[72vh] w-auto max-w-full rounded-lg object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
