import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  MoreVertical,
  RefreshCw,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { loadOfflineQueue } from '../lib/offlineQueue';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({
  compact = false,
}) => {
  const { isInstallable, isInstalled, isIOS, browserKind, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  // Hide only when already running as an installed standalone app
  if (isInstalled) {
    return null;
  }

  const appUrl =
    typeof window !== 'undefined' ? window.location.origin : '';

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) return;
      return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // safe ignore
    }
  };

  const handleShareUrl = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Jarvis — Personal AI',
          text: 'Jarvis ko apne phone me install karne ke liye Chrome ya Safari me kholein:',
          url: appUrl,
        });
      } catch {
        // user cancelled
      }
    } else {
      await handleCopyUrl();
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title="Jarvis ko phone ya PC me App ki tarah install karein"
        className={`flex items-center justify-center gap-1.5 rounded-lg font-display font-medium tracking-wide transition-colors whitespace-nowrap shrink-0 ${
          isInstallable
            ? 'bg-sky-600 hover:bg-sky-500 text-white shadow-[0_0_12px_rgba(14,165,233,0.3)]'
            : 'border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300'
        } ${compact ? 'px-2.5 py-1.5 text-xs' : 'w-full px-3 py-2 text-xs'}`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{compact ? 'Install' : 'Install App'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#0B1220] border border-zinc-200 dark:border-sky-500/30 p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <img
                  src="/pwa-192x192.png?v=2"
                  alt="Jarvis App Icon"
                  className="w-10 h-10 rounded-xl border border-sky-500/30 shrink-0"
                />
                <div>
                  <h3 className="font-display text-sm font-bold text-zinc-900 dark:text-sky-100">
                    Jarvis App Install Karein
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Har Android, iPhone, iPad & PC par free
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close"
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {browserKind === 'in_app' && (
              <div className="rounded-xl bg-amber-500/15 border border-amber-500/35 p-3 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5" />
                  In-App Browser Detected
                </div>
                <p>
                  WhatsApp/Instagram ke andar se app install nahi hota. Upar <b>⋮ / Share</b> dabakar <b>&quot;Open in Chrome / Safari&quot;</b> karein, ya neeche se link copy karke browser me kholein.
                </p>
              </div>
            )}

            {(browserKind === 'ios_safari' || browserKind === 'ios_other' || isIOS) && (
              <div className="space-y-2.5 text-xs text-zinc-700 dark:text-zinc-200">
                <div className="font-semibold text-sky-600 dark:text-sky-300">
                  iPhone / iPad ke liye:
                </div>
                <ol className="space-y-2 list-decimal list-inside leading-relaxed">
                  <li>
                    Safari browser me neeche{' '}
                    <span className="inline-flex items-center gap-0.5 font-semibold">
                      <Share className="w-3 h-3" /> Share
                    </span>{' '}
                    button dabayein.
                  </li>
                  <li>
                    Neeche scroll karke <b>&quot;Add to Home Screen&quot;</b> par tap karein.
                  </li>
                  <li>
                    Upar right me <b>Add</b> dabayein — Jarvis aapki Home Screen par aa jayega!
                  </li>
                </ol>
              </div>
            )}

            {!isIOS && browserKind === 'samsung' && (
              <div className="space-y-2.5 text-xs text-zinc-700 dark:text-zinc-200">
                <div className="font-semibold text-sky-600 dark:text-sky-300">
                  Samsung Internet ke liye:
                </div>
                <ol className="space-y-2 list-decimal list-inside leading-relaxed">
                  <li>Neeche right me <b>≡ Menu</b> button dabayein.</li>
                  <li><b>&quot;Add page to&quot;</b> par tap karein.</li>
                  <li><b>&quot;Home screen&quot;</b> ya <b>&quot;Install app&quot;</b> chunein.</li>
                </ol>
              </div>
            )}

            {!isIOS && browserKind !== 'samsung' && browserKind !== 'in_app' && (
              <div className="space-y-2.5 text-xs text-zinc-700 dark:text-zinc-200">
                <div className="font-semibold text-sky-600 dark:text-sky-300">
                  Android (Chrome / Redmi / Vivo / Oppo / Realme / Edge):
                </div>
                <ol className="space-y-2 list-decimal list-inside leading-relaxed">
                  <li>
                    Browser ke upar right me{' '}
                    <span className="inline-flex items-center font-semibold">
                      <MoreVertical className="w-3.5 h-3.5" /> 3 dots Menu
                    </span>{' '}
                    par tap karein.
                  </li>
                  <li>
                    <b>&quot;Install app&quot;</b> ya <b>&quot;Add to Home screen&quot;</b> chunein.
                  </li>
                  <li>
                    <b>Install</b> dabayein — full-screen App icon phone me save ho jayega!
                  </li>
                </ol>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-200 dark:border-sky-500/20">
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-zinc-200 dark:border-sky-500/25 text-xs font-medium text-zinc-700 dark:text-sky-200 hover:bg-zinc-100 dark:hover:bg-sky-500/10"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Link Copied' : 'Copy Link'}
              </button>
              <button
                type="button"
                onClick={() => void handleShareUrl()}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-medium text-white"
              >
                <Share className="w-3.5 h-3.5" />
                Share Link
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineReadyPill: React.FC = () => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [swReady, setSwReady] = useState(false);

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then(() => setSwReady(true))
        .catch(() => {});
    }
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
        isOnline
          ? swReady
            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
            : 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300'
          : 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
      }`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          isOnline ? (swReady ? 'bg-emerald-500' : 'bg-sky-500') : 'bg-amber-500 animate-pulse'
        }`}
      />
      {isOnline
        ? swReady
          ? 'Offline Ready'
          : 'Online'
        : 'Offline Mode Active'}
    </span>
  );
};

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [queuedCount, setQueuedCount] = useState<number>(() =>
    loadOfflineQueue().length
  );
  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    const refreshQueue = () => setQueuedCount(loadOfflineQueue().length);
    const on = () => {
      setIsOnline(true);
      refreshQueue();
    };
    const off = () => {
      setIsOnline(false);
      refreshQueue();
    };
    const onSyncEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ syncing?: boolean }>).detail;
      if (typeof detail?.syncing === 'boolean') {
        setIsSyncing(detail.syncing);
      }
      refreshQueue();
    };

    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    window.addEventListener('storage', refreshQueue);
    window.addEventListener('jarvis_offline_queue_updated', refreshQueue);
    window.addEventListener('jarvis_offline_syncing', onSyncEvent);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
      window.removeEventListener('storage', refreshQueue);
      window.removeEventListener('jarvis_offline_queue_updated', refreshQueue);
      window.removeEventListener('jarvis_offline_syncing', onSyncEvent);
    };
  }, []);

  if (isOnline && queuedCount === 0 && !isSyncing) return null;

  if (isOnline && (isSyncing || queuedCount > 0)) {
    return (
      <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white shadow-md">
        <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" />
        <span>
          Online · Syncing {queuedCount} offline command{queuedCount === 1 ? '' : 's'}...
        </span>
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-md">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>
        Offline Mode
        {queuedCount > 0
          ? ` · ${queuedCount} queued (auto-sync on network)`
          : ' · Voice Lock, Hisab, Tasks, Notes & Tools ready'}
      </span>
    </div>
  );
};
