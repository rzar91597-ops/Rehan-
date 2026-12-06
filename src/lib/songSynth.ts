const NOTE_OFFSETS: Record<string, number> = {
  C: 0,
  'C#': 1,
  DB: 1,
  D: 2,
  'D#': 3,
  EB: 3,
  E: 4,
  F: 5,
  'F#': 6,
  GB: 6,
  G: 7,
  'G#': 8,
  AB: 8,
  A: 9,
  'A#': 10,
  BB: 10,
  B: 11,
};

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function parseChordToMidis(rawChord: string): { bass: number; notes: number[] } {
  const cleaned = String(rawChord || 'C')
    .trim()
    .replace(/\s+/g, '');
  const match = cleaned.match(/^([A-Ga-g])([#b]?)(.*)$/);
  if (!match) {
    return { bass: 48, notes: [60, 64, 67] };
  }

  const rootKey = `${match[1].toUpperCase()}${match[2] ? match[2].toUpperCase() : ''}`;
  const quality = (match[3] || '').toLowerCase();
  const offset = NOTE_OFFSETS[rootKey] ?? 0;

  const bass = 48 + offset; // C3..B3
  const root = 60 + offset; // C4..B4
  const isMinor =
    quality.startsWith('m') && !quality.startsWith('maj');
  const isSus4 = quality.includes('sus4');
  const third = isSus4 ? 5 : isMinor ? 3 : 4;
  const fifth = quality.includes('dim') ? 6 : 7;

  const notes = [root, root + third, root + fifth];
  if (quality.includes('maj7')) {
    notes.push(root + 11);
  } else if (quality.includes('7')) {
    notes.push(root + 10);
  }
  return { bass, notes };
}

export class SongAccompanimentSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timerId: number | null = null;
  private activeOscillators = new Set<OscillatorNode>();
  private step = 0;
  private running = false;

  start(tempoBpm: number, chordProgression: string[]): void {
    this.stop();
    if (typeof window === 'undefined') return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const master = ctx.createGain();
    master.gain.value = 0.14;
    master.connect(ctx.destination);

    this.ctx = ctx;
    this.masterGain = master;
    this.step = 0;
    this.running = true;

    const safeBpm = Math.max(60, Math.min(150, Number(tempoBpm) || 92));
    const beatMs = Math.round((60 / safeBpm) * 1000);
    const chords =
      Array.isArray(chordProgression) && chordProgression.length > 0
        ? chordProgression
        : ['Am', 'F', 'C', 'G'];

    const playBeat = () => {
      if (!this.running || !this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      const beatInBar = this.step % 4;
      const chordIdx = Math.floor(this.step / 4) % chords.length;
      const { bass, notes } = parseChordToMidis(chords[chordIdx]);

      // Beat 0: warm sustained chord pad + bass
      if (beatInBar === 0) {
        const chordDuration = (beatMs * 3.8) / 1000;
        this.triggerTone(midiToHz(bass), 'triangle', now, chordDuration, 0.28, 420);
        for (const midi of notes) {
          this.triggerTone(midiToHz(midi), 'sine', now, chordDuration, 0.16, 950);
        }
      } else {
        // Gentle melodic arpeggio note on off-beats
        const arpMidi = notes[beatInBar % notes.length] + (beatInBar === 2 ? 12 : 0);
        const noteDur = (beatMs * 0.85) / 1000;
        this.triggerTone(midiToHz(arpMidi), 'sine', now, noteDur, 0.11, 1200);
      }

      this.step += 1;
    };

    playBeat();
    this.timerId = window.setInterval(playBeat, beatMs);
  }

  private triggerTone(
    freq: number,
    type: OscillatorType,
    startTime: number,
    durationSec: number,
    peakGain: number,
    cutoffHz: number
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.max(0.12, durationSec));

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    this.activeOscillators.add(osc);
    osc.onended = () => {
      this.activeOscillators.delete(osc);
      try {
        osc.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // Ignore teardown errors
      }
    };

    osc.start(startTime);
    osc.stop(startTime + Math.max(0.14, durationSec + 0.04));
  }

  stop(): void {
    this.running = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    for (const osc of this.activeOscillators) {
      try {
        osc.stop();
      } catch {
        // Ignore already stopped oscillators
      }
    }
    this.activeOscillators.clear();
    if (this.ctx) {
      const toClose = this.ctx;
      this.ctx = null;
      this.masterGain = null;
      void toClose.close().catch(() => {});
    }
  }
}
