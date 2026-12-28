import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Delete,
  LogOut,
  MessageCircle,
  MessageSquare,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import {
  isContactPickerSupported,
  parseVCardContacts,
  pickDeviceContacts,
  type ImportedContactInput,
} from '../lib/googleContacts';
import type { PhoneBridgeStatus } from '../lib/phoneBridge';
import type { CallLogItem, ContactItem } from '../types/assistant';

interface CallsViewProps {
  contacts: ContactItem[];
  callLogs: CallLogItem[];
  googleUser: { email: string; displayName: string } | null;
  needsGoogleAuth: boolean;
  isSyncingContacts: boolean;
  isSyncingCallLog?: boolean;
  phoneBridgeStatus?: PhoneBridgeStatus;
  contactSyncStatus: { type: 'success' | 'error'; message: string } | null;
  onConnectGoogleContacts: () => void;
  onSyncGoogleContacts: () => void;
  onDisconnectGoogle: () => void;
  onSyncDeviceCallLogAndContacts?: () => void;
  onOpenPhoneAppSettings?: () => void;
  onImportContactsBulk: (items: ImportedContactInput[]) => number;
  onReportContactError: (message: string) => void;
  onAddContact: (name: string, phone: string, relation: string) => void;
  onDeleteContact: (id: string) => void;
  onPlaceCall: (
    contactName: string,
    phone: string,
    initiatedBy?: 'manual' | 'jarvis',
    skipAutoDial?: boolean
  ) => void;
  onSendMessage?: (
    contactName: string,
    phone: string,
    message: string,
    channel: 'whatsapp' | 'sms' | 'both'
  ) => Promise<string | void> | void;
}

const DIAL_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

export function sanitizeTel(phone: string): string {
  return phone.replace(/[^\d+]/g, '');
}

function formatCallDuration(seconds?: number): string {
  if (!seconds || seconds <= 0) return '';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs}s`;
}

function formatCallTimestamp(ts: number): string {
  const date = new Date(ts);
  const now = new Date();
  const sameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  const timeStr = date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  if (sameDay) return timeStr;
  return `${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · ${timeStr}`;
}

export function CallsView({
  contacts,
  callLogs,
  googleUser,
  needsGoogleAuth,
  isSyncingContacts,
  isSyncingCallLog = false,
  phoneBridgeStatus,
  contactSyncStatus,
  onConnectGoogleContacts,
  onSyncGoogleContacts,
  onDisconnectGoogle,
  onSyncDeviceCallLogAndContacts,
  onOpenPhoneAppSettings,
  onImportContactsBulk,
  onReportContactError,
  onAddContact,
  onDeleteContact,
  onPlaceCall,
  onSendMessage,
}: CallsViewProps) {
  const [dialNumber, setDialNumber] = useState('');
  const [dialMessage, setDialMessage] = useState('');
  const [showDialMessageBox, setShowDialMessageBox] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [callLogFilter, setCallLogFilter] = useState<
    'all' | 'missed' | 'incoming' | 'outgoing'
  >('all');

  // Inline Message Composer (works from Call Log or Contacts for WhatsApp, SMS, or Both)
  const [composerTarget, setComposerTarget] = useState<{
    name: string;
    phone: string;
    preferredChannel: 'whatsapp' | 'sms' | 'both';
  } | null>(null);
  const [composerMessage, setComposerMessage] = useState('');
  const [composerFeedback, setComposerFeedback] = useState<string | null>(null);
  const [isDispatchingMessage, setIsDispatchingMessage] = useState(false);

  // Add contact form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newRelation, setNewRelation] = useState('Personal');

  const vcfInputRef = useRef<HTMLInputElement | null>(null);
  const devicePickerSupported = isContactPickerSupported();
  const isNativeAndroid = Boolean(phoneBridgeStatus?.nativeSupported);

  const handleDialSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeTel(dialNumber);
    if (!cleaned) return;
    const match = contacts.find((c) => sanitizeTel(c.phone) === cleaned);
    onPlaceCall(match?.name || dialNumber.trim(), cleaned, 'manual');
  };

  const dispatchMessage = async (
    name: string,
    phone: string,
    text: string,
    channel: 'whatsapp' | 'sms' | 'both'
  ) => {
    if (!onSendMessage) return;
    setIsDispatchingMessage(true);
    try {
      const result = await onSendMessage(name, phone, text.trim(), channel);
      setComposerFeedback(
        typeof result === 'string' && result
          ? result
          : channel === 'both'
            ? `WhatsApp aur SMS dono dispatch ho gaye → ${name}`
            : `${channel === 'whatsapp' ? 'WhatsApp' : 'SMS'} ready → ${name}`
      );
      window.setTimeout(() => setComposerFeedback(null), 4000);
    } finally {
      setIsDispatchingMessage(false);
    }
  };

  const handleDialMessageSend = async (channel: 'whatsapp' | 'sms' | 'both') => {
    const cleaned = sanitizeTel(dialNumber);
    if (!cleaned) return;
    const match = contacts.find((c) => sanitizeTel(c.phone) === cleaned);
    const label = match?.name || dialNumber.trim();
    await dispatchMessage(label, cleaned, dialMessage, channel);
    if (dialMessage.trim()) {
      setDialMessage('');
    }
  };

  const openComposerFor = (
    name: string,
    phone: string,
    preferredChannel: 'whatsapp' | 'sms' | 'both'
  ) => {
    setComposerTarget({ name, phone, preferredChannel });
    setComposerFeedback(null);
  };

  const handleSaveContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPhone.trim()) return;
    onAddContact(
      newName.trim(),
      newPhone.trim(),
      newRelation.trim() || 'Personal'
    );
    setNewName('');
    setNewPhone('');
    setNewRelation('Personal');
    setShowAddForm(false);
  };

  const handleDevicePicker = async () => {
    try {
      const picked = await pickDeviceContacts();
      if (picked.length > 0) {
        onImportContactsBulk(picked);
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        onReportContactError(
          err instanceof Error
            ? err.message
            : 'Unable to access phone contacts.'
        );
      }
    }
  };

  const handleVcfChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseVCardContacts(text);
      if (parsed.length === 0) {
        onReportContactError('No phone numbers found in that vCard file.');
        return;
      }
      onImportContactsBulk(parsed);
    } catch {
      onReportContactError('Could not read the selected .vcf file.');
    }
  };

  const filteredContacts = useMemo(() => {
    return contacts.filter((c) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.relation.toLowerCase().includes(q)
      );
    });
  }, [contacts, searchQuery]);

  const filteredCallLogs = useMemo(() => {
    return callLogs.filter((log) => {
      if (callLogFilter !== 'all') {
        if (callLogFilter === 'missed' && log.callType !== 'missed') return false;
        if (callLogFilter === 'incoming' && log.callType !== 'incoming') return false;
        if (
          callLogFilter === 'outgoing' &&
          log.callType !== 'outgoing' &&
          log.initiatedBy !== 'manual' &&
          log.initiatedBy !== 'jarvis'
        ) {
          return false;
        }
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        log.contactName.toLowerCase().includes(q) ||
        log.phone.toLowerCase().includes(q)
      );
    });
  }, [callLogs, callLogFilter, searchQuery]);

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 bg-transparent">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Dialer Keypad (second on mobile, left on desktop) */}
          <section className="order-2 lg:order-1 lg:col-span-5 p-5 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/25 hud-corners backdrop-blur-md space-y-4 h-fit">
            <div>
              <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Phone Dialer & Messaging
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Direct call lagayein ya WhatsApp aur SMS dono se message bhejein. Voice: &ldquo;Last call pe wapas call lagao&rdquo;.
              </p>
            </div>

            <form onSubmit={handleDialSubmit} className="space-y-4">
              <div className="flex items-center gap-2">
                <input
                  type="tel"
                  value={dialNumber}
                  onChange={(e) => setDialNumber(e.target.value)}
                  placeholder="+91 98765 43210"
                  aria-label="Phone number"
                  className="flex-1 px-3.5 py-2.5 text-lg font-mono tabular-nums tracking-wide rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
                />
                {dialNumber && (
                  <button
                    type="button"
                    onClick={() => setDialNumber((n) => n.slice(0, -1))}
                    aria-label="Backspace"
                    className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  >
                    <Delete className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                {DIAL_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDialNumber((n) => `${n}${key}`)}
                    className="py-3 rounded-lg bg-zinc-50 dark:bg-[#070B11] hover:bg-zinc-100 dark:hover:bg-zinc-800/80 border border-zinc-200/80 dark:border-zinc-800 font-mono text-base font-medium text-zinc-900 dark:text-zinc-100 transition-colors"
                  >
                    {key}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setDialNumber((n) => (n.startsWith('+') ? n : `+${n}`))
                  }
                  className="px-4 py-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-sm font-mono text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  +
                </button>
                <button
                  type="submit"
                  disabled={!sanitizeTel(dialNumber)}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-sm font-medium disabled:opacity-40 transition-colors"
                >
                  <Phone className="w-4 h-4" />
                  <span>Place Call</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowDialMessageBox((v) => !v)}
                  disabled={!sanitizeTel(dialNumber)}
                  title="Send WhatsApp or SMS"
                  className="px-3 py-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors inline-flex items-center gap-1.5"
                >
                  <MessageSquare className="w-4 h-4 text-sky-500" />
                  <span>Msg</span>
                </button>
              </div>
            </form>

            {showDialMessageBox && sanitizeTel(dialNumber) && (
              <div className="pt-2 border-t border-zinc-200/80 dark:border-zinc-800 space-y-2.5">
                <textarea
                  rows={2}
                  value={dialMessage}
                  onChange={(e) => setDialMessage(e.target.value)}
                  placeholder={`Message for ${dialNumber.trim()}...`}
                  className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600 resize-none"
                />
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={isDispatchingMessage}
                    onClick={() => void handleDialMessageSend('whatsapp')}
                    className="inline-flex items-center justify-center gap-1 py-2 px-2 rounded-lg bg-emerald-600/15 hover:bg-emerald-600 text-emerald-700 dark:text-emerald-400 hover:text-white text-xs font-medium transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </button>
                  <button
                    type="button"
                    disabled={isDispatchingMessage}
                    onClick={() => void handleDialMessageSend('sms')}
                    className="inline-flex items-center justify-center gap-1 py-2 px-2 rounded-lg bg-sky-600/15 hover:bg-sky-600 text-sky-700 dark:text-sky-400 hover:text-white text-xs font-medium transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>SMS</span>
                  </button>
                  <button
                    type="button"
                    disabled={isDispatchingMessage}
                    onClick={() => void handleDialMessageSend('both')}
                    className="inline-flex items-center justify-center gap-1 py-2 px-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Both</span>
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Direct Phone Call Log, Quick Composer, Contacts (first on mobile, right on desktop) */}
          <section className="order-1 lg:order-2 lg:col-span-7 space-y-6">
            {/* Inline Message Composer Modal/Banner (WhatsApp + SMS + Both) */}
            {composerTarget && (
              <div className="p-4 rounded-xl bg-white dark:bg-[#09101B]/95 border border-sky-500/40 hud-corners space-y-3 shadow-lg">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      Message → {composerTarget.name}
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                      {composerTarget.phone}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setComposerTarget(null)}
                    aria-label="Close message composer"
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <textarea
                  rows={2}
                  value={composerMessage}
                  onChange={(e) => setComposerMessage(e.target.value)}
                  placeholder="Apna message likhein (WhatsApp, SMS, ya dono ek saath)..."
                  autoFocus
                  className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600 resize-none"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isDispatchingMessage}
                    onClick={() =>
                      void dispatchMessage(
                        composerTarget.name,
                        composerTarget.phone,
                        composerMessage,
                        'whatsapp'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600/15 hover:bg-emerald-600 text-emerald-700 dark:text-emerald-400 hover:text-white text-xs font-medium transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </button>
                  <button
                    type="button"
                    disabled={isDispatchingMessage}
                    onClick={() =>
                      void dispatchMessage(
                        composerTarget.name,
                        composerTarget.phone,
                        composerMessage,
                        'sms'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600/15 hover:bg-sky-600 text-sky-700 dark:text-sky-400 hover:text-white text-xs font-medium transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>SMS</span>
                  </button>
                  <button
                    type="button"
                    disabled={isDispatchingMessage}
                    onClick={() =>
                      void dispatchMessage(
                        composerTarget.name,
                        composerTarget.phone,
                        composerMessage,
                        'both'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Both (WA + SMS)</span>
                  </button>
                </div>
              </div>
            )}

            {composerFeedback && (
              <div className="px-4 py-2.5 rounded-lg bg-sky-600/10 border border-sky-500/30 text-xs text-sky-700 dark:text-sky-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{composerFeedback}</span>
              </div>
            )}

            {/* Direct Phone Call Log Card */}
            <div className="p-5 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-200/80 dark:border-zinc-800 pb-3">
                <div>
                  <h3 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    Phone Call Log ({callLogs.length})
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {isNativeAndroid
                      ? 'Call log se direct call lagayein ya WhatsApp/SMS bhejein.'
                      : 'Dialed history yahan dikhegi; Android APK me phone ka real Call Log auto-sync hota hai.'}
                  </p>
                </div>
                {onSyncDeviceCallLogAndContacts && (
                  <button
                    type="button"
                    onClick={onSyncDeviceCallLogAndContacts}
                    disabled={isSyncingCallLog}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-60 transition-colors w-fit"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isSyncingCallLog ? 'animate-spin' : ''}`}
                    />
                    <span>
                      {isSyncingCallLog
                        ? 'Syncing...'
                        : 'Sync Phone Call Log'}
                    </span>
                  </button>
                )}
              </div>

              {/* Native Android Permission Summary */}
              {isNativeAndroid && phoneBridgeStatus && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-600 dark:text-zinc-400">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-100 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800">
                    <ShieldCheck
                      className={`w-3 h-3 ${phoneBridgeStatus.readCallLog ? 'text-emerald-500' : 'text-amber-500'}`}
                    />
                    Call Log: {phoneBridgeStatus.readCallLog ? 'Allowed' : 'Tap Sync'}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-100 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800">
                    <PhoneCall
                      className={`w-3 h-3 ${phoneBridgeStatus.callPhone ? 'text-emerald-500' : 'text-amber-500'}`}
                    />
                    Direct Call: {phoneBridgeStatus.callPhone ? 'Ready' : 'Dialer'}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-100 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800">
                    <MessageSquare
                      className={`w-3 h-3 ${phoneBridgeStatus.sendSms ? 'text-emerald-500' : 'text-amber-500'}`}
                    />
                    Direct SMS: {phoneBridgeStatus.sendSms ? 'Ready' : 'Composer'}
                  </span>
                  {onOpenPhoneAppSettings &&
                    (!phoneBridgeStatus.readCallLog ||
                      !phoneBridgeStatus.callPhone ||
                      !phoneBridgeStatus.sendSms) && (
                      <button
                        type="button"
                        onClick={onOpenPhoneAppSettings}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-600 dark:text-amber-400 font-medium transition-colors"
                      >
                        <span>App Permissions</span>
                      </button>
                    )}
                </div>
              )}

              {/* Call Log Filter + Search */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="inline-flex items-center rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#070B11] p-0.5 w-fit">
                  {(
                    [
                      ['all', 'All'],
                      ['missed', 'Missed'],
                      ['incoming', 'Incoming'],
                      ['outgoing', 'Outgoing'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setCallLogFilter(val)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                        callLogFilter === val
                          ? 'bg-sky-600 text-white'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="relative flex-1 sm:max-w-[230px]">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search call log or contacts..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              {filteredCallLogs.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 py-4 text-center">
                  {callLogs.length === 0
                    ? isNativeAndroid
                      ? 'Upar "Sync Phone Call Log" tap karein taaki phone ke recent calls yahan dikhein aur direct call lage.'
                      : 'Calls initiated manually or by Jarvis will appear here.'
                    : 'No call log entries match the current filter.'}
                </p>
              ) : (
                <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80 max-h-[280px] overflow-y-auto">
                  {filteredCallLogs.slice(0, 30).map((log) => {
                    const CallIcon =
                      log.callType === 'missed'
                        ? PhoneMissed
                        : log.callType === 'incoming'
                          ? PhoneIncoming
                          : log.callType === 'outgoing'
                            ? PhoneOutgoing
                            : Phone;
                    const iconColor =
                      log.callType === 'missed'
                        ? 'text-red-500'
                        : log.callType === 'incoming'
                          ? 'text-emerald-500'
                          : 'text-sky-500';
                    const dur = formatCallDuration(log.durationSec);

                    return (
                      <div
                        key={log.id}
                        className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="mt-0.5 p-1.5 rounded-lg bg-zinc-100 dark:bg-[#070B11] border border-zinc-200/80 dark:border-zinc-800 shrink-0">
                            <CallIcon className={`w-3.5 h-3.5 ${iconColor}`} />
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                              {log.contactName}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 flex-wrap tabular-nums">
                              <span className="font-mono">{log.phone}</span>
                              <span aria-hidden="true">·</span>
                              <span>{formatCallTimestamp(log.timestamp)}</span>
                              {dur && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{dur}</span>
                                </>
                              )}
                              {log.initiatedBy === 'jarvis' && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-sky-600 dark:text-sky-400">
                                    By Jarvis
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 pl-8 sm:pl-0">
                          <button
                            type="button"
                            onClick={() =>
                              onPlaceCall(log.contactName, log.phone, 'manual')
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium transition-colors"
                          >
                            <Phone className="w-3 h-3" />
                            <span>Call</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              openComposerFor(log.contactName, log.phone, 'whatsapp')
                            }
                            title="WhatsApp message"
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-emerald-600/10 hover:bg-emerald-600 text-emerald-700 dark:text-emerald-400 hover:text-white text-xs font-medium transition-colors"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>WA</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              openComposerFor(log.contactName, log.phone, 'sms')
                            }
                            title="SMS / Both WhatsApp + SMS"
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium transition-colors"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>SMS</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Contacts Access & Sync Card */}
            <div className="p-5 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    Contact Access
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Connect Google Contacts or pick from your phonebook so Jarvis can dial or message anyone by name.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                {needsGoogleAuth ? (
                  <button
                    type="button"
                    onClick={onConnectGoogleContacts}
                    disabled={isSyncingContacts}
                    className="gsi-material-button inline-flex items-center gap-2.5 px-3.5 py-2 rounded-lg bg-white hover:bg-zinc-50 dark:bg-zinc-100 dark:hover:bg-white border border-zinc-300 text-zinc-800 text-xs font-medium shadow-xs transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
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
                    <span>
                      {isSyncingContacts
                        ? 'Connecting...'
                        : 'Sign in with Google'}
                    </span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={onSyncGoogleContacts}
                      disabled={isSyncingContacts}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${isSyncingContacts ? 'animate-spin' : ''}`}
                      />
                      <span>
                        {isSyncingContacts
                          ? 'Syncing...'
                          : 'Sync Google Contacts'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={onDisconnectGoogle}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign out</span>
                    </button>
                  </>
                )}

                {devicePickerSupported && (
                  <button
                    type="button"
                    onClick={handleDevicePicker}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Smartphone className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                    <span>Pick from Phonebook</span>
                  </button>
                )}

                <input
                  ref={vcfInputRef}
                  type="file"
                  accept=".vcf,.vcard,text/vcard"
                  onChange={handleVcfChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => vcfInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import .vcf</span>
                </button>
              </div>

              {(googleUser?.email || contactSyncStatus) && (
                <div className="pt-1 text-xs space-y-1">
                  {googleUser?.email && !needsGoogleAuth && (
                    <div className="text-zinc-500 dark:text-zinc-400">
                      Connected account:{' '}
                      <span className="text-zinc-800 dark:text-zinc-200 font-medium">
                        {googleUser.email}
                      </span>
                    </div>
                  )}
                  {contactSyncStatus && (
                    <div
                      className={
                        contactSyncStatus.type === 'error'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-sky-600 dark:text-sky-400'
                      }
                    >
                      {contactSyncStatus.message}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Contacts Directory Card */}
            <div className="p-5 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-200/80 dark:border-zinc-800 pb-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    Contacts ({contacts.length})
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Save or sync contacts for instant calling and WhatsApp / SMS messaging.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium whitespace-nowrap shrink-0 w-fit"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{showAddForm ? 'Cancel' : 'Add Contact'}</span>
                </button>
              </div>

              {showAddForm && (
                <form
                  onSubmit={handleSaveContact}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-3.5 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800"
                >
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Name (e.g. Mom, Rahul)"
                    required
                    className="sm:col-span-4 px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
                  />
                  <input
                    type="tel"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="Phone (+91...)"
                    required
                    className="sm:col-span-4 px-3 py-2 text-xs font-mono rounded-lg bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
                  />
                  <input
                    type="text"
                    value={newRelation}
                    onChange={(e) => setNewRelation(e.target.value)}
                    placeholder="Label (Family, Work)"
                    className="sm:col-span-2 px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-2 flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Save</span>
                  </button>
                </form>
              )}

              {filteredContacts.length === 0 ? (
                <div className="py-8 text-center">
                  <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                    {contacts.length === 0
                      ? 'No contacts synced or saved yet'
                      : 'No matching contacts found'}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    Sync Call Log/Phonebook above, sign in with Google, or add a contact manually.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80 max-h-[300px] overflow-y-auto">
                  {filteredContacts.map((contact) => (
                    <div
                      key={contact.id}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {contact.name}
                        </div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-2 flex-wrap">
                          <span className="font-mono tabular-nums">
                            {contact.phone}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{contact.relation}</span>
                          {contact.source && contact.source !== 'manual' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                {contact.source === 'google' ? 'Google' : 'Phone'}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onPlaceCall(contact.name, contact.phone, 'manual')
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600/10 hover:bg-sky-600 text-sky-700 dark:text-sky-400 hover:text-white text-xs font-medium transition-colors"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>Call</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openComposerFor(
                              contact.name,
                              contact.phone,
                              'whatsapp'
                            )
                          }
                          title="WhatsApp or SMS"
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium transition-colors"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Msg</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteContact(contact.id)}
                          aria-label={`Delete ${contact.name}`}
                          className="p-1.5 rounded text-zinc-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
