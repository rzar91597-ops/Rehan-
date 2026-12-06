import React from 'react';
import { ShieldAlert, X } from 'lucide-react';
import type { PendingPermissionPrompt } from '../types/assistant';

interface PermissionPromptDialogProps {
  prompt: PendingPermissionPrompt | null;
  onDecision: (decision: 'allow_once' | 'always_allow' | 'deny') => void;
}

export function PermissionPromptDialog({
  prompt,
  onDecision,
}: PermissionPromptDialogProps) {
  if (!prompt) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="permission-prompt-title"
      data-security-gate="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-sky-500/30 bg-white dark:bg-[#09101B] shadow-2xl hud-corners p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3
                id="permission-prompt-title"
                className="font-display text-sm font-semibold tracking-wide text-zinc-900 dark:text-sky-100"
              >
                Permission Required
              </h3>
              <p className="text-[11px] font-mono text-zinc-500 dark:text-sky-300/80">
                Policy: {prompt.permissionId}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onDecision('deny')}
            aria-label="Deny permission"
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-zinc-800 space-y-1">
          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            {prompt.actionLabel}
          </div>
          <div className="text-xs text-zinc-600 dark:text-zinc-400 break-words">
            {prompt.detail}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => onDecision('deny')}
            className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            Deny
          </button>
          <button
            type="button"
            onClick={() => onDecision('always_allow')}
            className="px-3.5 py-2 rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-xs font-medium text-sky-700 dark:text-sky-300 transition-colors"
          >
            Always Allow
          </button>
          <button
            type="button"
            onClick={() => onDecision('allow_once')}
            className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium transition-colors"
          >
            Allow Once
          </button>
        </div>
      </div>
    </div>
  );
}
