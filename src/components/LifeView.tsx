import React, { useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Droplets,
  Eye,
  EyeOff,
  FileHeart,
  Flame,
  GraduationCap,
  KeyRound,
  Loader2,
  Lock,
  MapPin,
  Mic,
  MicOff,
  PhoneCall,
  Pill,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  Volume2,
  Wallet,
} from 'lucide-react';
import { apiFetch } from '../lib/apiBase';
import { captureFrontCameraSnapshot } from '../lib/faceLock';
import {
  extractUpiFromNotifications,
  parseUpiMessage,
} from '../lib/upiParser';
import {
  clearVaultBiometricPinSlot,
  hasEncryptedVault,
  hasVaultBiometricPinSlot,
  isVaultBiometricRequired,
  readVaultBiometricPinSlot,
  saveEncryptedVault,
  saveVaultBiometricPinSlot,
  setVaultBiometricRequired,
  unlockEncryptedVault,
  wipeEncryptedVault,
} from '../lib/vaultCrypto';
import { captureVadWavTurn } from '../lib/voiceLock';
import type {
  CallSummaryItem,
  DeviceNotificationItem,
  ExpenseType,
  GeofenceReminder,
  HabitItem,
  HabitKind,
  LifeSubTab,
  LocationSnapshot,
  MedicalScanMedicine,
  MedicalScanResult,
  ParsedUpiTransaction,
  StudyPack,
  UserProfile,
  VaultCategory,
  VaultEntry,
} from '../types/assistant';

interface LifeViewProps {
  activeSubTab: LifeSubTab;
  onSubTabChange: (tab: LifeSubTab) => void;
  habits: HabitItem[];
  onAddHabit: (item: {
    title: string;
    kind: HabitKind;
    dailyTarget: number;
    unit: string;
    reminderTime?: string;
    notes?: string;
  }) => void;
  onIncrementHabit: (id: string, delta: number) => void;
  onDeleteHabit: (id: string) => void;
  onAddAlarm: (label: string, timeHHMM: string) => void;
  geofences: GeofenceReminder[];
  currentLocation: LocationSnapshot | null;
  onRefreshLocation: () => void;
  onAddGeofence: (geo: {
    label: string;
    lat: number;
    lng: number;
    radiusMeters: number;
    triggerOn: 'enter' | 'exit';
  }) => void;
  onToggleGeofence: (id: string) => void;
  onDeleteGeofence: (id: string) => void;
  callSummaries: CallSummaryItem[];
  onAddCallSummary: (item: CallSummaryItem) => void;
  onDeleteCallSummary: (id: string) => void;
  onAddTask: (title: string, notes?: string) => void;
  deviceNotifications: DeviceNotificationItem[];
  dismissedUpiIds: string[];
  onDismissUpiId: (id: string) => void;
  onAddExpense: (entry: {
    amount: number;
    type: ExpenseType;
    category: string;
    note: string;
    dateIso: string;
  }) => void;
  onSpeak: (text: string) => void;
  profile?: UserProfile;
}

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function LifeView({
  activeSubTab,
  onSubTabChange,
  habits,
  onAddHabit,
  onIncrementHabit,
  onDeleteHabit,
  onAddAlarm,
  geofences,
  currentLocation,
  onRefreshLocation,
  onAddGeofence,
  onToggleGeofence,
  onDeleteGeofence,
  callSummaries,
  onAddCallSummary,
  onDeleteCallSummary,
  onAddTask,
  deviceNotifications,
  dismissedUpiIds,
  onDismissUpiId,
  onAddExpense,
  onSpeak,
  profile,
}: LifeViewProps) {
  const today = todayIso();

  // ---- Habits & Meds State ----
  const [habitTitle, setHabitTitle] = useState('');
  const [habitKind, setHabitKind] = useState<HabitKind>('habit');
  const [habitTarget, setHabitTarget] = useState('1');
  const [habitUnit, setHabitUnit] = useState('done');
  const [habitReminder, setHabitReminder] = useState('');
  const [habitToast, setHabitToast] = useState<string | null>(null);

  // ---- Medical Prescription & Lab AI State ----
  const medFileRef = useRef<HTMLInputElement | null>(null);
  const medCamRef = useRef<HTMLInputElement | null>(null);
  const [medQuestion, setMedQuestion] = useState('');
  const [medPreviewUrl, setMedPreviewUrl] = useState<string | null>(null);
  const [medScanning, setMedScanning] = useState(false);
  const [medError, setMedError] = useState<string | null>(null);
  const [medResult, setMedResult] = useState<MedicalScanResult | null>(null);
  const [medAddedNames, setMedAddedNames] = useState<Record<string, boolean>>({});

  // ---- Vault State (purely encrypted localStorage + Owner Voice/Face Gate) ----
  const [vaultExists, setVaultExists] = useState<boolean>(() =>
    hasEncryptedVault()
  );
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [vaultPinInput, setVaultPinInput] = useState('');
  const [vaultPinConfirm, setVaultPinConfirm] = useState('');
  const [activePin, setActivePin] = useState<string | null>(null);
  const [vaultEntries, setVaultEntries] = useState<VaultEntry[]>([]);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [vaultBusy, setVaultBusy] = useState(false);
  const [bioGateOn, setBioGateOn] = useState<boolean>(() =>
    isVaultBiometricRequired()
  );
  const [bioPinLinked, setBioPinLinked] = useState<boolean>(() =>
    hasVaultBiometricPinSlot()
  );
  const [bioVerifiedSession, setBioVerifiedSession] = useState(false);
  const [bioStatusMsg, setBioStatusMsg] = useState<string | null>(null);
  const [bioBusy, setBioBusy] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [newVaultTitle, setNewVaultTitle] = useState('');
  const [newVaultCategory, setNewVaultCategory] =
    useState<VaultCategory>('password');
  const [newVaultSecret, setNewVaultSecret] = useState('');
  const [newVaultNotes, setNewVaultNotes] = useState('');

  // ---- Geofence State ----
  const [geoLabel, setGeoLabel] = useState('');
  const [geoLat, setGeoLat] = useState(
    currentLocation ? String(currentLocation.lat.toFixed(6)) : ''
  );
  const [geoLng, setGeoLng] = useState(
    currentLocation ? String(currentLocation.lng.toFixed(6)) : ''
  );
  const [geoRadius, setGeoRadius] = useState(250);
  const [geoTrigger, setGeoTrigger] = useState<'enter' | 'exit'>('enter');
  const [geoMsg, setGeoMsg] = useState<string | null>(null);

  // ---- Call Summary State ----
  const [callContact, setCallContact] = useState('');
  const [callNotes, setCallNotes] = useState('');
  const [callLoading, setCallLoading] = useState(false);
  const [callError, setCallError] = useState<string | null>(null);
  const [callMicActive, setCallMicActive] = useState(false);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const callRecRef = useRef<{ stop: () => void } | null>(null);

  // ---- Study Coach State ----
  const [studyTopic, setStudyTopic] = useState('');
  const [studyNotes, setStudyNotes] = useState('');
  const [studyLang, setStudyLang] = useState<'hinglish' | 'hindi' | 'english'>(
    'hinglish'
  );
  const [studyLoading, setStudyLoading] = useState(false);
  const [studyError, setStudyError] = useState<string | null>(null);
  const [studyPack, setStudyPack] = useState<StudyPack | null>(null);
  const [flippedCards, setFlippedCards] = useState<Record<number, boolean>>({});
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});

  // ---- UPI Parser State ----
  const [upiPaste, setUpiPaste] = useState('');
  const [upiManualTx, setUpiManualTx] = useState<ParsedUpiTransaction | null>(
    null
  );
  const [upiError, setUpiError] = useState<string | null>(null);
  const [upiToast, setUpiToast] = useState<string | null>(null);

  const dismissedSet = useMemo(
    () => new Set(dismissedUpiIds),
    [dismissedUpiIds]
  );

  const detectedUpiList = useMemo(
    () => extractUpiFromNotifications(deviceNotifications, dismissedSet),
    [deviceNotifications, dismissedSet]
  );

  const flashToast = (
    setter: React.Dispatch<React.SetStateAction<string | null>>,
    msg: string
  ) => {
    setter(msg);
    window.setTimeout(() => setter((cur) => (cur === msg ? null : cur)), 2800);
  };

  // ---- Habits Handlers ----
  const handleKindChange = (kind: HabitKind) => {
    setHabitKind(kind);
    if (kind === 'water') {
      setHabitTarget('2000');
      setHabitUnit('ml');
      if (!habitTitle) setHabitTitle('Drink Water');
    } else if (kind === 'medicine') {
      setHabitTarget('2');
      setHabitUnit('dose');
    } else {
      setHabitTarget('1');
      setHabitUnit('done');
    }
  };

  const handleSubmitHabit = (e: React.FormEvent) => {
    e.preventDefault();
    const title = habitTitle.trim();
    if (!title) return;
    const target = Math.max(1, Number(habitTarget) || 1);
    onAddHabit({
      title,
      kind: habitKind,
      dailyTarget: target,
      unit: habitUnit.trim() || 'done',
      reminderTime: habitReminder.trim() || undefined,
    });
    if (habitReminder.trim()) {
      onAddAlarm(`${title} (${habitKind})`, habitReminder.trim());
    }
    setHabitTitle('');
    setHabitReminder('');
    flashToast(setHabitToast, `"${title}" added to daily tracker.`);
  };

  // ---- Medical Prescription & Lab AI Handlers ----
  const handlePickMedicalImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMedError(null);
    setMedScanning(true);
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not read medical photo.'));
        el.src = objectUrl;
      });
      const maxDim = 1280;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round((img.width || 640) * scale));
      const h = Math.max(1, Math.round((img.height || 480) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
      const commaIdx = dataUrl.indexOf(',');
      const imageBase64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
      if (!imageBase64) throw new Error('Image encoding failed.');
      setMedPreviewUrl(dataUrl);

      const res = await apiFetch('/api/life/medical-scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          mimeType: 'image/jpeg',
          question: medQuestion.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.result) {
        throw new Error(data.error || 'Could not analyze medical document.');
      }
      setMedResult(data.result as MedicalScanResult);
      setMedAddedNames({});
    } catch (err) {
      setMedError(
        err instanceof Error ? err.message : 'Medical scan failed.'
      );
    } finally {
      URL.revokeObjectURL(objectUrl);
      setMedScanning(false);
    }
  };

  const handleAddMedicineSchedule = (med: MedicalScanMedicine) => {
    const times =
      Array.isArray(med.suggestedTimesHHMM) && med.suggestedTimesHHMM.length > 0
        ? med.suggestedTimesHHMM
        : ['09:00'];
    onAddHabit({
      title: `${med.name}${med.dosage ? ` (${med.dosage})` : ''}`,
      kind: 'medicine',
      dailyTarget: times.length,
      unit: 'dose',
      reminderTime: times[0],
      notes: `${med.timingLabel}${med.instruction ? ` · ${med.instruction}` : ''}`,
    });
    times.forEach((hhmm) => {
      onAddAlarm(`${med.name} (${med.dosage || 'Medicine'})`, hhmm);
    });
    setMedAddedNames((prev) => ({ ...prev, [med.name]: true }));
    flashToast(
      setHabitToast,
      `"${med.name}" added (${times.join(', ')}) to Medicine & Alarms!`
    );
  };

  const handleAddAllMedicines = () => {
    if (!medResult?.medicines?.length) return;
    medResult.medicines.forEach((med) => {
      if (!medAddedNames[med.name]) {
        handleAddMedicineSchedule(med);
      }
    });
  };

  // ---- Vault Handlers ----
  const hasOwnerVoice = Boolean(profile?.ownerVoicePrint?.audioBase64);
  const hasOwnerFace = Boolean(profile?.ownerFacePrint?.imageBase64);
  const hasOwnerBiometrics = hasOwnerVoice || hasOwnerFace;

  const runOwnerBiometricCheck = async (): Promise<boolean> => {
    if (!hasOwnerBiometrics) {
      setVaultError(
        'Pehle Wake & Cloud tab me Voice Lock aur/ya Face Lock enroll karein.'
      );
      return false;
    }
    setBioBusy(true);
    setVaultError(null);
    try {
      if (hasOwnerVoice && profile?.ownerVoicePrint) {
        setBioStatusMsg('Step 1: Apni awaaz me kuch bolein (Voice verify ho rahi hai)...');
        const capturedVoice = await new Promise<{
          audioBase64: string;
          mimeType: string;
          pitchHz?: number;
        }>((resolve, reject) => {
          captureVadWavTurn({
            maxDurationMs: 5500,
            silenceStopMs: 950,
            onAudio: (res) => resolve(res),
            onError: (msg) => reject(new Error(msg)),
          });
        });
        const vRes = await apiFetch('/api/verify-voice', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64: capturedVoice.audioBase64,
            mimeType: capturedVoice.mimeType,
            ownerAudioBase64: profile.ownerVoicePrint.audioBase64,
            ownerMimeType: profile.ownerVoicePrint.mimeType,
            ownerPitchHz: profile.ownerVoicePrint.pitchHz,
            ownerPitchRangeHz: profile.ownerVoicePrint.pitchRangeHz,
            ownerExtraSamples: profile.ownerVoicePrint.extraSamples,
            ownerName: profile.userName,
          }),
        });
        const vData = await vRes.json();
        if (!vRes.ok || !vData.isOwner) {
          throw new Error(
            vData.reason || 'Voice match fail hui — sirf owner unlock kar sakta hai.'
          );
        }
      }

      if (hasOwnerFace && profile?.ownerFacePrint) {
        setBioStatusMsg(
          hasOwnerVoice
            ? 'Voice verified! Step 2: Front camera se face match ho raha hai...'
            : 'Front camera se face verify ho raha hai...'
        );
        const snap = await captureFrontCameraSnapshot();
        const fRes = await apiFetch('/api/verify-face', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            candidateImageBase64: snap.imageBase64,
            candidateMimeType: snap.mimeType,
            ownerImageBase64: profile.ownerFacePrint.imageBase64,
            ownerMimeType: profile.ownerFacePrint.mimeType,
            ownerName: profile.userName,
          }),
        });
        const fData = await fRes.json();
        if (!fRes.ok || !fData.isOwner) {
          throw new Error(
            fData.reason || 'Face match fail hua — owner verified nahi hua.'
          );
        }
      }

      setBioVerifiedSession(true);
      setBioStatusMsg('Owner Voice/Face verified!');
      return true;
    } catch (err) {
      setVaultError(
        err instanceof Error ? err.message : 'Biometric verification failed.'
      );
      setBioStatusMsg(null);
      return false;
    } finally {
      setBioBusy(false);
    }
  };

  const handleBiometricUnlockVault = async () => {
    const ok = await runOwnerBiometricCheck();
    if (!ok) return;
    const savedPin = readVaultBiometricPinSlot();
    if (!savedPin) {
      setBioStatusMsg(
        'Owner verified! Ab 1 baar apna PIN daal kar biometric auto-unlock link karein.'
      );
      return;
    }
    setVaultBusy(true);
    try {
      const entries = await unlockEncryptedVault(savedPin);
      setVaultEntries(entries);
      setActivePin(savedPin);
      setVaultUnlocked(true);
      setVaultPinInput('');
      setBioStatusMsg(null);
    } catch (err) {
      setVaultError(
        err instanceof Error
          ? err.message
          : 'Saved biometric PIN match nahi hua — PIN manually daalein.'
      );
    } finally {
      setVaultBusy(false);
    }
  };

  const handleToggleBiometricGate = () => {
    if (!hasOwnerBiometrics) {
      setVaultError(
        'Biometric lock enable karne ke liye pehle Wake & Cloud tab me Voice ya Face enroll karein.'
      );
      return;
    }
    if (bioGateOn) {
      setVaultBiometricRequired(false);
      clearVaultBiometricPinSlot();
      setBioGateOn(false);
      setBioPinLinked(false);
      setBioStatusMsg('Owner Voice/Face gate disabled.');
    } else {
      if (activePin) {
        saveVaultBiometricPinSlot(activePin);
        setBioPinLinked(true);
      }
      setVaultBiometricRequired(true);
      setBioGateOn(true);
      setBioStatusMsg('Owner Voice + Face Vault Lock enabled!');
    }
  };

  const handleSetupVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setVaultError(null);
    if (vaultPinInput.trim().length < 4) {
      setVaultError('Use at least 4 digits/characters for your PIN.');
      return;
    }
    if (vaultPinInput !== vaultPinConfirm) {
      setVaultError('PIN confirmation does not match.');
      return;
    }
    setVaultBusy(true);
    try {
      await saveEncryptedVault(vaultPinInput, []);
      setActivePin(vaultPinInput);
      setVaultEntries([]);
      setVaultExists(true);
      setVaultUnlocked(true);
      if (bioGateOn) {
        saveVaultBiometricPinSlot(vaultPinInput);
        setBioPinLinked(true);
      }
      setVaultPinInput('');
      setVaultPinConfirm('');
    } catch (err) {
      setVaultError(
        err instanceof Error ? err.message : 'Could not create vault.'
      );
    } finally {
      setVaultBusy(false);
    }
  };

  const handleUnlockVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setVaultError(null);
    if (bioGateOn && hasOwnerBiometrics && !bioVerifiedSession) {
      const ok = await runOwnerBiometricCheck();
      if (!ok) return;
    }
    setVaultBusy(true);
    try {
      const entries = await unlockEncryptedVault(vaultPinInput);
      setVaultEntries(entries);
      setActivePin(vaultPinInput);
      setVaultUnlocked(true);
      if (hasOwnerBiometrics && (bioGateOn || bioVerifiedSession)) {
        saveVaultBiometricPinSlot(vaultPinInput);
        setBioPinLinked(true);
      }
      setVaultPinInput('');
      setBioStatusMsg(null);
    } catch (err) {
      setVaultError(
        err instanceof Error ? err.message : 'Incorrect PIN.'
      );
    } finally {
      setVaultBusy(false);
    }
  };

  const handleLockVault = () => {
    setVaultUnlocked(false);
    setVaultEntries([]);
    setActivePin(null);
    setRevealedIds({});
    setConfirmWipe(false);
    setVaultError(null);
    setBioVerifiedSession(false);
    setBioStatusMsg(null);
  };

  const handleAddVaultEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePin) return;
    if (!newVaultTitle.trim() || !newVaultSecret.trim()) {
      setVaultError('Title and secret value are required.');
      return;
    }
    setVaultBusy(true);
    setVaultError(null);
    try {
      const next: VaultEntry[] = [
        {
          id: `vlt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title: newVaultTitle.trim(),
          category: newVaultCategory,
          secret: newVaultSecret,
          notes: newVaultNotes.trim() || undefined,
          updatedAt: Date.now(),
        },
        ...vaultEntries,
      ];
      await saveEncryptedVault(activePin, next);
      setVaultEntries(next);
      setNewVaultTitle('');
      setNewVaultSecret('');
      setNewVaultNotes('');
    } catch (err) {
      setVaultError(
        err instanceof Error ? err.message : 'Failed to encrypt entry.'
      );
    } finally {
      setVaultBusy(false);
    }
  };

  const handleDeleteVaultEntry = async (id: string) => {
    if (!activePin) return;
    setVaultBusy(true);
    try {
      const next = vaultEntries.filter((v) => v.id !== id);
      await saveEncryptedVault(activePin, next);
      setVaultEntries(next);
    } finally {
      setVaultBusy(false);
    }
  };

  const handleWipeVault = () => {
    wipeEncryptedVault();
    setVaultExists(false);
    setVaultUnlocked(false);
    setVaultEntries([]);
    setActivePin(null);
    setConfirmWipe(false);
    setRevealedIds({});
    setBioGateOn(false);
    setBioPinLinked(false);
    setBioVerifiedSession(false);
  };

  const handleCopySecret = async (id: string, secret: string) => {
    try {
      await navigator.clipboard.writeText(secret);
      setCopiedId(id);
      window.setTimeout(
        () => setCopiedId((cur) => (cur === id ? null : cur)),
        2000
      );
    } catch {
      setVaultError('Clipboard permission blocked.');
    }
  };

  // ---- Geofence Handlers ----
  const handleUseCurrentGps = () => {
    onRefreshLocation();
    if (currentLocation) {
      setGeoLat(currentLocation.lat.toFixed(6));
      setGeoLng(currentLocation.lng.toFixed(6));
      flashToast(setGeoMsg, 'Current GPS coordinates filled.');
    } else {
      flashToast(setGeoMsg, 'Fetching GPS... please tap again in a second.');
    }
  };

  const handleSubmitGeofence = (e: React.FormEvent) => {
    e.preventDefault();
    const label = geoLabel.trim();
    const lat = Number(geoLat);
    const lng = Number(geoLng);
    if (!label || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      flashToast(setGeoMsg, 'Enter label and valid GPS latitude/longitude.');
      return;
    }
    onAddGeofence({
      label,
      lat,
      lng,
      radiusMeters: geoRadius,
      triggerOn: geoTrigger,
    });
    setGeoLabel('');
    flashToast(setGeoMsg, `Geofence "${label}" (${geoRadius}m) saved.`);
  };

  // ---- Call Summary Handlers ----
  const toggleCallMic = () => {
    if (callMicActive && callRecRef.current) {
      callRecRef.current.stop();
      setCallMicActive(false);
      return;
    }
    const SpeechRec = (
      window as unknown as {
        SpeechRecognition?: new () => {
          lang: string;
          continuous: boolean;
          interimResults: boolean;
          onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
          onerror: (() => void) | null;
          onend: (() => void) | null;
          start: () => void;
          stop: () => void;
        };
        webkitSpeechRecognition?: new () => {
          lang: string;
          continuous: boolean;
          interimResults: boolean;
          onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
          onerror: (() => void) | null;
          onend: (() => void) | null;
          start: () => void;
          stop: () => void;
        };
      }
    ).SpeechRecognition ||
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => {
            lang: string;
            continuous: boolean;
            interimResults: boolean;
            onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
            onerror: (() => void) | null;
            onend: (() => void) | null;
            start: () => void;
            stop: () => void;
          };
        }
      ).webkitSpeechRecognition;
    if (!SpeechRec) {
      setCallError('Voice dictation is not supported on this browser.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'en-IN';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const idx = ev.results.length - 1;
      const chunk = ev.results[idx]?.[0]?.transcript || '';
      if (chunk.trim()) {
        setCallNotes((prev) => `${prev}${prev ? ' ' : ''}${chunk.trim()}`);
      }
    };
    rec.onerror = () => setCallMicActive(false);
    rec.onend = () => setCallMicActive(false);
    callRecRef.current = rec;
    setCallMicActive(true);
    rec.start();
  };

  const handleSummarizeCall = async (e: React.FormEvent) => {
    e.preventDefault();
    setCallError(null);
    if (callNotes.trim().length < 6) {
      setCallError('Paste call notes or dictate a short summary first.');
      return;
    }
    setCallLoading(true);
    try {
      const res = await apiFetch('/api/call/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contactName: callContact.trim() || 'Phone Call',
          transcript: callNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not summarize call.');
      }
      const saved: CallSummaryItem = {
        id: `cs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        contactName: String(data.contactName || callContact.trim() || 'Phone Call'),
        transcript: callNotes.trim(),
        summary: String(data.summary || ''),
        actionItems: Array.isArray(data.actionItems) ? data.actionItems : [],
        followUpReminder: data.followUpReminder || null,
        followUpTask: data.followUpTask || null,
        createdAt: Date.now(),
      };
      onAddCallSummary(saved);
      setCallNotes('');
      setCallContact('');
      flashToast(setActionToast, 'Call summary saved!');
    } catch (err) {
      setCallError(
        err instanceof Error ? err.message : 'Summary request failed.'
      );
    } finally {
      setCallLoading(false);
    }
  };

  // ---- Study Coach Handlers ----
  const handleGenerateStudyPack = async (e: React.FormEvent) => {
    e.preventDefault();
    setStudyError(null);
    if (!studyTopic.trim() && studyNotes.trim().length < 10) {
      setStudyError('Enter a topic name or paste your study notes.');
      return;
    }
    setStudyLoading(true);
    setFlippedCards({});
    setQuizAnswers({});
    try {
      const res = await apiFetch('/api/study/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: studyTopic.trim(),
          notesText: studyNotes.trim(),
          language: studyLang,
          count: 5,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not generate study pack.');
      }
      setStudyPack({
        topic: String(data.topic || studyTopic.trim() || 'Study Pack'),
        summary: String(data.summary || ''),
        flashcards: Array.isArray(data.flashcards) ? data.flashcards : [],
        quiz: Array.isArray(data.quiz) ? data.quiz : [],
        createdAt: Date.now(),
      });
    } catch (err) {
      setStudyError(
        err instanceof Error ? err.message : 'Study generation failed.'
      );
    } finally {
      setStudyLoading(false);
    }
  };

  const quizScore = useMemo(() => {
    if (!studyPack) return { answered: 0, correct: 0 };
    let answered = 0;
    let correct = 0;
    studyPack.quiz.forEach((q, idx) => {
      if (quizAnswers[idx] !== undefined) {
        answered += 1;
        if (quizAnswers[idx] === q.correctIndex) correct += 1;
      }
    });
    return { answered, correct };
  }, [studyPack, quizAnswers]);

  // ---- UPI Handlers ----
  const handleParseManualUpi = () => {
    setUpiError(null);
    const parsed = parseUpiMessage(upiPaste, `manual_${Date.now()}`, 'SMS Paste');
    if (!parsed) {
      setUpiError('Could not detect a debit/credit INR amount in that message.');
      setUpiManualTx(null);
      return;
    }
    setUpiManualTx(parsed);
  };

  const handleAddUpiToHisab = (tx: ParsedUpiTransaction, isManual = false) => {
    onAddExpense({
      amount: tx.amount,
      type: tx.type,
      category: tx.category,
      note: `${tx.merchant}${tx.refId ? ` (Ref: ${tx.refId})` : ''}`,
      dateIso: today,
    });
    if (isManual) {
      setUpiManualTx(null);
      setUpiPaste('');
    } else {
      onDismissUpiId(tx.id);
    }
    flashToast(
      setUpiToast,
      `₹${tx.amount} ${tx.type} (${tx.merchant}) added to Hisab!`
    );
  };

  const tabs: { id: LifeSubTab; label: string; icon: React.ReactNode }[] = [
    { id: 'habits', label: 'Habits & Meds', icon: <Flame className="w-3.5 h-3.5" /> },
    { id: 'vault', label: 'Vault', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
    { id: 'geofence', label: 'Geo & Calls', icon: <MapPin className="w-3.5 h-3.5" /> },
    { id: 'study', label: 'Study & UPI', icon: <GraduationCap className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 px-3 py-4 pb-24 sm:px-6">
      {/* Sub-tab Switcher */}
      <div className="flex items-center gap-1.5 overflow-x-auto rounded-xl border border-slate-200/70 bg-slate-100/80 p-1 dark:border-sky-500/20 dark:bg-[#0B1220]/90">
        {tabs.map((tab) => {
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSubTabChange(tab.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                active
                  ? 'bg-sky-500 text-white shadow-sm shadow-sky-500/30'
                  : 'text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ============ TAB 1: HABITS, WATER & MEDICINE ============ */}
      {activeSubTab === 'habits' && (
        <div className="space-y-4">
          {/* Doctor Prescription & Medical Report AI Card (#3) */}
          <div className="rounded-2xl border border-emerald-500/30 bg-white/95 p-4 shadow-sm dark:border-emerald-500/25 dark:bg-[#0B1220]/95 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-emerald-200">
                  <FileHeart className="h-4 w-4 text-emerald-500" />
                  Doctor Prescription &amp; Medical Report AI
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Parcha, dawai strip ya blood report scan karein — Hinglish summary, lab alert aur 1-tap medicine alarm paayein.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={medCamRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePickMedicalImage}
                  className="hidden"
                />
                <input
                  ref={medFileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/*"
                  onChange={handlePickMedicalImage}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={medScanning}
                  onClick={() => medCamRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {medScanning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                  Camera Scan
                </button>
                <button
                  type="button"
                  disabled={medScanning}
                  onClick={() => medFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300 disabled:opacity-60"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload Report
                </button>
              </div>
            </div>

            <input
              type="text"
              value={medQuestion}
              onChange={(e) => setMedQuestion(e.target.value)}
              placeholder="Optional sawal (e.g. Kaunsi dawai khali pet leni hai? / Hemoglobin normal hai?)"
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900/70 dark:text-white"
            />

            {medError && (
              <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                {medError}
              </p>
            )}

            {medResult && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {medPreviewUrl && (
                      <img
                        src={medPreviewUrl}
                        alt="Medical document"
                        className="h-12 w-12 rounded-lg border border-slate-300 object-cover dark:border-slate-700"
                      />
                    )}
                    <div>
                      <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                        {medResult.documentType.replace('_', ' ')}
                      </span>
                      <p className="mt-1 text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                        {medResult.summary}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSpeak(medResult.summary)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-700 dark:text-sky-300"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    Speak
                  </button>
                </div>

                {medResult.redFlags.length > 0 && (
                  <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-200 space-y-0.5">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                      <span>Doctor Caution &amp; Alerts</span>
                    </div>
                    {medResult.redFlags.map((flag, i) => (
                      <p key={i}>• {flag}</p>
                    ))}
                  </div>
                )}

                {medResult.markers.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Lab Test Markers
                    </p>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {medResult.markers.map((mk, idx) => (
                        <div
                          key={`${mk.name}-${idx}`}
                          className={`rounded-lg border p-2 text-xs ${
                            mk.status === 'normal'
                              ? 'border-emerald-500/30 bg-emerald-500/5'
                              : 'border-amber-500/40 bg-amber-500/10'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 font-semibold">
                            <span className="text-slate-900 dark:text-white">{mk.name}</span>
                            <span
                              className={
                                mk.status === 'normal'
                                  ? 'text-emerald-600 dark:text-emerald-300'
                                  : 'text-amber-600 dark:text-amber-300'
                              }
                            >
                              {mk.value || mk.status}
                            </span>
                          </div>
                          {mk.note && (
                            <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                              {mk.note}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {medResult.medicines.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Detected Medicines ({medResult.medicines.length})
                      </p>
                      <button
                        type="button"
                        onClick={handleAddAllMedicines}
                        className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-700"
                      >
                        <Bell className="h-3 w-3" />
                        Add All Meds &amp; Alarms
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {medResult.medicines.map((med, idx) => {
                        const added = Boolean(medAddedNames[med.name]);
                        return (
                          <div
                            key={`${med.name}-${idx}`}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-950/70"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                                {med.name} · <span className="text-sky-600 dark:text-sky-300">{med.dosage}</span>
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {med.timingLabel} · Alarms: {med.suggestedTimesHHMM.join(', ')}
                                {med.durationDays ? ` · ${med.durationDays} days` : ''}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={added}
                              onClick={() => handleAddMedicineSchedule(med)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                                added
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
                              }`}
                            >
                              {added ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                              {added ? 'Added' : 'Add & Alarm'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <form
            onSubmit={handleSubmitHabit}
            className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90"
          >
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
              <Flame className="h-4 w-4 text-sky-500" />
              Add Habit, Water Goal or Medicine
            </h2>
            <div className="mb-3 flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'habit', label: 'Habit', icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
                  { id: 'water', label: 'Water', icon: <Droplets className="w-3.5 h-3.5" /> },
                  { id: 'medicine', label: 'Medicine', icon: <Pill className="w-3.5 h-3.5" /> },
                ] as const
              ).map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => handleKindChange(k.id)}
                  className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                    habitKind === k.id
                      ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                      : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {k.icon}
                  {k.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <input
                type="text"
                value={habitTitle}
                onChange={(e) => setHabitTitle(e.target.value)}
                placeholder={
                  habitKind === 'water'
                    ? 'e.g. Daily Water'
                    : habitKind === 'medicine'
                      ? 'e.g. Vitamin D / Tablet'
                      : 'e.g. Morning Walk / Reading'
                }
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-5"
              />
              <input
                type="number"
                min={1}
                value={habitTarget}
                onChange={(e) => setHabitTarget(e.target.value)}
                placeholder="Target"
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-2"
              />
              <input
                type="text"
                value={habitUnit}
                onChange={(e) => setHabitUnit(e.target.value)}
                placeholder="Unit"
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-2"
              />
              <input
                type="time"
                value={habitReminder}
                onChange={(e) => setHabitReminder(e.target.value)}
                title="Optional daily alarm reminder"
                className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-3"
              />
            </div>
            <div className="mt-3 flex items-center justify-between">
              <span className="text-xs text-emerald-600 dark:text-emerald-400">
                {habitToast || ''}
              </span>
              <button
                type="submit"
                className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-600"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Tracker
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {habits.length === 0 ? (
              <div className="col-span-full rounded-2xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No habits, water goals, or medicine reminders added yet.
              </div>
            ) : (
              habits.map((item) => {
                const doneCount =
                  item.lastCompletedDate === today ? item.completedToday : 0;
                const pct = Math.min(
                  100,
                  Math.round((doneCount / Math.max(1, item.dailyTarget)) * 100)
                );
                const step = item.kind === 'water' ? 250 : 1;
                const isComplete = doneCount >= item.dailyTarget;
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {item.kind === 'water' ? (
                            <Droplets className="h-4 w-4 text-sky-400" />
                          ) : item.kind === 'medicine' ? (
                            <Pill className="h-4 w-4 text-emerald-400" />
                          ) : (
                            <Flame className="h-4 w-4 text-amber-400" />
                          )}
                          <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                            {item.title}
                          </h3>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span>
                            {doneCount} / {item.dailyTarget} {item.unit}
                          </span>
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-600 dark:text-amber-300">
                            <Flame className="h-3 w-3" /> {item.streak}d streak
                          </span>
                          {item.reminderTime && (
                            <span className="inline-flex items-center gap-0.5">
                              <Bell className="h-3 w-3" /> {item.reminderTime}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteHabit(item.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                        title="Delete tracker"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className={`h-full transition-all ${
                          isComplete ? 'bg-emerald-500' : 'bg-sky-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="mt-3 flex items-center justify-between">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {isComplete ? 'Daily target completed!' : `${pct}% today`}
                      </span>
                      <button
                        type="button"
                        onClick={() => onIncrementHabit(item.id, step)}
                        className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition ${
                          isComplete
                            ? 'bg-emerald-600 hover:bg-emerald-700'
                            : 'bg-sky-500 hover:bg-sky-600'
                        }`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {item.kind === 'water' ? '+250 ml' : '+1'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ============ TAB 2: ENCRYPTED PERSONAL VAULT ============ */}
      {activeSubTab === 'vault' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
                  <ShieldCheck className="h-4 w-4 text-emerald-500" />
                  Personal Encrypted Vault (AES-GCM 256-bit)
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Encrypted locally on your device using PBKDF2 + AES-GCM. Plaintext secrets and your PIN are never saved or uploaded.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {vaultUnlocked && (
                  <>
                    <button
                      type="button"
                      onClick={handleToggleBiometricGate}
                      className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                        bioGateOn
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {bioGateOn ? 'Voice+Face Gate: ON' : 'Enable Voice+Face Lock'}
                    </button>
                    <button
                      type="button"
                      onClick={handleLockVault}
                      className="flex items-center gap-1 rounded-lg border border-sky-500/40 px-2.5 py-1.5 text-xs font-semibold text-sky-600 hover:bg-sky-500/10 dark:text-sky-300"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      Lock Now
                    </button>
                  </>
                )}
              </div>
            </div>

            {bioStatusMsg && (
              <div className="mt-3 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs text-sky-700 dark:text-sky-200">
                {bioStatusMsg}
              </div>
            )}

            {vaultError && (
              <div className="mt-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                {vaultError}
              </div>
            )}

            {!vaultExists ? (
              <form onSubmit={handleSetupVault} className="mt-4 max-w-sm space-y-2.5">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  Create a Vault PIN (minimum 4 digits or characters)
                </p>
                <input
                  type="password"
                  value={vaultPinInput}
                  onChange={(e) => setVaultPinInput(e.target.value)}
                  placeholder="Enter new PIN"
                  autoComplete="new-password"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900/70 dark:text-white"
                />
                <input
                  type="password"
                  value={vaultPinConfirm}
                  onChange={(e) => setVaultPinConfirm(e.target.value)}
                  placeholder="Confirm PIN"
                  autoComplete="new-password"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900/70 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={vaultBusy}
                  className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  {vaultBusy ? 'Encrypting...' : 'Create Encrypted Vault'}
                </button>
              </form>
            ) : !vaultUnlocked ? (
              <div className="mt-4 max-w-md space-y-3">
                {hasOwnerBiometrics && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                          Owner-Only Voice + Face Unlock
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {bioGateOn
                            ? 'Strict Biometric Gate ON — sirf owner ki awaaz/chehre se khulega.'
                            : bioPinLinked
                              ? '1-tap Voice + Face verification se seedha vault kholen.'
                              : 'Pehle Voice/Face verify karein aur PIN link karein.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={bioBusy || vaultBusy}
                        onClick={() => void handleBiometricUnlockVault()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {bioBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mic className="h-3.5 w-3.5" />}
                        {bioBusy ? 'Verifying...' : 'Voice + Face Unlock'}
                      </button>
                    </div>
                  </div>
                )}

                <form onSubmit={handleUnlockVault} className="flex gap-2">
                  <input
                    type="password"
                    value={vaultPinInput}
                    onChange={(e) => setVaultPinInput(e.target.value)}
                    placeholder={
                      bioGateOn && hasOwnerBiometrics && !bioVerifiedSession
                        ? 'Pehle Voice/Face verify ya PIN daalein'
                        : 'Enter Vault PIN'
                    }
                    autoComplete="current-password"
                    className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900/70 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={vaultBusy || bioBusy}
                    className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-600 disabled:opacity-60"
                  >
                    <Unlock className="h-3.5 w-3.5" />
                    {vaultBusy ? 'Unlocking...' : 'Unlock'}
                  </button>
                </form>
                {!confirmWipe ? (
                  <button
                    type="button"
                    onClick={() => setConfirmWipe(true)}
                    className="text-[11px] text-rose-500 hover:underline"
                  >
                    Forgot PIN? Wipe & reset vault
                  </button>
                ) : (
                  <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2 text-xs text-rose-600 dark:text-rose-300">
                    <span>Delete all encrypted entries?</span>
                    <button
                      type="button"
                      onClick={handleWipeVault}
                      className="rounded bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white"
                    >
                      Yes, Wipe
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmWipe(false)}
                      className="rounded px-2 py-1 text-[11px] text-slate-600 dark:text-slate-300"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <form onSubmit={handleAddVaultEntry} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <input
                    type="text"
                    value={newVaultTitle}
                    onChange={(e) => setNewVaultTitle(e.target.value)}
                    placeholder="Title (e.g. Gmail, ATM PIN, PAN)"
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-4"
                  />
                  <select
                    value={newVaultCategory}
                    onChange={(e) => setNewVaultCategory(e.target.value as VaultCategory)}
                    className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-2"
                  >
                    <option value="password">Password</option>
                    <option value="id">ID / Doc</option>
                    <option value="card">Card</option>
                    <option value="note">Secret Note</option>
                  </select>
                  <input
                    type="password"
                    value={newVaultSecret}
                    onChange={(e) => setNewVaultSecret(e.target.value)}
                    placeholder="Secret value"
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-3"
                  />
                  <button
                    type="submit"
                    disabled={vaultBusy}
                    className="flex items-center justify-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 sm:col-span-3"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Encrypt & Save
                  </button>
                  <input
                    type="text"
                    value={newVaultNotes}
                    onChange={(e) => setNewVaultNotes(e.target.value)}
                    placeholder="Optional note / username"
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-12"
                  />
                </form>

                <div className="space-y-2">
                  {vaultEntries.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                      Vault is unlocked and empty. Add your first secret above.
                    </p>
                  ) : (
                    vaultEntries.map((entry) => {
                      const shown = Boolean(revealedIds[entry.id]);
                      return (
                        <div
                          key={entry.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                                {entry.title}
                              </span>
                              <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-sky-600 dark:text-sky-300">
                                {entry.category}
                              </span>
                            </div>
                            <p className="mt-1 font-mono text-xs text-slate-700 dark:text-slate-300">
                              {shown ? entry.secret : '••••••••••••'}
                            </p>
                            {entry.notes && (
                              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                {entry.notes}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedIds((p) => ({
                                  ...p,
                                  [entry.id]: !p[entry.id],
                                }))
                              }
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-800"
                              title={shown ? 'Hide' : 'Reveal'}
                            >
                              {shown ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopySecret(entry.id, entry.secret)
                              }
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-800"
                              title="Copy secret"
                            >
                              {copiedId === entry.id ? (
                                <Check className="h-4 w-4 text-emerald-500" />
                              ) : (
                                <Copy className="h-4 w-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteVaultEntry(entry.id)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                              title="Delete entry"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============ TAB 3: GEOFENCING & AUTO CALL SUMMARY ============ */}
      {activeSubTab === 'geofence' && (
        <div className="space-y-4">
          {/* Geofence Card */}
          <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
                <MapPin className="h-4 w-4 text-sky-500" />
                Location-Based Reminders (Geofencing)
              </h2>
              <button
                type="button"
                onClick={handleUseCurrentGps}
                className="rounded-lg border border-sky-500/40 px-2.5 py-1 text-xs font-semibold text-sky-600 hover:bg-sky-500/10 dark:text-sky-300"
              >
                Use Current GPS
              </button>
            </div>
            <form onSubmit={handleSubmitGeofence} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <input
                type="text"
                value={geoLabel}
                onChange={(e) => setGeoLabel(e.target.value)}
                placeholder="Reminder (e.g. Doodh lena jab ghar pahuchu)"
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-5"
              />
              <input
                type="text"
                value={geoLat}
                onChange={(e) => setGeoLat(e.target.value)}
                placeholder="Lat"
                className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-2"
              />
              <input
                type="text"
                value={geoLng}
                onChange={(e) => setGeoLng(e.target.value)}
                placeholder="Lng"
                className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-2"
              />
              <select
                value={geoTrigger}
                onChange={(e) =>
                  setGeoTrigger(e.target.value as 'enter' | 'exit')
                }
                className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-3"
              >
                <option value="enter">When I Arrive (Enter)</option>
                <option value="exit">When I Leave (Exit)</option>
              </select>
              <div className="flex items-center gap-3 sm:col-span-9">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Radius: <strong className="text-sky-500">{geoRadius}m</strong>
                </span>
                <input
                  type="range"
                  min={100}
                  max={2000}
                  step={50}
                  value={geoRadius}
                  onChange={(e) => setGeoRadius(Number(e.target.value))}
                  className="flex-1 accent-sky-500"
                />
              </div>
              <button
                type="submit"
                className="flex items-center justify-center gap-1 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-600 sm:col-span-3"
              >
                <Plus className="h-3.5 w-3.5" />
                Save Geo
              </button>
            </form>
            {geoMsg && (
              <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400">
                {geoMsg}
              </p>
            )}
            <div className="mt-3 space-y-2">
              {geofences.length === 0 ? (
                <p className="py-3 text-center text-xs text-slate-500 dark:text-slate-400">
                  No location reminders yet.
                </p>
              ) : (
                geofences.map((g) => (
                  <div
                    key={g.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {g.label}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {g.triggerOn === 'enter' ? 'On arrival' : 'On exit'} · {g.radiusMeters}m ·{' '}
                        {g.lat.toFixed(4)}, {g.lng.toFixed(4)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleGeofence(g.id)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                          g.enabled
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                            : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {g.enabled ? 'Active' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteGeofence(g.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Auto Call Summary & Follow-Up */}
          <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
              <PhoneCall className="h-4 w-4 text-sky-500" />
              Auto Call Summary & Smart Follow-Up
            </h2>
            <form onSubmit={handleSummarizeCall} className="space-y-2.5">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={callContact}
                  onChange={(e) => setCallContact(e.target.value)}
                  placeholder="Contact name (e.g. Rahul Sir)"
                  className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white"
                />
                <button
                  type="button"
                  onClick={toggleCallMic}
                  className={`flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-semibold ${
                    callMicActive
                      ? 'border-rose-500 bg-rose-500/15 text-rose-500'
                      : 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {callMicActive ? (
                    <>
                      <MicOff className="h-3.5 w-3.5" /> Stop
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5" /> Dictate
                    </>
                  )}
                </button>
              </div>
              <textarea
                rows={3}
                value={callNotes}
                onChange={(e) => setCallNotes(e.target.value)}
                placeholder="Paste call transcript or speak what was discussed..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white"
              />
              {callError && (
                <p className="text-xs text-rose-500">{callError}</p>
              )}
              {actionToast && (
                <p className="text-xs text-emerald-500">{actionToast}</p>
              )}
              <button
                type="submit"
                disabled={callLoading}
                className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-600 disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {callLoading ? 'Summarizing...' : 'Summarize Call'}
              </button>
            </form>

            <div className="mt-4 space-y-2.5">
              {callSummaries.map((cs) => (
                <div
                  key={cs.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {cs.contactName}
                    </h3>
                    <button
                      type="button"
                      onClick={() => onDeleteCallSummary(cs.id)}
                      className="text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {cs.summary}
                  </p>
                  {cs.actionItems.length > 0 && (
                    <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-slate-600 dark:text-slate-400">
                      {cs.actionItems.map((ai, i) => (
                        <li key={i}>{ai}</li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {cs.followUpTask && (
                      <button
                        type="button"
                        onClick={() => {
                          onAddTask(cs.followUpTask!, `From call with ${cs.contactName}`);
                          flashToast(setActionToast, `Task added: ${cs.followUpTask}`);
                        }}
                        className="rounded-lg bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-600 hover:bg-sky-500/25 dark:text-sky-300"
                      >
                        + Task: {cs.followUpTask}
                      </button>
                    )}
                    {cs.followUpReminder && (
                      <button
                        type="button"
                        onClick={() => {
                          const now = new Date(Date.now() + 60 * 60 * 1000);
                          const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
                          onAddAlarm(cs.followUpReminder!, hhmm);
                          flashToast(setActionToast, `Reminder alarm set for ${hhmm}`);
                        }}
                        className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-600 hover:bg-emerald-500/25 dark:text-emerald-300"
                      >
                        + Reminder: {cs.followUpReminder}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ============ TAB 4: AI STUDY COACH & SMART UPI PARSER ============ */}
      {activeSubTab === 'study' && (
        <div className="space-y-4">
          {/* AI Study / Exam Coach */}
          <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
              <GraduationCap className="h-4 w-4 text-sky-500" />
              AI Study & Exam Coach (Flashcards + Quiz)
            </h2>
            <form onSubmit={handleGenerateStudyPack} className="space-y-2.5">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <input
                  type="text"
                  value={studyTopic}
                  onChange={(e) => setStudyTopic(e.target.value)}
                  placeholder="Topic (e.g. Photosynthesis, Indian Constitution, OOPs)"
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-9"
                />
                <select
                  value={studyLang}
                  onChange={(e) =>
                    setStudyLang(
                      e.target.value as 'hinglish' | 'hindi' | 'english'
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white sm:col-span-3"
                >
                  <option value="hinglish">Hinglish</option>
                  <option value="hindi">Hindi</option>
                  <option value="english">English</option>
                </select>
              </div>
              <textarea
                rows={3}
                value={studyNotes}
                onChange={(e) => setStudyNotes(e.target.value)}
                placeholder="Optional: Paste your notes/chapter text for customized flashcards & MCQs..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white"
              />
              {studyError && (
                <p className="text-xs text-rose-500">{studyError}</p>
              )}
              <button
                type="submit"
                disabled={studyLoading}
                className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-600 disabled:opacity-60"
              >
                <BookOpen className="h-3.5 w-3.5" />
                {studyLoading ? 'Generating Study Pack...' : 'Generate Flashcards & Quiz'}
              </button>
            </form>

            {studyPack && (
              <div className="mt-4 space-y-4">
                <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-sky-100">
                      {studyPack.topic}
                    </h3>
                    <button
                      type="button"
                      onClick={() => onSpeak(studyPack.summary)}
                      className="flex items-center gap-1 rounded-lg bg-sky-500/20 px-2 py-1 text-[11px] font-semibold text-sky-600 dark:text-sky-200"
                    >
                      <Volume2 className="h-3 w-3" /> Speak
                    </button>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                    {studyPack.summary}
                  </p>
                </div>

                {studyPack.flashcards.length > 0 && (
                  <div>
                    <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Flashcards (Tap to flip)
                    </h4>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {studyPack.flashcards.map((fc, idx) => {
                        const flipped = Boolean(flippedCards[idx]);
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setFlippedCards((p) => ({
                                ...p,
                                [idx]: !p[idx],
                              }))
                            }
                            className={`min-h-[84px] rounded-xl border p-3 text-left transition ${
                              flipped
                                ? 'border-emerald-500/40 bg-emerald-500/10'
                                : 'border-slate-200 bg-slate-50/70 hover:border-sky-400 dark:border-slate-800 dark:bg-slate-900/60'
                            }`}
                          >
                            <div className="flex items-center justify-between text-[10px] font-semibold uppercase text-slate-400">
                              <span>{flipped ? 'Answer' : `Card #${idx + 1}`}</span>
                              <RotateCcw className="h-3 w-3" />
                            </div>
                            <p className="mt-1 text-xs font-medium text-slate-800 dark:text-slate-100">
                              {flipped ? fc.back : fc.front}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {studyPack.quiz.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        MCQ Quiz
                      </h4>
                      <span className="rounded bg-sky-500/15 px-2 py-0.5 text-xs font-semibold text-sky-600 dark:text-sky-300">
                        Score: {quizScore.correct} / {quizScore.answered}
                      </span>
                    </div>
                    {studyPack.quiz.map((q, qi) => {
                      const picked = quizAnswers[qi];
                      const isAnswered = picked !== undefined;
                      return (
                        <div
                          key={qi}
                          className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60"
                        >
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">
                            Q{qi + 1}. {q.question}
                          </p>
                          <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                            {q.options.map((opt, oi) => {
                              const isCorrect = oi === q.correctIndex;
                              const isSelected = oi === picked;
                              let cls =
                                'border-slate-200 bg-white text-slate-700 hover:border-sky-400 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200';
                              if (isAnswered) {
                                if (isCorrect) {
                                  cls =
                                    'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-200';
                                } else if (isSelected) {
                                  cls =
                                    'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-200';
                                }
                              }
                              return (
                                <button
                                  key={oi}
                                  type="button"
                                  onClick={() =>
                                    setQuizAnswers((p) => ({
                                      ...p,
                                      [qi]: oi,
                                    }))
                                  }
                                  className={`rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition ${cls}`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                          {isAnswered && q.explanation && (
                            <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-300">
                              💡 {q.explanation}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Smart UPI / Payment SMS Parser */}
          <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
              <Wallet className="h-4 w-4 text-emerald-500" />
              Smart UPI / Bank SMS Parser (Hisab Auto-Add)
            </h2>
            <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
              Automatically scans PhonePe, GPay, Paytm & bank notifications, or paste any payment SMS below to add it to Hisab in one tap.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={upiPaste}
                onChange={(e) => setUpiPaste(e.target.value)}
                placeholder="Paste SMS: e.g. Rs.250 debited via UPI to Zomato Ref 123456"
                className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white"
              />
              <button
                type="button"
                onClick={handleParseManualUpi}
                className="rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-600"
              >
                Parse SMS
              </button>
            </div>
            {upiError && <p className="mt-2 text-xs text-rose-500">{upiError}</p>}
            {upiToast && (
              <p className="mt-2 text-xs text-emerald-500">{upiToast}</p>
            )}

            {upiManualTx && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    {upiManualTx.type === 'income' ? '+' : '-'}₹{upiManualTx.amount} ·{' '}
                    {upiManualTx.merchant}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    Category: {upiManualTx.category}
                    {upiManualTx.refId ? ` · Ref ${upiManualTx.refId}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleAddUpiToHisab(upiManualTx, true)}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  Add to Hisab
                </button>
              </div>
            )}

            <div className="mt-3 space-y-2">
              {detectedUpiList.length === 0 ? (
                <p className="py-2 text-center text-xs text-slate-500 dark:text-slate-400">
                  No new payment alerts detected from phone notifications.
                </p>
              ) : (
                detectedUpiList.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                        {tx.type === 'income' ? '+' : '-'}₹{tx.amount} · {tx.merchant}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {tx.source} · {tx.category}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleAddUpiToHisab(tx, false)}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                      >
                        Add to Hisab
                      </button>
                      <button
                        type="button"
                        onClick={() => onDismissUpiId(tx.id)}
                        className="rounded-lg border border-slate-300 px-2 py-1.5 text-[11px] text-slate-500 dark:border-slate-700 dark:text-slate-400"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
