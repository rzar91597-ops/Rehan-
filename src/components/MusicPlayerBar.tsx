import React from 'react';
import {
  Disc3,
  ExternalLink,
  Maximize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Video,
  X,
} from 'lucide-react';
import type { MusicTrack } from '../types/assistant';

interface MusicPlayerBarProps {
  track: MusicTrack | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  videoOpen: boolean;
  youtubeVideoId: string | null;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onOpenMusicView: () => void;
  onOpenVideo: () => void;
  onCloseVideo: () => void;
  onStopAndClose: () => void;
}

export function MusicPlayerBar({
  track,
  isPlaying,
  currentTime,
  duration,
  videoOpen,
  youtubeVideoId,
  onTogglePlay,
  onNext,
  onPrevious,
  onOpenMusicView,
  onOpenVideo,
  onCloseVideo,
  onStopAndClose,
}: MusicPlayerBarProps) {
  if (!track) return null;

  const progressPct =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <>
      {videoOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Full Video: ${track.title}`}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl rounded-2xl border border-sky-500/40 bg-[#060B14] overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-sky-500/20 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-display text-sm font-semibold text-sky-100 truncate">
                  {track.title}
                </p>
                <p className="text-[11px] text-sky-300/80 truncate">{track.artist}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {track.youtubeSearchUrl && (
                  <a
                    href={
                      youtubeVideoId
                        ? `https://www.youtube.com/watch?v=${youtubeVideoId}`
                        : track.youtubeSearchUrl
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-sky-500/30 text-[11px] text-sky-300 hover:bg-sky-500/15"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open YouTube</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={onCloseVideo}
                  aria-label="Close video player"
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {youtubeVideoId ? (
              <div className="aspect-video w-full bg-black">
                <iframe
                  title={track.title}
                  src={`https://www.youtube.com/embed/${youtubeVideoId}?autoplay=1&rel=0&playsinline=1`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-zinc-400 space-y-3">
                <p>Is song ka direct video embed nahi mila. Aap YouTube par full song khol sakte hain:</p>
                {track.youtubeSearchUrl && (
                  <a
                    href={track.youtubeSearchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Watch on YouTube</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Persistent Mini-Player HUD Strip */}
      <div className="relative border-t border-zinc-200 dark:border-sky-500/25 bg-white/95 dark:bg-[#070E19]/95 backdrop-blur-md shrink-0">
        <div
          className="h-0.5 bg-sky-500 transition-all duration-200"
          style={{ width: `${progressPct}%` }}
        />
        <div className="px-3 sm:px-6 py-1.5 flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onOpenMusicView}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
          >
            <div className="w-8 h-8 rounded-lg overflow-hidden border border-sky-400/40 bg-[#040912] shrink-0 flex items-center justify-center">
              {track.artworkUrl ? (
                <img
                  src={track.artworkUrl}
                  alt={track.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Disc3
                  className={`w-4 h-4 text-sky-400 ${isPlaying ? 'animate-spin' : ''}`}
                />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-zinc-900 dark:text-sky-100 truncate">
                {track.title}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-sky-300/75 truncate">
                {track.artist}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onPrevious}
              aria-label="Previous track"
              className="p-1.5 rounded-md text-zinc-600 dark:text-sky-300 hover:bg-sky-500/10"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause music' : 'Play music'}
              className="p-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white"
            >
              {isPlaying ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Next track"
              className="p-1.5 rounded-md text-zinc-600 dark:text-sky-300 hover:bg-sky-500/10"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenVideo}
              title="Play Full Video (YouTube)"
              aria-label="Play full YouTube video"
              className="hidden sm:inline-flex p-1.5 rounded-md text-zinc-600 dark:text-sky-300 hover:bg-sky-500/10"
            >
              <Video className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenMusicView}
              title="Open Music Deck"
              aria-label="Open Music Deck"
              className="p-1.5 rounded-md text-zinc-600 dark:text-sky-300 hover:bg-sky-500/10"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onStopAndClose}
              title="Stop & close music player"
              aria-label="Close music player"
              className="p-1.5 rounded-md text-zinc-400 hover:text-red-500 hover:bg-red-500/10"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
