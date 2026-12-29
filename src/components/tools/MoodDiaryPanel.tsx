import React, { useMemo, useState } from 'react';
import { MessageSquareHeart, Plus, Trash2 } from 'lucide-react';
import { usePersistentState } from '../../hooks/usePersistentState';
import type { DiaryMoodId, MoodDiaryEntry } from '../../types/assistant';

interface MoodDiaryPanelProps {
  onSendToChat: (prompt: string) => void;
}

const MOOD_DEFS: Record<
  DiaryMoodId,
  { label: string; emoji: string; score: number; barColor: string; chipBg: string }
> = {
  laughing: {
    label: 'Hasi / Mast',
    emoji: '😂',
    score: 5,
    barColor: 'bg-amber-400',
    chipBg: 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200',
  },
  excited: {
    label: 'Excited',
    emoji: '🤩',
    score: 5,
    barColor: 'bg-fuchsia-400',
    chipBg: 'border-fuchsia-500/40 bg-fuchsia-500/15 text-fuchsia-800 dark:text-fuchsia-200',
  },
  happy: {
    label: 'Khush',
    emoji: '😊',
    score: 4,
    barColor: 'bg-emerald-400',
    chipBg: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200',
  },
  calm: {
    label: 'Shant',
    emoji: '😌',
    score: 3.5,
    barColor: 'bg-sky-400',
    chipBg: 'border-sky-500/40 bg-sky-500/15 text-sky-800 dark:text-sky-200',
  },
  tired: {
    label: 'Thaka hua',
    emoji: '😴',
    score: 2.5,
    barColor: 'bg-indigo-400',
    chipBg: 'border-indigo-500/40 bg-indigo-500/15 text-indigo-800 dark:text-indigo-200',
  },
  stressed: {
    label: 'Tension',
    emoji: '😰',
    score: 2,
    barColor: 'bg-orange-400',
    chipBg: 'border-orange-500/40 bg-orange-500/15 text-orange-800 dark:text-orange-200',
  },
  sad: {
    label: 'Udas / Dukh',
    emoji: '😢',
    score: 1.5,
    barColor: 'bg-blue-500',
    chipBg: 'border-blue-500/40 bg-blue-500/15 text-blue-800 dark:text-blue-200',
  },
  angry: {
    label: 'Gussa',
    emoji: '😠',
    score: 1,
    barColor: 'bg-rose-500',
    chipBg: 'border-rose-500/40 bg-rose-500/15 text-rose-800 dark:text-rose-200',
  },
};

export function MoodDiaryPanel({ onSendToChat }: MoodDiaryPanelProps) {
  const [entries, setEntries] = usePersistentState<MoodDiaryEntry[]>('jarvis_mood_diary_v1', []);
  const [selectedMood, setSelectedMood] = useState<DiaryMoodId>('happy');
  const [note, setNote] = useState('');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const today = new Date().toISOString().slice(0, 10);
    const next: MoodDiaryEntry = {
      id: `mood-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      dateIso: today,
      mood: selectedMood,
      note: note.trim(),
      createdAt: Date.now(),
    };
    setEntries((prev) => [next, ...prev].slice(0, 300));
    setNote('');
  };

  // Last 7 days graph
  const last7Days = useMemo(() => {
    const out: { iso: string; day: string; score: number; mood: DiaryMoodId | null }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const day = d.toLocaleDateString('en-IN', { weekday: 'short' });
      const dayEntries = entries.filter((e) => e.dateIso === iso);
      if (dayEntries.length) {
        const avg =
          dayEntries.reduce((sum, e) => sum + (MOOD_DEFS[e.mood]?.score || 3), 0) /
          dayEntries.length;
        out.push({ iso, day, score: avg, mood: dayEntries[0].mood });
      } else {
        out.push({ iso, day, score: 0, mood: null });
      }
    }
    return out;
  }, [entries]);

  const topMood = useMemo(() => {
    if (!entries.length) return null;
    const counts: Record<string, number> = {};
    for (const e of entries.slice(0, 30)) {
      counts[e.mood] = (counts[e.mood] || 0) + 1;
    }
    const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] as DiaryMoodId | undefined;
    return best ? MOOD_DEFS[best] : null;
  }, [entries]);

  return (
    <div className="space-y-4">
      {/* Add Mood Entry */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 space-y-4"
      >
        <div>
          <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-sky-100">
            Aaj Aap Kaisa Mehsoos Kar Rahe Hain?
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Apna mood aur dil ki baat save karein — Jarvis aapka weekly emotion graph banata rahega.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(Object.entries(MOOD_DEFS) as [DiaryMoodId, (typeof MOOD_DEFS)[DiaryMoodId]][]).map(
            ([id, meta]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSelectedMood(id)}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-medium transition-all ${
                  selectedMood === id
                    ? `${meta.chipBg} ring-2 ring-sky-400/50`
                    : 'border-zinc-200 dark:border-sky-500/15 bg-zinc-50 dark:bg-[#060B14] text-zinc-700 dark:text-zinc-300'
                }`}
              >
                <span className="text-lg">{meta.emoji}</span>
                <span>{meta.label}</span>
              </button>
            )
          )}
        </div>

        <textarea
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Aaj kya hua? Koi khushi, tension ya baat likh sakte hain (optional)..."
          className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-xs text-zinc-900 dark:text-zinc-100"
        />

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            Save Mood
          </button>
          <button
            type="button"
            onClick={() =>
              onSendToChat(
                `Aaj mera mood "${MOOD_DEFS[selectedMood].label}" (${MOOD_DEFS[selectedMood].emoji}) hai.${note.trim() ? ` Wajah: ${note.trim()}` : ''} Mujhse dil se baat karo.`
              )
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-200 text-xs font-medium"
          >
            <MessageSquareHeart className="w-3.5 h-3.5" />
            Jarvis se Baat Karein
          </button>
        </div>
      </form>

      {/* 7-Day Mood Graph */}
      <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-sky-100">
            Weekly Mood Graph
          </h3>
          {topMood && (
            <span className="text-xs text-zinc-600 dark:text-zinc-300">
              Sabse zyada: {topMood.emoji} <b>{topMood.label}</b>
            </span>
          )}
        </div>
        <div className="grid grid-cols-7 gap-2 items-end h-32 pt-4">
          {last7Days.map((d) => {
            const pct = d.score > 0 ? Math.max(18, (d.score / 5) * 100) : 8;
            const barColor = d.mood ? MOOD_DEFS[d.mood].barColor : 'bg-zinc-200 dark:bg-zinc-800';
            return (
              <div key={d.iso} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <span className="text-sm">{d.mood ? MOOD_DEFS[d.mood].emoji : '·'}</span>
                <div className="w-full max-w-[36px] flex-1 flex items-end">
                  <div
                    className={`w-full rounded-t-lg transition-all ${barColor}`}
                    style={{ height: `${pct}%` }}
                  />
                </div>
                <span className="text-[10px] text-zinc-500 dark:text-zinc-400">{d.day}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* History */}
      {entries.length > 0 && (
        <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 space-y-2">
          <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-sky-100">
            Recent Diary Entries ({entries.length})
          </h3>
          <div className="divide-y divide-zinc-200 dark:divide-sky-500/10">
            {entries.slice(0, 15).map((entry) => {
              const meta = MOOD_DEFS[entry.mood] || MOOD_DEFS.calm;
              return (
                <div key={entry.id} className="flex items-start justify-between gap-3 py-2.5 text-xs">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="text-lg leading-none mt-0.5">{meta.emoji}</span>
                    <div className="min-w-0">
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {meta.label}{' '}
                        <span className="font-normal text-zinc-500 dark:text-zinc-400">
                          · {entry.dateIso}
                        </span>
                      </div>
                      {entry.note && (
                        <p className="text-zinc-600 dark:text-zinc-300 mt-0.5 break-words">
                          {entry.note}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEntries((prev) => prev.filter((x) => x.id !== entry.id))}
                    className="p-1 text-zinc-400 hover:text-rose-500 shrink-0"
                    aria-label="Delete diary entry"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
