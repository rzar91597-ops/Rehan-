import React, { useEffect, useState } from 'react';
import {
  AlarmClock,
  Battery,
  BatteryCharging,
  Bell,
  Cloud,
  CloudRain,
  CloudUpload,
  CloudDownload,
  Download,
  ExternalLink,
  Flashlight,
  HardDrive,
  HeartHandshake,
  LogIn,
  LogOut,
  MapPin,
  Mic,
  Music,
  Newspaper,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Smartphone,
  Sparkles,
  Sun,
  Sunrise,
  Timer,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Vibrate,
  Wind,
} from 'lucide-react';
import { apiFetch } from '../lib/apiBase';
import {
  downloadFullBackupJson,
  getLastBackupMeta,
  isAutoBackupEnabled,
  restoreFromBackupJsonText,
  restoreFromRollingSnapshot,
  saveRollingLocalSnapshot,
  setAutoBackupEnabled,
  type BackupMeta,
} from '../lib/backupManager';
import type { SystemSettingsSection } from '../lib/deviceBridge';
import { VoiceLockSection } from './VoiceLockSection';
import type {
  AlarmItem,
  BriefingSnapshot,
  DeviceNotificationItem,
  DeviceSystemState,
  LocationSnapshot,
  TaskItem,
  TimerItem,
  UserProfile,
} from '../types/assistant';

export type HubSubTab = 'briefing' | 'alarms' | 'phone' | 'sync';

interface HubViewProps {
  profile: UserProfile;
  currentLocation: LocationSnapshot | null;
  alarms: AlarmItem[];
  timers: TimerItem[];
  deviceState: DeviceSystemState;
  notifications: DeviceNotificationItem[];
  wakeWordListening: boolean;
  wakeWordError: string | null;
  cloudUserEmail: string | null;
  cloudSyncBusy: boolean;
  cloudLastSyncedAt: number | null;
  cloudSyncMessage: string | null;
  preferredSubTab?: HubSubTab;
  onAddAlarm: (opts: {
    label: string;
    kind: 'alarm' | 'reminder';
    timeHHMM?: string;
    minutesFromNow?: number;
    repeatDaily?: boolean;
  }) => void;
  onToggleAlarm: (id: string) => void;
  onDeleteAlarm: (id: string) => void;
  onOpenSystemAlarm: (timeHHMM: string, label: string) => void;
  onAddTimer: (seconds: number, label: string) => void;
  onToggleTimer: (id: string) => void;
  onResetTimer: (id: string) => void;
  onDeleteTimer: (id: string) => void;
  onOpenExactAlarmSettings: () => void;
  onRefreshDeviceState: () => void;
  onToggleTorch: () => void;
  onSetVolume: (pct: number) => void;
  onSetBrightness: (pct: number) => void;
  onSetRingerMode: (mode: 'normal' | 'vibrate' | 'silent') => void;
  onOpenSettings: (section: SystemSettingsSection) => void;
  onRefreshNotifications: () => void;
  onOpenNotificationAccess: () => void;
  onReplyNotification: (key: string, message: string) => Promise<boolean>;
  onClearNotifications: () => void;
  onUpdateWakeWord: (enabled: boolean, phrase: string) => void;
  onUpdateProfile: (next: UserProfile) => void;
  onCloudSignIn: () => void;
  onCloudSignOut: () => void;
  onCloudPush: () => void;
  onCloudPull: () => void;
  onSpeakText: (text: string) => void;
  onRequestLocation: () => void;
  onPlayFocusMusic?: () => void;
  tasks?: TaskItem[];
  pendingBillsCount?: number;
  pendingBillsAmount?: number;
  activeSitesCount?: number;
  autoCloudSync?: boolean;
  onToggleAutoCloudSync?: (enabled: boolean) => void;
}

const TOPICS = [
  { id: 'india', label: 'India' },
  { id: 'cricket', label: 'Cricket' },
  { id: 'sports', label: 'Sports' },
  { id: 'tech', label: 'Tech' },
  { id: 'business', label: 'Business' },
  { id: 'world', label: 'World' },
];

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const rem = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function HubView({
  profile,
  currentLocation,
  alarms,
  timers,
  deviceState,
  notifications,
  wakeWordListening,
  wakeWordError,
  cloudUserEmail,
  cloudSyncBusy,
  cloudLastSyncedAt,
  cloudSyncMessage,
  preferredSubTab,
  onAddAlarm,
  onToggleAlarm,
  onDeleteAlarm,
  onOpenSystemAlarm,
  onAddTimer,
  onToggleTimer,
  onResetTimer,
  onDeleteTimer,
  onOpenExactAlarmSettings,
  onRefreshDeviceState,
  onToggleTorch,
  onSetVolume,
  onSetBrightness,
  onSetRingerMode,
  onOpenSettings,
  onRefreshNotifications,
  onOpenNotificationAccess,
  onReplyNotification,
  onClearNotifications,
  onUpdateWakeWord,
  onUpdateProfile,
  onCloudSignIn,
  onCloudSignOut,
  onCloudPush,
  onCloudPull,
  onSpeakText,
  onRequestLocation,
  onPlayFocusMusic,
  tasks = [],
  pendingBillsCount = 0,
  pendingBillsAmount = 0,
  activeSitesCount = 0,
  autoCloudSync = false,
  onToggleAutoCloudSync,
}: HubViewProps) {
  const [subTab, setSubTab] = useState<HubSubTab>(preferredSubTab || 'briefing');
  const [autoBackupOn, setAutoBackupOn] = useState<boolean>(isAutoBackupEnabled);
  const [backupMeta, setBackupMeta] = useState<BackupMeta | null>(getLastBackupMeta);
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const restoreInputRef = React.useRef<HTMLInputElement | null>(null);

  // 4-7-8 Breathing Focus Companion state (#7)
  const [breathActive, setBreathActive] = useState(false);
  const [breathSec, setBreathSec] = useState(0);

  // Briefing state
  const [city, setCity] = useState<string>(currentLocation?.city || 'Delhi');
  const [topic, setTopic] = useState<string>('india');
  const [briefing, setBriefing] = useState<BriefingSnapshot | null>(null);
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingError, setBriefingError] = useState<string | null>(null);

  // Alarm & Timer form state
  const [alarmTime, setAlarmTime] = useState('07:00');
  const [alarmLabel, setAlarmLabel] = useState('Morning Alarm');
  const [alarmRepeat, setAlarmRepeat] = useState(false);
  const [reminderLabel, setReminderLabel] = useState('');
  const [reminderMins, setReminderMins] = useState('15');
  const [timerMins, setTimerMins] = useState('5');
  const [timerLabel, setTimerLabel] = useState('Timer');

  // Notification quick reply drafts
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyStatus, setReplyStatus] = useState<Record<string, string>>({});

  // Wake word editor
  const [wakePhraseDraft, setWakePhraseDraft] = useState(
    profile.wakeWordPhrase || 'Hey Jarvis'
  );

  useEffect(() => {
    if (preferredSubTab) setSubTab(preferredSubTab);
  }, [preferredSubTab]);

  useEffect(() => {
    if (currentLocation?.city && city === 'Delhi' && !briefing) {
      setCity(currentLocation.city);
    }
  }, [currentLocation?.city, city, briefing]);

  useEffect(() => {
    setWakePhraseDraft(profile.wakeWordPhrase || 'Hey Jarvis');
  }, [profile.wakeWordPhrase]);

  useEffect(() => {
    if (!breathActive) {
      setBreathSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      setBreathSec((prev) => (prev + 1) % 19);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [breathActive]);

  const breathPhase =
    breathSec < 4
      ? { label: 'Inhale Slowly', secsLeft: 4 - breathSec, total: 4, pct: ((breathSec + 1) / 4) * 100 }
      : breathSec < 11
        ? { label: 'Hold Breath', secsLeft: 11 - breathSec, total: 7, pct: ((breathSec - 3) / 7) * 100 }
        : { label: 'Exhale Gently', secsLeft: 19 - breathSec, total: 8, pct: ((breathSec - 10) / 8) * 100 };

  const loadBriefing = async (
    targetCity?: string,
    targetTopic?: string,
    useGps?: boolean
  ) => {
    const qCity = (targetCity ?? city).trim() || 'Delhi';
    const qTopic = targetTopic ?? topic;
    setBriefingLoading(true);
    setBriefingError(null);
    try {
      const qs = new URLSearchParams({ city: qCity, topic: qTopic });
      if (useGps && currentLocation) {
        qs.set('lat', String(currentLocation.lat));
        qs.set('lng', String(currentLocation.lng));
      }
      const res = await apiFetch(`/api/briefing?${qs.toString()}`);
      const data = (await res.json()) as BriefingSnapshot & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load briefing.');
      }
      setBriefing(data);
    } catch (err) {
      setBriefingError(
        err instanceof Error ? err.message : 'Unable to fetch briefing.'
      );
    } finally {
      setBriefingLoading(false);
    }
  };

  useEffect(() => {
    if (subTab === 'briefing' && !briefing && !briefingLoading) {
      void loadBriefing(currentLocation?.city || city, topic, Boolean(currentLocation));
    }
    if (subTab === 'phone') {
      onRefreshDeviceState();
      onRefreshNotifications();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subTab]);

  const handleSendReply = async (key: string) => {
    const msg = (replyDrafts[key] || '').trim();
    if (!msg) return;
    setReplyStatus((prev) => ({ ...prev, [key]: 'Sending...' }));
    const ok = await onReplyNotification(key, msg);
    if (ok) {
      setReplyDrafts((prev) => ({ ...prev, [key]: '' }));
      setReplyStatus((prev) => ({ ...prev, [key]: 'Sent' }));
    } else {
      setReplyStatus((prev) => ({
        ...prev,
        [key]: 'Reply expired or unavailable',
      }));
    }
  };

  return (
    <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 space-y-4">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 w-full max-w-3xl mx-auto">
        {(
          [
            { id: 'briefing', label: 'Weather & News', Icon: Cloud },
            { id: 'alarms', label: 'Alarms & Timers', Icon: AlarmClock },
            { id: 'phone', label: 'Phone & Alerts', Icon: Smartphone },
            { id: 'sync', label: 'Wake & Cloud', Icon: CloudUpload },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`flex-1 min-w-[110px] flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-display font-medium tracking-wide transition-colors ${
              subTab === id
                ? 'bg-white dark:bg-sky-500/20 text-sky-700 dark:text-sky-200 border border-zinc-200 dark:border-sky-400/40 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      <div className="max-w-4xl mx-auto space-y-4">
        {/* ================= BRIEFING SUB-TAB ================= */}
        {subTab === 'briefing' && (
          <div className="space-y-4">
            {/* Daily Morning Briefing Summary Card */}
            {(() => {
              const pendingTasks = tasks.filter((t) => !t.completed);
              const hour = new Date().getHours();
              const greeting =
                hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';
              const ownerName = profile.userName || 'Rehan';
              const weatherLine = briefing?.weather
                ? `${briefing.weather.city} me ${briefing.weather.tempC}°C (${briefing.weather.condition})`
                : 'Weather load ho raha hai';
              const spokenBriefing = `${greeting} ${ownerName}! Aaj ${new Date().toLocaleDateString(
                'en-IN',
                { weekday: 'long', day: 'numeric', month: 'long' }
              )} hai. ${weatherLine}. Aapke ${pendingTasks.length} pending tasks hain${
                pendingBillsCount > 0
                  ? `, ${pendingBillsCount} pending bills kul ₹${pendingBillsAmount.toLocaleString(
                      'en-IN'
                    )}`
                  : ', koi pending bill nahi hai'
              }, aur Rehan Interiors ki ${activeSitesCount} active sites chal rahi hain.${
                briefing?.headlines?.[0]?.title
                  ? ` Top news: ${briefing.headlines[0].title}.`
                  : ''
              }`;
              return (
                <div className="p-4 rounded-xl bg-gradient-to-br from-sky-500/10 via-white to-amber-500/10 dark:from-sky-900/30 dark:via-[#09101B] dark:to-amber-900/15 border border-sky-500/30 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sunrise className="w-5 h-5 text-amber-500" />
                      <div>
                        <h2 className="text-sm font-display font-bold text-zinc-900 dark:text-sky-100">
                          {greeting}, {ownerName} · Daily Morning Briefing
                        </h2>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {new Date().toLocaleDateString('en-IN', {
                            weekday: 'long',
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric',
                          })}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSpeakText(spokenBriefing)}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Subah ki Briefing Sunao
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="p-2.5 rounded-lg bg-white/80 dark:bg-[#060B14]/80 border border-zinc-200/80 dark:border-sky-500/15">
                      <p className="text-[10px] uppercase tracking-wider text-zinc-500">Weather</p>
                      <p className="font-bold text-zinc-900 dark:text-sky-100 mt-0.5 truncate">
                        {briefing?.weather
                          ? `${briefing.weather.tempC}°C · ${briefing.weather.condition}`
                          : 'Tap Refresh'}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white/80 dark:bg-[#060B14]/80 border border-zinc-200/80 dark:border-sky-500/15">
                      <p className="text-[10px] uppercase tracking-wider text-zinc-500">Pending Tasks</p>
                      <p className="font-bold text-zinc-900 dark:text-sky-100 mt-0.5 tabular-nums">
                        {pendingTasks.length} baaki
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white/80 dark:bg-[#060B14]/80 border border-zinc-200/80 dark:border-sky-500/15">
                      <p className="text-[10px] uppercase tracking-wider text-zinc-500">Due Bills</p>
                      <p className="font-bold text-amber-600 dark:text-amber-300 mt-0.5 tabular-nums">
                        {pendingBillsCount} (₹{pendingBillsAmount.toLocaleString('en-IN')})
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white/80 dark:bg-[#060B14]/80 border border-zinc-200/80 dark:border-sky-500/15">
                      <p className="text-[10px] uppercase tracking-wider text-zinc-500">Active Sites</p>
                      <p className="font-bold text-emerald-600 dark:text-emerald-300 mt-0.5 tabular-nums">
                        {activeSitesCount} sites
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City name (e.g. Delhi, Mumbai)"
                  className="flex-1 min-w-[160px] px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100 focus:outline-none focus:border-sky-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    onRequestLocation();
                    if (currentLocation?.city) setCity(currentLocation.city);
                    void loadBriefing(currentLocation?.city || city, topic, true);
                  }}
                  className="px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 border border-zinc-200 dark:border-sky-500/25 text-zinc-700 dark:text-sky-200 hover:bg-zinc-50 dark:hover:bg-sky-500/10"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  GPS
                </button>
                <button
                  type="button"
                  onClick={() => void loadBriefing(city, topic, false)}
                  disabled={briefingLoading}
                  className="px-4 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-60"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${briefingLoading ? 'animate-spin' : ''}`}
                  />
                  Refresh
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {TOPICS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTopic(t.id);
                      void loadBriefing(city, t.id, false);
                    }}
                    className={`px-3 py-1 rounded-md text-xs font-medium border transition-colors ${
                      topic === t.id
                        ? 'bg-sky-500/15 border-sky-400/50 text-sky-700 dark:text-sky-200'
                        : 'bg-zinc-50 dark:bg-[#060B14] border-zinc-200 dark:border-sky-500/15 text-zinc-600 dark:text-zinc-400 hover:text-sky-300'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {briefingError && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
                {briefingError}
              </div>
            )}

            {briefing?.summary && (
              <div className="p-4 rounded-xl bg-sky-500/5 dark:bg-sky-500/10 border border-sky-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-[11px] uppercase tracking-wider font-display text-sky-600 dark:text-sky-300">
                    Jarvis Live Briefing
                  </p>
                  <p className="text-sm text-zinc-800 dark:text-sky-100 whitespace-pre-line">
                    {briefing.summary}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSpeakText(briefing.summary)}
                  className="shrink-0 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium flex items-center gap-1.5"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Listen
                </button>
              </div>
            )}

            {briefing?.weather && (
              <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {briefing.weather.city}
                    </p>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-display font-semibold text-zinc-900 dark:text-sky-100 tabular-nums">
                        {briefing.weather.tempC}°C
                      </span>
                      <span className="text-sm text-sky-600 dark:text-sky-300">
                        {briefing.weather.condition}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-zinc-600 dark:text-zinc-300">
                    <span className="flex items-center gap-1">
                      <CloudRain className="w-3.5 h-3.5 text-sky-500" />
                      Humidity {briefing.weather.humidityPct}%
                    </span>
                    <span className="flex items-center gap-1">
                      <Wind className="w-3.5 h-3.5 text-sky-500" />
                      {briefing.weather.windKmh} km/h
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {briefing.weather.forecast.map((day) => (
                    <div
                      key={day.date}
                      className="p-2.5 rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200/70 dark:border-sky-500/15 text-xs space-y-1"
                    >
                      <p className="font-medium text-zinc-700 dark:text-sky-200">
                        {new Date(`${day.date}T00:00:00`).toLocaleDateString(
                          'en-IN',
                          { weekday: 'short', day: 'numeric' }
                        )}
                      </p>
                      <p className="text-zinc-900 dark:text-sky-100 tabular-nums">
                        {day.maxC}° / {day.minC}°
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        {day.condition} · {day.rainChance}%
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 space-y-3">
              <div className="flex items-center gap-2 text-xs font-display uppercase tracking-wider text-zinc-600 dark:text-sky-300">
                <Newspaper className="w-4 h-4" />
                Top {topic} Headlines
              </div>
              {briefingLoading && !briefing ? (
                <p className="text-xs text-zinc-500">Loading live feed...</p>
              ) : briefing?.headlines?.length ? (
                <div className="divide-y divide-zinc-200 dark:divide-sky-500/15">
                  {briefing.headlines.map((item, idx) => (
                    <div
                      key={`${item.title}-${idx}`}
                      className="py-2.5 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm text-zinc-800 dark:text-sky-100 leading-snug">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {item.source}
                          {item.pubDate ? ` · ${item.pubDate.slice(0, 16)}` : ''}
                        </p>
                      </div>
                      {item.link && item.link.startsWith('https://') && (
                        <a
                          href={item.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 p-1.5 rounded-lg text-zinc-500 hover:text-sky-500 hover:bg-zinc-100 dark:hover:bg-sky-500/10"
                          aria-label="Open article"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-zinc-500">No headlines available right now.</p>
              )}
            </div>
          </div>
        )}

        {/* ================= ALARMS & TIMERS SUB-TAB ================= */}
        {subTab === 'alarms' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Mood & Fatigue-Aware AI + Focus Companion (#7) */}
            <div className="lg:col-span-2 p-4 rounded-xl bg-white dark:bg-[#09101B] border border-sky-500/30 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100 flex items-center gap-2">
                    <HeartHandshake className="w-4 h-4 text-sky-500" />
                    Mood-Aware AI &amp; Focus Companion
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Thakan ya stress me Jarvis replies ko chhota aur calm rakhta hai — saath me 4-7-8 breathing aur deep focus presets.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-sky-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profile.moodAwareMode !== false}
                    onChange={(e) =>
                      onUpdateProfile({
                        ...profile,
                        moodAwareMode: e.target.checked,
                      })
                    }
                    className="accent-sky-500 w-3.5 h-3.5"
                  />
                  Auto Mood Adapt
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200/80 dark:border-sky-500/15 space-y-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Current Mood Tone
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'normal', label: 'Normal / Fresh' },
                        { id: 'tired', label: 'Tired · Short' },
                        { id: 'stressed', label: 'Stressed · Calm' },
                        { id: 'focused', label: 'Deep Focus' },
                      ] as const
                    ).map((m) => {
                      const active = (profile.detectedMood || 'normal') === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            onUpdateProfile({
                              ...profile,
                              detectedMood: m.id,
                            })
                          }
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                            active
                              ? 'bg-sky-600 border-sky-500 text-white'
                              : 'bg-white dark:bg-[#09101B] border-zinc-200 dark:border-sky-500/20 text-zinc-700 dark:text-sky-200'
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onAddTimer(1500, 'Deep Focus (25m)')}
                      className="px-2.5 py-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 text-xs font-medium text-sky-700 dark:text-sky-300 flex items-center gap-1"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      25m Deep Work
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddTimer(900, 'Focus Sprint (15m)')}
                      className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-sky-500/25 text-xs font-medium text-zinc-700 dark:text-sky-200"
                    >
                      15m Sprint
                    </button>
                    {onPlayFocusMusic && (
                      <button
                        type="button"
                        onClick={onPlayFocusMusic}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-1"
                      >
                        <Music className="w-3.5 h-3.5" />
                        Calm Focus Music
                      </button>
                    )}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200/80 dark:border-sky-500/15 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      4-7-8 Relax Breathing
                    </p>
                    <button
                      type="button"
                      onClick={() => setBreathActive((v) => !v)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                        breathActive
                          ? 'bg-rose-600 text-white'
                          : 'bg-sky-600 text-white hover:bg-sky-500'
                      }`}
                    >
                      {breathActive ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                      {breathActive ? 'Stop' : 'Start 4-7-8'}
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-zinc-900 dark:text-sky-100">
                      {breathActive ? breathPhase.label : 'Ready (Inhale 4s · Hold 7s · Exhale 8s)'}
                    </span>
                    {breathActive && (
                      <span className="font-mono font-bold text-sky-600 dark:text-sky-300 tabular-nums">
                        {breathPhase.secsLeft}s
                      </span>
                    )}
                  </div>
                  <div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-sky-500 transition-all duration-700"
                      style={{ width: breathActive ? `${Math.min(100, breathPhase.pct)}%` : '0%' }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Alarm & Reminder creator */}
            <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100 flex items-center gap-2">
                  <AlarmClock className="w-4 h-4 text-sky-500" />
                  Alarms & Reminders
                </h2>
                {deviceState.nativeSupported && !deviceState.exactAlarmAllowed && (
                  <button
                    type="button"
                    onClick={onOpenExactAlarmSettings}
                    className="text-[11px] px-2.5 py-1 rounded-md bg-amber-500/15 border border-amber-500/40 text-amber-600 dark:text-amber-300"
                  >
                    Allow Exact Alarm
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="time"
                  value={alarmTime}
                  onChange={(e) => setAlarmTime(e.target.value)}
                  className="px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
                />
                <input
                  type="text"
                  value={alarmLabel}
                  onChange={(e) => setAlarmLabel(e.target.value)}
                  placeholder="Alarm label"
                  className="px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={alarmRepeat}
                    onChange={(e) => setAlarmRepeat(e.target.checked)}
                    className="rounded border-zinc-300"
                  />
                  Repeat daily
                </label>
                <div className="flex items-center gap-2">
                  {deviceState.nativeSupported && (
                    <button
                      type="button"
                      onClick={() => onOpenSystemAlarm(alarmTime, alarmLabel)}
                      className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-sky-500/25 text-xs text-zinc-700 dark:text-sky-200 hover:bg-zinc-50 dark:hover:bg-sky-500/10"
                    >
                      Phone Clock
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onAddAlarm({
                        label: alarmLabel.trim() || 'Jarvis Alarm',
                        kind: 'alarm',
                        timeHHMM: alarmTime,
                        repeatDaily: alarmRepeat,
                      })
                    }
                    className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Set Alarm
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-zinc-200 dark:border-sky-500/15 space-y-2">
                <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                  Quick Reminder
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={reminderLabel}
                    onChange={(e) => setReminderLabel(e.target.value)}
                    placeholder="Drink water, call Raj..."
                    className="flex-1 min-w-0 px-3 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
                  />
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={reminderMins}
                    onChange={(e) => setReminderMins(e.target.value)}
                    className="w-16 px-2 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100 tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const mins = Math.max(1, Number(reminderMins) || 15);
                      onAddAlarm({
                        label: reminderLabel.trim() || 'Quick Reminder',
                        kind: 'reminder',
                        minutesFromNow: mins,
                      });
                      setReminderLabel('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-sky-500/20 dark:border dark:border-sky-400/40 text-white dark:text-sky-200 text-xs font-medium whitespace-nowrap"
                  >
                    + Min
                  </button>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                {alarms.length === 0 ? (
                  <p className="text-xs text-zinc-500">No alarms or reminders scheduled.</p>
                ) : (
                  alarms.map((alarm) => (
                    <div
                      key={alarm.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200/80 dark:border-sky-500/15"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-zinc-900 dark:text-sky-100 truncate">
                          {alarm.timeHHMM ||
                            new Date(alarm.triggerAt).toLocaleTimeString('en-IN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}{' '}
                          <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">
                            · {alarm.label}
                          </span>
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {alarm.kind === 'reminder' ? 'Reminder' : 'Alarm'}
                          {alarm.repeatDaily ? ' · Daily' : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleAlarm(alarm.id)}
                          className={`px-2 py-1 rounded-md text-[11px] font-medium border ${
                            alarm.enabled
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                              : 'bg-zinc-200/60 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700 text-zinc-500'
                          }`}
                        >
                          {alarm.enabled ? 'On' : 'Off'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteAlarm(alarm.id)}
                          className="p-1.5 rounded-md text-zinc-500 hover:text-red-500"
                          aria-label="Delete alarm"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Timers */}
            <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 space-y-4">
              <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100 flex items-center gap-2">
                <Timer className="w-4 h-4 text-sky-500" />
                Countdown Timers
              </h2>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { sec: 60, label: '1 min' },
                  { sec: 300, label: '5 min' },
                  { sec: 600, label: '10 min' },
                  { sec: 1500, label: '25 min' },
                ].map((preset) => (
                  <button
                    key={preset.sec}
                    type="button"
                    onClick={() => onAddTimer(preset.sec, preset.label)}
                    className="px-3 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/20 text-xs text-zinc-700 dark:text-sky-200 hover:border-sky-400"
                  >
                    + {preset.label}
                  </button>
                ))}
              </div>

              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={timerMins}
                  onChange={(e) => setTimerMins(e.target.value)}
                  className="w-20 px-2.5 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100 tabular-nums"
                />
                <input
                  type="text"
                  value={timerLabel}
                  onChange={(e) => setTimerLabel(e.target.value)}
                  placeholder="Label (e.g. Tea)"
                  className="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
                />
                <button
                  type="button"
                  onClick={() =>
                    onAddTimer(
                      Math.max(1, Number(timerMins) || 1) * 60,
                      timerLabel.trim() || 'Timer'
                    )
                  }
                  className="px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium"
                >
                  Start
                </button>
              </div>

              <div className="space-y-2 pt-2">
                {timers.length === 0 ? (
                  <p className="text-xs text-zinc-500">No active timers.</p>
                ) : (
                  timers.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between gap-2 p-3 rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200/80 dark:border-sky-500/15"
                    >
                      <div>
                        <p className="text-xl font-display font-semibold tabular-nums text-zinc-900 dark:text-sky-100">
                          {formatDuration(t.remainingSec)}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {t.label}
                          {t.finished ? ' · Done!' : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onToggleTimer(t.id)}
                          className="p-2 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-300"
                          aria-label={t.running ? 'Pause timer' : 'Resume timer'}
                        >
                          {t.running ? (
                            <Pause className="w-4 h-4" />
                          ) : (
                            <Play className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onResetTimer(t.id)}
                          className="p-2 rounded-lg text-zinc-500 hover:text-sky-500"
                          aria-label="Reset timer"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTimer(t.id)}
                          className="p-2 rounded-lg text-zinc-500 hover:text-red-500"
                          aria-label="Delete timer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= PHONE & ALERTS SUB-TAB ================= */}
        {subTab === 'phone' && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100 flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-sky-500" />
                  Phone Controls
                </h2>
                <button
                  type="button"
                  onClick={onRefreshDeviceState}
                  className="text-xs px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-sky-500/25 text-zinc-600 dark:text-sky-200 flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  Sync
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200/70 dark:border-sky-500/15 space-y-1">
                  <p className="text-[11px] text-zinc-500 flex items-center gap-1">
                    {deviceState.isCharging ? (
                      <BatteryCharging className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Battery className="w-3.5 h-3.5 text-sky-500" />
                    )}
                    Battery
                  </p>
                  <p className="text-lg font-display font-semibold tabular-nums text-zinc-900 dark:text-sky-100">
                    {deviceState.batteryPct !== null
                      ? `${deviceState.batteryPct}%`
                      : 'N/A'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onToggleTorch}
                  className={`p-3 rounded-lg border text-left space-y-1 transition-colors ${
                    deviceState.torchOn
                      ? 'bg-amber-500/20 border-amber-400/60 text-amber-700 dark:text-amber-200'
                      : 'bg-zinc-50 dark:bg-[#060B14] border-zinc-200/70 dark:border-sky-500/15 text-zinc-800 dark:text-sky-100'
                  }`}
                >
                  <Flashlight className="w-4 h-4" />
                  <p className="text-xs font-medium">
                    Flashlight {deviceState.torchOn ? 'ON' : 'OFF'}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onSetRingerMode('normal')}
                  className={`p-3 rounded-lg border text-left space-y-1 ${
                    deviceState.ringerMode === 'normal'
                      ? 'bg-sky-500/15 border-sky-400/60 text-sky-700 dark:text-sky-200'
                      : 'bg-zinc-50 dark:bg-[#060B14] border-zinc-200/70 dark:border-sky-500/15 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  <Volume2 className="w-4 h-4" />
                  <p className="text-xs font-medium">Normal</p>
                </button>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSetRingerMode('vibrate')}
                    className={`p-2 rounded-lg border flex flex-col items-center justify-center gap-1 text-[11px] ${
                      deviceState.ringerMode === 'vibrate'
                        ? 'bg-sky-500/15 border-sky-400/60 text-sky-600 dark:text-sky-200'
                        : 'bg-zinc-50 dark:bg-[#060B14] border-zinc-200/70 dark:border-sky-500/15 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    <Vibrate className="w-3.5 h-3.5" />
                    Vibe
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetRingerMode('silent')}
                    className={`p-2 rounded-lg border flex flex-col items-center justify-center gap-1 text-[11px] ${
                      deviceState.ringerMode === 'silent'
                        ? 'bg-red-500/15 border-red-400/60 text-red-600 dark:text-red-300'
                        : 'bg-zinc-50 dark:bg-[#060B14] border-zinc-200/70 dark:border-sky-500/15 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    <VolumeX className="w-3.5 h-3.5" />
                    Silent
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-300">
                  <span className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5 text-sky-500" />
                      Media Volume
                    </span>
                    <span className="tabular-nums">
                      {deviceState.volumePct ?? 50}%
                    </span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={deviceState.volumePct ?? 50}
                    onChange={(e) => onSetVolume(Number(e.target.value))}
                    className="w-full accent-sky-500"
                  />
                </label>

                <label className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-300">
                  <span className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Sun className="w-3.5 h-3.5 text-sky-500" />
                      Screen Brightness
                    </span>
                    <span className="tabular-nums">
                      {deviceState.brightnessPct ?? 70}%
                    </span>
                  </span>
                  <input
                    type="range"
                    min={5}
                    max={100}
                    value={deviceState.brightnessPct ?? 70}
                    onChange={(e) => onSetBrightness(Number(e.target.value))}
                    className="w-full accent-sky-500"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {(
                  [
                    ['wifi', 'Wi-Fi'],
                    ['bluetooth', 'Bluetooth'],
                    ['display', 'Display'],
                    ['sound', 'Sound'],
                    ['battery', 'Battery'],
                    ['dnd', 'DND'],
                    ['app', 'App Info'],
                  ] as Array<[SystemSettingsSection, string]>
                ).map(([sec, label]) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onOpenSettings(sec)}
                    className="px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/20 text-xs text-zinc-700 dark:text-sky-200 flex items-center gap-1.5 hover:border-sky-400"
                  >
                    <Settings className="w-3 h-3" />
                    {label}
                  </button>
                ))}
              </div>
              {!deviceState.nativeSupported && (
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Torch, Volume, Brightness, Ringer, Settings aur Notification Reader Android APK mein live kaam karte hain. Web browser mein sirf battery reading milti hai.
                </p>
              )}
            </div>

            {/* Notification Reader */}
            <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100 flex items-center gap-2">
                  <Bell className="w-4 h-4 text-sky-500" />
                  Notification Reader & Quick Reply
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenNotificationAccess}
                    className="px-2.5 py-1 rounded-lg border border-sky-500/40 text-xs text-sky-600 dark:text-sky-300"
                  >
                    {deviceState.notificationAccessGranted
                      ? 'Access Enabled'
                      : 'Enable Access'}
                  </button>
                  <button
                    type="button"
                    onClick={onRefreshNotifications}
                    className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-sky-500/20 text-xs text-zinc-600 dark:text-zinc-300"
                  >
                    Refresh
                  </button>
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearNotifications}
                      className="px-2.5 py-1 rounded-lg text-xs text-red-500"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {notifications.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No recent notifications captured yet. Enable Notification Access on Android APK to read WhatsApp, SMS, Gmail & bank alerts here.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {notifications.map((n) => (
                    <div
                      key={n.key}
                      className="p-3 rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200/80 dark:border-sky-500/15 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                        <span className="font-medium text-sky-600 dark:text-sky-300">
                          {n.appName}
                        </span>
                        <span>
                          {new Date(n.timestamp).toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-zinc-900 dark:text-sky-100">
                        {n.title}
                      </p>
                      {n.text && (
                        <p className="text-xs text-zinc-600 dark:text-zinc-300">
                          {n.text}
                        </p>
                      )}
                      {n.canReply && (
                        <div className="flex gap-2 pt-1">
                          <input
                            type="text"
                            value={replyDrafts[n.key] || ''}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({
                                ...prev,
                                [n.key]: e.target.value,
                              }))
                            }
                            placeholder="Quick reply..."
                            className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSendReply(n.key)}
                            className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs flex items-center gap-1"
                          >
                            <Send className="w-3 h-3" />
                            Reply
                          </button>
                        </div>
                      )}
                      {replyStatus[n.key] && (
                        <p className="text-[11px] text-sky-600 dark:text-sky-300">
                          {replyStatus[n.key]}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= WAKE WORD & CLOUD SYNC SUB-TAB ================= */}
        {subTab === 'sync' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Wake word */}
            <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100 flex items-center gap-2">
                  <Mic className="w-4 h-4 text-sky-500" />
                  Custom Wake Word
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateWakeWord(!profile.wakeWordEnabled, wakePhraseDraft)
                  }
                  className={`px-3 py-1 rounded-md text-xs font-medium border ${
                    profile.wakeWordEnabled
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                      : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {profile.wakeWordEnabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
              <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                    On-Demand / Quiet Mode
                  </p>
                  <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                    ON rakhne par Jarvis apne aap nahi bolta ya popup nahi kholta — sirf aapke tap karne par chalta hai.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextQuiet = !profile.onDemandMode;
                    onUpdateProfile({
                      ...profile,
                      onDemandMode: nextQuiet,
                      ...(nextQuiet
                        ? {
                            alwaysActive: false,
                            backgroundMode: false,
                            lockScreenMode: false,
                            lockScreenAlerts: false,
                            wakeWordEnabled: false,
                            autoSpeak: false,
                          }
                        : {
                            wakeWordEnabled: true,
                          }),
                    });
                  }}
                  className={`shrink-0 px-3 py-1 rounded-md text-xs font-medium border ${
                    profile.onDemandMode
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : 'bg-white dark:bg-[#060B14] border-zinc-300 dark:border-sky-500/30 text-zinc-700 dark:text-sky-200'
                  }`}
                >
                  {profile.onDemandMode ? 'Quiet ON' : 'Hands-Free'}
                </button>
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Hands-Free ON karne par bhi ab sirf poora phrase (&quot;Hey Jarvis&quot; / &quot;OK Jarvis&quot;) bolne par hi Jarvis chalu hoga, beech ki baat par nahi.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={wakePhraseDraft}
                  onChange={(e) => setWakePhraseDraft(e.target.value)}
                  placeholder="Hey Jarvis"
                  className="flex-1 px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdateWakeWord(
                      profile.wakeWordEnabled !== false,
                      wakePhraseDraft.trim() || 'Hey Jarvis'
                    )
                  }
                  className="px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium"
                >
                  Save
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  State:{' '}
                  <span className="font-medium text-sky-600 dark:text-sky-300">
                    {wakeWordListening
                      ? 'Listening (Lock Screen & Screen-Off Ready)'
                      : 'Standby / Off'}
                  </span>
                </p>
              </div>
              {wakeWordError && (
                <p className="text-xs text-amber-600 dark:text-amber-300">
                  {wakeWordError}
                </p>
              )}

              <VoiceLockSection
                profile={profile}
                onUpdateProfile={onUpdateProfile}
              />
            </div>

            {/* Cloud Sync */}
            <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 space-y-4">
              <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100 flex items-center gap-2">
                <CloudUpload className="w-4 h-4 text-sky-500" />
                Firebase Cloud Sync
              </h2>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Apni profile, tasks, notes, memories, hisab (expenses), alarms aur chats ko safely Google account ke saath cloud mein backup aur sync karein.
              </p>

              {cloudUserEmail ? (
                <div className="space-y-3">
                  <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs flex items-center justify-between gap-2">
                    <span className="text-emerald-700 dark:text-emerald-300 truncate">
                      Signed in as <strong>{cloudUserEmail}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={onCloudSignOut}
                      className="shrink-0 text-zinc-600 dark:text-zinc-300 hover:text-red-500 flex items-center gap-1"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign out
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={onCloudPush}
                      disabled={cloudSyncBusy}
                      className="flex-1 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium flex items-center justify-center gap-1.5 disabled:opacity-60"
                    >
                      <CloudUpload className="w-3.5 h-3.5" />
                      Sync Now (Push)
                    </button>
                    <button
                      type="button"
                      onClick={onCloudPull}
                      disabled={cloudSyncBusy}
                      className="flex-1 px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/30 text-zinc-800 dark:text-sky-200 text-xs font-medium flex items-center justify-center gap-1.5 disabled:opacity-60"
                    >
                      <CloudDownload className="w-3.5 h-3.5" />
                      Restore (Pull)
                    </button>
                  </div>

                  {cloudLastSyncedAt && (
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Last synced:{' '}
                      {new Date(cloudLastSyncedAt).toLocaleString('en-IN')}
                    </p>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onCloudSignIn}
                  disabled={cloudSyncBusy}
                  className="w-full px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <LogIn className="w-4 h-4" />
                  Sign in with Google to Sync
                </button>
              )}

              {cloudSyncMessage && (
                <p className="text-xs text-sky-600 dark:text-sky-300">
                  {cloudSyncMessage}
                </p>
              )}

              {onToggleAutoCloudSync && cloudUserEmail && (
                <label className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-200 dark:border-sky-500/15 text-xs text-zinc-700 dark:text-sky-200 cursor-pointer">
                  <span>Auto Cloud Sync (data badalne par)</span>
                  <input
                    type="checkbox"
                    checked={autoCloudSync}
                    onChange={(e) => onToggleAutoCloudSync(e.target.checked)}
                    className="accent-sky-500 w-4 h-4"
                  />
                </label>
              )}
            </div>

            {/* Full Local Auto-Backup & JSON Restore */}
            <div className="lg:col-span-2 p-4 rounded-xl bg-white dark:bg-[#09101B] border border-emerald-500/25 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100 flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-emerald-500" />
                    Auto-Backup &amp; Full JSON Restore (Rehan)
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Contractor sites, hazri, Udhaar Khata, health logs, room layouts, tasks, hisab aur chats — sab ka 1-tap full backup &amp; restore.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-sky-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoBackupOn}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setAutoBackupOn(next);
                      setAutoBackupEnabled(next);
                      if (next) {
                        const m = saveRollingLocalSnapshot();
                        if (m) setBackupMeta(m);
                      }
                      setBackupStatus(next ? 'Auto-backup ON ho gaya.' : 'Auto-backup paused.');
                    }}
                    className="accent-emerald-500 w-4 h-4"
                  />
                  Auto Snapshot ON
                </label>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const m = downloadFullBackupJson();
                    setBackupMeta(m);
                    setBackupStatus(
                      `Backup JSON download ho gaya (${m.keyCount} items, ${Math.round(
                        m.sizeBytes / 1024
                      )} KB).`
                    );
                  }}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Full Backup (.json)
                </button>
                <button
                  type="button"
                  onClick={() => restoreInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-200 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Restore from JSON File
                </button>
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      const txt = typeof reader.result === 'string' ? reader.result : '';
                      const res = restoreFromBackupJsonText(txt);
                      if (res.ok) {
                        setBackupStatus(
                          `Restored ${res.restoredKeys} items! Page reload karke naya data dekhein.`
                        );
                        window.setTimeout(() => window.location.reload(), 1200);
                      } else {
                        setBackupStatus(`Restore failed: ${res.error}`);
                      }
                    };
                    reader.readAsText(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    const m = saveRollingLocalSnapshot();
                    if (m) {
                      setBackupMeta(m);
                      setBackupStatus(`Quick snapshot save ho gaya (${m.keyCount} items).`);
                    } else {
                      setBackupStatus('Snapshot save karne me dikkat aayi.');
                    }
                  }}
                  className="px-3 py-2 rounded-lg border border-zinc-300 dark:border-sky-500/25 text-zinc-700 dark:text-sky-200 text-xs font-medium"
                >
                  Save Snapshot Now
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const res = restoreFromRollingSnapshot();
                    if (res.ok) {
                      setBackupStatus(
                        `Last snapshot se ${res.restoredKeys} items restore ho gaye! Reloading...`
                      );
                      window.setTimeout(() => window.location.reload(), 1200);
                    } else {
                      setBackupStatus(res.error || 'No snapshot found.');
                    }
                  }}
                  className="px-3 py-2 rounded-lg border border-amber-500/35 text-amber-700 dark:text-amber-300 text-xs font-medium"
                >
                  Restore Last Snapshot
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                <span>
                  {backupMeta
                    ? `Last backup: ${new Date(backupMeta.lastBackupAt).toLocaleString('en-IN')} · ${
                        backupMeta.keyCount
                      } keys (${Math.round(backupMeta.sizeBytes / 1024)} KB)`
                    : 'Abhi koi local backup save nahi hua hai.'}
                </span>
                {backupStatus && (
                  <span className="font-medium text-emerald-600 dark:text-emerald-400">
                    {backupStatus}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
