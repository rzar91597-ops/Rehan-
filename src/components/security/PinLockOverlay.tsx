import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Delete, Loader2, Lock, Mic, ShieldAlert, ShieldCheck, Square } from 'lucide-react';
import { apiFetch } from '../../lib/apiBase';
import { captureVadWavTurn, verifyVoiceOfflineLocal } from '../../lib/voiceLock';
import {
  verifyPinAgainstConfig,
  type SecurityLockConfig,
} from '../../lib/securityLock';
import type { OwnerVoicePrint } from '../../types/assistant';

interface PinLockOverlayProps {
  config: SecurityLockConfig;
  ownerVoicePrint?: OwnerVoicePrint | null;
  ownerName?: string;
  onAdaptivePitchSample?: (pitchHz: number) => void;
  onUpdateConfig: (next: SecurityLockConfig) => void;
  onUnlock: (mode: 'master' | 'decoy', pin: string) => void;
  onResetAllLock: () => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

export function PinLockOverlay({
  config,
  ownerVoicePrint,
  ownerName,
  onAdaptivePitchSample,
  onUpdateConfig,
  onUnlock,
  onResetAllLock,
}: PinLockOverlayProps) {
  const [entered, setEntered] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());

  // Voice biometric unlock state
  const [voicePhase, setVoicePhase] = useState<
    'idle' | 'listening' | 'verifying' | 'matched'
  >('idle');
  const [micLevel, setMicLevel] = useState(0);
  const stopCaptureRef = useRef<(() => void) | null>(null);
  const voiceAbortRef = useRef<AbortController | null>(null);

  const voiceUnlockAvailable = Boolean(
    config.voiceUnlockEnabled !== false && ownerVoicePrint?.audioBase64
  );

  const lockoutRemainingSec = Math.max(
    0,
    Math.ceil((config.lockoutUntilMs - nowMs) / 1000)
  );
  const isLockedOut = lockoutRemainingSec > 0;

  useEffect(() => {
    if (!isLockedOut) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(t);
  }, [isLockedOut]);

  const cancelVoiceAttempt = useCallback(() => {
    if (stopCaptureRef.current) {
      try {
        stopCaptureRef.current();
      } catch {
        // ignore
      }
      stopCaptureRef.current = null;
    }
    if (voiceAbortRef.current) {
      voiceAbortRef.current.abort();
      voiceAbortRef.current = null;
    }
    setMicLevel(0);
    setVoicePhase('idle');
  }, []);

  useEffect(() => {
    return () => {
      cancelVoiceAttempt();
    };
  }, [cancelVoiceAttempt]);

  const registerFailedAttempt = useCallback(
    (customPrefix?: string) => {
      const nextAttempts = (config.failedAttempts || 0) + 1;
      const shouldLockout = nextAttempts >= 5;
      const nextLockoutUntil = shouldLockout ? Date.now() + 30_000 : 0;
      onUpdateConfig({
        ...config,
        failedAttempts: shouldLockout ? 0 : nextAttempts,
        lockoutUntilMs: nextLockoutUntil,
      });
      setNowMs(Date.now());
      setEntered('');
      setErrorMsg(
        shouldLockout
          ? '5 baar galat koshish — 30 second baad dobara try karein.'
          : `${customPrefix || 'Galat PIN'} (${nextAttempts}/5)`
      );
    },
    [config, onUpdateConfig]
  );

  const handleStartVoiceUnlock = useCallback(() => {
    if (!voiceUnlockAvailable || !ownerVoicePrint?.audioBase64 || isLockedOut || verifying) {
      return;
    }
    if (voicePhase === 'listening') {
      cancelVoiceAttempt();
      return;
    }
    if (voicePhase === 'verifying' || voicePhase === 'matched') return;

    setErrorMsg(null);
    setVoicePhase('listening');
    setMicLevel(0);

    const stopFn = captureVadWavTurn({
      maxDurationMs: 4500,
      silenceStopMs: 850,
      onLevel: (lvl) => setMicLevel(lvl),
      onError: (msg) => {
        stopCaptureRef.current = null;
        setMicLevel(0);
        setVoicePhase('idle');
        setErrorMsg(msg || 'Saaf awaaz sunai nahi di — fir se bolein.');
      },
      onAudio: async (sample) => {
        stopCaptureRef.current = null;
        setMicLevel(0);
        setVoicePhase('verifying');
        const ctrl = new AbortController();
        voiceAbortRef.current = ctrl;

        const runOfflineCheck = () =>
          verifyVoiceOfflineLocal({
            sampleBase64: sample.audioBase64,
            samplePitchHz: sample.pitchHz,
            ownerAudioBase64: ownerVoicePrint.audioBase64,
            ownerPitchHz: ownerVoicePrint.pitchHz,
            ownerPitchRangeHz: ownerVoicePrint.pitchRangeHz,
            ownerExtraSamples: ownerVoicePrint.extraSamples,
          });

        try {
          let data: {
            isOwner?: boolean;
            speechDetected?: boolean;
            confidence?: string;
            detectedPitchHz?: number;
            reason?: string;
            error?: string;
          };

          if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            data = runOfflineCheck();
          } else {
            try {
              const resp = await apiFetch('/api/verify-voice', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: ctrl.signal,
                body: JSON.stringify({
                  audioBase64: sample.audioBase64,
                  mimeType: sample.mimeType,
                  ownerAudioBase64: ownerVoicePrint.audioBase64,
                  ownerMimeType: ownerVoicePrint.mimeType,
                  ownerPitchHz: ownerVoicePrint.pitchHz,
                  ownerPitchRangeHz: ownerVoicePrint.pitchRangeHz,
                  ownerExtraSamples: ownerVoicePrint.extraSamples,
                  ownerName,
                }),
              });
              const json = (await resp.json()) as typeof data;
              if (!resp.ok) {
                throw new Error(json.error || 'Voice verify nahi ho payi.');
              }
              data = json;
            } catch (netErr) {
              if (ctrl.signal.aborted) return;
              // Offline or server unreachable: seamlessly verify locally on-device
              data = runOfflineCheck();
              if (!data.speechDetected && netErr instanceof Error && !navigator.onLine) {
                data.reason = 'Offline: Saaf awaaz sunai nahi di — fir se bolein.';
              }
            }
          }

          if (ctrl.signal.aborted) return;

          if (!data.speechDetected) {
            setVoicePhase('idle');
            setErrorMsg(data.reason || 'Koi saaf awaaz sunai nahi di — fir se bolein.');
            return;
          }
          if (!data.isOwner) {
            setVoicePhase('idle');
            registerFailedAttempt(
              data.reason || 'Awaaz owner se match nahi hui'
            );
            return;
          }

          if (data.confidence === 'high' && typeof data.detectedPitchHz === 'number') {
            onAdaptivePitchSample?.(data.detectedPitchHz);
          }

          setVoicePhase('matched');
          onUpdateConfig({ ...config, failedAttempts: 0, lockoutUntilMs: 0 });
          window.setTimeout(() => {
            setVoicePhase('idle');
            onUnlock('master', '');
          }, 380);
        } catch (err) {
          if (ctrl.signal.aborted) return;
          setVoicePhase('idle');
          setErrorMsg(
            err instanceof Error ? err.message : 'Voice verification fail hui.'
          );
        } finally {
          voiceAbortRef.current = null;
        }
      },
    });
    stopCaptureRef.current = stopFn;
  }, [
    voiceUnlockAvailable,
    ownerVoicePrint,
    ownerName,
    isLockedOut,
    verifying,
    voicePhase,
    cancelVoiceAttempt,
    registerFailedAttempt,
    onAdaptivePitchSample,
    onUpdateConfig,
    config,
    onUnlock,
  ]);

  const submitPin = useCallback(
    async (pinValue: string) => {
      if (verifying || isLockedOut) return;
      cancelVoiceAttempt();
      setVerifying(true);
      setErrorMsg(null);
      try {
        const result = await verifyPinAgainstConfig(pinValue, config);
        if (result === 'master' || result === 'decoy') {
          onUpdateConfig({ ...config, failedAttempts: 0, lockoutUntilMs: 0 });
          setEntered('');
          onUnlock(result, result === 'master' ? pinValue : '');
        } else {
          registerFailedAttempt('Galat PIN');
        }
      } catch {
        setEntered('');
        setErrorMsg('PIN verify nahi ho paya.');
      } finally {
        setVerifying(false);
      }
    },
    [verifying, isLockedOut, cancelVoiceAttempt, config, onUpdateConfig, onUnlock, registerFailedAttempt]
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (verifying || isLockedOut || voicePhase === 'matched') return;
      setErrorMsg(null);
      setEntered((prev) => {
        if (prev.length >= config.pinLength) return prev;
        const next = prev + digit;
        if (next.length === config.pinLength) {
          window.setTimeout(() => void submitPin(next), 80);
        }
        return next;
      });
    },
    [verifying, isLockedOut, voicePhase, config.pinLength, submitPin]
  );

  const handleBackspace = useCallback(() => {
    if (verifying || isLockedOut) return;
    setErrorMsg(null);
    setEntered((prev) => prev.slice(0, -1));
  }, [verifying, isLockedOut]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDigit, handleBackspace]);

  return (
    <div className="fixed inset-0 z-[100] bg-[#050911]/98 backdrop-blur-xl flex flex-col items-center justify-center p-4 text-sky-100 select-none overflow-y-auto">
      <div className="w-full max-w-[340px] rounded-3xl border border-sky-500/25 bg-[#091220]/95 shadow-2xl p-6 flex flex-col items-center gap-4">
        <div
          className={`w-14 h-14 rounded-2xl border flex items-center justify-center transition-colors shadow-[0_0_24px_rgba(56,189,248,0.2)] ${
            voicePhase === 'matched'
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
              : voicePhase === 'listening'
                ? 'bg-sky-500/25 border-sky-400 text-sky-200 animate-pulse'
                : 'bg-sky-500/15 border-sky-400/35 text-sky-300'
          }`}
        >
          {isLockedOut ? (
            <ShieldAlert className="w-7 h-7 text-rose-400" />
          ) : voicePhase === 'matched' || verifying ? (
            <ShieldCheck className="w-7 h-7" />
          ) : voicePhase === 'listening' ? (
            <Mic className="w-7 h-7" />
          ) : (
            <Lock className="w-7 h-7" />
          )}
        </div>

        <div className="text-center space-y-1">
          <h2 className="font-display font-bold text-lg tracking-wide text-white">
            Jarvis Locked
          </h2>
          <p className="text-xs text-zinc-400">
            {isLockedOut
              ? `Wait ${lockoutRemainingSec}s before trying again`
              : voicePhase === 'listening'
                ? 'Bolein: "Hey Jarvis, unlock" ya apna naam...'
                : voicePhase === 'verifying'
                  ? 'Aapki awaaz match ki ja rahi hai...'
                  : voicePhase === 'matched'
                    ? 'Awaaz match ho gayi! Khul raha hai...'
                    : voiceUnlockAvailable
                      ? `Apni awaaz se ya ${config.pinLength}-digit PIN se kholein`
                      : `Enter your ${config.pinLength}-digit PIN to unlock`}
          </p>
        </div>

        {/* Voice Biometric Unlock CTA */}
        {voiceUnlockAvailable && (
          <div className="w-full space-y-2">
            <button
              type="button"
              onClick={handleStartVoiceUnlock}
              disabled={isLockedOut || verifying || voicePhase === 'verifying' || voicePhase === 'matched'}
              className={`w-full py-2.5 px-4 rounded-2xl border text-xs font-display font-semibold flex items-center justify-center gap-2 transition-all active:scale-98 disabled:opacity-45 ${
                voicePhase === 'listening'
                  ? 'border-rose-400/60 bg-rose-500/20 text-rose-200'
                  : voicePhase === 'matched'
                    ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                    : 'border-sky-400/45 bg-sky-500/15 hover:bg-sky-500/25 text-sky-100 shadow-[0_0_16px_rgba(56,189,248,0.18)]'
              }`}
            >
              {voicePhase === 'listening' ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  Listening... (Stop karne ke liye tap karein)
                </>
              ) : voicePhase === 'verifying' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Voice Match Ho Rahi Hai...
                </>
              ) : voicePhase === 'matched' ? (
                <>
                  <ShieldCheck className="w-4 h-4 text-emerald-300" />
                  Voice Verified!
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4 text-sky-300" />
                  Meri Voice se Unlock Karein
                </>
              )}
            </button>
            {voicePhase === 'listening' && (
              <div className="h-1.5 w-full rounded-full bg-[#0D1A2D] overflow-hidden">
                <div
                  className="h-full bg-sky-400 transition-all duration-75"
                  style={{ width: `${Math.max(8, Math.min(100, Math.round(micLevel * 100)))}%` }}
                />
              </div>
            )}
          </div>
        )}

        {/* PIN Dots */}
        <div className="flex items-center gap-3.5 py-1">
          {Array.from({ length: config.pinLength }).map((_, idx) => {
            const filled = idx < entered.length;
            return (
              <span
                key={idx}
                className={`w-3.5 h-3.5 rounded-full border transition-all duration-150 ${
                  filled
                    ? 'bg-sky-400 border-sky-300 scale-110 shadow-[0_0_12px_rgba(56,189,248,0.65)]'
                    : 'bg-transparent border-sky-500/40'
                }`}
              />
            );
          })}
        </div>

        {errorMsg && (
          <div className="text-[11px] font-medium text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-1.5 text-center w-full">
            {errorMsg}
          </div>
        )}

        {/* Numpad */}
        <div className="grid grid-cols-3 gap-2.5 w-full">
          {KEYS.map((key, idx) => {
            if (key === '') return <div key={idx} />;
            if (key === 'del') {
              return (
                <button
                  key={key}
                  type="button"
                  onClick={handleBackspace}
                  disabled={isLockedOut || verifying || entered.length === 0}
                  aria-label="Backspace"
                  className="h-13 rounded-2xl border border-sky-500/15 bg-[#0D1A2D] hover:bg-sky-500/15 disabled:opacity-35 flex items-center justify-center text-sky-200 transition-colors active:scale-95"
                >
                  <Delete className="w-5 h-5" />
                </button>
              );
            }
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleDigit(key)}
                disabled={isLockedOut || verifying}
                className="h-13 rounded-2xl border border-sky-500/20 bg-[#0D1A2D] hover:bg-sky-500/20 hover:border-sky-400/50 disabled:opacity-35 text-xl font-display font-semibold text-white transition-all active:scale-95"
              >
                {key}
              </button>
            );
          })}
        </div>

        {/* Two-step reset if user forgot PIN */}
        <div className="pt-1 text-center w-full">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="text-[11px] text-zinc-500 hover:text-zinc-300 transition-colors"
            >
              Forgot PIN?
            </button>
          ) : (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 space-y-2 text-[11px] text-rose-200">
              <p>
                PIN reset karne par Password Vault ka encrypted data delete ho jayega (security ke liye). Pakka reset karein?
              </p>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-1 rounded-lg border border-zinc-600 text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmReset(false);
                    onResetAllLock();
                  }}
                  className="px-3 py-1 rounded-lg bg-rose-500 text-white font-semibold"
                >
                  Reset Lock
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
