import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  ImageOff,
  Maximize2,
  Trash2,
  X,
} from 'lucide-react';
import { resolveApiUrl } from '../lib/apiBase';
import type { PhotoItem } from '../types/assistant';

interface PhotoGalleryCardProps {
  photos?: PhotoItem[];
  loading?: boolean;
  error?: string;
  onDeletePhoto?: (photoId: string) => void;
  onDeleteAllPhotos?: () => void;
}

function downloadPhotoUrl(url: string, title: string) {
  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'jarvis-photo';
  const a = document.createElement('a');
  a.href = resolveApiUrl(url);
  a.download = `${slug}.jpg`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function PhotoGalleryCard({
  photos = [],
  loading = false,
  error,
  onDeletePhoto,
  onDeleteAllPhotos,
}: PhotoGalleryCardProps) {
  const [failedIds, setFailedIds] = useState<Set<string>>(() => new Set());
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  if (loading) {
    return (
      <div className="my-3 max-w-md sm:max-w-lg rounded-2xl border border-zinc-200 dark:border-sky-500/25 bg-white dark:bg-[#09101B] overflow-hidden shadow-xs">
        <div className="px-4 py-2.5 border-b border-zinc-200/80 dark:border-sky-500/15 flex items-center gap-2 text-xs font-display font-medium text-zinc-700 dark:text-sky-200">
          <span className="w-2 h-2 rounded-full bg-sky-500 animate-ping shrink-0" />
          <span>Creating inline photo...</span>
        </div>
        <div className="p-3">
          <div className="aspect-[4/3] rounded-xl bg-gradient-to-br from-zinc-100 via-zinc-200/80 to-zinc-100 dark:from-[#08111E] dark:via-[#0E1E36] dark:to-[#08111E] animate-pulse" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="my-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 p-3.5 text-sm text-red-700 dark:text-red-300">
        {error}
      </div>
    );
  }

  if (photos.length === 0) return null;

  const activePhoto =
    lightboxIdx !== null && photos[lightboxIdx] ? photos[lightboxIdx] : null;

  const hasValidSourceUrl = (url?: string) => Boolean(url && /^https?:\/\//i.test(url));
  const isSingleChatAiPhoto =
    photos.length === 1 &&
    (photos[0].sourceName === 'Jarvis AI Studio' || !hasValidSourceUrl(photos[0].sourceUrl));

  if (isSingleChatAiPhoto) {
    const photo = photos[0];
    const isFailed = failedIds.has(photo.id);
    return (
      <>
        <div className="my-3 max-w-md sm:max-w-lg rounded-2xl border border-zinc-200 dark:border-sky-500/25 bg-white dark:bg-[#09101B] overflow-hidden shadow-sm">
          <div className="relative aspect-[4/3] bg-zinc-100 dark:bg-[#04080F] overflow-hidden group">
            {!isFailed ? (
              <button
                type="button"
                onClick={() => setLightboxIdx(0)}
                className="w-full h-full block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                aria-label={`Expand photo: ${photo.title}`}
              >
                <img
                  src={resolveApiUrl(photo.imageUrl)}
                  alt={photo.title}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  onError={() =>
                    setFailedIds((prev) => {
                      const next = new Set(prev);
                      next.add(photo.id);
                      return next;
                    })
                  }
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                />
              </button>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center gap-2 text-zinc-500 dark:text-zinc-400">
                <ImageOff className="w-5 h-5 opacity-70" />
                <span className="text-xs font-medium">{photo.title}</span>
              </div>
            )}

            {!isFailed && (
              <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={() => downloadPhotoUrl(photo.imageUrl, photo.title)}
                  title="Download photo"
                  aria-label={`Download ${photo.title}`}
                  className="p-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white backdrop-blur-xs transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxIdx(0)}
                  aria-label={`Open ${photo.title} fullscreen`}
                  className="p-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white backdrop-blur-xs transition-colors"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
                {onDeletePhoto && (
                  <button
                    type="button"
                    onClick={() => onDeletePhoto(photo.id)}
                    title="Delete photo"
                    aria-label={`Delete ${photo.title}`}
                    className="p-1.5 rounded-lg bg-black/60 hover:bg-red-600/90 text-white backdrop-blur-xs transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="px-3.5 py-2.5 border-t border-zinc-200/70 dark:border-sky-500/15 flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <div className="font-medium text-zinc-900 dark:text-sky-100 truncate">
                {photo.title}
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-md bg-sky-500/10 border border-sky-500/25 text-[10px] font-medium text-sky-700 dark:text-sky-300 shrink-0">
              {photo.sourceName || 'AI Photo'}
            </span>
          </div>
        </div>

        {activePhoto && lightboxIdx !== null && (
          <div
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
            onClick={() => setLightboxIdx(null)}
          >
            <div
              className="w-full max-w-4xl max-h-[90vh] rounded-2xl border border-zinc-700 bg-[#09101B] text-zinc-100 flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-display font-semibold truncate">
                    {activePhoto.title}
                  </div>
                  <div className="text-xs text-zinc-400 truncate">
                    {activePhoto.sourceName}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      downloadPhotoUrl(activePhoto.imageUrl, activePhoto.title)
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>
                  {onDeletePhoto && (
                    <button
                      type="button"
                      onClick={() => {
                        setLightboxIdx(null);
                        onDeletePhoto(activePhoto.id);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-700/60 text-red-300 hover:bg-red-950/60 text-xs font-medium whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setLightboxIdx(null)}
                    aria-label="Close photo preview"
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="relative flex-1 overflow-auto p-4 sm:p-6 flex items-center justify-center bg-[#04080F]">
                <img
                  src={resolveApiUrl(activePhoto.imageUrl)}
                  alt={activePhoto.title}
                  referrerPolicy="no-referrer"
                  className="max-h-[72vh] w-auto max-w-full rounded-lg object-contain"
                />
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <div className="my-3 rounded-xl border border-zinc-200 dark:border-sky-500/25 bg-white dark:bg-[#09101B] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-zinc-200/80 dark:border-sky-500/15 flex items-center justify-between gap-2">
          <div className="text-xs font-display font-semibold text-zinc-900 dark:text-sky-100 tabular-nums">
            Photos · {photos.length} {photos.length === 1 ? 'result' : 'results'}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-[11px] font-mono text-zinc-500 dark:text-sky-300/70">
              Click any photo to expand
            </span>
            {onDeleteAllPhotos && (
              <button
                type="button"
                onClick={onDeleteAllPhotos}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-red-600 dark:hover:text-red-400 transition-colors whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete All</span>
              </button>
            )}
          </div>
        </div>

        <div
          className={`p-3 grid gap-3 ${
            photos.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
          }`}
        >
          {photos.map((photo, idx) => {
            const isFailed = failedIds.has(photo.id);
            const validSource = hasValidSourceUrl(photo.sourceUrl);
            return (
              <div
                key={photo.id}
                className="group rounded-lg border border-zinc-200/80 dark:border-sky-500/20 bg-zinc-50 dark:bg-[#050A12] overflow-hidden flex flex-col"
              >
                <div className="relative aspect-[4/3] bg-zinc-100 dark:bg-[#04080F] overflow-hidden">
                  {!isFailed ? (
                    <button
                      type="button"
                      onClick={() => setLightboxIdx(idx)}
                      className="w-full h-full block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                      aria-label={`Expand photo: ${photo.title}`}
                    >
                      <img
                        src={resolveApiUrl(photo.imageUrl)}
                        alt={photo.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        onError={() =>
                          setFailedIds((prev) => {
                            const next = new Set(prev);
                            next.add(photo.id);
                            return next;
                          })
                        }
                        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                      />
                    </button>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center gap-2 text-zinc-500 dark:text-zinc-400">
                      <ImageOff className="w-5 h-5 opacity-70" />
                      <span className="text-xs font-medium truncate max-w-full">
                        {photo.title}
                      </span>
                      {validSource && (
                        <a
                          href={photo.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-sky-600 dark:text-sky-400 hover:underline"
                        >
                          <span>Open on {photo.sourceName}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}

                  {!isFailed && (
                    <button
                      type="button"
                      onClick={() => setLightboxIdx(idx)}
                      aria-label={`Open ${photo.title} fullscreen`}
                      className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-black/55 text-white opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {photo.title}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                      <span>{photo.sourceName}</span>
                      {photo.width && photo.height ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {photo.width}×{photo.height}
                          </span>
                        </>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!isFailed && (
                      <button
                        type="button"
                        onClick={() => downloadPhotoUrl(photo.imageUrl, photo.title)}
                        title="Download photo"
                        aria-label={`Download ${photo.title}`}
                        className="p-1.5 rounded-md text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200 hover:bg-zinc-200/60 dark:hover:bg-sky-500/15 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {validSource && (
                      <a
                        href={photo.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`View on ${photo.sourceName}`}
                        aria-label={`View ${photo.title} on ${photo.sourceName}`}
                        className="p-1.5 rounded-md text-zinc-500 dark:text-zinc-400 hover:text-sky-600 dark:hover:text-sky-300 hover:bg-zinc-200/60 dark:hover:bg-sky-500/15 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    {onDeletePhoto && (
                      <button
                        type="button"
                        onClick={() => onDeletePhoto(photo.id)}
                        title="Delete photo"
                        aria-label={`Delete ${photo.title}`}
                        className="p-1.5 rounded-md text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Fullscreen Photo Lightbox */}
      {activePhoto && lightboxIdx !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
          onClick={() => setLightboxIdx(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[90vh] rounded-2xl border border-zinc-700 bg-[#09101B] text-zinc-100 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-display font-semibold truncate">
                  {activePhoto.title}
                </div>
                <div className="flex items-center gap-2 text-xs text-zinc-400 truncate">
                  <span>{activePhoto.sourceName}</span>
                  {activePhoto.author && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{activePhoto.author}</span>
                    </>
                  )}
                  {activePhoto.license && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{activePhoto.license}</span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    downloadPhotoUrl(activePhoto.imageUrl, activePhoto.title)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
                {hasValidSourceUrl(activePhoto.sourceUrl) && (
                  <a
                    href={activePhoto.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-700 hover:bg-zinc-800 text-xs font-medium whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Source</span>
                  </a>
                )}
                {onDeletePhoto && (
                  <button
                    type="button"
                    onClick={() => {
                      const deletingId = activePhoto.id;
                      if (photos.length <= 1) {
                        setLightboxIdx(null);
                      } else if (lightboxIdx >= photos.length - 1) {
                        setLightboxIdx(photos.length - 2);
                      }
                      onDeletePhoto(deletingId);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-700/60 text-red-300 hover:bg-red-950/60 text-xs font-medium whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLightboxIdx(null)}
                  aria-label="Close photo preview"
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="relative flex-1 overflow-auto p-4 sm:p-6 flex items-center justify-center bg-[#04080F]">
              <img
                src={resolveApiUrl(activePhoto.imageUrl)}
                alt={activePhoto.title}
                referrerPolicy="no-referrer"
                className="max-h-[70vh] w-auto max-w-full rounded-lg object-contain"
              />

              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIdx((i) =>
                        i === null ? 0 : (i - 1 + photos.length) % photos.length
                      )
                    }
                    aria-label="Previous photo"
                    className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIdx((i) =>
                        i === null ? 0 : (i + 1) % photos.length
                      )
                    }
                    aria-label="Next photo"
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            {activePhoto.description && (
              <div className="px-4 py-2.5 border-t border-zinc-800 text-xs text-zinc-300">
                {activePhoto.description}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
