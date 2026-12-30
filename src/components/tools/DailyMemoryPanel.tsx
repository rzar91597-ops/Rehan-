import React, { useEffect, useMemo, useState } from 'react';
import {
  Cake,
  Calculator,
  Gift,
  KeyRound,
  Mic,
  Phone,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  Volume2,
} from 'lucide-react';
import { apiFetch } from '../../lib/apiBase';
import {
  deleteFoundItem,
  ITEM_FINDER_EVENT,
  loadFoundItems,
  upsertFoundItem,
  type StoredFoundItem,
} from '../../lib/itemFinder';
import { loadUdhaarEntries } from '../../lib/udhaarParser';
import type { CallLogItem, ContactItem, LocationSnapshot } from '../../types/assistant';

interface VoiceDiaryItem {
  id: string;
  dateIso: string;
  timeLabel: string;
  mood: string;
  locationLabel: string;
  text: string;
}

interface BirthdayItem {
  id: string;
  name: string;
  relation: string;
  monthDay: string; // MM-DD
}

const DIARY_KEY = 'jarvis_voice_diary_v1';
const BIRTHDAYS_KEY = 'jarvis_birthdays_v1';

type DailySection = 'items' | 'diary' | 'split' | 'person' | 'birthday';

interface DailyMemoryPanelProps {
  contacts: ContactItem[];
  callLogs: CallLogItem[];
  currentLocation: LocationSnapshot | null;
  onSpeak: (text: string) => void;
}

function daysUntilBirthday(monthDay: string): number {
  const [m, d] = monthDay.split('-').map(Number);
  if (!m || !d) return 999;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let next = new Date(now.getFullYear(), m - 1, d);
  if (next < today) next = new Date(now.getFullYear() + 1, m - 1, d);
  return Math.round((next.getTime() - today.getTime()) / 86_400_000);
}

export function DailyMemoryPanel({
  contacts,
  callLogs,
  currentLocation,
  onSpeak,
}: DailyMemoryPanelProps) {
  const [section, setSection] = useState<DailySection>('items');

  // 1. Item Finder ("Kya Kahan Rakha Hai?")
  const [foundItems, setFoundItems] = useState<StoredFoundItem[]>(() => loadFoundItems());
  const [itemName, setItemName] = useState('');
  const [itemLoc, setItemLoc] = useState('');
  const [itemSearch, setItemSearch] = useState('');

  useEffect(() => {
    const sync = () => setFoundItems(loadFoundItems());
    window.addEventListener(ITEM_FINDER_EVENT, sync);
    return () => window.removeEventListener(ITEM_FINDER_EVENT, sync);
  }, []);

  // 2. Auto-Voice Life Diary
  const [diary, setDiary] = useState<VoiceDiaryItem[]>(() => {
    try {
      return JSON.parse(window.localStorage.getItem(DIARY_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [diaryText, setDiaryText] = useState('');
  const [diaryMood, setDiaryMood] = useState('Khush 😊');
  const [listening, setListening] = useState(false);

  const saveDiary = (next: VoiceDiaryItem[]) => {
    setDiary(next);
    try {
      window.localStorage.setItem(DIARY_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const handleVoiceDictate = () => {
    const SR = (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR() as {
      lang: string;
      interimResults: boolean;
      onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onend: () => void;
      onerror: () => void;
      start: () => void;
    };
    rec.lang = 'hi-IN';
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (ev) => {
      const t = ev.results?.[0]?.[0]?.transcript || '';
      if (t) setDiaryText((prev) => (prev ? `${prev} ${t}` : t));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.start();
  };

  // 3. Friend/Party Bill Splitter
  const [splitRows, setSplitRows] = useState<Array<{ name: string; paid: number }>>([
    { name: 'Rehan', paid: 0 },
    { name: 'Dost', paid: 0 },
  ]);
  const [newPerson, setNewPerson] = useState('');

  const splitResult = useMemo(() => {
    const valid = splitRows.filter((r) => r.name.trim());
    if (valid.length < 2) return null;
    const total = valid.reduce((s, r) => s + (Number(r.paid) || 0), 0);
    const share = total / valid.length;
    const debtors = valid
      .map((r) => ({ name: r.name, bal: (Number(r.paid) || 0) - share }))
      .filter((x) => x.bal < -0.5)
      .sort((a, b) => a.bal - b.bal);
    const creditors = valid
      .map((r) => ({ name: r.name, bal: (Number(r.paid) || 0) - share }))
      .filter((x) => x.bal > 0.5)
      .sort((a, b) => b.bal - a.bal);
    const transfers: string[] = [];
    let i = 0;
    let j = 0;
    while (i < debtors.length && j < creditors.length) {
      const pay = Math.min(-debtors[i].bal, creditors[j].bal);
      transfers.push(`${debtors[i].name} → ${creditors[j].name}: ₹${Math.round(pay)}`);
      debtors[i].bal += pay;
      creditors[j].bal -= pay;
      if (debtors[i].bal > -0.5) i++;
      if (creditors[j].bal < 0.5) j++;
    }
    return { total: Math.round(total), share: Math.round(share), transfers };
  }, [splitRows]);

  // 4. Person Cheat Sheet
  const [personQuery, setPersonQuery] = useState('');
  const udhaarEntries = useMemo(() => loadUdhaarEntries(), []);
  const matchedPerson = useMemo(() => {
    const q = personQuery.trim().toLowerCase();
    if (!q) return null;
    const contact = contacts.find((c) => c.name.toLowerCase().includes(q));
    const dues = udhaarEntries.filter(
      (u) => !u.settled && u.partyName.toLowerCase().includes(q)
    );
    const calls = callLogs.filter(
      (c) => (c.contactName || '').toLowerCase().includes(q)
    );
    return { contact, dues, calls };
  }, [personQuery, contacts, udhaarEntries, callLogs]);

  // 5. Birthday & Gift Radar
  const [birthdays, setBirthdays] = useState<BirthdayItem[]>(() => {
    try {
      return JSON.parse(window.localStorage.getItem(BIRTHDAYS_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [bName, setBName] = useState('');
  const [bRel, setBRel] = useState('Friend');
  const [bDate, setBDate] = useState('');
  const [giftIdea, setGiftIdea] = useState<string | null>(null);
  const [giftLoading, setGiftLoading] = useState(false);

  const saveBirthdays = (next: BirthdayItem[]) => {
    setBirthdays(next);
    try {
      window.localStorage.setItem(BIRTHDAYS_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const fetchGiftIdeas = async (item: BirthdayItem) => {
    setGiftLoading(true);
    setGiftIdea(null);
    try {
      const res = await apiFetch('/api/smart/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'gift', text: item.name, extra: item.relation }),
      });
      const json = (await res.json()) as { ok: boolean; result?: string };
      if (json.ok && json.result) setGiftIdea(json.result);
    } finally {
      setGiftLoading(false);
    }
  };

  const SECTIONS: Array<{ id: DailySection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'items', label: 'Item Finder', icon: KeyRound },
    { id: 'diary', label: 'Voice Diary', icon: Mic },
    { id: 'split', label: 'Bill Split', icon: Calculator },
    { id: 'person', label: 'Person Card', icon: UserCheck },
    { id: 'birthday', label: 'Birthdays', icon: Cake },
  ];

  const filteredItems = foundItems.filter(
    (x) =>
      !itemSearch.trim() ||
      x.itemName.toLowerCase().includes(itemSearch.toLowerCase()) ||
      x.locationText.toLowerCase().includes(itemSearch.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {SECTIONS.map((s) => {
          const Icon = s.icon;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setSection(s.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 ${
                section === s.id
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'bg-white dark:bg-[#09101B] border-zinc-200 dark:border-sky-500/20 text-zinc-700 dark:text-zinc-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{s.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. Item Finder */}
      {section === 'items' && (
        <div className="p-4 rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] space-y-3">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">
            Chat me bolkar bhi save kar sakte hain: <span className="font-medium text-sky-600 dark:text-sky-300">&ldquo;Passport red almari me hai&rdquo;</span> — phir poochhein <span className="font-medium text-sky-600 dark:text-sky-300">&ldquo;Mera passport kahan hai?&rdquo;</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="Cheez (e.g. Passport / Chabi)"
              className="px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
            />
            <input
              value={itemLoc}
              onChange={(e) => setItemLoc(e.target.value)}
              placeholder="Kahan rakha hai? (e.g. Red almari)"
              className="px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
            />
            <button
              type="button"
              onClick={() => {
                if (!itemName.trim() || !itemLoc.trim()) return;
                upsertFoundItem(itemName, itemLoc);
                setItemName('');
                setItemLoc('');
              }}
              className="px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium"
            >
              Save Location
            </button>
          </div>
          {foundItems.length > 0 && (
            <>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  value={itemSearch}
                  onChange={(e) => setItemSearch(e.target.value)}
                  placeholder="Cheez dhoondein..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
                />
              </div>
              <div className="space-y-1.5 max-h-[260px] overflow-y-auto">
                {filteredItems.map((x) => (
                  <div
                    key={x.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#060C16] border border-zinc-200/70 dark:border-sky-500/15 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-zinc-900 dark:text-sky-100">{x.itemName}</span>
                      <span className="text-zinc-500 dark:text-zinc-400"> → {x.locationText}</span>
                    </div>
                    <button type="button" onClick={() => deleteFoundItem(x.id)} className="text-zinc-400 hover:text-red-500">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* 2. Auto-Voice Life Diary */}
      {section === 'diary' && (
        <div className="p-4 rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {['Khush 😊', 'Mast 🔥', 'Shukriya 🙏', 'Thaka hua 😴', 'Tense 😤', 'Udas 🥺'].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setDiaryMood(m)}
                className={`px-2.5 py-1 rounded-md text-xs border ${
                  diaryMood === m
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'border-zinc-200 dark:border-sky-500/20 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <textarea
            rows={3}
            value={diaryText}
            onChange={(e) => setDiaryText(e.target.value)}
            placeholder="Aaj ka din kaisa raha? Likhein ya Mic dabakar bolein..."
            className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleVoiceDictate}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium ${
                listening
                  ? 'bg-red-600 text-white border-red-600 animate-pulse'
                  : 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>{listening ? 'Sun raha hu...' : 'Bolkar Likhein'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!diaryText.trim()) return;
                const now = new Date();
                const entry: VoiceDiaryItem = {
                  id: `vd_${Date.now()}`,
                  dateIso: now.toISOString().slice(0, 10),
                  timeLabel: now.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }),
                  mood: diaryMood,
                  locationLabel: currentLocation?.shortLabel || 'Saved Offline',
                  text: diaryText.trim(),
                };
                saveDiary([entry, ...diary]);
                setDiaryText('');
              }}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
            >
              Save to Life Diary
            </button>
          </div>
          {diary.length > 0 && (
            <div className="space-y-2 max-h-[280px] overflow-y-auto pt-2">
              {diary.map((entry) => (
                <div key={entry.id} className="p-3 rounded-xl bg-zinc-50 dark:bg-[#060C16] border border-zinc-200/70 dark:border-sky-500/15 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-sky-300/80">
                    <span>{entry.dateIso} · {entry.timeLabel} · {entry.mood} · {entry.locationLabel}</span>
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => onSpeak(entry.text)} className="hover:text-sky-500">
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => saveDiary(diary.filter((x) => x.id !== entry.id))} className="hover:text-red-500">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-zinc-900 dark:text-zinc-100">{entry.text}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. Bill Splitter */}
      {section === 'split' && (
        <div className="p-4 rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] space-y-3">
          <div className="space-y-2">
            {splitRows.map((row, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  value={row.name}
                  onChange={(e) => {
                    const next = [...splitRows];
                    next[idx] = { ...next[idx], name: e.target.value };
                    setSplitRows(next);
                  }}
                  placeholder="Naam"
                  className="flex-1 px-3 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
                />
                <input
                  type="number"
                  value={row.paid || ''}
                  onChange={(e) => {
                    const next = [...splitRows];
                    next[idx] = { ...next[idx], paid: Number(e.target.value) || 0 };
                    setSplitRows(next);
                  }}
                  placeholder="Kitne ₹ diye"
                  className="w-32 px-3 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
                />
                {splitRows.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setSplitRows(splitRows.filter((_, i) => i !== idx))}
                    className="text-zinc-400 hover:text-red-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <input
              value={newPerson}
              onChange={(e) => setNewPerson(e.target.value)}
              placeholder="Aur dost add karein..."
              className="flex-1 px-3 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
            />
            <button
              type="button"
              onClick={() => {
                setSplitRows([...splitRows, { name: newPerson.trim() || `Dost ${splitRows.length + 1}`, paid: 0 }]);
                setNewPerson('');
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
          {splitResult && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2 text-xs">
              <div className="font-semibold text-emerald-800 dark:text-emerald-200">
                Total: ₹{splitResult.total} · Har kisi ka hissa: ₹{splitResult.share}
              </div>
              {splitResult.transfers.length > 0 ? (
                <ul className="space-y-1 text-zinc-800 dark:text-zinc-100 font-medium">
                  {splitResult.transfers.map((t) => (
                    <li key={t}>• {t}</li>
                  ))}
                </ul>
              ) : (
                <div className="text-emerald-700 dark:text-emerald-300">Sab barabar hai!</div>
              )}
              {splitResult.transfers.length > 0 && (
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `Bill Split Hisab (Total ₹${splitResult.total}, Per Person ₹${splitResult.share}):\n${splitResult.transfers.join('\n')}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block px-3 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-medium"
                >
                  WhatsApp par Hisab Bhejein
                </a>
              )}
            </div>
          )}
        </div>
      )}

      {/* 4. Person Cheat Sheet */}
      {section === 'person' && (
        <div className="p-4 rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] space-y-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              value={personQuery}
              onChange={(e) => setPersonQuery(e.target.value)}
              placeholder="Contact ya dost ka naam likhein (e.g. Rahul)..."
              className="w-full pl-9 pr-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
            />
          </div>
          {matchedPerson ? (
            <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#060C16] border border-sky-500/20 space-y-2 text-xs">
              {matchedPerson.contact ? (
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm text-zinc-900 dark:text-sky-100">
                      {matchedPerson.contact.name}
                    </div>
                    <div className="text-zinc-500 dark:text-zinc-400">
                      {matchedPerson.contact.relation} · {matchedPerson.contact.phone}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <a
                      href={`tel:${matchedPerson.contact.phone}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600 text-white text-[11px]"
                    >
                      <Phone className="w-3 h-3" /> Call
                    </a>
                    <a
                      href={`https://wa.me/${matchedPerson.contact.phone.replace(/[^\d]/g, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px]"
                    >
                      WhatsApp
                    </a>
                  </div>
                </div>
              ) : (
                <div className="text-zinc-500">Contact list me nahi mila — Udhaar / Call records dikh rahe hain:</div>
              )}
              <div className="pt-2 border-t border-zinc-200/70 dark:border-sky-500/15 space-y-1">
                <div className="font-medium text-zinc-700 dark:text-sky-200">
                  Pending Udhaar ({matchedPerson.dues.length}):
                </div>
                {matchedPerson.dues.length > 0 ? (
                  matchedPerson.dues.map((d) => (
                    <div key={d.id} className={d.kind === 'given' ? 'text-emerald-600 dark:text-emerald-300' : 'text-rose-500'}>
                      • {d.partyName}: ₹{d.amount} ({d.kind === 'given' ? 'Lene Hain' : 'Dene Hain'}) — {d.note}
                    </div>
                  ))
                ) : (
                  <div className="text-zinc-500">Koi pending udhaar nahi hai.</div>
                )}
              </div>
              {matchedPerson.calls.length > 0 && (
                <div className="text-[11px] text-zinc-500">
                  Recent calls: {matchedPerson.calls.length} recorded
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Kisi ka bhi naam type karein — number, udhaar balance aur call history ek saath dikh jayegi.
            </p>
          )}
        </div>
      )}

      {/* 5. Birthday & Gift Radar */}
      {section === 'birthday' && (
        <div className="p-4 rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              value={bName}
              onChange={(e) => setBName(e.target.value)}
              placeholder="Naam"
              className="px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
            />
            <input
              value={bRel}
              onChange={(e) => setBRel(e.target.value)}
              placeholder="Rishta (Friend/Brother)"
              className="px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
            />
            <input
              type="date"
              value={bDate}
              onChange={(e) => setBDate(e.target.value)}
              className="px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100 dark:[color-scheme:dark]"
            />
            <button
              type="button"
              onClick={() => {
                if (!bName.trim() || !bDate) return;
                const mmdd = bDate.slice(5);
                saveBirthdays([
                  { id: `bday_${Date.now()}`, name: bName.trim(), relation: bRel.trim() || 'Friend', monthDay: mmdd },
                  ...birthdays,
                ]);
                setBName('');
                setBDate('');
              }}
              className="px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium"
            >
              Add Birthday
            </button>
          </div>

          {birthdays.length > 0 && (
            <div className="space-y-2">
              {birthdays
                .slice()
                .sort((a, b) => daysUntilBirthday(a.monthDay) - daysUntilBirthday(b.monthDay))
                .map((b) => {
                  const days = daysUntilBirthday(b.monthDay);
                  return (
                    <div
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-zinc-50 dark:bg-[#060C16] border border-zinc-200/70 dark:border-sky-500/15 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-zinc-900 dark:text-sky-100">{b.name}</span>
                        <span className="text-zinc-500 dark:text-zinc-400"> ({b.relation}) · {b.monthDay}</span>
                        <span
                          className={`ml-2 px-2 py-0.5 rounded-full text-[10px] font-medium ${
                            days === 0
                              ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                              : days <= 7
                                ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                          }`}
                        >
                          {days === 0 ? 'Aaj Birthday! 🎉' : `${days} din baki`}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void fetchGiftIdeas(b)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-600/15 text-sky-700 dark:text-sky-300 text-[11px] font-medium"
                        >
                          <Gift className="w-3 h-3" />
                          <span>Wish &amp; Gifts</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => saveBirthdays(birthdays.filter((x) => x.id !== b.id))}
                          className="text-zinc-400 hover:text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}

          {(giftLoading || giftIdea) && (
            <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/25 text-xs whitespace-pre-wrap text-zinc-900 dark:text-zinc-100">
              {giftLoading ? (
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 animate-spin" /> Gift ideas bana raha hu...
                </span>
              ) : (
                giftIdea
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
