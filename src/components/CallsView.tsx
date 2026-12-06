import React, { useRef, useState } from 'react';
import {
  Phone,
  Plus,
  Trash2,
  Delete,
  Search,
  UserPlus,
  RefreshCw,
  LogOut,
  Smartphone,
  Upload,
} from 'lucide-react';
import {
  isContactPickerSupported,
  parseVCardContacts,
  pickDeviceContacts,
  type ImportedContactInput,
} from '../lib/googleContacts';
import type { CallLogItem, ContactItem } from '../types/assistant';

interface CallsViewProps {
  contacts: ContactItem[];
  callLogs: CallLogItem[];
  googleUser: { email: string; displayName: string } | null;
  needsGoogleAuth: boolean;
  isSyncingContacts: boolean;
  contactSyncStatus: { type: 'success' | 'error'; message: string } | null;
  onConnectGoogleContacts: () => void;
  onSyncGoogleContacts: () => void;
  onDisconnectGoogle: () => void;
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
}

const DIAL_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

export function sanitizeTel(phone: string): string {
  return phone.replace(/[^\d+]/g, '');
}

export function CallsView({
  contacts,
  callLogs,
  googleUser,
  needsGoogleAuth,
  isSyncingContacts,
  contactSyncStatus,
  onConnectGoogleContacts,
  onSyncGoogleContacts,
  onDisconnectGoogle,
  onImportContactsBulk,
  onReportContactError,
  onAddContact,
  onDeleteContact,
  onPlaceCall,
}: CallsViewProps) {
  const [dialNumber, setDialNumber] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Add contact form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newRelation, setNewRelation] = useState('Personal');

  const vcfInputRef = useRef<HTMLInputElement | null>(null);
  const devicePickerSupported = isContactPickerSupported();

  const handleDialSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeTel(dialNumber);
    if (!cleaned) return;
    const match = contacts.find((c) => sanitizeTel(c.phone) === cleaned);
    onPlaceCall(match?.name || dialNumber.trim(), cleaned, 'manual');
  };

  const handleSaveContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPhone.trim()) return;
    onAddContact(newName.trim(), newPhone.trim(), newRelation.trim() || 'Personal');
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

  const filteredContacts = contacts.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      c.relation.toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 bg-transparent">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Quick Keypad Dialer */}
          <section className="lg:col-span-5 p-5 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/25 hud-corners backdrop-blur-md space-y-4 h-fit">
            <div>
              <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Phone Dialer
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Dial directly or ask Jarvis in Chat or Voice: &ldquo;Call Mom&rdquo;.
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
                  onClick={() => setDialNumber((n) => (n.startsWith('+') ? n : `+${n}`))}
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
              </div>
            </form>
          </section>

          {/* Right: Contact Sync, Directory & Recent Calls */}
          <section className="lg:col-span-7 space-y-6">
            {/* Contacts Access & Sync Card */}
            <div className="p-5 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    Contact Access
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Connect Google Contacts or pick from your phonebook so Jarvis can dial anyone by name.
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
                        {isSyncingContacts ? 'Syncing...' : 'Sync Google Contacts'}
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
                      Connected account: <span className="text-zinc-800 dark:text-zinc-200 font-medium">{googleUser.email}</span>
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
                    Save or sync contacts so Jarvis can dial them by name on your command.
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

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search saved contacts..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
                />
              </div>

              {filteredContacts.length === 0 ? (
                <div className="py-8 text-center">
                  <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                    {contacts.length === 0
                      ? 'No contacts synced or saved yet'
                      : 'No matching contacts found'}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    Sign in with Google above, pick from your phonebook, or add a contact manually.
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

                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={`tel:${sanitizeTel(contact.phone)}`}
                          onClick={() =>
                            onPlaceCall(contact.name, contact.phone, 'manual', true)
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600/10 hover:bg-sky-600 text-sky-700 dark:text-sky-400 hover:text-white text-xs font-medium transition-colors"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>Call</span>
                        </a>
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

            {/* Recent Call Log */}
            <div className="p-5 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 space-y-3">
              <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Recent Calls
              </h3>
              {callLogs.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 py-3">
                  Calls initiated manually or by Jarvis will appear here.
                </p>
              ) : (
                <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80 max-h-[180px] overflow-y-auto">
                  {callLogs.slice(0, 12).map((log) => (
                    <div
                      key={log.id}
                      className="py-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">
                          {log.contactName}
                        </span>
                        <span className="mx-1.5 text-zinc-400">·</span>
                        <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                          {log.phone}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400 shrink-0 tabular-nums">
                        <span>{log.initiatedBy === 'jarvis' ? 'By Jarvis' : 'Dialed'}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {new Date(log.timestamp).toLocaleTimeString('en-US', {
                            hour: 'numeric',
                            minute: '2-digit',
                          })}
                        </span>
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
