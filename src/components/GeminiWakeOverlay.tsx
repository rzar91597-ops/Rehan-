import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  MessageSquare,
  Mic,
  Radio,
  RotateCcw,
  ScanFace,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/apiBase';
import { captureFrontCameraSnapshot } from '../lib/faceLock';
import { captureWavVoiceSample, computePitchRangeHz } from '../lib/voiceLock';
import {
  playWakeChime,
  startLockedCommandAudioCapture,
  startSingleCommandCapture,
} from '../lib/wakeWord';
import type { OwnerFacePrint, OwnerVoicePrint } from '../types/assistant';

export type GeminiWakePhase =
  | 'listening'
  | 'verifying_voice'
  | 'checking_biometric'
  | 'processing'
  | 'replying'
  | 'rejected'
  | 'enrolling'
  | 'error';

export interface GeminiWakeOverlayProps {
  isOpen: boolean;
  initialCommand?: string;
  assistantName: string;
  wakePhrase: string;
  voiceLockActive: boolean;
  ownerVoicePrint: OwnerVoicePrint | null;
  ownerFacePrint?: OwnerFacePrint | null;
  replyText?: string;
  isGenerating: boolean;
  isSpeaking: boolean;
  onClose: () => void;
  onSubmitCommand: (command: string) => void;
  onEnrollOwnerVoice: (voicePrint: OwnerVoicePrint) => void;
  onAdaptivePitchSample?: (pitchHz: number) => void;
  onOpenLiveVoice: () => void;
  onOpenChat: () => void;
}

const QUICK_PROMPTS = [
  'Aaj ka site kharcha aur hazri batao',
  'Mom ko call lagao',
  'Torch on karo',
  '5 minute ka timer lagao',
];

export function GeminiWakeOverlay({
  isOpen,
  initialCommand = '',
  assistantName,
  wakePhrase,
  voiceLockActive,
  ownerVoicePrint,
  ownerFacePrint = null,
  replyText = '',
  isGenerating,
  isSpeaking,
  onClose,
  onSubmitCommand,
  onEnrollOwnerVoice,
  onAdaptivePitchSample,
  onOpenLiveVoice,
  onOpenChat,
}: GeminiWakeOverlayProps) {
  const [phase, setPhase] = useState<GeminiWakePhase>('listening');
  const [transcript, setTranscript] = useState('');
  const [pendingLockedCommand, setPendingLockedCommand] = useState('');
  const [typedInput, setTypedInput] = useState('');
  const [volumeLevel, setVolumeLevel] = useState(0);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [rejectedReason, setRejectedReason] = useState<string | null>(null);
  const [enrollProgressMs, setEnrollProgressMs] = useState(0);
  const [captureTick, setCaptureTick] = useState(0);
  const [faceUnlockedOnce, setFaceUnlockedOnce] = useState(false);
  const stopCaptureRef = useRef<(() => void) | null>(null);
  const enrollAbortRef = useRef<AbortController | null>(null);
  const fetchAbortRef = useRef<AbortController | null>(null);

  const isStrictlyLocked = Boolean(
    voiceLockActive && ownerVoicePrint?.audioBase64 && !faceUnlockedOnce
  );
  const hasFaceFallback = Boolean(
    ownerFacePrint?.imageBase64 && ownerFacePrint?.faceLockEnabled !== false
  );

  useEffect(() => {
    if (!isOpen) {
      stopCaptureRef.current?.();
      stopCaptureRef.current = null;
      enrollAbortRef.current?.abort();
      enrollAbortRef.current = null;
      fetchAbortRef.current?.abort();
      fetchAbortRef.current = null;
      setTranscript('');
      setPendingLockedCommand('');
      setTypedInput('');
      setErrorText(null);
      setRejectedReason(null);
      setVolumeLevel(0);
      setEnrollProgressMs(0);
      setFaceUnlockedOnce(false);
      return;
    }

    playWakeChime();

    const cleanInitial = initialCommand.trim();
    if (cleanInitial) {
      if (isStrictlyLocked) {
        // Wake-word ASR cannot prove speaker identity alone — require a quick owner voice sample first!
        setPendingLockedCommand(cleanInitial);
        setTranscript(cleanInitial);
        setRejectedReason(null);
        setErrorText(null);
        setPhase('verifying_voice');
        setCaptureTick((t) => t + 1);
      } else {
        setTranscript(cleanInitial);
        setPhase('processing');
        onSubmitCommand(cleanInitial);
      }
    } else {
      setPendingLockedCommand('');
      setTranscript('');
      setRejectedReason(null);
      setErrorText(null);
      setPhase('listening');
      setCaptureTick((t) => t + 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialCommand]);

  useEffect(() => {
    if (!isOpen || captureTick === 0) return;
    if (phase !== 'listening' && phase !== 'verifying_voice') return;

    stopCaptureRef.current?.();
    setErrorText(null);
    setRejectedReason(null);

    let cancelled = false;

    if (isStrictlyLocked && ownerVoicePrint?.audioBase64) {
      const isVerifyChallenge = phase === 'verifying_voice';
      const stopFn = startLockedCommandAudioCapture({
        maxDurationMs: isVerifyChallenge ? 4200 : 6500,
        silenceStopMs: isVerifyChallenge ? 850 : 1150,
        onVolume: (lvl) => {
          if (!cancelled) setVolumeLevel(lvl);
        },
        onError: (msg) => {
          if (!cancelled) {
            setPhase('error');
            setErrorText(msg);
          }
        },
        onAudio: async (sample) => {
          if (cancelled) return;
          setPhase('checking_biometric');
          setVolumeLevel(0);
          const ctrl = new AbortController();
          fetchAbortRef.current = ctrl;

          try {
            if (isVerifyChallenge && pendingLockedCommand) {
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
                }),
              });
              const data = (await resp.json()) as {
                isOwner?: boolean;
                speechDetected?: boolean;
                confidence?: string;
                detectedPitchHz?: number;
                reason?: string;
                error?: string;
              };
              if (cancelled) return;
              if (!resp.ok) {
                throw new Error(data.error || 'Voice verification failed.');
              }
              if (!data.speechDetected) {
                setPhase('error');
                setErrorText('Koi saaf awaaz sunai nahi di — fir se bolein.');
                return;
              }
              if (!data.isOwner) {
                setPhase('rejected');
                setRejectedReason(
                  data.reason ||
                    'Awaaz owner se match nahi hui — sirf aapki awaaz chalegi.'
                );
                return;
              }
              if (data.confidence === 'high' && typeof data.detectedPitchHz === 'number') {
                onAdaptivePitchSample?.(data.detectedPitchHz);
              }
              const verifiedCmd = pendingLockedCommand;
              setPendingLockedCommand('');
              setTranscript(verifiedCmd);
              setPhase('processing');
              onSubmitCommand(verifiedCmd);
            } else {
              const resp = await apiFetch('/api/transcribe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: ctrl.signal,
                body: JSON.stringify({
                  audioBase64: sample.audioBase64,
                  mimeType: sample.mimeType,
                  ownerVoice: {
                    audioBase64: ownerVoicePrint.audioBase64,
                    mimeType: ownerVoicePrint.mimeType,
                    pitchHz: ownerVoicePrint.pitchHz,
                    pitchRangeHz: ownerVoicePrint.pitchRangeHz,
                    extraSamples: ownerVoicePrint.extraSamples,
                  },
                }),
              });
              const data = (await resp.json()) as {
                rejected?: boolean;
                noiseOnly?: boolean;
                text?: string;
                confidence?: string;
                detectedPitchHz?: number;
                reason?: string;
                error?: string;
              };
              if (cancelled) return;
              if (!resp.ok) {
                throw new Error(data.error || 'Voice lock check failed.');
              }
              if (data.rejected) {
                if (data.noiseOnly) {
                  setPhase('error');
                  setErrorText('Koi saaf awaaz sunai nahi di — fir se bolein.');
                } else {
                  setPhase('rejected');
                  setRejectedReason(
                    data.reason ||
                      'Doosre vyakti ki awaaz detect hui — sirf owner ki awaaz par chalega.'
                  );
                }
                return;
              }
              if (data.confidence === 'high' && typeof data.detectedPitchHz === 'number') {
                onAdaptivePitchSample?.(data.detectedPitchHz);
              }
              const clean = (data.text || '').trim();
              if (!clean) {
                setPhase('error');
                setErrorText('Koi command sunai nahi di — fir se bolein.');
                return;
              }
              setTranscript(clean);
              setPhase('processing');
              onSubmitCommand(clean);
            }
          } catch (err) {
            if (!cancelled && !(err instanceof DOMException && err.name === 'AbortError')) {
              setPhase('error');
              setErrorText(
                err instanceof Error
                  ? err.message
                  : 'Voice verify karne me error aaya — dubara bolein.'
              );
            }
          } finally {
            if (fetchAbortRef.current === ctrl) {
              fetchAbortRef.current = null;
            }
          }
        },
      });

      stopCaptureRef.current = stopFn;
      return () => {
        cancelled = true;
        stopFn();
        if (stopCaptureRef.current === stopFn) {
          stopCaptureRef.current = null;
        }
      };
    }

    const stopFn = startSingleCommandCapture({
      lang: 'en-IN',
      onPartial: (partial) => {
        if (!cancelled) setTranscript(partial);
      },
      onFinal: (finalText) => {
        if (cancelled) return;
        const clean = finalText.trim();
        if (!clean) {
          setPhase('error');
          setErrorText('Koi command sunai nahi di — fir se bolein.');
          return;
        }
        setTranscript(clean);
        setPhase('processing');
        onSubmitCommand(clean);
      },
      onError: (msg) => {
        if (!cancelled) {
          setPhase('error');
          setErrorText(msg);
        }
      },
      onVolume: (lvl) => {
        if (!cancelled) setVolumeLevel(lvl);
      },
    });

    stopCaptureRef.current = stopFn;
    return () => {
      cancelled = true;
      stopFn();
      if (stopCaptureRef.current === stopFn) {
        stopCaptureRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, phase, captureTick, isStrictlyLocked]);

  useEffect(() => {
    if (!isOpen) return;
    if (phase === 'processing' && !isGenerating && replyText.trim()) {
      setPhase('replying');
    }
  }, [isOpen, phase, isGenerating, replyText]);

  if (!isOpen) return null;

  const handleRetryListen = () => {
    setTranscript(pendingLockedCommand || '');
    setErrorText(null);
    setRejectedReason(null);
    setPhase(
      isStrictlyLocked && pendingLockedCommand ? 'verifying_voice' : 'listening'
    );
    setCaptureTick((t) => t + 1);
  };

  const handleQuickEnroll = async () => {
    stopCaptureRef.current?.();
    stopCaptureRef.current = null;
    setErrorText(null);
    setRejectedReason(null);
    setPhase('enrolling');
    setEnrollProgressMs(0);
    setVolumeLevel(0);
    const ctrl = new AbortController();
    enrollAbortRef.current = ctrl;

    try {
      const sample = await captureWavVoiceSample({
        durationMs: 4500,
        onLevel: setVolumeLevel,
        onProgress: setEnrollProgressMs,
        signal: ctrl.signal,
      });
      onEnrollOwnerVoice({
        audioBase64: sample.audioBase64,
        mimeType: sample.mimeType,
        recordedAt: Date.now(),
        durationSec: sample.durationSec,
        pitchHz: sample.pitchHz,
        pitchRangeHz: computePitchRangeHz([sample.pitchHz]),
      });
      setPhase('listening');
      setCaptureTick((t) => t + 1);
    } catch (err) {
      if (!(err instanceof Error && err.message.includes('cancelled'))) {
        setPhase('error');
        setErrorText(
          err instanceof Error ? err.message : 'Voiceprint record nahi ho paya.'
        );
      }
    } finally {
      enrollAbortRef.current = null;
      setEnrollProgressMs(0);
      setVolumeLevel(0);
    }
  };

  const handleFaceUnlock = async () => {
    if (!ownerFacePrint?.imageBase64) return;
    stopCaptureRef.current?.();
    stopCaptureRef.current = null;
    setErrorText(null);
    setRejectedReason(null);
    setPhase('checking_biometric');

    try {
      const snap = await captureFrontCameraSnapshot();
      const resp = await apiFetch('/api/verify-face', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidateImageBase64: snap.imageBase64,
          candidateMimeType: snap.mimeType,
          ownerImageBase64: ownerFacePrint.imageBase64,
          ownerMimeType: ownerFacePrint.mimeType,
        }),
      });
      const data = (await resp.json()) as {
        isOwner?: boolean;
        reason?: string;
        error?: string;
      };
      if (!resp.ok) {
        throw new Error(data.error || 'Face verification failed.');
      }
      if (!data.isOwner) {
        setPhase('rejected');
        setRejectedReason(data.reason || 'Face owner se match nahi hua.');
        return;
      }
      setFaceUnlockedOnce(true);
      if (pendingLockedCommand) {
        const verifiedCmd = pendingLockedCommand;
        setPendingLockedCommand('');
        setTranscript(verifiedCmd);
        setPhase('processing');
        onSubmitCommand(verifiedCmd);
      } else {
        setPhase('listening');
        setCaptureTick((t) => t + 1);
      }
    } catch (err) {
      setPhase('error');
      setErrorText(err instanceof Error ? err.message : 'Face check failed.');
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isStrictlyLocked) return;
    const clean = typedInput.trim();
    if (!clean) return;
    stopCaptureRef.current?.();
    setTypedInput('');
    setTranscript(clean);
    setPhase('processing');
    onSubmitCommand(clean);
  };

  const barScale = (idx: number) => {
    const base =
      phase === 'listening' || phase === 'verifying_voice' || phase === 'enrolling'
        ? Math.max(0.22, volumeLevel * (0.7 + (idx % 3) * 0.25))
        : phase === 'processing' || phase === 'checking_biometric' || isSpeaking
          ? 0.45 + (idx % 4) * 0.15
          : 0.2;
    return Math.min(1, base);
  };

  return (
    <div
      role="dialog"
      aria-label={`${assistantName} Gemini voice overlay`}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[3px] p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-3xl bg-[#070E1A]/95 border border-sky-400/35 shadow-[0_-12px_48px_rgba(14,165,233,0.32)] overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Gemini Aurora Top Light Bar */}
        <div
          className={`h-1.5 w-full animate-pulse ${
            phase === 'rejected'
              ? 'bg-gradient-to-r from-red-500 via-amber-500 to-red-500'
              : isStrictlyLocked
                ? 'bg-gradient-to-r from-emerald-400 via-cyan-400 to-sky-500'
                : 'bg-gradient-to-r from-cyan-400 via-sky-500 to-violet-500'
          }`}
        />

        <div className="p-4 sm:p-5 space-y-4">
          {/* Header Row */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative w-9 h-9 rounded-2xl bg-gradient-to-br from-cyan-500/30 via-sky-500/20 to-violet-500/30 border border-sky-400/40 flex items-center justify-center shrink-0">
                {phase === 'rejected' ? (
                  <ShieldAlert className="w-4.5 h-4.5 text-red-400" />
                ) : isStrictlyLocked ? (
                  <ShieldCheck className="w-4.5 h-4.5 text-emerald-300" />
                ) : (
                  <Sparkles className="w-4.5 h-4.5 text-cyan-300" />
                )}
                {(phase === 'listening' || phase === 'verifying_voice') && (
                  <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-sm font-display font-semibold tracking-wide text-sky-100">
                    {assistantName}
                  </span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-sky-300">
                    {wakePhrase}
                  </span>
                  {isStrictlyLocked && (
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/35 text-emerald-300">
                      My Voice Only
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 truncate">
                  {phase === 'verifying_voice'
                    ? 'Security Check: "Haan" bolein taaki aapki awaaz verify ho'
                    : phase === 'checking_biometric'
                      ? 'Owner ki awaaz match ki ja rahi hai...'
                      : phase === 'rejected'
                        ? 'Unrecognized voice blocked'
                        : phase === 'enrolling'
                          ? 'Aapki voiceprint save ho rahi hai (4.5s)...'
                          : phase === 'listening'
                            ? isStrictlyLocked
                              ? 'Sirf aapki awaaz sun raha hu... command bolein'
                              : 'Sun raha hu... aap apna command bolein'
                            : phase === 'processing'
                              ? 'Samajh ke action chala raha hu...'
                              : phase === 'replying'
                                ? isSpeaking
                                  ? 'Jawaab bol raha hu...'
                                  : 'Taiyar hai — aur kuch puchna hai?'
                                : 'Awaaz clear nahi aayi'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onOpenLiveVoice}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-xs font-medium text-sky-200 transition-colors"
                title="Continuous Live Voice Mode"
              >
                <Radio className="w-3.5 h-3.5 text-cyan-300" />
                <span>Live</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close voice overlay"
                className="p-1.5 rounded-xl bg-slate-800/70 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* One-tap Owner Voice Lock enrollment banner if not yet enrolled */}
          {!isStrictlyLocked && phase !== 'enrolling' && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-sky-500/10 border border-sky-400/30 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0" />
                <span className="text-sky-100 truncate">
                  Sirf aapki awaaz par chale? Voice Lock lagayein
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleQuickEnroll()}
                className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium shrink-0"
              >
                Record Voice (4.5s)
              </button>
            </div>
          )}

          {/* Live Transcript / Wave Visualizer */}
          <div className="rounded-2xl bg-[#0B1526] border border-sky-500/20 p-3.5 space-y-2.5">
            {(phase === 'listening' || phase === 'verifying_voice') && (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleRetryListen}
                  className="w-10 h-10 rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow-[0_0_20px_rgba(6,182,212,0.45)] shrink-0"
                  aria-label="Listening"
                >
                  <Mic className="w-5 h-5 text-white animate-pulse" />
                </button>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-sky-100 break-words">
                    {phase === 'verifying_voice'
                      ? `Command: "${pendingLockedCommand}" — Confirm karne ke liye "Haan Jarvis" bolein`
                      : transcript
                        ? `"${transcript}"`
                        : isStrictlyLocked
                          ? 'Boliye, Voice Lock active hai (sirf aapki awaaz)...'
                          : 'Boliye, main sun raha hu...'}
                  </div>
                  <div className="flex items-center gap-1 h-4 mt-1.5">
                    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
                      <span
                        key={i}
                        className="flex-1 rounded-full bg-gradient-to-t from-cyan-500 to-violet-400 transition-all duration-100"
                        style={{
                          height: `${Math.round(barScale(i) * 100)}%`,
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {phase === 'enrolling' && (
              <div className="space-y-2">
                <div className="text-xs font-medium text-cyan-300">
                  Saaf bolein: &ldquo;Hey {assistantName}, yeh meri awaaz hai. Sirf meri baat sunna.&rdquo;
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-100"
                    style={{
                      width: `${Math.min(100, Math.round((enrollProgressMs / 4500) * 100))}%`,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Recording owner voiceprint...</span>
                  <button
                    type="button"
                    onClick={() => {
                      enrollAbortRef.current?.abort();
                      setPhase('listening');
                      setCaptureTick((t) => t + 1);
                    }}
                    className="text-slate-300 hover:text-white"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {phase === 'checking_biometric' && (
              <div className="flex items-center gap-2.5 text-sm text-cyan-200">
                <ShieldCheck className="w-4 h-4 text-emerald-400 animate-pulse shrink-0" />
                <span>Aapki awaaz verify ki ja rahi hai...</span>
              </div>
            )}

            {phase === 'rejected' && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5 min-w-0 flex-1">
                  <p className="text-xs font-semibold text-red-300">
                    Voice Block — Doosre ki awaaz detect hui
                  </p>
                  <p className="text-[11px] text-slate-300">
                    {rejectedReason ||
                      'Sirf owner ki enrolled awaaz par hi Jarvis chalega.'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {hasFaceFallback && (
                    <button
                      type="button"
                      onClick={() => void handleFaceUnlock()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium"
                    >
                      <ScanFace className="w-3.5 h-3.5" />
                      <span>Face Unlock</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleRetryListen}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Owner Bolein</span>
                  </button>
                </div>
              </div>
            )}

            {phase === 'processing' && (
              <div className="space-y-2">
                {transcript && (
                  <div className="text-xs text-sky-300/90 font-medium">
                    Aapne kaha: “{transcript}”
                  </div>
                )}
                <div className="flex items-center gap-2 text-sm text-slate-200">
                  <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
                  <span>
                    {replyText || `${assistantName} jawab taiyar kar raha hai...`}
                  </span>
                </div>
              </div>
            )}

            {phase === 'replying' && (
              <div className="space-y-2.5">
                {transcript && (
                  <div className="text-[11px] text-sky-300/80">
                    “{transcript}”
                  </div>
                )}
                <div className="text-sm text-slate-100 leading-relaxed max-h-40 overflow-y-auto whitespace-pre-wrap">
                  {replyText}
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-slate-800/80">
                  <div className="flex items-center gap-1.5 text-[11px] text-cyan-300">
                    <Volume2
                      className={`w-3.5 h-3.5 ${isSpeaking ? 'animate-pulse' : ''}`}
                    />
                    <span>{isSpeaking ? 'Bol raha hai...' : 'Complete'}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRetryListen}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-xs text-cyan-200"
                    >
                      <Mic className="w-3 h-3" />
                      <span>Aur puchhein</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOpenChat}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                    >
                      <MessageSquare className="w-3 h-3" />
                      <span>Chat kholein</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {phase === 'error' && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-amber-300 flex-1 min-w-0">
                  {errorText || 'Kuch sunai nahi diya.'}
                </p>
                <div className="flex items-center gap-1.5 shrink-0">
                  {isStrictlyLocked && hasFaceFallback && (
                    <button
                      type="button"
                      onClick={() => void handleFaceUnlock()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
                    >
                      <ScanFace className="w-3.5 h-3.5" />
                      <span>Face Unlock</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleRetryListen}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Fir se bolein</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Quick Suggested Commands (only when Voice Lock is not blocking untrusted taps) */}
          {!isStrictlyLocked && (phase === 'listening' || phase === 'error') && (
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    stopCaptureRef.current?.();
                    setTranscript(q);
                    setPhase('processing');
                    onSubmitCommand(q);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900/90 hover:bg-sky-500/15 border border-slate-700/70 hover:border-sky-400/40 text-[11px] text-slate-300 hover:text-sky-200 transition-colors"
                >
                  <span>{q}</span>
                  <ArrowRight className="w-2.5 h-2.5 opacity-60" />
                </button>
              ))}
            </div>
          )}

          {/* Quick Type Fallback Input (hidden when strictly voice-locked so voice remains mandatory) */}
          {!isStrictlyLocked && (
            <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={typedInput}
                onChange={(e) => setTypedInput(e.target.value)}
                placeholder={`Ya yahan type karein (e.g. "${wakePhrase} ...")`}
                className="flex-1 px-3 py-2 text-xs rounded-xl bg-[#0B1526] border border-slate-700/80 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
              <button
                type="submit"
                disabled={!typedInput.trim()}
                aria-label="Send command"
                className="p-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
