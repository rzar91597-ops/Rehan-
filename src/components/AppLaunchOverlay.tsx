import React, { useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  MapPin,
  MessageCircle,
  Play,
  Share2,
  ShoppingBag,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { shareViaSystemSheet } from '../lib/appConnector';
import type { AppCategory, PendingAppLaunch } from '../types/assistant';

interface AppLaunchOverlayProps {
  launch: PendingAppLaunch | null;
  onClose: () => void;
}

function getCategoryIcon(category: AppCategory) {
  if (category === 'communication') return MessageCircle;
  if (category === 'navigation') return MapPin;
  if (category === 'media') return Play;
  if (category === 'shopping') return ShoppingBag;
  if (category === 'google') return Sparkles;
  return Smartphone;
}

export function AppLaunchOverlay({ launch, onClose }: AppLaunchOverlayProps) {
  const [copied, setCopied] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);

  if (!launch) return null;

  const Icon = getCategoryIcon(launch.category);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(launch.shareText || launch.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked
    }
  };

  const handleNativeShare = async () => {
    const result = await shareViaSystemSheet({
      title: launch.shareTitle || launch.appName,
      text: launch.shareText || launch.detail,
    });
    if (result === 'shared') {
      setShareNote('Opened phone share sheet.');
    } else if (result === 'copied') {
      setShareNote('Copied text to clipboard.');
    } else {
      setShareNote('Share sheet is unavailable in this browser.');
    }
    setTimeout(() => setShareNote(null), 2500);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={launch.actionLabel}
      className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-[390px] z-50 rounded-2xl bg-white dark:bg-[#08101C]/95 border border-zinc-200 dark:border-sky-500/30 hud-corners backdrop-blur-md shadow-2xl overflow-hidden"
    >
      <div className="px-4 py-3 border-b border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-sky-600/10 border border-sky-500/30 flex items-center justify-center shrink-0">
            <Icon className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              {launch.actionLabel}
            </div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
              {launch.appName}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close app launch card"
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 space-y-3">
        <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed break-words bg-zinc-50 dark:bg-[#070B11] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl px-3 py-2.5 max-h-28 overflow-y-auto">
          {launch.detail}
        </p>

        {shareNote && (
          <div className="text-[11px] text-sky-600 dark:text-sky-400">
            {shareNote}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {launch.url && (
            <a
              href={launch.url}
              target={launch.isDirectProtocol ? undefined : '_blank'}
              rel={launch.isDirectProtocol ? undefined : 'noopener noreferrer'}
              onClick={onClose}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open {launch.appName}</span>
            </a>
          )}

          {launch.nativeUrl && launch.nativeUrl !== launch.url && (
            <a
              href={launch.nativeUrl}
              onClick={onClose}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-sky-500/35 bg-sky-600/10 hover:bg-sky-600/20 text-sky-700 dark:text-sky-300 text-xs font-medium transition-colors whitespace-nowrap"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Native App</span>
            </a>
          )}

          {launch.secondaryUrl && launch.secondaryLabel && (
            <a
              href={launch.secondaryUrl}
              onClick={onClose}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-sky-500/35 bg-sky-600/10 hover:bg-sky-600/20 text-sky-700 dark:text-sky-300 text-xs font-medium transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>{launch.secondaryLabel}</span>
            </a>
          )}

          {launch.shareText && (
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label="Copy details"
            className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-sky-500" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
