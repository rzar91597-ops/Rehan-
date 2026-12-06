import React, { useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Maximize2,
  Minimize2,
  Monitor,
  MonitorOff,
  Scan,
  X,
} from 'lucide-react';
import type { ScreenTargetHint } from '../types/assistant';
import type { ScreenShareResolution } from '../hooks/useScreenShare';

interface ScreenControlOverlayProps {
  isSharing: boolean;
  stream: MediaStream | null;
  displaySurface: string | null;
  resolution: ScreenShareResolution | null;
  targetHint: ScreenTargetHint | null;
  onDismissHint: () => void;
  onInspectScreen: () => void;
  onStopSharing: () => void;
}

export function ScreenControlOverlay({
  isSharing,
  stream,
  displaySurface,
  resolution,
  targetHint,
  onDismissHint,
  onInspectScreen,
  onStopSharing,
}: ScreenControlOverlayProps) {
  const [minimized, setMinimized] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = previewVideoRef.current;
    if (!el) return;
    if (isSharing && stream) {
      el.srcObject = stream;
      void el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [isSharing, stream, minimized, expanded]);

  const surfaceLabel =
    displaySurface === 'monitor'
      ? 'Full Screen'
      : displaySurface === 'window'
        ? 'App Window'
        : displaySurface === 'browser'
          ? 'Browser Tab'
          : 'Shared Screen';

  return (
    <div data-screen-overlay="true">
      {/* Live In-App DOM Reticle when Jarvis clicks/types/scrolls inside workspace */}
      {targetHint && targetHint.mode === 'dom' && (
        <div
          className="fixed z-50 pointer-events-none transition-all duration-150"
          style={{
            left: `${Math.max(4, Math.min(96, targetHint.xPct))}%`,
            top: `${Math.max(4, Math.min(94, targetHint.yPct))}%`,
            transform: 'translate(-50%, -50%)',
          }}
        >
          <div className="relative flex items-center justify-center">
            <div className="w-10 h-10 rounded-full border-2 border-sky-400 bg-sky-500/15 animate-ping absolute" />
            <div className="w-8 h-8 rounded-full border-2 border-sky-400 bg-sky-500/20 flex items-center justify-center shadow-lg">
              <Crosshair className="w-4 h-4 text-sky-300" />
            </div>
            <div className="absolute top-10 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-md bg-[#060B14]/95 border border-sky-400/50 text-[11px] font-medium text-sky-100 whitespace-nowrap shadow-lg">
              {targetHint.label}
            </div>
          </div>
        </div>
      )}

      {/* Floating Shared Screen Monitor Card */}
      {isSharing && (
        <div
          className={`fixed z-40 right-4 bottom-24 sm:bottom-6 rounded-xl border border-zinc-200 dark:border-sky-500/35 bg-white/95 dark:bg-[#08101C]/95 backdrop-blur-md shadow-2xl overflow-hidden transition-all ${
            expanded
              ? 'w-[min(92vw,520px)]'
              : minimized
                ? 'w-64'
                : 'w-72 sm:w-80'
          }`}
        >
          <div className="px-3 py-2 border-b border-zinc-200 dark:border-sky-500/20 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 text-xs">
              <Monitor className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span className="font-display font-semibold text-zinc-900 dark:text-sky-100 truncate">
                {surfaceLabel}
              </span>
              {resolution && (
                <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                  · {resolution.width}×{resolution.height}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {!minimized && (
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  aria-label={expanded ? 'Compact monitor' : 'Expand monitor'}
                  title={expanded ? 'Compact monitor' : 'Expand monitor'}
                  className="p-1 rounded text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-sky-200 hover:bg-zinc-100 dark:hover:bg-sky-500/10 transition-colors"
                >
                  {expanded ? (
                    <Minimize2 className="w-3.5 h-3.5" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => setMinimized((v) => !v)}
                aria-label={minimized ? 'Show preview' : 'Minimize preview'}
                className="px-1.5 py-0.5 rounded text-[11px] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-sky-500/10 transition-colors whitespace-nowrap"
              >
                {minimized ? 'Show' : 'Hide'}
              </button>
            </div>
          </div>

          {!minimized && (
            <div className="relative aspect-video bg-zinc-950 overflow-hidden">
              <video
                ref={previewVideoRef}
                playsInline
                muted
                autoPlay
                className="w-full h-full object-contain"
              />

              {/* Guided Target Marker for External Shared Screens */}
              {targetHint && targetHint.mode === 'shared_screen' && (
                <div
                  className="absolute pointer-events-none"
                  style={{
                    left: `${Math.max(4, Math.min(96, targetHint.xPct))}%`,
                    top: `${Math.max(6, Math.min(94, targetHint.yPct))}%`,
                    transform: 'translate(-50%, -50%)',
                  }}
                >
                  <div className="w-8 h-8 rounded-full border-2 border-amber-400 bg-amber-400/20 flex items-center justify-center shadow-lg">
                    <Crosshair className="w-4 h-4 text-amber-300" />
                  </div>
                </div>
              )}
            </div>
          )}

          {targetHint && targetHint.mode === 'shared_screen' && (
            <div className="px-3 py-2 border-t border-amber-500/30 bg-amber-500/10 flex items-start justify-between gap-2 text-xs text-amber-800 dark:text-amber-200">
              <div className="min-w-0">
                <div className="font-semibold truncate">{targetHint.label}</div>
                <div className="text-[11px] opacity-90">{targetHint.instruction}</div>
              </div>
              <button
                type="button"
                onClick={onDismissHint}
                aria-label="Dismiss target hint"
                className="p-0.5 rounded hover:bg-amber-500/20 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="px-3 py-2 border-t border-zinc-200 dark:border-sky-500/20 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onInspectScreen}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Scan className="w-3.5 h-3.5" />
              <span>Analyze Screen</span>
            </button>

            <button
              type="button"
              onClick={onStopSharing}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-300 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <MonitorOff className="w-3.5 h-3.5" />
              <span>Stop Share</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
