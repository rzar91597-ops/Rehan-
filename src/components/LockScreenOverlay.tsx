import React, { useEffect, useState } from 'react';
import { LockOpen, Mic, MicOff, ShieldCheck } from 'lucide-react';
import { JarvisCore } from './JarvisCore';

interface LockScreenOverlayProps {
  isOpen: boolean;
  assistantName: string;
  status: 'idle' | 'connecting' | 'active' | 'error';
  isMuted: boolean;
  micLevel: number;
  aiLevel: number;
  voiceLockEnabled: boolean;
  isReconnecting: boolean;
  needsGesture: boolean;
  latestTranscript?: string;
  onToggleMute: () => void;
  onActivate: () => void;
  onUnlock: () => void;
}

export function LockScreenOverlay({
  isOpen,
  assistantName,
  status,
  isMuted,
  micLevel,
  aiLevel,
  voiceLockEnabled,
  isReconnecting,
  needsGesture,
  latestTranscript,
  onToggleMute,
  onActivate,
  onUnlock,
}: LockScreenOverlayProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!isOpen) return;
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 10000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  // Keep screen awake on OLED Lock-Screen HUD so pocket/desk voice stays continuously live
  useEffect(() => {
    if (!isOpen) return;
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    const acquire = async () => {
      if ('wakeLock' in navigator) {
        try {
          const s = await navigator.wakeLock.request('screen');
          if (!cancelled) sentinel = s;
          else await s.release();
        } catch {
          // Wake Lock unavailable
        }
      }
    };

    void acquire();
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        void acquire();
      }
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      if (sentinel) {
        void sentinel.release().catch(() => {});
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const timeString = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
  const dateString = now.toLocaleDateString([], {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  const statusLabel =
    status === 'active'
      ? aiLevel > 0.05
        ? `${assistantName} speaking`
        : isMuted
          ? 'Microphone muted'
          : 'Listening on Lock Screen'
      : needsGesture
        ? 'Tap Activate for mic permission'
        : isReconnecting || status === 'connecting'
          ? `Connecting to ${assistantName}...`
          : 'Standby · Tap core to speak';

  return (
    <div
      className="fixed inset-0 z-50 hud-circuit-bg text-cyan-50 flex flex-col items-center justify-between px-6 py-8 sm:py-12 select-none"
      role="dialog"
      aria-modal="true"
      aria-label={`${assistantName} Lock Screen`}
    >
      {/* Top Clock & Date */}
      <div className="text-center space-y-1 pt-2">
        <div className="font-display text-5xl sm:text-6xl font-semibold tracking-wider tabular-nums text-cyan-50">
          {timeString}
        </div>
        <div className="text-xs sm:text-sm font-mono tracking-widest uppercase text-cyan-300/75">
          {dateString}
        </div>
        {voiceLockEnabled && (
          <div className="pt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-cyan-300">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Voice Lock Active · Owner Only</span>
          </div>
        )}
      </div>

      {/* Central Reactive J.A.R.V.I.S Neural Core */}
      <div className="flex flex-col items-center space-y-5 max-w-md text-center">
        <JarvisCore
          size="xl"
          micLevel={micLevel}
          aiLevel={aiLevel}
          active={status === 'active'}
          assistantName={assistantName}
          label={status === 'active' ? assistantName : `Activate ${assistantName}`}
          onClick={status === 'active' ? onToggleMute : onActivate}
        />

        <div className="space-y-2">
          <p className="font-display text-lg font-medium tracking-wide text-cyan-200">
            {statusLabel}
          </p>
          {latestTranscript && (
            <p className="text-xs sm:text-sm text-cyan-100/70 line-clamp-2 px-4">
              {latestTranscript}
            </p>
          )}
        </div>
      </div>

      {/* Bottom Lock-Screen Controls */}
      <div className="flex items-center justify-center gap-3 pb-2">
        {status === 'active' ? (
          <button
            type="button"
            onClick={onToggleMute}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              isMuted
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                : 'border-sky-500/30 bg-sky-500/10 text-sky-200 hover:bg-sky-500/20'
            }`}
          >
            {isMuted ? (
              <>
                <MicOff className="w-4 h-4" />
                <span>Unmute</span>
              </>
            ) : (
              <>
                <Mic className="w-4 h-4" />
                <span>Mute</span>
              </>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={onActivate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
          >
            <Mic className="w-4 h-4" />
            <span>Activate Mic</span>
          </button>
        )}

        <button
          type="button"
          onClick={onUnlock}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-zinc-700 bg-zinc-900/90 hover:bg-zinc-800 text-zinc-200 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
        >
          <LockOpen className="w-4 h-4 text-sky-400" />
          <span>Unlock Screen</span>
        </button>
      </div>
    </div>
  );
}
