import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mic,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
} from 'lucide-react';
import type { OwnerVoicePrint, ViewMode } from '../../types/assistant';
import { captureWavVoiceSample } from '../../lib/voiceLock';
import {
  decryptVaultEntries,
  encryptVaultEntries,
  generateSaltHex,
  generateStrongPassword,
  hashPin,
  isWebCryptoAvailable,
  loadEncryptedVaultBlob,
  saveEncryptedVaultBlob,
  type AutoLockMinutes,
  type SecurityLockConfig,
  type VaultCategory,
  type VaultEntry,
} from '../../lib/securityLock';

interface PrivacyVaultPanelProps {
  config: SecurityLockConfig;
  activeMasterPin: string;
  decoyMode: boolean;
  ownerVoicePrint?: OwnerVoicePrint | null;
  onSaveOwnerVoicePrint?: (vp: OwnerVoicePrint) => void;
  onUpdateConfig: (next: SecurityLockConfig) => void;
  onSetActiveMasterPin: (pin: string) => void;
  onLockNow: () => void;
}

const PROTECTABLE_VIEWS: { id: ViewMode; label: string }[] = [
  { id: 'hisab', label: 'Hisab' },
  { id: 'memory', label: 'Memory' },
  { id: 'docs', label: 'Docs' },
  { id: 'contractor', label: 'Sites / Billing' },
];

const VAULT_CATEGORIES: { id: VaultCategory; label: string }[] = [
  { id: 'login', label: 'Login' },
  { id: 'wifi', label: 'Wi-Fi' },
  { id: 'bank', label: 'Bank / ATM' },
  { id: 'id', label: 'ID / Docs' },
  { id: 'other', label: 'Other' },
];

export function PrivacyVaultPanel({
  config,
  activeMasterPin,
  decoyMode,
  ownerVoicePrint,
  onSaveOwnerVoicePrint,
  onUpdateConfig,
  onSetActiveMasterPin,
  onLockNow,
}: PrivacyVaultPanelProps) {
  const cryptoOk = isWebCryptoAvailable();

  // --- Voice Unlock Setup ---
  const [enrollingVoice, setEnrollingVoice] = useState(false);
  const [voiceEnrollProgress, setVoiceEnrollProgress] = useState(0);
  const [voiceEnrollMsg, setVoiceEnrollMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // --- PIN Setup / Update ---
  const [newPinLength, setNewPinLength] = useState<4 | 6>(config.pinLength);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinMsg, setPinMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pinBusy, setPinBusy] = useState(false);

  // --- Panic / Decoy PIN ---
  const [panicInput, setPanicInput] = useState('');
  const [panicMsg, setPanicMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [panicBusy, setPanicBusy] = useState(false);

  // --- Encrypted Vault ---
  const [vaultPinPrompt, setVaultPinPrompt] = useState('');
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [vaultEntries, setVaultEntries] = useState<VaultEntry[]>([]);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [vaultSearch, setVaultSearch] = useState('');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // --- Add entry form ---
  const [showAddForm, setShowAddForm] = useState(false);
  const [vTitle, setVTitle] = useState('');
  const [vCategory, setVCategory] = useState<VaultCategory>('login');
  const [vUser, setVUser] = useState('');
  const [vSecret, setVSecret] = useState('');
  const [vNotes, setVNotes] = useState('');

  // Auto-open vault cleanly if user just unlocked Jarvis with real Master PIN
  useEffect(() => {
    if (decoyMode || !config.enabled || !activeMasterPin) {
      setVaultUnlocked(false);
      setVaultEntries([]);
      return;
    }
    let cancelled = false;
    const load = async () => {
      const blob = loadEncryptedVaultBlob();
      if (!blob) {
        if (!cancelled) {
          setVaultEntries([]);
          setVaultUnlocked(true);
          setVaultError(null);
        }
        return;
      }
      try {
        const list = await decryptVaultEntries(blob, activeMasterPin);
        if (!cancelled) {
          setVaultEntries(list);
          setVaultUnlocked(true);
          setVaultError(null);
        }
      } catch {
        if (!cancelled) {
          setVaultUnlocked(false);
          setVaultError('Master PIN se vault decrypt nahi ho paya.');
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [config.enabled, activeMasterPin, decoyMode]);

  const persistVault = async (nextEntries: VaultEntry[]) => {
    if (!activeMasterPin) return;
    const blob = await encryptVaultEntries(nextEntries, activeMasterPin);
    saveEncryptedVaultBlob(blob);
    setVaultEntries(nextEntries);
  };

  const handleSaveMasterPin = async () => {
    setPinMsg(null);
    if (!cryptoOk) {
      setPinMsg({ ok: false, text: 'Is browser me Web Crypto available nahi hai.' });
      return;
    }
    const clean = pinInput.replace(/\D/g, '');
    if (clean.length !== newPinLength) {
      setPinMsg({ ok: false, text: `Exact ${newPinLength} digits ka PIN dalein.` });
      return;
    }
    if (clean !== pinConfirm.replace(/\D/g, '')) {
      setPinMsg({ ok: false, text: 'Dono PIN match nahi kar rahe.' });
      return;
    }
    setPinBusy(true);
    try {
      const salt = generateSaltHex(16);
      const hash = await hashPin(clean, salt);
      // Re-encrypt existing unlocked vault under the new Master PIN so no data is lost
      if (vaultUnlocked) {
        const reEncrypted = await encryptVaultEntries(vaultEntries, clean);
        saveEncryptedVaultBlob(reEncrypted);
      }
      onUpdateConfig({
        ...config,
        enabled: true,
        pinLength: newPinLength,
        masterSalt: salt,
        masterHash: hash,
        failedAttempts: 0,
        lockoutUntilMs: 0,
      });
      onSetActiveMasterPin(clean);
      setPinInput('');
      setPinConfirm('');
      setPinMsg({ ok: true, text: 'Master PIN save ho gaya! Ab Jarvis protected hai.' });
    } catch {
      setPinMsg({ ok: false, text: 'PIN save karne me error aaya.' });
    } finally {
      setPinBusy(false);
    }
  };

  const handleDisableLock = () => {
    onUpdateConfig({
      ...config,
      enabled: false,
      masterHash: '',
      masterSalt: '',
      panicHash: undefined,
      panicSalt: undefined,
      failedAttempts: 0,
      lockoutUntilMs: 0,
    });
    onSetActiveMasterPin('');
    setPinMsg({ ok: true, text: 'App Lock band kar diya gaya hai.' });
  };

  const handleSavePanicPin = async () => {
    setPanicMsg(null);
    const clean = panicInput.replace(/\D/g, '');
    if (!config.enabled) {
      setPanicMsg({ ok: false, text: 'Pehle upar Master PIN set karein.' });
      return;
    }
    if (clean.length !== config.pinLength) {
      setPanicMsg({ ok: false, text: `Exact ${config.pinLength} digits ka Panic PIN dalein.` });
      return;
    }
    if (activeMasterPin && clean === activeMasterPin) {
      setPanicMsg({ ok: false, text: 'Panic PIN, Master PIN se alag hona chahiye.' });
      return;
    }
    setPanicBusy(true);
    try {
      const salt = generateSaltHex(16);
      const hash = await hashPin(clean, salt);
      onUpdateConfig({ ...config, panicSalt: salt, panicHash: hash });
      setPanicInput('');
      setPanicMsg({ ok: true, text: 'Decoy / Panic PIN set ho gaya!' });
    } catch {
      setPanicMsg({ ok: false, text: 'Panic PIN save nahi ho paya.' });
    } finally {
      setPanicBusy(false);
    }
  };

  const handleRemovePanicPin = () => {
    onUpdateConfig({ ...config, panicSalt: undefined, panicHash: undefined });
    setPanicMsg({ ok: true, text: 'Panic PIN hata diya gaya.' });
  };

  const handleToggleProtectedView = (viewId: ViewMode) => {
    const exists = config.protectedViews.includes(viewId);
    const nextViews = exists
      ? config.protectedViews.filter((v) => v !== viewId)
      : [...config.protectedViews, viewId];
    onUpdateConfig({ ...config, protectedViews: nextViews });
  };

  const handleUnlockVaultManual = async () => {
    setVaultError(null);
    const clean = vaultPinPrompt.replace(/\D/g, '');
    if (!clean) return;
    try {
      const hash = await hashPin(clean, config.masterSalt);
      if (hash !== config.masterHash) {
        setVaultError('Galat Master PIN.');
        return;
      }
      onSetActiveMasterPin(clean);
      setVaultPinPrompt('');
    } catch {
      setVaultError('Vault unlock nahi ho paya.');
    }
  };

  const handleAddVaultEntry = async () => {
    if (!vTitle.trim() || !vSecret.trim()) return;
    const next: VaultEntry = {
      id: `v_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: vTitle.trim(),
      category: vCategory,
      username: vUser.trim(),
      secret: vSecret.trim(),
      notes: vNotes.trim() || undefined,
      updatedAt: Date.now(),
    };
    await persistVault([next, ...vaultEntries]);
    setVTitle('');
    setVUser('');
    setVSecret('');
    setVNotes('');
    setShowAddForm(false);
  };

  const handleDeleteVaultEntry = async (id: string) => {
    await persistVault(vaultEntries.filter((e) => e.id !== id));
  };

  const handleEnrollVoiceForLock = async () => {
    if (!onSaveOwnerVoicePrint || enrollingVoice) return;
    setVoiceEnrollMsg(null);
    setEnrollingVoice(true);
    setVoiceEnrollProgress(0);
    try {
      const sample = await captureWavVoiceSample({
        durationMs: 3500,
        onProgress: (ms) => setVoiceEnrollProgress(Math.min(100, Math.round((ms / 3500) * 100))),
      });
      const vp: OwnerVoicePrint = {
        audioBase64: sample.audioBase64,
        mimeType: sample.mimeType,
        recordedAt: Date.now(),
        durationSec: sample.durationSec,
        pitchHz: sample.pitchHz,
        pitchRangeHz: sample.pitchHz ? [sample.pitchHz, sample.pitchHz] : undefined,
      };
      onSaveOwnerVoicePrint(vp);
      onUpdateConfig({ ...config, voiceUnlockEnabled: true });
      setVoiceEnrollMsg({
        ok: true,
        text: 'Aapki voice record ho gayi! Ab aap apni awaaz se Jarvis lock khol sakte hain.',
      });
    } catch (err) {
      setVoiceEnrollMsg({
        ok: false,
        text:
          err instanceof Error
            ? err.message
            : 'Voice record nahi ho payi — mic allow karke saaf bolein.',
      });
    } finally {
      setEnrollingVoice(false);
      setVoiceEnrollProgress(0);
    }
  };

  const handleCopy = async (text: string, idKey: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(idKey);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  // In Decoy Mode, show a clean harmless neutral panel so real privacy settings & vault stay hidden
  if (decoyMode) {
    return (
      <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-6 text-center space-y-2">
        <ShieldCheck className="w-8 h-8 text-emerald-500 mx-auto" />
        <h3 className="text-sm font-display font-bold text-zinc-900 dark:text-sky-100">
          Security Active
        </h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Your device privacy protections are up to date. No saved vault items found on this session.
        </p>
        <button
          type="button"
          onClick={onLockNow}
          className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-200 text-xs font-semibold"
        >
          <Lock className="w-3.5 h-3.5" />
          Lock App
        </button>
      </div>
    );
  }

  const filteredVault = vaultEntries.filter((e) => {
    const q = vaultSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      e.title.toLowerCase().includes(q) ||
      e.username.toLowerCase().includes(q) ||
      e.category.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      {/* Voice Biometric Unlock Card */}
      <div className="rounded-2xl border border-sky-500/25 bg-white dark:bg-[#09101B] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${
                ownerVoicePrint?.audioBase64 && config.voiceUnlockEnabled !== false
                  ? 'bg-sky-500/15 border-sky-500/40 text-sky-600 dark:text-sky-300'
                  : 'bg-zinc-100 dark:bg-[#0D1626] border-zinc-200 dark:border-sky-500/20 text-zinc-500'
              }`}
            >
              <Mic className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs sm:text-sm font-display font-bold text-zinc-900 dark:text-sky-100">
                Meri Voice se App Unlock {ownerVoicePrint?.audioBase64 ? (config.voiceUnlockEnabled !== false ? '· ON' : '· OFF') : '· Voice Sample Zaruri'}
              </h4>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {ownerVoicePrint?.audioBase64
                  ? 'Aapki awaaz saved hai — Lock screen par mic daba kar seedha bolne se lock khul jayega (Master PIN backup ke liye zaruri hai).'
                  : '3.5 second apni awaaz record karein (jaise "Hey Jarvis, mera naam Rehan hai aur main unlock kar raha hu").'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onSaveOwnerVoicePrint && (
              <button
                type="button"
                onClick={() => void handleEnrollVoiceForLock()}
                disabled={enrollingVoice}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-white text-xs font-semibold shadow-sm"
              >
                {enrollingVoice ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Bolein ({voiceEnrollProgress}%)...
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" />
                    {ownerVoicePrint?.audioBase64 ? 'Re-record Voice' : 'Record My Voice (3.5s)'}
                  </>
                )}
              </button>
            )}
            {ownerVoicePrint?.audioBase64 && (
              <button
                type="button"
                onClick={() =>
                  onUpdateConfig({
                    ...config,
                    voiceUnlockEnabled: config.voiceUnlockEnabled === false,
                  })
                }
                className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                  config.voiceUnlockEnabled !== false
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-zinc-300 dark:border-sky-500/20 text-zinc-500 dark:text-zinc-400'
                }`}
              >
                {config.voiceUnlockEnabled !== false ? 'Voice Unlock ON' : 'Voice Unlock OFF'}
              </button>
            )}
          </div>
        </div>

        {voiceEnrollMsg && (
          <div
            className={`text-[11px] px-3 py-1.5 rounded-lg border ${
              voiceEnrollMsg.ok
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300'
            }`}
          >
            {voiceEnrollMsg.text}
          </div>
        )}
      </div>

      {/* Top Status & Quick Lock */}
      <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
              config.enabled
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-300'
                : 'bg-zinc-100 dark:bg-sky-500/10 border-zinc-200 dark:border-sky-500/20 text-zinc-500 dark:text-sky-300'
            }`}
          >
            {config.enabled ? <Lock className="w-5 h-5" /> : <Unlock className="w-5 h-5" />}
          </div>
          <div>
            <h3 className="text-sm font-display font-bold text-zinc-900 dark:text-sky-100">
              App Privacy & Lock {config.enabled ? '· ON' : '· OFF'}
            </h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {config.enabled
                ? `PIN Lock active (${config.pinLength}-digit) • Auto-lock: ${config.autoLockMinutes === 0 ? 'Off' : `${config.autoLockMinutes} min`}`
                : '4–6 digit PIN Lock, Panic/Decoy PIN aur AES-256 Encrypted Password Vault set karein.'}
            </p>
          </div>
        </div>
        {config.enabled && (
          <button
            type="button"
            onClick={onLockNow}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-semibold shadow-sm"
          >
            <Lock className="w-3.5 h-3.5" />
            Lock Now
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Master PIN & Auto-Lock */}
        <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-display font-bold text-zinc-900 dark:text-sky-100 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-sky-500" />
              {config.enabled ? 'Change Master PIN' : 'Set Master PIN Lock'}
            </h4>
            <div className="inline-flex rounded-lg border border-zinc-200 dark:border-sky-500/20 overflow-hidden text-[10px]">
              {([4, 6] as const).map((len) => (
                <button
                  key={len}
                  type="button"
                  onClick={() => {
                    setNewPinLength(len);
                    setPinInput('');
                    setPinConfirm('');
                  }}
                  className={`px-2 py-1 font-semibold ${
                    newPinLength === len
                      ? 'bg-sky-500 text-white'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {len} Digit
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="password"
              inputMode="numeric"
              maxLength={newPinLength}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
              placeholder={`New ${newPinLength}-digit PIN`}
              className="rounded-xl border border-zinc-300 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#0D1626] px-3 py-2 text-xs text-zinc-900 dark:text-sky-100 focus:outline-none focus:border-sky-500"
            />
            <input
              type="password"
              inputMode="numeric"
              maxLength={newPinLength}
              value={pinConfirm}
              onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, ''))}
              placeholder="Confirm PIN"
              className="rounded-xl border border-zinc-300 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#0D1626] px-3 py-2 text-xs text-zinc-900 dark:text-sky-100 focus:outline-none focus:border-sky-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSaveMasterPin()}
              disabled={pinBusy}
              className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-white text-xs font-semibold"
            >
              {pinBusy ? 'Saving...' : config.enabled ? 'Update PIN' : 'Enable App Lock'}
            </button>
            {config.enabled && (
              <button
                type="button"
                onClick={handleDisableLock}
                className="px-3 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300 text-xs font-medium"
              >
                Turn Off Lock
              </button>
            )}
          </div>

          {pinMsg && (
            <div
              className={`text-[11px] px-3 py-1.5 rounded-lg border ${
                pinMsg.ok
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300'
              }`}
            >
              {pinMsg.text}
            </div>
          )}

          {/* Auto-lock timer */}
          <div className="pt-2 border-t border-zinc-200 dark:border-sky-500/15 space-y-1.5">
            <div className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
              Auto-Lock Timer (Idle hone par)
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {([0, 1, 5, 15] as AutoLockMinutes[]).map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => onUpdateConfig({ ...config, autoLockMinutes: mins })}
                  className={`py-1.5 rounded-lg text-[11px] font-medium border ${
                    config.autoLockMinutes === mins
                      ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-200'
                      : 'border-zinc-200 dark:border-sky-500/15 text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {mins === 0 ? 'Off' : `${mins} min`}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 2. Decoy / Panic PIN & Protected Tabs */}
        <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 space-y-3">
          <div>
            <h4 className="text-xs font-display font-bold text-zinc-900 dark:text-sky-100 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              Decoy / Panic PIN {config.panicHash ? '(Active)' : '(Optional)'}
            </h4>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
              Agar koi zabardasti PIN maange to ye alag Panic PIN dalein — private chats, Hisab, Memory, Sites aur Vault chup jayenge.
            </p>
          </div>

          <div className="flex gap-2">
            <input
              type="password"
              inputMode="numeric"
              maxLength={config.pinLength}
              value={panicInput}
              onChange={(e) => setPanicInput(e.target.value.replace(/\D/g, ''))}
              placeholder={`${config.pinLength}-digit Panic PIN`}
              className="flex-1 rounded-xl border border-zinc-300 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#0D1626] px-3 py-2 text-xs text-zinc-900 dark:text-sky-100 focus:outline-none focus:border-sky-500"
            />
            <button
              type="button"
              onClick={() => void handleSavePanicPin()}
              disabled={panicBusy || !config.enabled}
              className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-white text-xs font-semibold shrink-0"
            >
              Save
            </button>
            {config.panicHash && (
              <button
                type="button"
                onClick={handleRemovePanicPin}
                className="px-2.5 py-2 rounded-xl border border-zinc-300 dark:border-sky-500/20 text-zinc-500 dark:text-zinc-300 text-xs"
              >
                Clear
              </button>
            )}
          </div>

          {panicMsg && (
            <div
              className={`text-[11px] px-3 py-1.5 rounded-lg border ${
                panicMsg.ok
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300'
              }`}
            >
              {panicMsg.text}
            </div>
          )}

          {/* Hidden / Protected sections */}
          <div className="pt-2 border-t border-zinc-200 dark:border-sky-500/15 space-y-1.5">
            <div className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
              Decoy Mode me Kya-Kya Hide Rahe?
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onUpdateConfig({ ...config, lockChatInDecoy: !config.lockChatInDecoy })
                }
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                  config.lockChatInDecoy
                    ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-200'
                    : 'border-zinc-200 dark:border-sky-500/15 text-zinc-500 dark:text-zinc-400'
                }`}
              >
                Private Chats
              </button>
              {PROTECTABLE_VIEWS.map((pv) => {
                const active = config.protectedViews.includes(pv.id);
                return (
                  <button
                    key={pv.id}
                    type="button"
                    onClick={() => handleToggleProtectedView(pv.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                      active
                        ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-200'
                        : 'border-zinc-200 dark:border-sky-500/15 text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {pv.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 3. AES-256 Encrypted Password Vault */}
      <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-display font-bold text-zinc-900 dark:text-sky-100 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-sky-500" />
              Encrypted Password Vault (AES-256)
            </h4>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Passwords, Wi-Fi codes, ATM hints aur ID details aapke Master PIN se encrypt hokar safe store hote hain.
            </p>
          </div>
          {vaultUnlocked && (
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Secret
            </button>
          )}
        </div>

        {!config.enabled ? (
          <div className="rounded-xl border border-dashed border-zinc-300 dark:border-sky-500/25 p-5 text-center text-xs text-zinc-500 dark:text-zinc-400">
            Vault use karne ke liye pehle upar **Master PIN Lock** ON karein.
          </div>
        ) : !vaultUnlocked ? (
          <div className="flex flex-col sm:flex-row gap-2 max-w-md">
            <input
              type="password"
              inputMode="numeric"
              maxLength={config.pinLength}
              value={vaultPinPrompt}
              onChange={(e) => setVaultPinPrompt(e.target.value.replace(/\D/g, ''))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleUnlockVaultManual();
              }}
              placeholder={`Enter ${config.pinLength}-digit Master PIN to open Vault`}
              className="flex-1 rounded-xl border border-zinc-300 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#0D1626] px-3 py-2 text-xs text-zinc-900 dark:text-sky-100 focus:outline-none focus:border-sky-500"
            />
            <button
              type="button"
              onClick={() => void handleUnlockVaultManual()}
              className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-semibold"
            >
              Unlock Vault
            </button>
          </div>
        ) : (
          <>
            {vaultError && (
              <div className="text-xs text-rose-600 dark:text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
                {vaultError}
              </div>
            )}

            {showAddForm && (
              <div className="rounded-xl border border-sky-500/25 bg-sky-500/5 dark:bg-[#0D1626] p-3 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={vTitle}
                    onChange={(e) => setVTitle(e.target.value)}
                    placeholder="Title (jaise: Gmail, Home Wi-Fi, SBI)"
                    className="rounded-lg border border-zinc-300 dark:border-sky-500/25 bg-white dark:bg-[#09101B] px-3 py-2 text-xs text-zinc-900 dark:text-sky-100 focus:outline-none focus:border-sky-500"
                  />
                  <select
                    value={vCategory}
                    onChange={(e) => setVCategory(e.target.value as VaultCategory)}
                    className="rounded-lg border border-zinc-300 dark:border-sky-500/25 bg-white dark:bg-[#09101B] px-3 py-2 text-xs text-zinc-900 dark:text-sky-100 focus:outline-none focus:border-sky-500"
                  >
                    {VAULT_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={vUser}
                    onChange={(e) => setVUser(e.target.value)}
                    placeholder="Username / Email / ID (optional)"
                    className="rounded-lg border border-zinc-300 dark:border-sky-500/25 bg-white dark:bg-[#09101B] px-3 py-2 text-xs text-zinc-900 dark:text-sky-100 focus:outline-none focus:border-sky-500"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={vSecret}
                      onChange={(e) => setVSecret(e.target.value)}
                      placeholder="Password / Code / PIN *"
                      className="flex-1 rounded-lg border border-zinc-300 dark:border-sky-500/25 bg-white dark:bg-[#09101B] px-3 py-2 text-xs text-zinc-900 dark:text-sky-100 focus:outline-none focus:border-sky-500"
                    />
                    <button
                      type="button"
                      onClick={() => setVSecret(generateStrongPassword(16))}
                      title="Generate Strong Password"
                      className="px-2.5 rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-200 hover:bg-sky-500/20"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  value={vNotes}
                  onChange={(e) => setVNotes(e.target.value)}
                  placeholder="Note / hint (optional)"
                  className="w-full rounded-lg border border-zinc-300 dark:border-sky-500/25 bg-white dark:bg-[#09101B] px-3 py-2 text-xs text-zinc-900 dark:text-sky-100 focus:outline-none focus:border-sky-500"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-sky-500/20 text-xs text-zinc-600 dark:text-zinc-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAddVaultEntry()}
                    disabled={!vTitle.trim() || !vSecret.trim()}
                    className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-white text-xs font-semibold"
                  >
                    Encrypt & Save
                  </button>
                </div>
              </div>
            )}

            {vaultEntries.length > 0 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={vaultSearch}
                  onChange={(e) => setVaultSearch(e.target.value)}
                  placeholder="Search saved passwords..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-zinc-300 dark:border-sky-500/20 bg-zinc-50 dark:bg-[#0D1626] text-xs text-zinc-900 dark:text-sky-100 focus:outline-none focus:border-sky-500"
                />
              </div>
            )}

            {filteredVault.length === 0 ? (
              <div className="py-5 text-center text-xs text-zinc-400">
                Abhi vault me koi secret saved nahi hai.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {filteredVault.map((item) => {
                  const isShown = Boolean(revealedIds[item.id]);
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-zinc-200 dark:border-sky-500/15 bg-zinc-50 dark:bg-[#0D1626] p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-display font-semibold text-zinc-900 dark:text-sky-100 truncate">
                            {item.title}
                          </div>
                          {item.username && (
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                              {item.username}
                            </div>
                          )}
                        </div>
                        <span className="text-[9px] uppercase font-semibold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 shrink-0">
                          {item.category}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 rounded-lg bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/15 px-2.5 py-1.5">
                        <code className="flex-1 text-[11px] text-zinc-800 dark:text-sky-100 truncate">
                          {isShown ? item.secret : '••••••••••••'}
                        </code>
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedIds((prev) => ({
                              ...prev,
                              [item.id]: !prev[item.id],
                            }))
                          }
                          className="text-zinc-500 hover:text-sky-500"
                          title={isShown ? 'Hide' : 'Show'}
                        >
                          {isShown ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopy(item.secret, item.id)}
                          className="text-zinc-500 hover:text-emerald-500"
                          title="Copy"
                        >
                          {copiedId === item.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteVaultEntry(item.id)}
                          className="text-zinc-400 hover:text-rose-500"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {item.notes && (
                        <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                          {item.notes}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
