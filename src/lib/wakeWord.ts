import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isNativeCapacitorApp } from './apiBase';
import { captureVadWavTurn } from './voiceLock';

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

interface JarvisWakeWordNativePlugin {
  isSupported(): Promise<{ supported: boolean; hasPermission: boolean }>;
  startWakeWord(options: {
    phrase: string;
    lang?: string;
  }): Promise<{ started: boolean; reason?: string }>;
  updatePhrase(options: { phrase: string }): Promise<{ phrase: string }>;
  pauseWakeWord(): Promise<void>;
  resumeWakeWord(): Promise<void>;
  stopWakeWord(): Promise<void>;
  captureCommand(options?: { lang?: string }): Promise<{ listening: boolean }>;
  captureWavTurn(options?: {
    maxDurationMs?: number;
    silenceStopMs?: number;
    resumeWake?: boolean;
  }): Promise<{ listening: boolean }>;
  stopCommandCapture(): Promise<void>;
  addListener(
    eventName: 'wakeWordDetected',
    listenerFunc: (data: {
      commandAfterPhrase?: string;
      fullTranscript?: string;
      matchedPhrase?: string;
      fromLockScreen?: boolean;
      isFinal?: boolean;
    }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'wakeWordStatus',
    listenerFunc: (data: { listening: boolean; error?: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'commandPartial',
    listenerFunc: (data: { text: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'commandFinal',
    listenerFunc: (data: { text: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'commandAudio',
    listenerFunc: (data: {
      audioBase64: string;
      mimeType: string;
      durationSec?: number;
    }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'commandError',
    listenerFunc: (data: { error?: string; code?: number }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'commandVolume',
    listenerFunc: (data: { level: number }) => void
  ): Promise<PluginListenerHandle>;
}

const JarvisWakeWordNative =
  registerPlugin<JarvisWakeWordNativePlugin>('JarvisWakeWord');

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function isWakeWordSupported(): boolean {
  return isNativeCapacitorApp() || getSpeechRecognitionCtor() !== null;
}

/**
 * Plays a crisp, futuristic Gemini/Jarvis rising harmonic activation chime.
 */
export function playWakeChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [523.25, 659.25, 880.0]; // C5 -> E5 -> A5 futuristic rising triad
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.055 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.2);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore audio context restriction errors
  }
}

export interface WakeWordControllerOptions {
  phrase: string;
  lang?: string;
  onWake: (
    commandAfterPhrase: string,
    fullTranscript: string,
    fromLockScreen?: boolean
  ) => void;
  onStatus?: (listening: boolean, lastError?: string) => void;
}

export class WakeWordController {
  private recognition: SpeechRecognitionLike | null = null;
  private nativeListeners: PluginListenerHandle[] = [];
  private usingNative = false;
  private running = false;
  private paused = false;
  private restartTimer: number | null = null;
  private lastTriggerAt = 0;
  private phraseNormalized: string;
  private lang: string;
  private onWake: WakeWordControllerOptions['onWake'];
  private onStatus?: WakeWordControllerOptions['onStatus'];

  constructor(options: WakeWordControllerOptions) {
    this.phraseNormalized = normalizePhrase(options.phrase || 'hey jarvis');
    this.lang = options.lang || 'en-IN';
    this.onWake = options.onWake;
    this.onStatus = options.onStatus;
  }

  public updatePhrase(phrase: string): void {
    this.phraseNormalized = normalizePhrase(phrase || 'hey jarvis');
    if (this.usingNative) {
      void JarvisWakeWordNative.updatePhrase({
        phrase: this.phraseNormalized || 'hey jarvis',
      }).catch(() => {});
    }
  }

  public async start(): Promise<boolean> {
    this.running = true;
    this.paused = false;

    if (isNativeCapacitorApp()) {
      try {
        const support = await JarvisWakeWordNative.isSupported();
        if (support.supported) {
          this.usingNative = true;
          await this.cleanupNativeListeners();
          const detectedHandle = await JarvisWakeWordNative.addListener(
            'wakeWordDetected',
            (data) => {
              const now = Date.now();
              if (now - this.lastTriggerAt < 2400) return;
              this.lastTriggerAt = now;
              this.onWake(
                (data.commandAfterPhrase || '').trim(),
                (data.fullTranscript || '').trim(),
                Boolean(data.fromLockScreen)
              );
            }
          );
          const statusHandle = await JarvisWakeWordNative.addListener(
            'wakeWordStatus',
            (data) => {
              this.onStatus?.(Boolean(data.listening), data.error);
            }
          );
          this.nativeListeners.push(detectedHandle, statusHandle);

          const res = await JarvisWakeWordNative.startWakeWord({
            phrase: this.phraseNormalized || 'hey jarvis',
            lang: this.lang,
          });
          if (res.started) {
            this.onStatus?.(true);
            return true;
          }
          if (res.reason) {
            this.onStatus?.(false, res.reason);
          }
        }
      } catch {
        this.usingNative = false;
      }
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      this.running = false;
      this.onStatus?.(
        false,
        isNativeCapacitorApp()
          ? 'Mic permission ya Google Speech Service chalu karein ("Hey Jarvis" sunne ke liye).'
          : 'Speech recognition unavailable in this browser. Chrome/Edge use karein.'
      );
      return false;
    }

    this.usingNative = false;
    this.startInstance();
    return true;
  }

  public pause(): void {
    this.paused = true;
    this.clearRestart();
    if (this.usingNative) {
      void JarvisWakeWordNative.pauseWakeWord().catch(() => {});
    } else {
      this.stopInstance();
    }
    this.onStatus?.(false);
  }

  public resume(): void {
    if (!this.running) return;
    this.paused = false;
    if (this.usingNative) {
      void JarvisWakeWordNative.resumeWakeWord().catch(() => {});
    } else {
      this.startInstance();
    }
  }

  public stop(): void {
    this.running = false;
    this.paused = false;
    this.clearRestart();
    if (this.usingNative) {
      void JarvisWakeWordNative.stopWakeWord().catch(() => {});
      void this.cleanupNativeListeners();
      this.usingNative = false;
    }
    this.stopInstance();
    this.onStatus?.(false);
  }

  private async cleanupNativeListeners(): Promise<void> {
    const existing = this.nativeListeners.splice(0);
    for (const h of existing) {
      try {
        await h.remove();
      } catch {
        // Ignore listener removal errors
      }
    }
  }

  private clearRestart(): void {
    if (this.restartTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
  }

  private stopInstance(): void {
    const rec = this.recognition;
    this.recognition = null;
    if (!rec) return;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    try {
      rec.stop();
    } catch {
      try {
        rec.abort?.();
      } catch {
        // Ignore stop errors
      }
    }
  }

  private scheduleRestart(delayMs = 600): void {
    if (!this.running || this.paused || typeof window === 'undefined') return;
    this.clearRestart();
    this.restartTimer = window.setTimeout(() => {
      if (this.running && !this.paused) {
        this.startInstance();
      }
    }, delayMs);
  }

  private startInstance(): void {
    if (!this.running || this.paused || this.recognition) return;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = this.lang;

    rec.onresult = (event) => {
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res && res[0] && res[0].transcript) {
          transcript += ` ${res[0].transcript}`;
        }
      }
      const clean = normalizePhrase(transcript);
      if (!clean) return;

      const idx = this.matchPhraseIndex(clean);
      if (idx < 0) return;

      const now = Date.now();
      if (now - this.lastTriggerAt < 2400) return;
      this.lastTriggerAt = now;

      const matched = this.findMatchedPhrase(clean);
      const after = clean.slice(idx + matched.length).trim();
      this.onWake(after, transcript.trim());
    };

    rec.onerror = (event) => {
      const code = event?.error || 'unknown';
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        this.running = false;
        this.onStatus?.(false, 'Microphone permission denied for Wake Word.');
        return;
      }
      if (code !== 'no-speech' && code !== 'aborted') {
        this.onStatus?.(false, `Wake listener issue: ${code}`);
      }
    };

    rec.onend = () => {
      this.recognition = null;
      if (this.running && !this.paused) {
        this.scheduleRestart(450);
      } else {
        this.onStatus?.(false);
      }
    };

    this.recognition = rec;
    try {
      rec.start();
      this.onStatus?.(true);
    } catch {
      this.recognition = null;
      this.scheduleRestart(900);
    }
  }

  private getCandidates(): string[] {
    const base = this.phraseNormalized || 'hey jarvis';
    const set = new Set<string>([base]);
    if (base.includes('jarvis')) {
      set.add('hey jarvis');
      set.add('ok jarvis');
      set.add('hi jarvis');
      set.add('hello jarvis');
      set.add('hey jarvish');
      set.add('ok jarvish');
      set.add('हे जार्विस');
      set.add('ओके जार्विस');
      set.add('हेलो जार्विस');
    }
    return Array.from(set);
  }

  private findMatchedPhrase(clean: string): string {
    for (const candidate of this.getCandidates()) {
      if (clean.includes(candidate)) return candidate;
    }
    return this.phraseNormalized;
  }

  private matchPhraseIndex(clean: string): number {
    for (const candidate of this.getCandidates()) {
      const idx = clean.indexOf(candidate);
      if (idx >= 0) return idx;
    }
    return -1;
  }
}

export interface CommandCaptureCallbacks {
  lang?: string;
  onPartial: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (msg: string) => void;
  onVolume?: (level: number) => void;
}

/**
 * Captures a single spoken command right after "Hey Jarvis" activates the Gemini overlay.
 * Works via native Android SpeechRecognizer in APK, or Web SpeechRecognition in browsers.
 */
export function startSingleCommandCapture(
  callbacks: CommandCaptureCallbacks
): () => void {
  let cancelled = false;
  const lang = callbacks.lang || 'en-IN';
  const nativeHandles: PluginListenerHandle[] = [];
  let webRec: SpeechRecognitionLike | null = null;
  let silenceTimer: number | null = null;
  let lastTranscript = '';

  const clearSilenceTimer = () => {
    if (silenceTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(silenceTimer);
      silenceTimer = null;
    }
  };

  if (isNativeCapacitorApp()) {
    void (async () => {
      try {
        const support = await JarvisWakeWordNative.isSupported();
        if (!support.supported || cancelled) {
          if (!cancelled) {
            callbacks.onError('Speech recognizer unavailable on device.');
          }
          return;
        }
        const h1 = await JarvisWakeWordNative.addListener('commandPartial', (d) => {
          if (!cancelled && d.text) {
            lastTranscript = d.text;
            callbacks.onPartial(d.text);
          }
        });
        const h2 = await JarvisWakeWordNative.addListener('commandFinal', (d) => {
          if (!cancelled) {
            callbacks.onFinal((d.text || lastTranscript || '').trim());
          }
        });
        const h3 = await JarvisWakeWordNative.addListener('commandError', (d) => {
          if (!cancelled) {
            if (lastTranscript.trim()) {
              callbacks.onFinal(lastTranscript.trim());
            } else {
              callbacks.onError(d.error || 'Koi awaaz sunai nahi di.');
            }
          }
        });
        const h4 = await JarvisWakeWordNative.addListener('commandVolume', (d) => {
          if (!cancelled) {
            callbacks.onVolume?.(d.level || 0);
          }
        });
        nativeHandles.push(h1, h2, h3, h4);

        if (cancelled) return;
        await JarvisWakeWordNative.captureCommand({ lang });
      } catch (err) {
        if (!cancelled) {
          callbacks.onError(
            err instanceof Error ? err.message : 'Unable to start voice capture.'
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      void JarvisWakeWordNative.stopCommandCapture().catch(() => {});
      nativeHandles.forEach((h) => void h.remove().catch(() => {}));
    };
  }

  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    callbacks.onError('Voice capture supported nahi hai is browser me.');
    return () => {
      cancelled = true;
    };
  }

  const rec = new Ctor();
  rec.continuous = false;
  rec.interimResults = true;
  rec.lang = lang;

  rec.onresult = (event) => {
    if (cancelled) return;
    let combined = '';
    let gotFinal = false;
    for (let i = 0; i < event.results.length; i++) {
      const r = event.results[i];
      if (r && r[0]?.transcript) {
        combined += ` ${r[0].transcript}`;
        if (r.isFinal) gotFinal = true;
      }
    }
    const clean = combined.trim();
    if (clean) {
      lastTranscript = clean;
      callbacks.onPartial(clean);
      clearSilenceTimer();
      silenceTimer = window.setTimeout(() => {
        if (!cancelled && lastTranscript.trim()) {
          try {
            rec.stop();
          } catch {
            // Ignore stop errors
          }
        }
      }, 1500);
    }
    if (gotFinal && clean) {
      clearSilenceTimer();
      cancelled = true;
      callbacks.onFinal(clean);
    }
  };

  rec.onerror = (ev) => {
    if (cancelled) return;
    clearSilenceTimer();
    const err = ev?.error || 'error';
    if (lastTranscript.trim()) {
      cancelled = true;
      callbacks.onFinal(lastTranscript.trim());
    } else if (err === 'not-allowed') {
      cancelled = true;
      callbacks.onError('Microphone permission allow karein.');
    } else {
      cancelled = true;
      callbacks.onError('Koi command sunai nahi di — fir se bolein.');
    }
  };

  rec.onend = () => {
    clearSilenceTimer();
    if (!cancelled) {
      cancelled = true;
      if (lastTranscript.trim()) {
        callbacks.onFinal(lastTranscript.trim());
      } else {
        callbacks.onError('No speech detected.');
      }
    }
  };

  webRec = rec;
  try {
    rec.start();
  } catch {
    callbacks.onError('Microphone busy hai. Dubara koshish karein.');
  }

  return () => {
    cancelled = true;
    clearSilenceTimer();
    if (webRec) {
      webRec.onresult = null;
      webRec.onerror = null;
      webRec.onend = null;
      try {
        webRec.stop();
      } catch {
        // Ignore
      }
      webRec = null;
    }
  };
}

export interface LockedAudioCaptureCallbacks {
  maxDurationMs?: number;
  silenceStopMs?: number;
  onVolume?: (level: number) => void;
  onAudio: (result: {
    audioBase64: string;
    mimeType: string;
    durationSec?: number;
    pitchHz?: number;
  }) => void;
  onError: (msg: string) => void;
}

/**
 * Captures raw 16kHz WAV speech audio (with VAD auto-stop) for biometric Owner Voice Verification
 * before transcribing or running any command in GeminiWakeOverlay / Lock Screen mode.
 */
export function startLockedCommandAudioCapture(
  callbacks: LockedAudioCaptureCallbacks
): () => void {
  let cancelled = false;
  const nativeHandles: PluginListenerHandle[] = [];

  if (isNativeCapacitorApp()) {
    void (async () => {
      try {
        const hAudio = await JarvisWakeWordNative.addListener('commandAudio', (d) => {
          if (!cancelled && d.audioBase64) {
            callbacks.onAudio({
              audioBase64: d.audioBase64,
              mimeType: d.mimeType || 'audio/wav',
              durationSec: d.durationSec,
            });
          }
        });
        const hErr = await JarvisWakeWordNative.addListener('commandError', (d) => {
          if (!cancelled) {
            callbacks.onError(d.error || 'Koi saaf awaaz sunai nahi di.');
          }
        });
        const hVol = await JarvisWakeWordNative.addListener('commandVolume', (d) => {
          if (!cancelled) {
            callbacks.onVolume?.(d.level || 0);
          }
        });
        nativeHandles.push(hAudio, hErr, hVol);
        if (cancelled) return;
        await JarvisWakeWordNative.captureWavTurn({
          maxDurationMs: callbacks.maxDurationMs ?? 6000,
          silenceStopMs: callbacks.silenceStopMs ?? 1100,
          resumeWake: false,
        });
      } catch (err) {
        if (!cancelled) {
          callbacks.onError(
            err instanceof Error ? err.message : 'Unable to capture audio for Voice Lock.'
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      void JarvisWakeWordNative.stopCommandCapture().catch(() => {});
      nativeHandles.forEach((h) => void h.remove().catch(() => {}));
    };
  }

  return captureVadWavTurn({
    maxDurationMs: callbacks.maxDurationMs ?? 6500,
    silenceStopMs: callbacks.silenceStopMs ?? 1100,
    onLevel: callbacks.onVolume,
    onAudio: callbacks.onAudio,
    onError: callbacks.onError,
  });
}

function normalizePhrase(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
