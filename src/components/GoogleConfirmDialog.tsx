import React from 'react';
import { Calendar, CheckSquare, Mail, ShieldAlert, X } from 'lucide-react';

export type PendingGoogleAction =
  | {
      id: string;
      kind: 'send_email';
      to: string;
      subject: string;
      body: string;
    }
  | {
      id: string;
      kind: 'schedule_calendar_event';
      summary: string;
      startIso: string;
      endIso: string;
      location?: string;
      description?: string;
    }
  | {
      id: string;
      kind: 'create_google_task';
      title: string;
      notes?: string;
      dueIso?: string;
    }
  | {
      id: string;
      kind: 'complete_google_task';
      taskId: string;
      title: string;
    };

interface GoogleConfirmDialogProps {
  action: PendingGoogleAction | null;
  isSubmitting: boolean;
  onConfirm: (action: PendingGoogleAction) => void;
  onCancel: () => void;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function GoogleConfirmDialog({
  action,
  isSubmitting,
  onConfirm,
  onCancel,
}: GoogleConfirmDialogProps) {
  if (!action) return null;

  const title =
    action.kind === 'send_email'
      ? 'Confirm sending Gmail message'
      : action.kind === 'schedule_calendar_event'
        ? 'Confirm creating Calendar event'
        : action.kind === 'create_google_task'
          ? 'Confirm adding Google Task'
          : 'Confirm completing Google Task';

  const Icon =
    action.kind === 'send_email'
      ? Mail
      : action.kind === 'schedule_calendar_event'
        ? Calendar
        : CheckSquare;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0E141D] border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Icon className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            aria-label="Cancel action"
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-xs">
          <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Review these details carefully. This action will update your Google account data.
            </span>
          </div>

          {action.kind === 'send_email' && (
            <div className="space-y-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 p-3.5">
              <div>
                <span className="text-zinc-500 dark:text-zinc-400">To: </span>
                <span className="font-medium text-zinc-900 dark:text-zinc-100">
                  {action.to}
                </span>
              </div>
              <div>
                <span className="text-zinc-500 dark:text-zinc-400">Subject: </span>
                <span className="font-medium text-zinc-900 dark:text-zinc-100">
                  {action.subject}
                </span>
              </div>
              <div className="pt-1 border-t border-zinc-200 dark:border-zinc-800 whitespace-pre-wrap text-zinc-700 dark:text-zinc-300 max-h-40 overflow-y-auto">
                {action.body}
              </div>
            </div>
          )}

          {action.kind === 'schedule_calendar_event' && (
            <div className="space-y-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 p-3.5">
              <div>
                <span className="text-zinc-500 dark:text-zinc-400">Event: </span>
                <span className="font-medium text-zinc-900 dark:text-zinc-100">
                  {action.summary}
                </span>
              </div>
              <div>
                <span className="text-zinc-500 dark:text-zinc-400">Starts: </span>
                <span className="tabular-nums text-zinc-800 dark:text-zinc-200">
                  {formatDateTime(action.startIso)}
                </span>
              </div>
              <div>
                <span className="text-zinc-500 dark:text-zinc-400">Ends: </span>
                <span className="tabular-nums text-zinc-800 dark:text-zinc-200">
                  {formatDateTime(action.endIso)}
                </span>
              </div>
              {action.location && (
                <div>
                  <span className="text-zinc-500 dark:text-zinc-400">Location: </span>
                  <span className="text-zinc-800 dark:text-zinc-200">
                    {action.location}
                  </span>
                </div>
              )}
              {action.description && (
                <div className="pt-1 border-t border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300">
                  {action.description}
                </div>
              )}
            </div>
          )}

          {action.kind === 'create_google_task' && (
            <div className="space-y-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 p-3.5">
              <div>
                <span className="text-zinc-500 dark:text-zinc-400">Task: </span>
                <span className="font-medium text-zinc-900 dark:text-zinc-100">
                  {action.title}
                </span>
              </div>
              {action.dueIso && (
                <div>
                  <span className="text-zinc-500 dark:text-zinc-400">Due: </span>
                  <span className="tabular-nums text-zinc-800 dark:text-zinc-200">
                    {formatDateTime(action.dueIso)}
                  </span>
                </div>
              )}
              {action.notes && (
                <div className="pt-1 border-t border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300">
                  {action.notes}
                </div>
              )}
            </div>
          )}

          {action.kind === 'complete_google_task' && (
            <div className="rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 p-3.5">
              Mark <span className="font-medium text-zinc-900 dark:text-zinc-100">&ldquo;{action.title}&rdquo;</span> as completed in Google Tasks?
            </div>
          )}
        </div>

        <div className="px-5 pb-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(action)}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium disabled:opacity-50"
          >
            {isSubmitting ? 'Applying...' : 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
}
