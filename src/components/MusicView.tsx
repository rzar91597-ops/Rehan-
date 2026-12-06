import React, { useState } from 'react';
import {
  Disc3,
  ExternalLink,
  Heart,
  Loader2,
  Music,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { MusicTrack } from '../types/assistant';

interface MusicViewProps {
  queue: MusicTrack[];
  currentIndex: number;
  currentTrack: MusicTrack | null;
  favorites: MusicTrack[];
  isPlaying: boolean;
  isSearching: boolean;
  searchError: string | null;
  queryLabel: string;
  currentTime: number;
  duration: number;
  volume: number;
  isShuffled: boolean;
  repeatMode: 'off' | 'all' | 'one';
  activeYoutubeVideoId: string | null;
  onSearch: (query: string) => void;
  onSelectTrack: (track: MusicTrack, list: MusicTrack[], index: number) => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleFavorite: (track: MusicTrack) => void;
  onOpenVideo: () => void;
  onSingAiSong?: () => void;
}

const QUICK_MOODS = [
  { label: 'Arijit Singh', query: 'Arijit Singh Hindi Hits' },
  { label: 'Bollywood Romantic', query: 'Bollywood Romantic Hindi Songs' },
  { label: 'Punjabi Beats', query: 'Punjabi Hit Songs Diljit AP Dhillon' },
  { label: 'Lo-Fi Chill', query: 'Hindi Lofi Chill Songs' },
  { label: '90s Retro', query: '90s Bollywood Kumar Sanu Udit Narayan' },
  { label: 'English Pop', query: 'Top English Pop Hits' },
  { label: 'Workout', query: 'High Energy Workout Hip Hop Songs' },
  { label: 'Sufi Soul', query: 'Sufi Bollywood Songs Rahat Fateh Ali' },
];

function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function MusicView({
  queue,
  currentIndex,
  currentTrack,
  favorites,
  isPlaying,
  isSearching,
  searchError,
  queryLabel,
  currentTime,
  duration,
  volume,
  isShuffled,
  repeatMode,
  activeYoutubeVideoId,
  onSearch,
  onSelectTrack,
  onTogglePlay,
  onNext,
  onPrevious,
  onSeek,
  onVolumeChange,
  onToggleShuffle,
  onCycleRepeat,
  onToggleFavorite,
  onOpenVideo,
  onSingAiSong,
}: MusicViewProps) {
  const [searchInput, setSearchInput] = useState(queryLabel || '');
  const [activeTab, setActiveTab] = useState<'queue' | 'favorites'>('queue');

  const displayList = activeTab === 'favorites' ? favorites : queue;
  const isCurrentFavorite = Boolean(
    currentTrack && favorites.some((f) => f.id === currentTrack.id)
  );

  const handleSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = searchInput.trim();
    if (!clean) return;
    setActiveTab('queue');
    onSearch(clean);
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 bg-transparent">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Search Header */}
        <div className="p-4 rounded-2xl border border-zinc-200 dark:border-sky-500/25 bg-white/90 dark:bg-[#09101B]/90 hud-corners backdrop-blur-md space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-600 dark:text-sky-300">
                <Music className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display text-sm sm:text-base font-semibold tracking-wide text-zinc-900 dark:text-sky-100">
                  JARVIS Acoustic Deck
                </h2>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Voice commands bhi bol sakte hain: &quot;Kesariya gana play karo&quot; · &quot;Next song&quot;
                </p>
              </div>
            </div>

            {onSingAiSong && (
              <button
                type="button"
                onClick={onSingAiSong}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/20 text-xs font-medium text-sky-700 dark:text-sky-300 transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Compose AI Song</span>
              </button>
            )}
          </div>

          <form onSubmit={handleSubmitSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Song, artist, or mood search karein (e.g. Arijit Singh, Kesariya, Believer)..."
                aria-label="Search songs or artists"
                className="w-full pl-9 pr-3 py-2.5 text-xs sm:text-sm rounded-xl bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100 placeholder:text-zinc-400 focus:outline-none focus:border-sky-500"
              />
            </div>
            <button
              type="submit"
              disabled={isSearching || !searchInput.trim()}
              className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs sm:text-sm font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {isSearching ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4" />
              )}
              <span>Play</span>
            </button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_MOODS.map((mood) => (
              <button
                key={mood.label}
                type="button"
                onClick={() => {
                  setSearchInput(mood.query);
                  setActiveTab('queue');
                  onSearch(mood.query);
                }}
                className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-sky-500/20 bg-zinc-50 dark:bg-[#0B1422] hover:border-sky-400/50 hover:text-sky-700 dark:hover:text-sky-300 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 transition-colors whitespace-nowrap"
              >
                {mood.label}
              </button>
            ))}
          </div>
        </div>

        {searchError && (
          <div className="px-4 py-2.5 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
            {searchError}
          </div>
        )}

        {/* Now Playing Deck */}
        {currentTrack && (
          <div className="p-4 sm:p-5 rounded-2xl border border-sky-500/35 bg-gradient-to-br from-white via-sky-50/40 to-white dark:from-[#091322] dark:via-[#070E1A] dark:to-[#09101B] hud-corners shadow-[0_0_28px_rgba(14,165,233,0.12)] space-y-4">
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
              {/* Artwork */}
              <div className="relative w-28 h-28 sm:w-32 sm:h-32 shrink-0">
                <div
                  className={`w-full h-full rounded-2xl overflow-hidden border-2 border-sky-400/45 shadow-[0_0_24px_rgba(34,211,238,0.22)] bg-[#040912] flex items-center justify-center`}
                >
                  {currentTrack.artworkUrl ? (
                    <img
                      src={currentTrack.artworkUrl}
                      alt={currentTrack.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Disc3
                      className={`w-12 h-12 text-sky-400 ${isPlaying ? 'animate-spin' : ''}`}
                    />
                  )}
                </div>
                {isPlaying && (
                  <span className="absolute -bottom-1.5 right-2 px-2 py-0.5 rounded-md bg-sky-600 text-[10px] font-mono font-semibold text-white shadow">
                    PLAYING
                  </span>
                )}
              </div>

              {/* Track Info & Action Row */}
              <div className="flex-1 min-w-0 text-center sm:text-left space-y-2 w-full">
                <div>
                  <h3 className="font-display text-lg sm:text-xl font-bold text-zinc-900 dark:text-sky-100 truncate">
                    {currentTrack.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-sky-700 dark:text-sky-300 font-medium truncate">
                    {currentTrack.artist}
                  </p>
                  {(currentTrack.album || currentTrack.genre) && (
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                      {[currentTrack.album, currentTrack.genre, currentTrack.releaseYear]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                </div>

                {/* Progress Seek Bar */}
                <div className="space-y-1 pt-1">
                  <input
                    type="range"
                    min={0}
                    max={Math.max(duration || 30, 1)}
                    step={0.25}
                    value={Math.min(currentTime, Math.max(duration || 30, 1))}
                    onChange={(e) => onSeek(Number(e.target.value))}
                    aria-label="Seek track progress"
                    className="w-full h-1.5 accent-sky-500 cursor-pointer"
                  />
                  <div className="flex justify-between text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                    <span>{formatDuration(currentTime)}</span>
                    <span>{formatDuration(duration || (currentTrack.durationMs ? currentTrack.durationMs / 1000 : 30))}</span>
                  </div>
                </div>

                {/* Transport Controls */}
                <div className="flex flex-wrap items-center justify-center sm:justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onToggleShuffle}
                      aria-label="Toggle shuffle"
                      className={`p-2 rounded-lg border transition-colors ${
                        isShuffled
                          ? 'border-sky-500/50 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-sky-200'
                      }`}
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={onPrevious}
                      aria-label="Previous song"
                      className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-sky-200 hover:bg-zinc-100 dark:hover:bg-sky-500/10"
                    >
                      <SkipBack className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={onTogglePlay}
                      aria-label={isPlaying ? 'Pause song' : 'Play song'}
                      className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-medium text-xs sm:text-sm inline-flex items-center gap-1.5 shadow-[0_0_18px_rgba(14,165,233,0.35)]"
                    >
                      {isPlaying ? (
                        <>
                          <Pause className="w-4 h-4" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4" />
                          <span>Play</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={onNext}
                      aria-label="Next song"
                      className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-sky-200 hover:bg-zinc-100 dark:hover:bg-sky-500/10"
                    >
                      <SkipForward className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={onCycleRepeat}
                      aria-label={`Repeat mode ${repeatMode}`}
                      className={`p-2 rounded-lg border transition-colors ${
                        repeatMode !== 'off'
                          ? 'border-sky-500/50 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-sky-200'
                      }`}
                    >
                      {repeatMode === 'one' ? (
                        <Repeat1 className="w-3.5 h-3.5" />
                      ) : (
                        <Repeat className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {/* Volume & Favorite */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onVolumeChange(volume > 0 ? 0 : 0.85)}
                      aria-label={volume === 0 ? 'Unmute music' : 'Mute music'}
                      className="p-1.5 text-zinc-500 hover:text-sky-500"
                    >
                      {volume === 0 ? (
                        <VolumeX className="w-4 h-4" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={volume}
                      onChange={(e) => onVolumeChange(Number(e.target.value))}
                      aria-label="Music volume"
                      className="w-20 h-1 accent-sky-500 cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(currentTrack)}
                      aria-label="Favorite song"
                      className={`p-2 rounded-lg border transition-colors ${
                        isCurrentFavorite
                          ? 'border-rose-500/40 bg-rose-500/15 text-rose-500'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-rose-500'
                      }`}
                    >
                      <Heart
                        className={`w-4 h-4 ${isCurrentFavorite ? 'fill-current' : ''}`}
                      />
                    </button>
                  </div>
                </div>

                {/* Full Video & External App Row */}
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onOpenVideo}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 hover:bg-sky-500/20 text-xs font-medium text-sky-700 dark:text-sky-300 transition-colors"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>
                      {activeYoutubeVideoId ? 'Play Full Video (YT)' : 'Find Full Video'}
                    </span>
                  </button>
                  {currentTrack.youtubeSearchUrl && (
                    <a
                      href={currentTrack.youtubeSearchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs text-zinc-700 dark:text-zinc-300 transition-colors"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>YouTube</span>
                    </a>
                  )}
                  {currentTrack.spotifySearchUrl && (
                    <a
                      href={currentTrack.spotifySearchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs text-zinc-700 dark:text-zinc-300 transition-colors"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Spotify</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Queue / Favorites Switch & Track List */}
        <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white/90 dark:bg-[#09101B]/90 hud-corners backdrop-blur-md overflow-hidden">
          <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-sky-500/20 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('queue')}
                className={`px-3 py-1 rounded-lg text-xs font-display font-medium transition-colors ${
                  activeTab === 'queue'
                    ? 'bg-sky-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
                }`}
              >
                Queue ({queue.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('favorites')}
                className={`px-3 py-1 rounded-lg text-xs font-display font-medium transition-colors ${
                  activeTab === 'favorites'
                    ? 'bg-sky-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
                }`}
              >
                Favorites ({favorites.length})
              </button>
            </div>
            {queryLabel && activeTab === 'queue' && (
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                Results: {queryLabel}
              </span>
            )}
          </div>

          {isSearching && displayList.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400 flex flex-col items-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-sky-500" />
              <span>Searching songs...</span>
            </div>
          ) : displayList.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400 space-y-2">
              <Music className="w-7 h-7 mx-auto text-sky-500/60" />
              <p>
                {activeTab === 'favorites'
                  ? 'Abhi koi favorite song save nahi hai. Kisi bhi song par heart icon dabaye.'
                  : 'Upar song ya singer ka naam search karein, ya quick mood chip par tap karein.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-200/70 dark:divide-sky-500/15">
              {displayList.map((track, idx) => {
                const isSelected =
                  currentTrack?.id === track.id &&
                  (activeTab === 'favorites' || idx === currentIndex);
                const isFav = favorites.some((f) => f.id === track.id);
                return (
                  <div
                    key={`${track.id}-${idx}`}
                    className={`px-4 py-2.5 flex items-center gap-3 transition-colors ${
                      isSelected
                        ? 'bg-sky-500/12 dark:bg-sky-500/15'
                        : 'hover:bg-zinc-50 dark:hover:bg-sky-500/5'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectTrack(track, displayList, idx)}
                      className="flex-1 min-w-0 flex items-center gap-3 text-left"
                    >
                      <div className="w-10 h-10 rounded-lg overflow-hidden border border-zinc-200 dark:border-sky-500/25 bg-[#050B14] shrink-0 flex items-center justify-center relative">
                        {track.artworkUrl ? (
                          <img
                            src={track.artworkUrl}
                            alt={track.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Music className="w-4 h-4 text-sky-400" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-xs sm:text-sm font-medium truncate ${
                            isSelected
                              ? 'text-sky-700 dark:text-sky-300'
                              : 'text-zinc-900 dark:text-zinc-100'
                          }`}
                        >
                          {track.title}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                          {track.artist}
                          {track.album ? ` · ${track.album}` : ''}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {track.durationMs && (
                        <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-zinc-400 mr-1">
                          {formatDuration(track.durationMs / 1000)}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(track)}
                        aria-label={`Favorite ${track.title}`}
                        className={`p-1.5 rounded-lg transition-colors ${
                          isFav
                            ? 'text-rose-500'
                            : 'text-zinc-400 hover:text-rose-500'
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          isSelected
                            ? onTogglePlay()
                            : onSelectTrack(track, displayList, idx)
                        }
                        aria-label={
                          isSelected && isPlaying
                            ? `Pause ${track.title}`
                            : `Play ${track.title}`
                        }
                        className="p-2 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-600 dark:text-sky-300 transition-colors"
                      >
                        {isSelected && isPlaying ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
