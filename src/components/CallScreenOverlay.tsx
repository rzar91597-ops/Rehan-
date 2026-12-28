import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Grid3X3,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  User,
  Volume2,
  X,
} from 'lucide-react';
import { isNativeCapacitorApp } from '../lib/apiBase';
import type { CallLogItem } from '../types/assistant';

interface CallScreenOverlayProps {
  call: CallLogItem | null;
  onClose: () => void;
  onRedial: (phone: string) => void;
}

const DTMF_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function sanitizeTel(phone: string): string {
  return phone.replace(/[^\d+]/g, '');
}

export function CallScreenOverlay({
  call,
  onClose,
  onRedial,
}: CallScreenOverlayProps) {
  const [elapsed, setElapsed] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(false);
  const [showKeypad, setShowKeypad] = useState(false);
  const [dtmfBuffer, setDtmfBuffer] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!call) {
      setElapsed(0);
      setMuted(false);
      setSpeaker(false);
      setShowKeypad(false);
      setDtmfBuffer('');
      return;
    }

    setElapsed(0);
    const id = window.setInterval(() => {
      setElapsed((s) => s + 1);
    }, 1000);

    return () => window.clearInterval(id);
  }, [call?.id]);

  if (!call) return null;

  const cleanPhone = sanitizeTel(call.phone);
  const initials = call.contactName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(call.phone);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Calling ${call.contactName}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#08101C]/95 border border-zinc-200 dark:border-sky-500/30 hud-corners backdrop-blur-md shadow-2xl overflow-hidden">
        {/* Top Bar */}
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {call.initiatedBy === 'jarvis' ? 'Jarvis Call Dispatch' : 'Outgoing Call'}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Minimize call screen"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Contact Identity & Timer */}
        <div className="px-6 pt-4 pb-6 flex flex-col items-center text-center space-y-3">
          <div className="w-20 h-20 rounded-full bg-sky-600/10 border border-sky-500/40 flex items-center justify-center">
            {initials ? (
              <span className="font-display text-2xl font-bold text-sky-600 dark:text-sky-400">
                {initials}
              </span>
            ) : (
              <User className="w-8 h-8 text-sky-600 dark:text-sky-400" />
            )}
          </div>

          <div className="space-y-1 max-w-full">
            <h2 className="font-display text-xl font-semibold text-zinc-900 dark:text-zinc-100 truncate px-2">
              {call.contactName}
            </h2>
            <div className="flex items-center justify-center gap-2 text-sm font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
              <span>{call.phone}</span>
              <button
                type="button"
                onClick={handleCopy}
                aria-label="Copy number"
                className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-sky-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          <div className="text-xs font-mono tabular-nums text-sky-600 dark:text-sky-400">
            Dialing phone · {formatElapsed(elapsed)}
          </div>
        </div>

        {/* Optional In-Call Keypad */}
        {showKeypad && (
          <div className="px-6 pb-4 space-y-2.5">
            {dtmfBuffer && (
              <div className="text-center font-mono text-sm tracking-widest text-zinc-800 dark:text-zinc-200 py-1 px-3 rounded-lg bg-zinc-100 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800">
                {dtmfBuffer}
              </div>
            )}
            <div className="grid grid-cols-3 gap-2">
              {DTMF_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDtmfBuffer((prev) => `${prev}${key}`)}
                  className="py-2.5 rounded-lg bg-zinc-50 dark:bg-[#0E141D] hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 font-mono text-sm font-medium text-zinc-900 dark:text-zinc-100 transition-colors"
                >
                  {key}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Controls Grid */}
        <div className="px-6 pb-5 grid grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className={`flex flex-col items-center justify-center gap-1.5 py-3 rounded-xl border text-xs font-medium transition-colors ${
              muted
                ? 'bg-sky-600/15 border-sky-500/40 text-sky-600 dark:text-sky-400'
                : 'bg-zinc-50 dark:bg-[#0E141D] border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{muted ? 'Unmute' : 'Mute'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowKeypad((k) => !k)}
            className={`flex flex-col items-center justify-center gap-1.5 py-3 rounded-xl border text-xs font-medium transition-colors ${
              showKeypad
                ? 'bg-sky-600/15 border-sky-500/40 text-sky-600 dark:text-sky-400'
                : 'bg-zinc-50 dark:bg-[#0E141D] border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            <Grid3X3 className="w-4 h-4" />
            <span>Keypad</span>
          </button>

          <button
            type="button"
            onClick={() => setSpeaker((s) => !s)}
            className={`flex flex-col items-center justify-center gap-1.5 py-3 rounded-xl border text-xs font-medium transition-colors ${
              speaker
                ? 'bg-sky-600/15 border-sky-500/40 text-sky-600 dark:text-sky-400'
                : 'bg-zinc-50 dark:bg-[#0E141D] border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            <Volume2 className="w-4 h-4" />
            <span>Speaker</span>
          </button>
        </div>

        {/* Bottom Primary Actions */}
        <div className="px-6 pb-6 flex items-center gap-3">
          {isNativeCapacitorApp() ? (
            <button
              type="button"
              onClick={() => onRedial(cleanPhone)}
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Phone className="w-4 h-4" />
              <span>Call on Phone</span>
            </button>
          ) : (
            <a
              href={`tel:${cleanPhone}`}
              target={typeof window !== 'undefined' && window.self !== window.top ? '_top' : undefined}
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Phone className="w-4 h-4" />
              <span>Call on Phone</span>
            </a>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="End call interface"
            className="px-5 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white inline-flex items-center justify-center gap-2 text-sm font-medium transition-colors shrink-0"
          >
            <PhoneOff className="w-4 h-4" />
            <span>End</span>
          </button>
        </div>
      </div>
    </div>
  );
}
