import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Mic,
  Play,
  Plus,
  RotateCcw,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { apiFetch } from '../lib/apiBase';
import { captureFrontCameraSnapshot } from '../lib/faceLock';
import {
  captureWavVoiceSample,
  computePitchRangeHz,
} from '../lib/voiceLock';
import type { OwnerVoiceSample, UserProfile } from '../types/assistant';

interface VoiceLockSectionProps {
  profile: UserProfile;
  onUpdateProfile: (next: UserProfile) => void;
}

const EXTRA_SAMPLE_PROMPTS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Thoda Door / Room Distance',
    prompt: 'Phone se 1-2 kadam door reh kar bolein: "Hey Jarvis, aaj ka site hisab aur hazri batao."',
  },
  {
    label: 'Normal / Tez Tone',
    prompt: 'Apne normal natural tone me bolein: "Jarvis, yeh meri awaaz hai — torch on karo aur meri baat sunna."',
  },
];

export function VoiceLockSection({
  profile,
  onUpdateProfile,
}: VoiceLockSectionProps) {
  const [mode, setMode] = useState<'idle' | 'enrolling' | 'adding_extra' | 'testing'>('idle');
  const [level, setLevel] = useState(0);
  const [progressMs, setProgressMs] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPlayingSample, setIsPlayingSample] = useState(false);
  const [testResult, setTestResult] = useState<{
    isOwner: boolean;
    confidence: string;
    reason: string;
  } | null>(null);
  const [faceBusy, setFaceBusy] = useState<'idle' | 'saving' | 'testing'>('idle');
  const [faceResult, setFaceResult] = useState<{
    isOwner: boolean;
    reason: string;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const voicePrint = profile.ownerVoicePrint ?? null;
  const extraSamples = voicePrint?.extraSamples ?? [];
  const totalSamples = voicePrint ? 1 + extraSamples.length : 0;
  const isLocked = Boolean(profile.voiceLockEnabled && voicePrint);
  const assistantName = profile.assistantName?.trim() || 'Jarvis';
  const nextExtraPrompt =
    EXTRA_SAMPLE_PROMPTS[extraSamples.length] || EXTRA_SAMPLE_PROMPTS[0];

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const handleEnroll = async () => {
    setErrorMsg(null);
    setTestResult(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setMode('enrolling');
    setProgressMs(0);
    setLevel(0);

    try {
      const sample = await captureWavVoiceSample({
        durationMs: 4500,
        onLevel: setLevel,
        onProgress: setProgressMs,
        signal: controller.signal,
      });

      const preservedExtras = voicePrint?.extraSamples || [];
      const pitchRangeHz = computePitchRangeHz([
        sample.pitchHz,
        ...preservedExtras.map((s) => s.pitchHz),
      ]);

      onUpdateProfile({
        ...profile,
        voiceLockEnabled: true,
        ownerVoicePrint: {
          audioBase64: sample.audioBase64,
          mimeType: sample.mimeType,
          recordedAt: Date.now(),
          durationSec: sample.durationSec,
          pitchHz: sample.pitchHz,
          pitchRangeHz,
          extraSamples: preservedExtras,
        },
      });
    } catch (err) {
      if (!(err instanceof Error && err.message.includes('cancelled'))) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to record voiceprint.'
        );
      }
    } finally {
      abortRef.current = null;
      setMode('idle');
      setLevel(0);
      setProgressMs(0);
    }
  };

  const handleAddExtraSample = async () => {
    if (!voicePrint || extraSamples.length >= 2) return;
    setErrorMsg(null);
    setTestResult(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setMode('adding_extra');
    setProgressMs(0);
    setLevel(0);

    try {
      const sample = await captureWavVoiceSample({
        durationMs: 3500,
        onLevel: setLevel,
        onProgress: setProgressMs,
        signal: controller.signal,
      });

      const newExtra: OwnerVoiceSample = {
        audioBase64: sample.audioBase64,
        mimeType: sample.mimeType,
        recordedAt: Date.now(),
        durationSec: sample.durationSec,
        pitchHz: sample.pitchHz,
        label: nextExtraPrompt.label,
      };
      const updatedExtras = [...extraSamples, newExtra].slice(0, 2);
      const pitchRangeHz = computePitchRangeHz([
        voicePrint.pitchHz,
        ...updatedExtras.map((s) => s.pitchHz),
      ]);

      onUpdateProfile({
        ...profile,
        voiceLockEnabled: true,
        ownerVoicePrint: {
          ...voicePrint,
          pitchRangeHz,
          extraSamples: updatedExtras,
        },
      });
    } catch (err) {
      if (!(err instanceof Error && err.message.includes('cancelled'))) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Extra voice sample record nahi hua.'
        );
      }
    } finally {
      abortRef.current = null;
      setMode('idle');
      setLevel(0);
      setProgressMs(0);
    }
  };

  const handleTestVoice = async () => {
    if (!voicePrint) return;
    setErrorMsg(null);
    setTestResult(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setMode('testing');
    setProgressMs(0);
    setLevel(0);

    try {
      const sample = await captureWavVoiceSample({
        durationMs: 3200,
        onLevel: setLevel,
        onProgress: setProgressMs,
        signal: controller.signal,
      });

      const resp = await apiFetch('/api/verify-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: sample.audioBase64,
          mimeType: sample.mimeType,
          ownerAudioBase64: voicePrint.audioBase64,
          ownerMimeType: voicePrint.mimeType,
          ownerPitchHz: voicePrint.pitchHz,
          ownerPitchRangeHz: voicePrint.pitchRangeHz,
          ownerExtraSamples: voicePrint.extraSamples,
          ownerName: profile.userName || undefined,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Voice verification test failed.');
      }

      setTestResult({
        isOwner: Boolean(data.isOwner),
        confidence: String(data.confidence || 'medium'),
        reason: String(data.reason || ''),
      });
    } catch (err) {
      if (!(err instanceof Error && err.message.includes('cancelled'))) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to test voice.'
        );
      }
    } finally {
      abortRef.current = null;
      setMode('idle');
      setLevel(0);
      setProgressMs(0);
    }
  };

  const handlePlaySample = async () => {
    if (!voicePrint) return;
    if (isPlayingSample && audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
      setIsPlayingSample(false);
      return;
    }
    try {
      const audio = new Audio(
        `data:${voicePrint.mimeType};base64,${voicePrint.audioBase64}`
      );
      audioRef.current = audio;
      setIsPlayingSample(true);
      audio.onended = () => {
        setIsPlayingSample(false);
        audioRef.current = null;
      };
      audio.onerror = () => {
        setIsPlayingSample(false);
        audioRef.current = null;
      };
      await audio.play();
    } catch {
      setIsPlayingSample(false);
    }
  };

  const handleDeleteVoicePrint = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
      setIsPlayingSample(false);
    }
    setTestResult(null);
    onUpdateProfile({
      ...profile,
      voiceLockEnabled: false,
      ownerVoicePrint: null,
    });
  };

  const handleEnrollFace = async () => {
    setErrorMsg(null);
    setFaceResult(null);
    setFaceBusy('saving');
    try {
      const snap = await captureFrontCameraSnapshot();
      onUpdateProfile({
        ...profile,
        ownerFacePrint: {
          imageBase64: snap.imageBase64,
          mimeType: snap.mimeType,
          capturedAt: Date.now(),
          faceLockEnabled: true,
        },
      });
      setFaceResult({ isOwner: true, reason: 'Owner face saved!' });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Camera face capture failed.'
      );
    } finally {
      setFaceBusy('idle');
    }
  };

  const handleTestFace = async () => {
    if (!profile.ownerFacePrint?.imageBase64) return;
    setErrorMsg(null);
    setFaceResult(null);
    setFaceBusy('testing');
    try {
      const snap = await captureFrontCameraSnapshot();
      const resp = await apiFetch('/api/verify-face', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidateImageBase64: snap.imageBase64,
          candidateMimeType: snap.mimeType,
          ownerImageBase64: profile.ownerFacePrint.imageBase64,
          ownerMimeType: profile.ownerFacePrint.mimeType,
          ownerName: profile.userName || undefined,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Face check failed.');
      setFaceResult({
        isOwner: Boolean(data.isOwner),
        reason: String(data.reason || ''),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Face verify failed.');
    } finally {
      setFaceBusy('idle');
    }
  };

  const durationTarget =
    mode === 'testing' ? 3200 : mode === 'adding_extra' ? 3500 : 4500;
  const pct = Math.min(100, Math.round((progressMs / durationTarget) * 100));

  return (
    <div className="p-4 rounded-xl bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 space-y-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="p-2 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Owner Voice Lock (Sirf Meri Awaaz)
            </h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
              Apni awaaz record karein taaki {assistantName} — Hey Jarvis wake word, Lock Screen, Live Voice aur mic dictation par — aapko acchi tarah pehchane aur kisi aur ko ignore kare.
            </p>
          </div>
        </div>

        {voicePrint && (
          <label className="inline-flex items-center gap-2 cursor-pointer shrink-0 pt-0.5">
            <input
              type="checkbox"
              checked={isLocked}
              onChange={(e) =>
                onUpdateProfile({
                  ...profile,
                  voiceLockEnabled: e.target.checked,
                })
              }
              className="accent-sky-600 w-4 h-4"
            />
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200">
              {isLocked ? 'Locked' : 'Paused'}
            </span>
          </label>
        )}
      </div>

      {mode !== 'idle' ? (
        <div className="p-3 rounded-lg bg-white dark:bg-[#0E141D] border border-sky-500/40 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-sky-700 dark:text-sky-400">
              {mode === 'enrolling'
                ? 'Sample 1 — Saaf bolein:'
                : mode === 'adding_extra'
                  ? `Sample ${totalSamples + 1}/3 (${nextExtraPrompt.label}) — Bolein:`
                  : 'Voice Test — Koi chhota sentence bolein:'}
            </span>
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
            >
              Cancel
            </button>
          </div>

          {mode === 'enrolling' && (
            <p className="text-xs italic text-zinc-600 dark:text-zinc-300 bg-zinc-50 dark:bg-[#070B11] px-2.5 py-1.5 rounded border border-zinc-200 dark:border-zinc-800">
              &ldquo;Hey {assistantName}, yeh meri awaaz hai. Sirf meri baat sunna aur kisi ki nahi.&rdquo;
            </p>
          )}

          {mode === 'adding_extra' && (
            <p className="text-xs italic text-zinc-600 dark:text-zinc-300 bg-zinc-50 dark:bg-[#070B11] px-2.5 py-1.5 rounded border border-zinc-200 dark:border-zinc-800">
              {nextExtraPrompt.prompt}
            </p>
          )}

          <div className="space-y-1.5">
            <div className="h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
              <div
                className="h-full bg-sky-500 transition-all duration-100"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <Volume2 className="w-3 h-3 text-sky-500" />
                Mic level: {Math.round(level * 100)}%
              </span>
              <span className="tabular-nums">
                {(progressMs / 1000).toFixed(1)}s /{' '}
                {(durationTarget / 1000).toFixed(1)}s
              </span>
            </div>
          </div>
        </div>
      ) : voicePrint ? (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-[#0E141D] border border-zinc-200 dark:border-zinc-800 text-xs">
            <div className="flex items-center gap-2 text-zinc-700 dark:text-zinc-200">
              <CheckCircle2 className="w-3.5 h-3.5 text-sky-500 shrink-0" />
              <span>
                {totalSamples}/3 Voice Samples ({voicePrint.durationSec}s
                {voicePrint.pitchRangeHz
                  ? ` · ${voicePrint.pitchRangeHz[0]}-${voicePrint.pitchRangeHz[1]} Hz`
                  : voicePrint.pitchHz
                    ? ` · ~${voicePrint.pitchHz} Hz`
                    : ''}
                )
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={handlePlaySample}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-zinc-200 dark:border-zinc-700 text-[11px] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                {isPlayingSample ? (
                  <>
                    <Square className="w-3 h-3" />
                    <span>Stop</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3" />
                    <span>Play</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleTestVoice}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-medium"
              >
                <Mic className="w-3 h-3" />
                <span>Test Voice</span>
              </button>

              <button
                type="button"
                onClick={handleEnroll}
                title="Re-record primary voiceprint"
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-zinc-200 dark:border-zinc-700 text-[11px] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Re-record</span>
              </button>

              <button
                type="button"
                onClick={handleDeleteVoicePrint}
                aria-label="Remove voiceprint"
                title="Remove voiceprint"
                className="p-1 rounded text-zinc-400 hover:text-red-500"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Smart 3-Sample Recognition Strength Booster */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/70 dark:bg-[#0B111A] border border-zinc-200/80 dark:border-zinc-800 text-[11px]">
            <div className="flex items-center gap-2">
              <Sparkles
                className={`w-3.5 h-3.5 shrink-0 ${
                  totalSamples >= 3
                    ? 'text-emerald-500'
                    : totalSamples === 2
                      ? 'text-sky-500'
                      : 'text-amber-500'
                }`}
              />
              <span className="text-zinc-600 dark:text-zinc-300">
                Pehchan Accuracy:{' '}
                <strong
                  className={
                    totalSamples >= 3
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : totalSamples === 2
                        ? 'text-sky-600 dark:text-sky-400'
                        : 'text-amber-600 dark:text-amber-400'
                  }
                >
                  {totalSamples >= 3
                    ? 'High (Close + Distance + Normal)'
                    : totalSamples === 2
                      ? 'Better (1 aur sample se full accuracy)'
                      : 'Basic (Door/shor ke liye 2 sample aur jodein)'}
                </strong>
              </span>
            </div>

            {extraSamples.length < 2 && (
              <button
                type="button"
                onClick={handleAddExtraSample}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium"
              >
                <Plus className="w-3 h-3" />
                <span>Add Sample {totalSamples + 1}/3 (3.5s)</span>
              </button>
            )}
          </div>

          {testResult && (
            <div
              className={`px-3 py-2 rounded-lg border text-xs flex items-center gap-2 ${
                testResult.isOwner
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
              }`}
            >
              {testResult.isOwner ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {testResult.isOwner
                  ? 'Awaaz 100% Match Hui (Owner Verified)'
                  : 'Awaaz Reject Hui'}{' '}
                ({testResult.confidence}) — {testResult.reason}
              </span>
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={handleEnroll}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium transition-colors"
        >
          <Mic className="w-3.5 h-3.5" />
          <span>Record My Voice (4.5s)</span>
        </button>
      )}

      {errorMsg && (
        <p className="text-xs text-red-600 dark:text-red-400">{errorMsg}</p>
      )}

      {/* Self-Learning Voice Toggle */}
      <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-zinc-800 dark:text-zinc-200">
            Self-Learning Voice (Auto-Adapt Pitch)
          </p>
          <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
            Har verified command ke saath morning/evening/door awaaz khud seekhta hai.
          </p>
        </div>
        <input
          type="checkbox"
          checked={profile.adaptiveVoiceLearning !== false}
          onChange={(e) =>
            onUpdateProfile({
              ...profile,
              adaptiveVoiceLearning: e.target.checked,
            })
          }
          className="accent-sky-600 w-4 h-4 shrink-0"
        />
      </div>

      {/* Owner Camera Face Recognition Backup */}
      <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ScanFace className="w-4 h-4 text-cyan-500 shrink-0" />
            <div>
              <p className="text-[11px] font-semibold text-zinc-800 dark:text-zinc-200">
                Owner Face Unlock (Shor / Site Noise Backup)
              </p>
              <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                Site par drill/shor me voice reject ho to 1-tap camera chehra pehchan kar unlock karega.
              </p>
            </div>
          </div>
          {profile.ownerFacePrint?.imageBase64 && (
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 shrink-0">
              <input
                type="checkbox"
                checked={profile.ownerFacePrint.faceLockEnabled !== false}
                onChange={(e) =>
                  onUpdateProfile({
                    ...profile,
                    ownerFacePrint: profile.ownerFacePrint
                      ? { ...profile.ownerFacePrint, faceLockEnabled: e.target.checked }
                      : null,
                  })
                }
                className="accent-cyan-500 w-3.5 h-3.5"
              />
              <span>Active</span>
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={faceBusy !== 'idle'}
            onClick={() => void handleEnrollFace()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-[11px] font-medium"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>
              {faceBusy === 'saving'
                ? 'Capturing...'
                : profile.ownerFacePrint
                  ? 'Update My Face'
                  : 'Capture Owner Face'}
            </span>
          </button>

          {profile.ownerFacePrint?.imageBase64 && (
            <>
              <button
                type="button"
                disabled={faceBusy !== 'idle'}
                onClick={() => void handleTestFace()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-cyan-500/40 text-cyan-700 dark:text-cyan-300 text-[11px] font-medium"
              >
                <ScanFace className="w-3.5 h-3.5" />
                <span>{faceBusy === 'testing' ? 'Checking...' : 'Test Face'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFaceResult(null);
                  onUpdateProfile({ ...profile, ownerFacePrint: null });
                }}
                className="p-1.5 rounded text-zinc-400 hover:text-red-500"
                title="Remove face print"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>

        {faceResult && (
          <p
            className={`text-[11px] font-medium ${
              faceResult.isOwner
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {faceResult.isOwner ? '✓ ' : '✗ '}
            {faceResult.reason}
          </p>
        )}
      </div>
    </div>
  );
}
