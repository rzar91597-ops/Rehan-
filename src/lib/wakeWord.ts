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

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function isWakeWordSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export interface WakeWordControllerOptions {
  phrase: string;
  lang?: string;
  onWake: (commandAfterPhrase: string, fullTranscript: string) => void;
  onStatus?: (listening: boolean, lastError?: string) => void;
}

export class WakeWordController {
  private recognition: SpeechRecognitionLike | null = null;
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
  }

  public start(): boolean {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      this.onStatus?.(false, 'Speech recognition unavailable in this browser.');
      return false;
    }
    this.running = true;
    this.paused = false;
    this.startInstance();
    return true;
  }

  public pause(): void {
    this.paused = true;
    this.clearRestart();
    this.stopInstance();
    this.onStatus?.(false);
  }

  public resume(): void {
    if (!this.running) return;
    this.paused = false;
    this.startInstance();
  }

  public stop(): void {
    this.running = false;
    this.paused = false;
    this.clearRestart();
    this.stopInstance();
    this.onStatus?.(false);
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

  private scheduleRestart(delayMs = 800): void {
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
      if (now - this.lastTriggerAt < 2500) return;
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
        this.scheduleRestart(600);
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
      this.scheduleRestart(1200);
    }
  }

  private getCandidates(): string[] {
    const base = this.phraseNormalized || 'hey jarvis';
    const set = new Set<string>([base]);
    if (base === 'hey jarvis') {
      set.add('jarvis');
      set.add('ok jarvis');
      set.add('hi jarvis');
      set.add('हे जार्विस');
      set.add('जार्विस');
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

function normalizePhrase(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
