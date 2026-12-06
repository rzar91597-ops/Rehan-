import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Music,
  Pause,
  Play,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SongAccompanimentSynth } from '../lib/songSynth';
import type { GeneratedSongItem } from '../types/assistant';

interface GeneratedSongCardProps {
  item: GeneratedSongItem;
  onDelete?: (id: string) => void;
}

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function GeneratedSongCard({ item, onDelete }: GeneratedSongCardProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [withChords, setWithChords] = useState(true);
  const [showLyrics, setShowLyrics] = useState(true);
  const [copiedLyrics, setCopiedLyrics] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const synthRef = useRef<SongAccompanimentSynth | null>(null);
  const withChordsRef = useRef(withChords);
  const autoPlayedRef = useRef(false);

  useEffect(() => {
    withChordsRef.current = withChords;
    if (!isPlaying) return;
    if (withChords) {
      if (!synthRef.current) synthRef.current = new SongAccompanimentSynth();
      synthRef.current.start(item.tempoBpm, item.chordProgression);
    } else {
      synthRef.current?.stop();
    }
  }, [withChords, isPlaying, item.tempoBpm, item.chordProgression]);

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      if (audio) {
        audio.pause();
      }
      synthRef.current?.stop();
      synthRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!item.audioBase64 || item.isLoading || item.error) return;
    const audio = new Audio(
      `data:${item.mimeType || 'audio/wav'};base64,${item.audioBase64}`
    );
    audioRef.current = audio;

    const handleLoadedMeta = () => {
      setDuration(audio.duration || 0);
    };
    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime || 0);
    };
    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
      synthRef.current?.stop();
    };
    const handleError = () => {
      setIsPlaying(false);
      synthRef.current?.stop();
      setPlaybackError('Audio track could not be decoded by the browser.');
    };

    audio.addEventListener('loadedmetadata', handleLoadedMeta);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);

    if (item.autoPlay && !autoPlayedRef.current) {
      autoPlayedRef.current = true;
      void audio
        .play()
        .then(() => {
          setIsPlaying(true);
          if (withChordsRef.current) {
            if (!synthRef.current) synthRef.current = new SongAccompanimentSynth();
            synthRef.current.start(item.tempoBpm, item.chordProgression);
          }
        })
        .catch(() => {
          // Browser blocked unprompted autoplay; Play button remains ready
        });
    }

    return () => {
      audio.pause();
      audio.removeEventListener('loadedmetadata', handleLoadedMeta);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
      synthRef.current?.stop();
    };
  }, [
    item.audioBase64,
    item.mimeType,
    item.isLoading,
    item.error,
    item.autoPlay,
    item.tempoBpm,
    item.chordProgression,
  ]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    setPlaybackError(null);

    if (isPlaying) {
      audio.pause();
      synthRef.current?.stop();
      setIsPlaying(false);
      return;
    }

    try {
      await audio.play();
      setIsPlaying(true);
      if (withChordsRef.current) {
        if (!synthRef.current) synthRef.current = new SongAccompanimentSynth();
        synthRef.current.start(item.tempoBpm, item.chordProgression);
      }
    } catch (err) {
      setPlaybackError(
        err instanceof Error ? err.message : 'Unable to play song audio.'
      );
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const next = Number(e.target.value);
    audio.currentTime = next;
    setCurrentTime(next);
  };

  const handleCopyLyrics = async () => {
    if (!item.lyrics) return;
    await navigator.clipboard.writeText(`${item.title}\n\n${item.lyrics}`);
    setCopiedLyrics(true);
    window.setTimeout(() => setCopiedLyrics(false), 1800);
  };

  const handleDownloadWav = () => {
    if (!item.audioBase64) return;
    const safeName =
      item.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'jarvis-song';
    const a = document.createElement('a');
    a.href = `data:${item.mimeType || 'audio/wav'};base64,${item.audioBase64}`;
    a.download = `${safeName}.wav`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  if (item.isLoading) {
    return (
      <div className="rounded-xl border border-zinc-200 dark:border-sky-500/25 bg-white dark:bg-[#09101B]/95 p-4 space-y-3">
        <div className="flex items-center gap-2.5 text-sm font-medium text-zinc-900 dark:text-sky-100">
          <Music className="w-4 h-4 text-sky-500 shrink-0" />
          <span>Composing lyrics &amp; singing vocal track...</span>
        </div>
        <div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
          <div className="h-full w-1/2 bg-sky-500/60 rounded-full" />
        </div>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Writing verse, chords &amp; synthesizing singing voice for &quot;{item.prompt}&quot;
        </p>
      </div>
    );
  }

  if (item.error) {
    return (
      <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 p-3.5 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
        <span>{item.error}</span>
        {onDelete && (
          <button
            type="button"
            onClick={() => onDelete(item.id)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-red-300 dark:border-red-800 font-medium hover:bg-red-100 dark:hover:bg-red-900/40 whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>
        )}
      </div>
    );
  }

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-sky-500/25 bg-white dark:bg-[#09101B]/95 overflow-hidden">
      {/* Header & Track Metadata */}
      <div className="px-4 py-3.5 border-b border-zinc-200/80 dark:border-sky-500/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <Music className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <h4 className="font-display text-sm font-semibold text-zinc-900 dark:text-sky-100 truncate">
              {item.title}
            </h4>
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono tabular-nums">
            <span>{item.genre}</span>
            <span aria-hidden="true">·</span>
            <span>{item.language}</span>
            <span aria-hidden="true">·</span>
            <span>{item.tempoBpm} BPM</span>
            <span aria-hidden="true">·</span>
            <span>Key {item.musicalKey}</span>
            {item.chordProgression.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{item.chordProgression.join(' – ')}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void togglePlay()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Play Song</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setWithChords((v) => !v)}
            title="Toggle musical chord accompaniment"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              withChords
                ? 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            {withChords ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            <span>Chords</span>
          </button>
        </div>
      </div>

      {/* Scrub Progress Bar */}
      <div className="px-4 py-2.5 bg-zinc-50/70 dark:bg-[#060B14] border-b border-zinc-200/70 dark:border-zinc-800/80 flex items-center gap-3">
        <span className="font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400 w-9 shrink-0">
          {formatSeconds(currentTime)}
        </span>
        <div className="relative flex-1 flex items-center">
          <input
            type="range"
            min={0}
            max={duration || 1}
            step={0.1}
            value={currentTime}
            onChange={handleSeek}
            aria-label="Seek song playback"
            className="w-full h-1.5 accent-sky-600 cursor-pointer"
            style={{
              background: `linear-gradient(to right, rgb(2 132 199) ${progressPct}%, rgba(148,163,184,0.28) ${progressPct}%)`,
            }}
          />
        </div>
        <span className="font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400 w-9 text-right shrink-0">
          {formatSeconds(duration)}
        </span>
      </div>

      {playbackError && (
        <div className="px-4 py-2 text-xs text-red-600 dark:text-red-400 bg-red-50/60 dark:bg-red-950/20 border-b border-red-200/60 dark:border-red-900/40">
          {playbackError}
        </div>
      )}

      {/* Lyrics Section */}
      {showLyrics && item.lyrics && (
        <div className="px-4 py-3.5 text-sm leading-relaxed text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap font-sans">
          {item.lyrics}
        </div>
      )}

      {/* Footer Actions */}
      <div className="px-4 py-2.5 border-t border-zinc-200/70 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
        <button
          type="button"
          onClick={() => setShowLyrics((v) => !v)}
          className="hover:text-zinc-900 dark:hover:text-zinc-100 font-medium whitespace-nowrap shrink-0 transition-colors"
        >
          {showLyrics ? 'Hide Lyrics' : 'Show Lyrics'}
        </button>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void handleCopyLyrics()}
            className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 whitespace-nowrap shrink-0 transition-colors"
          >
            {copiedLyrics ? (
              <>
                <Check className="w-3.5 h-3.5 text-sky-500" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Lyrics</span>
              </>
            )}
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={handleDownloadWav}
            className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 whitespace-nowrap shrink-0 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download WAV</span>
          </button>
          {onDelete && (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => {
                  audioRef.current?.pause();
                  synthRef.current?.stop();
                  setIsPlaying(false);
                  onDelete(item.id);
                }}
                className="inline-flex items-center gap-1 hover:text-red-600 dark:hover:text-red-400 whitespace-nowrap shrink-0 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
