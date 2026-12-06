import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Mic,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { apiFetch } from '../lib/apiBase';
import { captureWavVoiceSample } from '../lib/voiceLock';
import type { UserProfile } from '../types/assistant';

interface VoiceLockSectionProps {
  profile: UserProfile;
  onUpdateProfile: (next: UserProfile) => void;
}

export function VoiceLockSection({
  profile,
  onUpdateProfile,
}: VoiceLockSectionProps) {
  const [mode, setMode] = useState<'idle' | 'enrolling' | 'testing'>('idle');
  const [level, setLevel] = useState(0);
  const [progressMs, setProgressMs] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPlayingSample, setIsPlayingSample] = useState(false);
  const [testResult, setTestResult] = useState<{
    isOwner: boolean;
    confidence: string;
    reason: string;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const voicePrint = profile.ownerVoicePrint ?? null;
  const isLocked = Boolean(profile.voiceLockEnabled && voicePrint);
  const assistantName = profile.assistantName?.trim() || 'Jarvis';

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

      onUpdateProfile({
        ...profile,
        voiceLockEnabled: true,
        ownerVoicePrint: {
          audioBase64: sample.audioBase64,
          mimeType: sample.mimeType,
          recordedAt: Date.now(),
          durationSec: sample.durationSec,
          pitchHz: sample.pitchHz,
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

  const durationTarget = mode === 'testing' ? 3200 : 4500;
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
              Owner Voice Lock (Only Your Voice)
            </h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
              Enroll your voiceprint so {assistantName} responds only to your voice and ignores anyone else in Live Voice and mic dictation.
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
                ? 'Listening — Read aloud clearly:'
                : 'Testing speaker match — Speak a short phrase:'}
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
                Voiceprint saved ({voicePrint.durationSec}s
                {voicePrint.pitchHz ? ` · ~${voicePrint.pitchHz} Hz` : ''})
              </span>
            </div>

            <div className="flex items-center gap-1.5">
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
                title="Re-record voiceprint"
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
                {testResult.isOwner ? 'Matched Owner Voice' : 'Voice Rejected'} (
                {testResult.confidence}) — {testResult.reason}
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
    </div>
  );
}
