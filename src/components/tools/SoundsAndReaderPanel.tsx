import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CloudRain,
  Disc3,
  Pause,
  Play,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import { apiFetch } from '../../lib/apiBase';

type SoundMode = 'rain' | 'ocean' | 'wind' | 'white' | 'brown';
type FocusSection = 'sounds' | 'reader' | 'wheel';

const WHEEL_COLORS = ['#0284C7', '#059669', '#D97706', '#DC2626', '#7C3AED', '#0D9488'];

export function SoundsAndReaderPanel() {
  const [section, setSection] = useState<FocusSection>('sounds');

  // 1. Offline Ambient Sounds (Web Audio Synthesis)
  const [activeSound, setActiveSound] = useState<SoundMode | null>(null);
  const [volume, setVolume] = useState(0.45);
  const [sleepMinutes, setSleepMinutes] = useState<number>(30);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);

  const stopAmbient = () => {
    try {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
    } catch {
      // Ignore
    }
    gainNodeRef.current = null;
    setActiveSound(null);
    setSecondsLeft(null);
  };

  const startAmbient = (mode: SoundMode) => {
    stopAmbient();
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AC();
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);

      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        if (mode === 'brown' || mode === 'ocean') {
          data[i] = (lastOut + 0.02 * white) / 1.02;
          lastOut = data[i];
          data[i] *= 3.0;
        } else {
          data[i] = white * 0.5;
        }
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      if (mode === 'rain') {
        filter.type = 'bandpass';
        filter.frequency.value = 1100;
        filter.Q.value = 0.6;
      } else if (mode === 'wind') {
        filter.type = 'bandpass';
        filter.frequency.value = 420;
        filter.Q.value = 2.0;
      } else if (mode === 'ocean') {
        filter.type = 'lowpass';
        filter.frequency.value = 380;
        // Slow wave LFO
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.value = 0.12;
        lfoGain.gain.value = 220;
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start();
      } else if (mode === 'brown') {
        filter.type = 'lowpass';
        filter.frequency.value = 280;
      } else {
        filter.type = 'allpass';
      }

      const gain = ctx.createGain();
      gain.gain.value = volume;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start();

      audioCtxRef.current = ctx;
      gainNodeRef.current = gain;
      setActiveSound(mode);
      if (sleepMinutes > 0) setSecondsLeft(sleepMinutes * 60);
    } catch {
      // Ignore audio block
    }
  };

  useEffect(() => {
    if (gainNodeRef.current) {
      gainNodeRef.current.gain.value = volume;
    }
  }, [volume]);

  useEffect(() => {
    if (secondsLeft === null || !activeSound) return;
    if (secondsLeft <= 0) {
      stopAmbient();
      return;
    }
    const t = window.setTimeout(() => setSecondsLeft((s) => (s !== null ? s - 1 : null)), 1000);
    return () => window.clearTimeout(t);
  }, [secondsLeft, activeSound]);

  useEffect(() => () => stopAmbient(), []);

  // 2. Article / PDF Audio Reader
  const [readerText, setReaderText] = useState('');
  const [rate, setRate] = useState(1);
  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);

  const handleReadPlay = () => {
    if (!('speechSynthesis' in window) || !readerText.trim()) return;
    if (paused) {
      window.speechSynthesis.resume();
      setPaused(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(readerText.trim());
    utter.lang = /[\u0900-\u097F]/.test(readerText) ? 'hi-IN' : 'en-IN';
    utter.rate = rate;
    utter.onend = () => {
      setSpeaking(false);
      setPaused(false);
    };
    utter.onerror = () => {
      setSpeaking(false);
      setPaused(false);
    };
    setSpeaking(true);
    setPaused(false);
    window.speechSynthesis.speak(utter);
  };

  // 3. Decision Maker Spin Wheel
  const [optionsText, setOptionsText] = useState('Biryani\nPizza\nChinese\nGhar ka Khana');
  const [winner, setWinner] = useState<string | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [aiAdvice, setAiAdvice] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const wheelCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const options = optionsText
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  useEffect(() => {
    const canvas = wheelCanvasRef.current;
    if (!canvas || section !== 'wheel') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const S = 280;
    canvas.width = S;
    canvas.height = S;
    ctx.clearRect(0, 0, S, S);
    const list = options.length >= 2 ? options : ['Option A', 'Option B'];
    const cx = S / 2;
    const cy = S / 2;
    const r = S / 2 - 8;
    const slice = (Math.PI * 2) / list.length;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((rotation * Math.PI) / 180);
    list.forEach((opt, i) => {
      const start = i * slice;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, start, start + slice);
      ctx.closePath();
      ctx.fillStyle = WHEEL_COLORS[i % WHEEL_COLORS.length];
      ctx.fill();
      ctx.strokeStyle = '#0B1220';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.save();
      ctx.rotate(start + slice / 2);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText(opt.slice(0, 14), r - 14, 5);
      ctx.restore();
    });
    ctx.restore();
  }, [options, rotation, section]);

  const handleSpin = () => {
    if (spinning || options.length < 2) return;
    setSpinning(true);
    setWinner(null);
    const extraDeg = 1440 + Math.random() * 720;
    const target = rotation + extraDeg;
    const startRot = rotation;
    const startTime = performance.now();
    const duration = 2600;

    const frame = (now: number) => {
      const p = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const cur = startRot + (target - startRot) * eased;
      setRotation(cur);
      if (p < 1) {
        requestAnimationFrame(frame);
      } else {
        const normalized = ((270 - (cur % 360)) + 360) % 360;
        const sliceDeg = 360 / options.length;
        const idx = Math.floor(normalized / sliceDeg) % options.length;
        setWinner(options[idx]);
        setSpinning(false);
      }
    };
    requestAnimationFrame(frame);
  };

  const askAiDecision = async () => {
    if (options.length < 2) return;
    setAiBusy(true);
    setAiAdvice(null);
    try {
      const res = await apiFetch('/api/smart/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'decision', text: options.join(', ') }),
      });
      const json = (await res.json()) as { ok: boolean; result?: string };
      if (json.ok && json.result) setAiAdvice(json.result);
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'sounds', label: 'Night Sounds', icon: CloudRain },
            { id: 'reader', label: 'Audio Reader', icon: BookOpen },
            { id: 'wheel', label: 'Decision Wheel', icon: Disc3 },
          ] as const
        ).map((s) => {
          const Icon = s.icon;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setSection(s.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap ${
                section === s.id
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'bg-white dark:bg-[#09101B] border-zinc-200 dark:border-sky-500/20 text-zinc-700 dark:text-zinc-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{s.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. Offline Ambient Sounds */}
      {section === 'sounds' && (
        <div className="p-4 rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100">
                Night Ambient Sounds (100% Offline)
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Neend, relaxation aur focus ke liye soft sounds + automatic sleep timer.
              </p>
            </div>
            {activeSound && (
              <button
                type="button"
                onClick={stopAmbient}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium"
              >
                <Square className="w-3 h-3" /> Stop
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {(
              [
                { id: 'rain', label: '🌧️ Rain' },
                { id: 'ocean', label: '🌊 Ocean Waves' },
                { id: 'wind', label: '🍃 Soft Wind' },
                { id: 'brown', label: '🌙 Deep Sleep' },
                { id: 'white', label: '📻 White Noise' },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => (activeSound === s.id ? stopAmbient() : startAmbient(s.id))}
                className={`p-3 rounded-xl border text-xs font-medium transition-colors ${
                  activeSound === s.id
                    ? 'bg-sky-600/20 border-sky-500 text-sky-700 dark:text-sky-200'
                    : 'bg-zinc-50 dark:bg-[#060C16] border-zinc-200 dark:border-sky-500/20 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-zinc-200/70 dark:border-sky-500/15 text-xs">
            <label className="flex items-center gap-2 flex-1 min-w-[180px]">
              <Volume2 className="w-4 h-4 text-sky-500" />
              <input
                type="range"
                min={5}
                max={100}
                value={Math.round(volume * 100)}
                onChange={(e) => setVolume(Number(e.target.value) / 100)}
                className="flex-1 accent-sky-500"
              />
              <span className="font-mono w-9">{Math.round(volume * 100)}%</span>
            </label>
            <div className="flex items-center gap-1.5">
              <span className="text-zinc-500">Timer:</span>
              {[15, 30, 60, 0].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setSleepMinutes(m);
                    if (activeSound) setSecondsLeft(m > 0 ? m * 60 : null);
                  }}
                  className={`px-2 py-1 rounded-md border text-[11px] ${
                    sleepMinutes === m
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'border-zinc-200 dark:border-sky-500/20 text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {m === 0 ? 'Off' : `${m}m`}
                </button>
              ))}
              {secondsLeft !== null && (
                <span className="font-mono text-emerald-500 ml-1">
                  {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. Article Audio Reader */}
      {section === 'reader' && (
        <div className="p-4 rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] space-y-3">
          <textarea
            rows={5}
            value={readerText}
            onChange={(e) => setReaderText(e.target.value)}
            placeholder="Koi bhi lamba article, story, ya message yahan paste karein — Jarvis podcast ki tarah sunayega..."
            className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-zinc-500">Speed:</span>
              {[0.75, 1, 1.25, 1.5, 2].map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setRate(sp)}
                  className={`px-2 py-1 rounded-md border font-mono text-[11px] ${
                    rate === sp
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'border-zinc-200 dark:border-sky-500/20 text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {sp}x
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleReadPlay}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{paused ? 'Resume' : 'Play Audio'}</span>
              </button>
              {speaking && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      window.speechSynthesis.pause();
                      setPaused(true);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-500/40 text-amber-600 dark:text-amber-300 text-xs"
                  >
                    <Pause className="w-3.5 h-3.5" /> Pause
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      window.speechSynthesis.cancel();
                      setSpeaking(false);
                      setPaused(false);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs"
                  >
                    <Square className="w-3 h-3" /> Stop
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3. Decision Maker Spin Wheel */}
      {section === 'wheel' && (
        <div className="p-4 rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div className="flex flex-col items-center gap-3">
              <div className="relative">
                <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-10 w-0 h-0 border-l-[10px] border-r-[10px] border-t-[16px] border-l-transparent border-r-transparent border-t-amber-400" />
                <canvas ref={wheelCanvasRef} className="w-[240px] h-[240px] rounded-full shadow-xl" />
              </div>
              {winner && (
                <div className="px-4 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-700 dark:text-emerald-200 text-sm font-bold">
                  🎉 Winner: {winner}
                </div>
              )}
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-zinc-500 dark:text-zinc-400">Har line me ek option likhein:</span>
                <textarea
                  rows={5}
                  value={optionsText}
                  onChange={(e) => setOptionsText(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleSpin}
                  disabled={spinning || options.length < 2}
                  className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold disabled:opacity-50"
                >
                  {spinning ? 'Ghoom raha hai...' : 'Spin Wheel!'}
                </button>
                <button
                  type="button"
                  onClick={() => void askAiDecision()}
                  disabled={aiBusy || options.length < 2}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300 font-medium"
                >
                  <Sparkles className={`w-3.5 h-3.5 ${aiBusy ? 'animate-spin' : ''}`} />
                  <span>AI Pros/Cons</span>
                </button>
              </div>
              {aiAdvice && (
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#060C16] border border-sky-500/20 whitespace-pre-wrap text-zinc-800 dark:text-zinc-100">
                  {aiAdvice}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
