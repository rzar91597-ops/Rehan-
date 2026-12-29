import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  HeartPulse,
  MapPin,
  MessageCircle,
  PhoneCall,
  RefreshCw,
  Save,
  Share2,
  ShieldAlert,
} from 'lucide-react';
import { usePersistentState } from '../../hooks/usePersistentState';
import type { LocationSnapshot, MedicalIdCard } from '../../types/assistant';

interface SosPanelProps {
  currentLocation: LocationSnapshot | null;
  onRefreshLocation: () => void;
  userName?: string;
}

const DEFAULT_MEDICAL_ID: MedicalIdCard = {
  fullName: '',
  bloodGroup: 'O+',
  allergies: '',
  conditions: '',
  medications: '',
  emergencyName: '',
  emergencyPhone: '',
  doctorPhone: '',
  organDonor: false,
  notes: '',
};

const EMERGENCY_NUMBERS = [
  { num: '112', label: 'All-in-One SOS', color: 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300' },
  { num: '108', label: 'Ambulance', color: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
  { num: '100', label: 'Police', color: 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300' },
  { num: '101', label: 'Fire Brigade', color: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300' },
  { num: '1930', label: 'Cyber Fraud', color: 'border-violet-500/40 bg-violet-500/10 text-violet-700 dark:text-violet-300' },
  { num: '181', label: 'Women Helpline', color: 'border-pink-500/40 bg-pink-500/10 text-pink-700 dark:text-pink-300' },
];

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'];

function cleanDigits(phone: string): string {
  return phone.replace(/[^\d+]/g, '');
}

export function SosPanel({ currentLocation, onRefreshLocation, userName }: SosPanelProps) {
  const [medicalId, setMedicalId] = usePersistentState<MedicalIdCard>(
    'jarvis_medical_id_v1',
    { ...DEFAULT_MEDICAL_ID, fullName: userName || '' }
  );
  const [editing, setEditing] = useState(!medicalId.emergencyPhone);
  const [draft, setDraft] = useState<MedicalIdCard>(medicalId);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [sosActive, setSosActive] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [liveCoords, setLiveCoords] = useState<{ lat: number; lng: number } | null>(null);

  const effectiveCoords =
    liveCoords ||
    (currentLocation ? { lat: currentLocation.lat, lng: currentLocation.lng } : null);

  const buildSosMessage = (coords: { lat: number; lng: number } | null) => {
    const who = medicalId.fullName || userName || 'Main';
    const lines = [
      `EMERGENCY SOS! ${who} ko turant madad ki zarurat hai.`,
      medicalId.bloodGroup ? `Blood Group: ${medicalId.bloodGroup}` : '',
      medicalId.allergies ? `Allergies: ${medicalId.allergies}` : '',
      medicalId.conditions ? `Medical Info: ${medicalId.conditions}` : '',
    ].filter(Boolean);
    if (coords) {
      const mapsLink = `https://www.google.com/maps?q=${coords.lat.toFixed(6)},${coords.lng.toFixed(6)}`;
      lines.push(`Live Location: ${mapsLink}`);
      if (currentLocation?.shortLabel) {
        lines.push(`Area: ${currentLocation.shortLabel}`);
      }
    } else {
      lines.push('GPS location unavailable — please call me immediately.');
    }
    return lines.join('\n');
  };

  const fetchFreshGps = (): Promise<{ lat: number; lng: number } | null> => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve(effectiveCoords);
        return;
      }
      setGpsLoading(true);
      onRefreshLocation();
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setLiveCoords(next);
          setGpsLoading(false);
          resolve(next);
        },
        () => {
          setGpsLoading(false);
          resolve(effectiveCoords);
        },
        { enableHighAccuracy: true, timeout: 7000, maximumAge: 10000 }
      );
    });
  };

  const handleCopySos = async () => {
    const coords = await fetchFreshGps();
    const msg = buildSosMessage(coords);
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 2500);
    } catch {
      // Fallback ignored safely
    }
  };

  const handleTriggerSos = async () => {
    setSosActive(true);
    const coords = await fetchFreshGps();
    const msg = buildSosMessage(coords);
    if (navigator.share) {
      try {
        await navigator.share({ title: 'EMERGENCY SOS ALERT', text: msg });
        return;
      } catch {
        // User cancelled or share failed; fall through to keeping panel visible
      }
    }
  };

  const handleSaveCard = () => {
    setMedicalId(draft);
    setEditing(false);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2200);
  };

  const sosMessage = buildSosMessage(effectiveCoords);
  const emergencyDigits = cleanDigits(medicalId.emergencyPhone);
  const waDigits = emergencyDigits.replace(/^\+/, '');
  const smsHref = emergencyDigits
    ? `sms:${emergencyDigits}?body=${encodeURIComponent(sosMessage)}`
    : `sms:?body=${encodeURIComponent(sosMessage)}`;
  const waHref = waDigits
    ? `https://wa.me/${waDigits.length === 10 ? `91${waDigits}` : waDigits}?text=${encodeURIComponent(sosMessage)}`
    : `https://wa.me/?text=${encodeURIComponent(sosMessage)}`;

  return (
    <div className="space-y-4">
      {/* Big One-Tap SOS Hero */}
      <div className="rounded-2xl border border-rose-500/35 bg-gradient-to-br from-rose-500/15 via-white to-rose-500/5 dark:from-rose-950/60 dark:via-[#0B1220] dark:to-rose-950/30 p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
              <ShieldAlert className="w-5 h-5" />
              <h2 className="font-display font-bold text-base tracking-wide">
                Emergency SOS Alert
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 max-w-xl">
              1 tap me apni live GPS location, blood group aur medical details ke sath alert bhejein — bilkul free aur instant.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-zinc-600 dark:text-zinc-400">
              <MapPin className="w-3.5 h-3.5 text-rose-500" />
              <span>
                {effectiveCoords
                  ? `${effectiveCoords.lat.toFixed(5)}, ${effectiveCoords.lng.toFixed(5)}${currentLocation?.shortLabel ? ` · ${currentLocation.shortLabel}` : ''}`
                  : 'GPS abhi capture nahi hua — button dabate hi fetch hoga'}
              </span>
              <button
                type="button"
                onClick={() => void fetchFreshGps()}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-rose-500/30 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 transition-colors"
              >
                <RefreshCw className={`w-3 h-3 ${gpsLoading ? 'animate-spin' : ''}`} />
                GPS
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleTriggerSos()}
            className={`w-full sm:w-auto px-6 py-4 rounded-2xl font-display font-bold text-base tracking-wider text-white bg-rose-600 hover:bg-rose-500 active:scale-[0.98] shadow-[0_0_24px_rgba(244,63,94,0.45)] transition-all flex items-center justify-center gap-2 shrink-0 ${
              sosActive ? 'ring-4 ring-rose-400/60' : ''
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
            <span>{gpsLoading ? 'LOCATING...' : 'SEND SOS'}</span>
          </button>
        </div>

        {/* Direct Dispatch Actions */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4 pt-4 border-t border-rose-500/20">
          <a
            href={smsHref}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-rose-600/15 hover:bg-rose-600/25 border border-rose-500/35 text-xs font-medium text-rose-700 dark:text-rose-200 transition-colors"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            SOS SMS
          </a>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-xs font-medium text-emerald-700 dark:text-emerald-200 transition-colors"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            WhatsApp SOS
          </a>
          <button
            type="button"
            onClick={() => void handleCopySos()}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-zinc-100 dark:bg-white/5 hover:bg-zinc-200 dark:hover:bg-white/10 border border-zinc-200 dark:border-white/10 text-xs font-medium text-zinc-800 dark:text-zinc-200 transition-colors"
          >
            {copiedNotice ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedNotice ? 'Copied!' : 'Copy Alert'}
          </button>
          <a
            href={emergencyDigits ? `tel:${emergencyDigits}` : 'tel:112'}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-xs font-medium text-sky-700 dark:text-sky-200 transition-colors"
          >
            <Share2 className="w-3.5 h-3.5" />
            {medicalId.emergencyName ? `Call ${medicalId.emergencyName.split(' ')[0]}` : 'Call 112'}
          </a>
        </div>
      </div>

      {/* Quick India Emergency Dial */}
      <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4">
        <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-sky-100 mb-3">
          India Emergency Helplines (1-Tap Call)
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {EMERGENCY_NUMBERS.map((item) => (
            <a
              key={item.num}
              href={`tel:${item.num}`}
              className={`flex flex-col items-center justify-center py-3 px-2 rounded-xl border text-center hover:brightness-110 transition-all ${item.color}`}
            >
              <span className="font-display font-bold text-lg tabular-nums">{item.num}</span>
              <span className="text-[11px] opacity-90 mt-0.5">{item.label}</span>
            </a>
          ))}
        </div>
      </div>

      {/* Medical ID Card */}
      <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <HeartPulse className="w-4 h-4 text-rose-500" />
            <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-sky-100">
              Medical ID Card (Offline Saved)
            </h3>
          </div>
          {!editing ? (
            <button
              type="button"
              onClick={() => {
                setDraft(medicalId);
                setEditing(true);
              }}
              className="px-3 py-1 rounded-lg text-xs font-medium border border-zinc-200 dark:border-sky-500/30 text-zinc-700 dark:text-sky-300 hover:bg-zinc-100 dark:hover:bg-sky-500/10"
            >
              Edit Card
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSaveCard}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-medium bg-sky-600 hover:bg-sky-500 text-white"
            >
              <Save className="w-3.5 h-3.5" />
              Save
            </button>
          )}
        </div>

        {savedNotice && (
          <div className="mb-3 text-xs text-emerald-600 dark:text-emerald-400">
            Medical ID securely saved on this device.
          </div>
        )}

        {editing ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-zinc-600 dark:text-zinc-400">Full Name</span>
              <input
                type="text"
                value={draft.fullName}
                onChange={(e) => setDraft({ ...draft, fullName: e.target.value })}
                placeholder="Aapka naam"
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100 outline-none focus:border-sky-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-600 dark:text-zinc-400">Blood Group</span>
              <select
                value={draft.bloodGroup}
                onChange={(e) => setDraft({ ...draft, bloodGroup: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100 outline-none focus:border-sky-500"
              >
                {BLOOD_GROUPS.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-zinc-600 dark:text-zinc-400">Emergency Contact Name</span>
              <input
                type="text"
                value={draft.emergencyName}
                onChange={(e) => setDraft({ ...draft, emergencyName: e.target.value })}
                placeholder="e.g. Papa / Bhai / Dost"
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100 outline-none focus:border-sky-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-600 dark:text-zinc-400">Emergency Phone Number</span>
              <input
                type="tel"
                value={draft.emergencyPhone}
                onChange={(e) => setDraft({ ...draft, emergencyPhone: e.target.value })}
                placeholder="e.g. 9876543210"
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100 outline-none focus:border-sky-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-600 dark:text-zinc-400">Allergies (agar koi ho)</span>
              <input
                type="text"
                value={draft.allergies}
                onChange={(e) => setDraft({ ...draft, allergies: e.target.value })}
                placeholder="e.g. Penicillin, Dust"
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100 outline-none focus:border-sky-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-600 dark:text-zinc-400">Medical Conditions</span>
              <input
                type="text"
                value={draft.conditions}
                onChange={(e) => setDraft({ ...draft, conditions: e.target.value })}
                placeholder="e.g. Asthma, BP, Sugar"
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100 outline-none focus:border-sky-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-600 dark:text-zinc-400">Regular Medicines</span>
              <input
                type="text"
                value={draft.medications}
                onChange={(e) => setDraft({ ...draft, medications: e.target.value })}
                placeholder="Jo dawai roz lete hain"
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100 outline-none focus:border-sky-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-600 dark:text-zinc-400">Family Doctor Phone</span>
              <input
                type="tel"
                value={draft.doctorPhone || ''}
                onChange={(e) => setDraft({ ...draft, doctorPhone: e.target.value })}
                placeholder="Optional"
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] text-zinc-900 dark:text-zinc-100 outline-none focus:border-sky-500"
              />
            </label>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#060B14] border border-zinc-200/70 dark:border-sky-500/15">
              <div className="text-zinc-500 dark:text-zinc-400">Name</div>
              <div className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5 truncate">
                {medicalId.fullName || 'Not set'}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25">
              <div className="text-rose-600 dark:text-rose-300">Blood Group</div>
              <div className="font-display font-bold text-base text-rose-700 dark:text-rose-200 mt-0.5">
                {medicalId.bloodGroup || 'Unknown'}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#060B14] border border-zinc-200/70 dark:border-sky-500/15">
              <div className="text-zinc-500 dark:text-zinc-400">Trusted Contact</div>
              <div className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5 truncate">
                {medicalId.emergencyName || 'Not set'}
              </div>
              {medicalId.emergencyPhone && (
                <div className="text-sky-600 dark:text-sky-400 tabular-nums mt-0.5">
                  {medicalId.emergencyPhone}
                </div>
              )}
            </div>
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#060B14] border border-zinc-200/70 dark:border-sky-500/15">
              <div className="text-zinc-500 dark:text-zinc-400">Allergies / Info</div>
              <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5 line-clamp-2">
                {medicalId.allergies || medicalId.conditions || 'None listed'}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
