import React, { useState } from 'react';
import { Plus, Trash2, Check } from 'lucide-react';
import { VoiceLockSection } from './VoiceLockSection';
import type {
  EmotionMode,
  LanguageMode,
  MemoryItem,
  MindMode,
  ToneMode,
  UserProfile,
  VoiceName,
} from '../types/assistant';

interface MemoryPersonaViewProps {
  profile: UserProfile;
  onUpdateProfile: (next: UserProfile) => void;
  memories: MemoryItem[];
  onAddMemory: (fact: string, category: MemoryItem['category']) => void;
  onDeleteMemory: (id: string) => void;
  onClearMemories: () => void;
}

const VOICES: Array<{ id: VoiceName; label: string }> = [
  { id: 'Kore', label: 'Kore · Warm & Balanced' },
  { id: 'Puck', label: 'Puck · Bright & Upbeat' },
  { id: 'Charon', label: 'Charon · Deep & Calm' },
  { id: 'Fenrir', label: 'Fenrir · Clear & Direct' },
  { id: 'Zephyr', label: 'Zephyr · Light & Conversational' },
];

export function MemoryPersonaView({
  profile,
  onUpdateProfile,
  memories,
  onAddMemory,
  onDeleteMemory,
  onClearMemories,
}: MemoryPersonaViewProps) {
  const [draftFact, setDraftFact] = useState('');
  const [draftCategory, setDraftCategory] =
    useState<MemoryItem['category']>('preference');
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const updateField = <K extends keyof UserProfile>(
    key: K,
    value: UserProfile[K]
  ) => {
    onUpdateProfile({ ...profile, [key]: value });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1500);
  };

  const handleAddFact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftFact.trim()) return;
    onAddMemory(draftFact.trim(), draftCategory);
    setDraftFact('');
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 bg-transparent">
      <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Personalization & Voice */}
        <section className="lg:col-span-6 p-5 sm:p-6 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/25 hud-corners backdrop-blur-md space-y-5">
          <div className="flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800 pb-3">
            <div>
              <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Personalization & Persona
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Customize how your personal AI addresses you and responds.
              </p>
            </div>
            {savedNotice && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 dark:text-sky-400">
                <Check className="w-3.5 h-3.5" />
                Saved
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Your Name
              </span>
              <input
                type="text"
                value={profile.userName}
                onChange={(e) => updateField('userName', e.target.value)}
                placeholder="e.g. Rehan"
                className="w-full px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Address You As
              </span>
              <input
                type="text"
                value={profile.addressAs}
                onChange={(e) => updateField('addressAs', e.target.value)}
                placeholder="Sir"
                className="w-full px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Assistant Name
              </span>
              <input
                type="text"
                value={profile.assistantName}
                onChange={(e) => updateField('assistantName', e.target.value)}
                placeholder="Jarvis"
                className="w-full px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              About You (Role, Interests, Daily Routine)
            </span>
            <textarea
              rows={2}
              value={profile.bio}
              onChange={(e) => updateField('bio', e.target.value)}
              placeholder="e.g. Software builder, working on AI apps, morning workout at 7 AM..."
              className="w-full px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 resize-none focus:outline-none focus:border-sky-600"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Language Style
              </span>
              <select
                value={profile.languageMode}
                onChange={(e) =>
                  updateField('languageMode', e.target.value as LanguageMode)
                }
                className="w-full px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
              >
                <option value="auto">Auto (Match my language)</option>
                <option value="hinglish">Hinglish (Natural mix)</option>
                <option value="english">English</option>
                <option value="hindi">Hindi (Devanagari)</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Response Tone
              </span>
              <select
                value={profile.toneMode}
                onChange={(e) =>
                  updateField('toneMode', e.target.value as ToneMode)
                }
                className="w-full px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
              >
                <option value="jarvis">Jarvis · Composed & Strategic</option>
                <option value="versatile">ChatGPT Style · Deep & Versatile</option>
                <option value="concise">Direct & Concise</option>
                <option value="warm">Warm & Supportive</option>
                <option value="analytical">Structured & Analytical</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Jarvis Mind Mode (Har situation me kaisa soche)
              </span>
              <select
                value={profile.mindMode || 'adaptive'}
                onChange={(e) =>
                  updateField('mindMode', e.target.value as MindMode)
                }
                className="w-full px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
              >
                <option value="adaptive">Omni-Mind · Har situation me auto-adapt</option>
                <option value="strategist">Decision Strategist · Pros/Cons &amp; Plan B</option>
                <option value="guardian">Calm &amp; Safety Guardian · Emergency Help</option>
                <option value="mentor">Deep Mentor · Step-by-step Sikhaye</option>
                <option value="executor">Direct Executor · Seedha Action</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Emotion Style (Hasi, Dukh, Apnapan)
              </span>
              <select
                value={profile.emotionMode || 'expressive'}
                onChange={(e) =>
                  updateField('emotionMode', e.target.value as EmotionMode)
                }
                className="w-full px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
              >
                <option value="expressive">Full Expressive · Khulkar hase, dukh &amp; care jataye</option>
                <option value="balanced">Balanced · Natural dosti &amp; warmth</option>
                <option value="calm">Calm &amp; Subtle · Shant &amp; gentle</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Voice Persona
              </span>
              <select
                value={profile.voiceName}
                onChange={(e) =>
                  updateField('voiceName', e.target.value as VoiceName)
                }
                className="w-full px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
              >
                {VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-2">
              <label className="flex items-center justify-between px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/35 cursor-pointer">
                <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                  On-Demand / Quiet Mode (Sirf jarurat par chalu ho)
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(profile.onDemandMode)}
                  onChange={(e) => {
                    const quiet = e.target.checked;
                    onUpdateProfile({
                      ...profile,
                      onDemandMode: quiet,
                      ...(quiet
                        ? {
                            alwaysActive: false,
                            backgroundMode: false,
                            lockScreenMode: false,
                            lockScreenAlerts: false,
                            wakeWordEnabled: false,
                            autoSpeak: false,
                          }
                        : {}),
                    });
                  }}
                  className="accent-emerald-600 w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 cursor-pointer">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Always Active (Stay Connected)
                </span>
                <input
                  type="checkbox"
                  checked={profile.alwaysActive !== false}
                  onChange={(e) => {
                    const next = e.target.checked;
                    onUpdateProfile({
                      ...profile,
                      alwaysActive: next,
                      ...(next ? { onDemandMode: false } : {}),
                    });
                  }}
                  className="accent-sky-600 w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 cursor-pointer">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Background Execution (Screen Off / Minimized)
                </span>
                <input
                  type="checkbox"
                  checked={profile.backgroundMode !== false}
                  onChange={(e) => {
                    const next = e.target.checked;
                    onUpdateProfile({
                      ...profile,
                      backgroundMode: next,
                      ...(next ? { onDemandMode: false } : {}),
                    });
                  }}
                  className="accent-sky-600 w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 cursor-pointer">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Lock-Screen Audio & Controls
                </span>
                <input
                  type="checkbox"
                  checked={profile.lockScreenMode !== false}
                  onChange={(e) => {
                    const next = e.target.checked;
                    onUpdateProfile({
                      ...profile,
                      lockScreenMode: next,
                      ...(next ? { onDemandMode: false } : {}),
                    });
                  }}
                  className="accent-sky-600 w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 cursor-pointer">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Auto-speak text replies
                </span>
                <input
                  type="checkbox"
                  checked={profile.autoSpeak}
                  onChange={(e) => updateField('autoSpeak', e.target.checked)}
                  className="accent-sky-600 w-4 h-4"
                />
              </label>
            </div>
          </div>

          <VoiceLockSection
            profile={profile}
            onUpdateProfile={onUpdateProfile}
          />

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Custom Instructions
            </span>
            <textarea
              rows={3}
              value={profile.customInstructions}
              onChange={(e) =>
                updateField('customInstructions', e.target.value)
              }
              placeholder="e.g. Always suggest actionable next steps. Keep explanations practical."
              className="w-full px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 resize-none focus:outline-none focus:border-sky-600"
            />
          </label>
        </section>

        {/* Right: Long-Term Memory */}
        <section className="lg:col-span-6 p-5 sm:p-6 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 flex flex-col space-y-5">
          <div className="flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800 pb-3">
            <div>
              <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Long-Term Memory
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Facts saved automatically during chats or added manually here.
              </p>
            </div>
            {memories.length > 0 && (
              confirmClear ? (
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      onClearMemories();
                      setConfirmClear(false);
                    }}
                    className="text-red-600 dark:text-red-400 font-medium hover:underline"
                  >
                    Confirm Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="text-zinc-500 hover:underline"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="text-xs text-zinc-500 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                >
                  Clear All
                </button>
              )
            )}
          </div>

          <form onSubmit={handleAddFact} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={draftFact}
              onChange={(e) => setDraftFact(e.target.value)}
              placeholder="Add a fact to remember..."
              className="flex-1 px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-sky-600"
            />
            <select
              value={draftCategory}
              onChange={(e) =>
                setDraftCategory(e.target.value as MemoryItem['category'])
              }
              aria-label="Memory category"
              className="px-2.5 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
            >
              <option value="preference">Preference</option>
              <option value="personal">Personal</option>
              <option value="work">Work</option>
              <option value="goal">Goal</option>
            </select>
            <button
              type="submit"
              disabled={!draftFact.trim()}
              className="inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-xs font-medium disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save</span>
            </button>
          </form>

          <div className="flex-1 overflow-y-auto divide-y divide-zinc-200/80 dark:divide-zinc-800/80 max-h-[420px]">
            {memories.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                  No memories saved yet
                </p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 max-w-xs mx-auto">
                  When you tell Saathi things like your routines, goals, or preferences, they will be remembered here automatically.
                </p>
              </div>
            ) : (
              memories.map((mem) => (
                <div
                  key={mem.id}
                  className="py-3 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm text-zinc-900 dark:text-zinc-100 leading-snug">
                      {mem.fact}
                    </p>
                    <div className="mt-1 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                      <span className="capitalize">{mem.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {new Date(mem.createdAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteMemory(mem.id)}
                    aria-label="Delete memory"
                    className="p-1.5 rounded text-zinc-400 hover:text-red-600 dark:hover:text-red-400 shrink-0 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
