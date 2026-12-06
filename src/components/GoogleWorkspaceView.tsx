import React, { useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ExternalLink,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  Send,
  Users,
} from 'lucide-react';
import type {
  GoogleCalendarEvent,
  GoogleEmailSummary,
  GoogleTaskEntry,
} from '../lib/googleWorkspace';
import type { PendingGoogleAction } from './GoogleConfirmDialog';

interface GoogleWorkspaceViewProps {
  googleUser: { email: string; displayName: string } | null;
  needsGoogleAuth: boolean;
  isSyncing: boolean;
  syncStatus: { type: 'success' | 'error'; message: string } | null;
  events: GoogleCalendarEvent[];
  emails: GoogleEmailSummary[];
  googleTasks: GoogleTaskEntry[];
  contactsCount: number;
  onConnectGoogle: () => void;
  onSyncAll: () => void;
  onDisconnectGoogle: () => void;
  onRequestAction: (action: PendingGoogleAction) => void;
  onOpenCalls: () => void;
}

function formatEventTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function GoogleWorkspaceView({
  googleUser,
  needsGoogleAuth,
  isSyncing,
  syncStatus,
  events,
  emails,
  googleTasks,
  contactsCount,
  onConnectGoogle,
  onSyncAll,
  onDisconnectGoogle,
  onRequestAction,
  onOpenCalls,
}: GoogleWorkspaceViewProps) {
  const [showCompose, setShowCompose] = useState(false);
  const [mailTo, setMailTo] = useState('');
  const [mailSubject, setMailSubject] = useState('');
  const [mailBody, setMailBody] = useState('');

  const [showNewEvent, setShowNewEvent] = useState(false);
  const [evSummary, setEvSummary] = useState('');
  const [evDate, setEvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evTime, setEvTime] = useState('10:00');
  const [evLocation, setEvLocation] = useState('');

  const [newTaskTitle, setNewTaskTitle] = useState('');

  const handleComposeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mailTo.trim() || !mailSubject.trim() || !mailBody.trim()) return;
    onRequestAction({
      id: crypto.randomUUID(),
      kind: 'send_email',
      to: mailTo.trim(),
      subject: mailSubject.trim(),
      body: mailBody.trim(),
    });
    setShowCompose(false);
    setMailTo('');
    setMailSubject('');
    setMailBody('');
  };

  const handleNewEventSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evSummary.trim() || !evDate || !evTime) return;
    const start = new Date(`${evDate}T${evTime}:00`);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    onRequestAction({
      id: crypto.randomUUID(),
      kind: 'schedule_calendar_event',
      summary: evSummary.trim(),
      startIso: start.toISOString(),
      endIso: end.toISOString(),
      location: evLocation.trim() || undefined,
    });
    setShowNewEvent(false);
    setEvSummary('');
    setEvLocation('');
  };

  const handleAddGoogleTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    onRequestAction({
      id: crypto.randomUUID(),
      kind: 'create_google_task',
      title: newTaskTitle.trim(),
    });
    setNewTaskTitle('');
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 bg-transparent">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Connection Card */}
        <section className="p-5 sm:p-6 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/25 hud-corners backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              Google Account Integration
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xl leading-relaxed">
              {needsGoogleAuth
                ? 'Connect your Google account so Jarvis can check your Calendar events, read and send Gmail, sync Google Tasks, and dial your Google Contacts.'
                : `Connected as ${googleUser?.email || googleUser?.displayName || 'Google User'}. Jarvis has live access to your synced Calendar, Gmail, Tasks, and Contacts.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {needsGoogleAuth ? (
              <button
                type="button"
                onClick={onConnectGoogle}
                disabled={isSyncing}
                className="gsi-material-button inline-flex items-center gap-2.5 px-4 py-2.5 rounded-lg bg-white hover:bg-zinc-50 dark:bg-zinc-100 dark:hover:bg-white border border-zinc-300 text-zinc-800 text-xs font-medium shadow-xs transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <svg
                  version="1.1"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 48 48"
                  className="w-4 h-4 shrink-0"
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                  <path fill="none" d="M0 0h48v48H0z" />
                </svg>
                <span>{isSyncing ? 'Connecting...' : 'Sign in with Google'}</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onSyncAll}
                  disabled={isSyncing}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>{isSyncing ? 'Syncing...' : 'Refresh All'}</span>
                </button>
                <button
                  type="button"
                  onClick={onDisconnectGoogle}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign out</span>
                </button>
              </>
            )}
          </div>
        </section>

        {syncStatus && (
          <div
            className={`px-4 py-2.5 rounded-xl border text-xs ${
              syncStatus.type === 'error'
                ? 'border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                : 'border-sky-500/30 bg-sky-600/10 text-sky-700 dark:text-sky-300'
            }`}
          >
            {syncStatus.message}
          </div>
        )}

        {/* Quick Summary Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-4 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20">
            <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <Calendar className="w-3.5 h-3.5 text-sky-500" />
              <span>Upcoming Events</span>
            </div>
            <div className="mt-1.5 font-display text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
              {events.length}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20">
            <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <Mail className="w-3.5 h-3.5 text-sky-500" />
              <span>Recent Inbox</span>
            </div>
            <div className="mt-1.5 font-display text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
              {emails.length}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20">
            <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <CheckCircle2 className="w-3.5 h-3.5 text-sky-500" />
              <span>Google Tasks</span>
            </div>
            <div className="mt-1.5 font-display text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
              {googleTasks.length}
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenCalls}
            className="text-left p-4 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 hover:border-sky-500/50 transition-colors"
          >
            <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <Users className="w-3.5 h-3.5 text-sky-500" />
              <span>Synced Contacts</span>
            </div>
            <div className="mt-1.5 font-display text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
              {contactsCount}
            </div>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Calendar & Google Tasks */}
          <div className="lg:col-span-6 space-y-6">
            {/* Google Calendar */}
            <section className="p-5 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800 pb-3">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-sky-500" />
                  <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Google Calendar
                  </h3>
                </div>
                {!needsGoogleAuth && (
                  <button
                    type="button"
                    onClick={() => setShowNewEvent((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{showNewEvent ? 'Cancel' : 'New Event'}</span>
                  </button>
                )}
              </div>

              {showNewEvent && (
                <form
                  onSubmit={handleNewEventSubmit}
                  className="p-3.5 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 space-y-2.5"
                >
                  <input
                    type="text"
                    value={evSummary}
                    onChange={(e) => setEvSummary(e.target.value)}
                    placeholder="Event title (e.g. Project Sync)"
                    required
                    className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={evDate}
                      onChange={(e) => setEvDate(e.target.value)}
                      required
                      className="px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
                    />
                    <input
                      type="time"
                      value={evTime}
                      onChange={(e) => setEvTime(e.target.value)}
                      required
                      className="px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
                    />
                  </div>
                  <input
                    type="text"
                    value={evLocation}
                    onChange={(e) => setEvLocation(e.target.value)}
                    placeholder="Location or Meet link (optional)"
                    className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
                  />
                  <button
                    type="submit"
                    className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium"
                  >
                    Review & Schedule
                  </button>
                </form>
              )}

              {events.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 py-4">
                  {needsGoogleAuth
                    ? 'Sign in with Google above to view your upcoming Calendar schedule.'
                    : 'No upcoming events found on your primary calendar.'}
                </p>
              ) : (
                <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80 max-h-[260px] overflow-y-auto">
                  {events.map((ev) => (
                    <div key={ev.id} className="py-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {ev.summary}
                        </div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
                          {formatEventTime(ev.start)}
                          {ev.location ? ` · ${ev.location}` : ''}
                        </div>
                      </div>
                      {ev.htmlLink && (
                        <a
                          href={ev.htmlLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Open in Google Calendar"
                          className="p-1 text-zinc-400 hover:text-sky-500 shrink-0"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Google Tasks */}
            <section className="p-5 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 space-y-4">
              <div className="flex items-center gap-2 border-b border-zinc-200/80 dark:border-zinc-800 pb-3">
                <CheckCircle2 className="w-4 h-4 text-sky-500" />
                <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Google Tasks
                </h3>
              </div>

              {!needsGoogleAuth && (
                <form onSubmit={handleAddGoogleTask} className="flex gap-2">
                  <input
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="Add to Google Tasks..."
                    className="flex-1 px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
                  />
                  <button
                    type="submit"
                    disabled={!newTaskTitle.trim()}
                    className="px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium disabled:opacity-40"
                  >
                    Add
                  </button>
                </form>
              )}

              {googleTasks.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 py-3">
                  {needsGoogleAuth
                    ? 'Sign in with Google above to sync your Google Tasks.'
                    : 'No open tasks in your default Google Tasks list.'}
                </p>
              ) : (
                <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80 max-h-[220px] overflow-y-auto">
                  {googleTasks.map((t) => (
                    <div key={t.id} className="py-2.5 flex items-center justify-between gap-3">
                      <span className="text-sm text-zinc-900 dark:text-zinc-100 truncate">
                        {t.title}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onRequestAction({
                            id: crypto.randomUUID(),
                            kind: 'complete_google_task',
                            taskId: t.id,
                            title: t.title,
                          })
                        }
                        className="text-xs text-sky-600 dark:text-sky-400 hover:underline shrink-0"
                      >
                        Mark Done
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right: Gmail Inbox & Compose */}
          <section className="lg:col-span-6 p-5 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 space-y-4 h-fit">
            <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-sky-500" />
                <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Gmail Inbox
                </h3>
              </div>
              {!needsGoogleAuth && (
                <button
                  type="button"
                  onClick={() => setShowCompose((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{showCompose ? 'Cancel' : 'Compose'}</span>
                </button>
              )}
            </div>

            {showCompose && (
              <form
                onSubmit={handleComposeSubmit}
                className="p-3.5 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 space-y-2.5"
              >
                <input
                  type="email"
                  value={mailTo}
                  onChange={(e) => setMailTo(e.target.value)}
                  placeholder="Recipient email"
                  required
                  className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
                />
                <input
                  type="text"
                  value={mailSubject}
                  onChange={(e) => setMailSubject(e.target.value)}
                  placeholder="Subject"
                  required
                  className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
                />
                <textarea
                  rows={3}
                  value={mailBody}
                  onChange={(e) => setMailBody(e.target.value)}
                  placeholder="Write your email message..."
                  required
                  className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100 resize-none focus:outline-none focus:border-sky-600"
                />
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium"
                >
                  Review & Send
                </button>
              </form>
            )}

            {emails.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 py-6">
                {needsGoogleAuth
                  ? 'Sign in with Google above so Jarvis can check your latest Gmail messages.'
                  : 'No recent inbox emails loaded yet.'}
              </p>
            ) : (
              <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80 max-h-[500px] overflow-y-auto">
                {emails.map((email) => (
                  <div key={email.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm truncate ${
                          email.unread
                            ? 'font-semibold text-zinc-900 dark:text-zinc-100'
                            : 'font-medium text-zinc-800 dark:text-zinc-200'
                        }`}
                      >
                        {email.subject}
                      </span>
                      {email.unread && (
                        <span className="text-[11px] font-medium text-sky-600 dark:text-sky-400 shrink-0">
                          Unread
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                      {email.from}
                    </div>
                    {email.snippet && (
                      <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                        {email.snippet}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
