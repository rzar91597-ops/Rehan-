import React, { useEffect, useRef, useState } from 'react';
import {
  Clock,
  ExternalLink,
  Film,
  FolderOpen,
  Heart,
  Link2,
  Loader2,
  Maximize2,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  Search,
  SkipBack,
  SkipForward,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/apiBase';
import type { VideoItem } from '../types/assistant';

interface VideoViewProps {
  favorites: VideoItem[];
  history: VideoItem[];
  initialQuery?: string | null;
  onClearInitialQuery?: () => void;
  onToggleFavorite: (video: VideoItem) => void;
  onAddHistory: (video: VideoItem) => void;
  onClearHistory: () => void;
}

const QUICK_TOPICS = [
  { label: 'Trending India', query: 'Trending India Hindi Video' },
  { label: 'Bollywood 4K', query: 'Latest Bollywood Official Video 4K' },
  { label: 'Comedy', query: 'Hindi Comedy Standup Video' },
  { label: 'Cricket', query: 'Cricket Match Highlights India' },
  { label: 'Tech Review', query: 'Hindi Tech Review Latest Smartphone' },
  { label: 'Bhajan / Sufi', query: 'Hindi Sufi Bhajan Official Video' },
  { label: 'Cooking', query: 'Easy Indian Recipe Video Hindi' },
  { label: 'Motivation', query: 'Hindi Motivational Video' },
];

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];

function extractYoutubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const u = new URL(trimmed);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.split('/').filter(Boolean)[0] || '';
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      const v = u.searchParams.get('v') || '';
      if (/^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = u.pathname.split('/').filter(Boolean);
      const markerIdx = parts.findIndex((p) => ['shorts', 'embed', 'live', 'v'].includes(p));
      if (markerIdx >= 0 && parts[markerIdx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[markerIdx + 1])) {
        return parts[markerIdx + 1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

function parseDirectVideoUrl(input: string): VideoItem | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const ytId = extractYoutubeVideoId(trimmed);
  if (ytId) {
    return {
      id: `yt_${ytId}`,
      source: 'youtube',
      videoId: ytId,
      title: 'YouTube Video',
      channel: 'YouTube Link',
      thumbnailUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
      url: `https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0&playsinline=1`,
      watchUrl: `https://www.youtube.com/watch?v=${ytId}`,
      addedAt: Date.now(),
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const rawName = decodeURIComponent(
      parsed.pathname.split('/').filter(Boolean).pop() || parsed.hostname
    );
    return {
      id: `url_${encodeURIComponent(parsed.toString()).slice(0, 64)}`,
      source: 'url',
      title: rawName.slice(0, 100) || 'Web Video',
      channel: parsed.hostname,
      url: parsed.toString(),
      watchUrl: parsed.toString(),
      addedAt: Date.now(),
    };
  } catch {
    return null;
  }
}

export function VideoView({
  favorites,
  history,
  initialQuery,
  onClearInitialQuery,
  onToggleFavorite,
  onAddHistory,
  onClearHistory,
}: VideoViewProps) {
  const [searchInput, setSearchInput] = useState('Trending India Hindi Video');
  const [results, setResults] = useState<VideoItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [showLinkBox, setShowLinkBox] = useState(false);
  const [linkInput, setLinkInput] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);

  const [localVideos, setLocalVideos] = useState<VideoItem[]>([]);
  const [activeTab, setActiveTab] = useState<'results' | 'favorites' | 'history' | 'device'>('results');
  const [currentVideo, setCurrentVideo] = useState<VideoItem | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isLooping, setIsLooping] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);

  const playerWrapperRef = useRef<HTMLDivElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const localUrlsRef = useRef<Set<string>>(new Set());

  const runSearch = async (query: string, autoPlayFirst = false) => {
    const clean = query.trim();
    if (!clean) return;
    setSearchInput(clean);
    setIsSearching(true);
    setSearchError(null);
    setActiveTab('results');
    try {
      const res = await apiFetch(`/api/video/search?q=${encodeURIComponent(clean)}&limit=16`);
      const data = (await res.json()) as { videos?: VideoItem[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Video search failed.');
      }
      const list = Array.isArray(data.videos) ? data.videos : [];
      setResults(list);
      if (list.length === 0) {
        setSearchError('Koi video nahi mila — dusra keyword try karein.');
      } else if (autoPlayFirst) {
        playVideo(list[0]);
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Unable to search videos right now.');
    } finally {
      setIsSearching(false);
    }
  };

  useEffect(() => {
    if (initialQuery && initialQuery.trim()) {
      const q = initialQuery.trim();
      onClearInitialQuery?.();
      void runSearch(q, true);
    } else if (results.length === 0 && !isSearching) {
      void runSearch('Trending India Hindi Video', false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  useEffect(() => {
    const urls = localUrlsRef.current;
    return () => {
      for (const u of urls) {
        try {
          URL.revokeObjectURL(u);
        } catch {
          // Ignore revoke failures
        }
      }
      urls.clear();
    };
  }, []);

  useEffect(() => {
    if (videoElRef.current) {
      videoElRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, currentVideo?.id]);

  useEffect(() => {
    if (videoElRef.current) {
      videoElRef.current.muted = isMuted;
    }
  }, [isMuted, currentVideo?.id]);

  const playVideo = (video: VideoItem) => {
    setMediaError(null);
    setCurrentVideo(video);
    if (video.source !== 'local') {
      onAddHistory({ ...video, addedAt: Date.now() });
    }
    setIsPlaying(true);
    playerWrapperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(searchInput, false);
  };

  const handlePlayLink = (e: React.FormEvent) => {
    e.preventDefault();
    setLinkError(null);
    const parsed = parseDirectVideoUrl(linkInput);
    if (!parsed) {
      setLinkError('Valid YouTube link ya direct .mp4 / .webm URL dalein.');
      return;
    }
    playVideo(parsed);
    setLinkInput('');
    setShowLinkBox(false);
  };

  const handlePickLocalFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const added: VideoItem[] = files.map((file, idx) => {
      const objectUrl = URL.createObjectURL(file);
      localUrlsRef.current.add(objectUrl);
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      return {
        id: `local_${Date.now()}_${idx}_${file.name}`,
        source: 'local',
        title: file.name.replace(/\.[^.]+$/, '') || file.name,
        channel: `Device Video · ${sizeMb} MB`,
        url: objectUrl,
        addedAt: Date.now(),
      };
    });

    setLocalVideos((prev) => [...added, ...prev]);
    setActiveTab('device');
    playVideo(added[0]);
    e.target.value = '';
  };

  const removeLocalVideo = (id: string) => {
    setLocalVideos((prev) => {
      const target = prev.find((v) => v.id === id);
      if (target?.url && localUrlsRef.current.has(target.url)) {
        try {
          URL.revokeObjectURL(target.url);
        } catch {
          // Ignore
        }
        localUrlsRef.current.delete(target.url);
      }
      return prev.filter((v) => v.id !== id);
    });
    if (currentVideo?.id === id) {
      setCurrentVideo(null);
    }
  };

  const activeList =
    activeTab === 'favorites'
      ? favorites
      : activeTab === 'history'
        ? history
        : activeTab === 'device'
          ? localVideos
          : results;

  const currentIndex = currentVideo
    ? activeList.findIndex((item) => item.id === currentVideo.id)
    : -1;

  const stepPlaylist = (delta: number) => {
    if (activeList.length === 0) return;
    if (currentIndex === -1) {
      playVideo(activeList[0]);
      return;
    }
    const nextIdx = (currentIndex + delta + activeList.length) % activeList.length;
    playVideo(activeList[nextIdx]);
  };

  const toggleLocalPlay = () => {
    const el = videoElRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const handleFullscreen = () => {
    const target = videoElRef.current || playerWrapperRef.current;
    if (!target) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else if (target.requestFullscreen) {
      void target.requestFullscreen().catch(() => {});
    }
  };

  const handlePiP = async () => {
    const el = videoElRef.current;
    if (!el || typeof document === 'undefined') return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (el.requestPictureInPicture) {
        await el.requestPictureInPicture();
      }
    } catch {
      // Browser may disallow PiP
    }
  };

  const isCurrentFavorite = Boolean(
    currentVideo && currentVideo.source !== 'local' && favorites.some((f) => f.id === currentVideo.id)
  );

  const cycleSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(playbackRate);
    setPlaybackRate(SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length]);
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 bg-transparent">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Search & Source Header */}
        <div className="p-4 rounded-2xl border border-zinc-200 dark:border-sky-500/25 bg-white/90 dark:bg-[#09101B]/90 hud-corners backdrop-blur-md space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-600 dark:text-sky-300">
                <Film className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display text-sm sm:text-base font-semibold tracking-wide text-zinc-900 dark:text-sky-100">
                  JARVIS Video Theater
                </h2>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  YouTube videos, direct video links, ya phone ke local videos yahin chalayein
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowLinkBox((v) => !v);
                  setLinkError(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  showLinkBox
                    ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-200'
                    : 'border-zinc-200 dark:border-sky-500/30 bg-zinc-50 dark:bg-sky-500/10 text-zinc-700 dark:text-sky-200 hover:bg-sky-500/15'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Paste Link</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-xs font-medium text-emerald-700 dark:text-emerald-300 transition-colors whitespace-nowrap"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Device Video</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                multiple
                onChange={handlePickLocalFiles}
                className="hidden"
              />
            </div>
          </div>

          <form onSubmit={handleSearchSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Video search karein (e.g. Bollywood songs, comedy, cricket highlights)..."
                aria-label="Search videos"
                className="w-full pl-9 pr-3 py-2.5 text-xs sm:text-sm rounded-xl bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100 placeholder:text-zinc-400 focus:outline-none focus:border-sky-500"
              />
            </div>
            <button
              type="submit"
              disabled={isSearching}
              className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs sm:text-sm font-medium transition-colors flex items-center gap-1.5 shrink-0"
            >
              {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span className="hidden sm:inline">Search</span>
            </button>
          </form>

          {showLinkBox && (
            <form
              onSubmit={handlePlayLink}
              className="p-3 rounded-xl bg-zinc-50 dark:bg-[#060B14] border border-sky-500/25 space-y-2"
            >
              <div className="flex gap-2">
                <input
                  type="text"
                  value={linkInput}
                  onChange={(e) => setLinkInput(e.target.value)}
                  placeholder="Paste YouTube URL (watch / shorts / youtu.be) ya direct .mp4 / .webm link..."
                  aria-label="Paste video URL"
                  className="flex-1 px-3 py-2 text-xs sm:text-sm rounded-lg bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100 placeholder:text-zinc-400 focus:outline-none focus:border-sky-500"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium shrink-0"
                >
                  Play
                </button>
                <button
                  type="button"
                  onClick={() => setShowLinkBox(false)}
                  aria-label="Close link box"
                  className="p-2 rounded-lg text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {linkError && <p className="text-[11px] text-rose-500">{linkError}</p>}
            </form>
          )}

          {/* Quick Topic Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {QUICK_TOPICS.map((topic) => (
              <button
                key={topic.label}
                type="button"
                onClick={() => void runSearch(topic.query, false)}
                className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-sky-500/20 bg-zinc-50 dark:bg-[#0B1422] hover:border-sky-400/50 hover:text-sky-600 dark:hover:text-sky-300 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 transition-colors whitespace-nowrap shrink-0"
              >
                {topic.label}
              </button>
            ))}
          </div>
        </div>

        {/* Active Video Theater Player */}
        <div
          ref={playerWrapperRef}
          className="rounded-2xl border border-zinc-200 dark:border-sky-500/30 bg-zinc-950 overflow-hidden shadow-lg"
        >
          <div className="relative aspect-video w-full bg-black flex items-center justify-center">
            {!currentVideo ? (
              <div className="text-center px-6 space-y-3">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-400">
                  <Video className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <p className="font-display text-sm sm:text-base font-semibold text-white">
                    Koi bhi video play karne ke liye select karein
                  </p>
                  <p className="text-xs text-zinc-400">
                    Neeche se YouTube video chunein, link paste karein, ya phone gallery se local video kholein
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (results.length > 0) playVideo(results[0]);
                      else void runSearch('Trending India Hindi Video', true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Play First Video</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-zinc-100 text-xs font-medium transition-colors"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Open Device Video</span>
                  </button>
                </div>
              </div>
            ) : currentVideo.source === 'youtube' && currentVideo.videoId ? (
              <iframe
                key={currentVideo.videoId}
                src={`https://www.youtube.com/embed/${currentVideo.videoId}?autoplay=1&rel=0&playsinline=1`}
                title={currentVideo.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                allowFullScreen
                className="w-full h-full border-0"
              />
            ) : (
              <video
                key={currentVideo.id}
                ref={videoElRef}
                src={currentVideo.url}
                controls
                autoPlay
                playsInline
                loop={isLooping}
                muted={isMuted}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={() => {
                  if (!isLooping) stepPlaylist(1);
                }}
                onError={() =>
                  setMediaError(
                    'Ye video URL play nahi ho saka. Direct .mp4/.webm link ya local device video try karein.'
                  )
                }
                className="w-full h-full object-contain bg-black"
              />
            )}
          </div>

          {currentVideo && (
            <div className="px-4 py-3 bg-white dark:bg-[#09101B] border-t border-zinc-200 dark:border-sky-500/20 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-sky-100 line-clamp-2">
                    {currentVideo.title}
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                    {[currentVideo.channel, currentVideo.views, currentVideo.published]
                      .filter(Boolean)
                      .join(' · ') || 'Video Player'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setCurrentVideo(null)}
                  aria-label="Close player"
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-sky-500/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {mediaError && (
                <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
                  {mediaError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => stepPlaylist(-1)}
                    disabled={activeList.length < 2}
                    aria-label="Previous video"
                    className="p-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 text-zinc-700 dark:text-sky-200 hover:bg-zinc-100 dark:hover:bg-sky-500/10 disabled:opacity-40"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>

                  {currentVideo.source !== 'youtube' && (
                    <button
                      type="button"
                      onClick={toggleLocalPlay}
                      aria-label={isPlaying ? 'Pause' : 'Play'}
                      className="p-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white"
                    >
                      {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => stepPlaylist(1)}
                    disabled={activeList.length < 2}
                    aria-label="Next video"
                    className="p-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 text-zinc-700 dark:text-sky-200 hover:bg-zinc-100 dark:hover:bg-sky-500/10 disabled:opacity-40"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>

                  {currentVideo.source !== 'youtube' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setIsMuted((m) => !m)}
                        aria-label={isMuted ? 'Unmute' : 'Mute'}
                        className="p-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 text-zinc-700 dark:text-sky-200 hover:bg-zinc-100 dark:hover:bg-sky-500/10"
                      >
                        {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsLooping((l) => !l)}
                        aria-label="Toggle loop"
                        className={`p-2 rounded-lg border transition-colors ${
                          isLooping
                            ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                            : 'border-zinc-200 dark:border-sky-500/25 text-zinc-700 dark:text-sky-200 hover:bg-zinc-100 dark:hover:bg-sky-500/10'
                        }`}
                      >
                        <Repeat className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={cycleSpeed}
                        className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-sky-500/25 text-xs font-mono font-medium text-zinc-700 dark:text-sky-200 hover:bg-zinc-100 dark:hover:bg-sky-500/10"
                      >
                        {playbackRate}x
                      </button>
                      <button
                        type="button"
                        onClick={() => void handlePiP()}
                        title="Picture in Picture"
                        aria-label="Picture in Picture"
                        className="p-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 text-zinc-700 dark:text-sky-200 hover:bg-zinc-100 dark:hover:bg-sky-500/10"
                      >
                        <PictureInPicture2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {currentVideo.source !== 'local' && (
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(currentVideo)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                        isCurrentFavorite
                          ? 'border-rose-500/40 bg-rose-500/15 text-rose-600 dark:text-rose-300'
                          : 'border-zinc-200 dark:border-sky-500/25 text-zinc-700 dark:text-sky-200 hover:bg-zinc-100 dark:hover:bg-sky-500/10'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${isCurrentFavorite ? 'fill-current' : ''}`} />
                      <span>{isCurrentFavorite ? 'Saved' : 'Save'}</span>
                    </button>
                  )}

                  {currentVideo.watchUrl && (
                    <a
                      href={currentVideo.watchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-sky-500/25 text-xs font-medium text-zinc-700 dark:text-sky-200 hover:bg-zinc-100 dark:hover:bg-sky-500/10"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{currentVideo.source === 'youtube' ? 'YouTube' : 'Open'}</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={handleFullscreen}
                    title="Fullscreen"
                    aria-label="Fullscreen"
                    className="p-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 text-zinc-700 dark:text-sky-200 hover:bg-zinc-100 dark:hover:bg-sky-500/10"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Playlist Tabs */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveTab('results')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'results'
                    ? 'bg-white dark:bg-sky-500/20 text-zinc-900 dark:text-sky-200 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
                }`}
              >
                Results ({results.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('favorites')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'favorites'
                    ? 'bg-white dark:bg-sky-500/20 text-zinc-900 dark:text-sky-200 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
                }`}
              >
                Saved ({favorites.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'history'
                    ? 'bg-white dark:bg-sky-500/20 text-zinc-900 dark:text-sky-200 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
                }`}
              >
                <Clock className="w-3 h-3" />
                <span>History ({history.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('device')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'device'
                    ? 'bg-white dark:bg-sky-500/20 text-zinc-900 dark:text-sky-200 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
                }`}
              >
                <FolderOpen className="w-3 h-3" />
                <span>Device ({localVideos.length})</span>
              </button>
            </div>

            {activeTab === 'history' && history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/25 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
              >
                <Trash2 className="w-3 h-3" />
                <span>Clear History</span>
              </button>
            )}
          </div>

          {searchError && activeTab === 'results' && (
            <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300">
              {searchError}
            </div>
          )}

          {isSearching && activeTab === 'results' ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-zinc-500 dark:text-zinc-400">
              <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
              <span className="text-xs">Videos search ho rahe hain...</span>
            </div>
          ) : activeList.length === 0 ? (
            <div className="py-12 rounded-2xl border border-dashed border-zinc-300 dark:border-sky-500/25 text-center space-y-2">
              <p className="text-sm font-medium text-zinc-600 dark:text-zinc-300">
                {activeTab === 'favorites'
                  ? 'Abhi koi video save nahi kiya gaya.'
                  : activeTab === 'history'
                    ? 'Watch history khali hai.'
                    : activeTab === 'device'
                      ? 'Apne phone ya PC se video select karne ke liye "Device Video" dabayein.'
                      : 'Koi video results nahi mile.'}
              </p>
              {activeTab === 'device' && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Choose Video File</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {activeList.map((video) => {
                const isActive = currentVideo?.id === video.id;
                const isFav =
                  video.source !== 'local' && favorites.some((f) => f.id === video.id);

                return (
                  <div
                    key={video.id}
                    className={`group rounded-2xl overflow-hidden border transition-all bg-white/90 dark:bg-[#09101B]/90 ${
                      isActive
                        ? 'border-sky-500 ring-1 ring-sky-500/40'
                        : 'border-zinc-200 dark:border-sky-500/20 hover:border-sky-400/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => playVideo(video)}
                      className="block w-full text-left"
                    >
                      <div className="relative aspect-video bg-zinc-900 overflow-hidden">
                        {video.thumbnailUrl ? (
                          <img
                            src={video.thumbnailUrl}
                            alt={video.title}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-900 via-sky-950 to-slate-900 text-sky-400">
                            <Film className="w-8 h-8 opacity-80" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                          <div
                            className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${
                              isActive
                                ? 'bg-sky-600 text-white scale-100'
                                : 'bg-black/65 text-white scale-90 opacity-0 group-hover:opacity-100 group-hover:scale-100'
                            }`}
                          >
                            <Play className="w-4 h-4 ml-0.5" />
                          </div>
                        </div>
                        {video.duration && (
                          <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono text-white">
                            {video.duration}
                          </span>
                        )}
                        {isActive && (
                          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-sky-600 text-[10px] font-semibold text-white">
                            Playing
                          </span>
                        )}
                      </div>
                    </button>

                    <div className="p-3 flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => playVideo(video)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <h3 className="text-xs sm:text-[13px] font-semibold text-zinc-900 dark:text-sky-100 line-clamp-2 leading-snug">
                          {video.title}
                        </h3>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-1">
                          {[video.channel, video.views].filter(Boolean).join(' · ')}
                        </p>
                      </button>

                      {video.source === 'local' ? (
                        <button
                          type="button"
                          onClick={() => removeLocalVideo(video.id)}
                          aria-label="Remove local video"
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(video)}
                          aria-label={isFav ? 'Remove from saved' : 'Save video'}
                          className={`p-1.5 rounded-lg shrink-0 transition-colors ${
                            isFav
                              ? 'text-rose-500 bg-rose-500/10'
                              : 'text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10'
                          }`}
                        >
                          <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                        </button>
                      )}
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
