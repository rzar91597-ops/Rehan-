import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckSquare,
  Download,
  Image as ImageIcon,
  Plus,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ContractorSite,
  SitePhotoItem,
  SitePhotoStage,
  SnagItem,
  SnagPriority,
} from '../../types/assistant';

interface PhotosAndSnagsTabProps {
  sites: ContractorSite[];
  photos: SitePhotoItem[];
  onAddPhoto: (item: Omit<SitePhotoItem, 'id' | 'createdAt'>) => void;
  onDeletePhoto: (id: string) => void;
  snags: SnagItem[];
  onAddSnag: (item: Omit<SnagItem, 'id' | 'createdAt'>) => void;
  onToggleSnag: (id: string) => void;
  onDeleteSnag: (id: string) => void;
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read photo.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const MAX_DIM = 720;
        let { width, height } = img;
        if (width > MAX_DIM || height > MAX_DIM) {
          if (width > height) {
            height = Math.round((height * MAX_DIM) / width);
            width = MAX_DIM;
          } else {
            width = Math.round((width * MAX_DIM) / height);
            height = MAX_DIM;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.65));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export function PhotosAndSnagsTab({
  sites,
  photos,
  onAddPhoto,
  onDeletePhoto,
  snags,
  onAddSnag,
  onToggleSnag,
  onDeleteSnag,
}: PhotosAndSnagsTabProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [pSiteId, setPSiteId] = useState(sites[0]?.id || '');
  const [pStage, setPStage] = useState<SitePhotoStage>('progress');
  const [pCaption, setPCaption] = useState('');
  const [stageFilter, setStageFilter] = useState<'all' | SitePhotoStage>('all');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<SitePhotoItem | null>(null);

  // Snag state
  const [sSiteId, setSSiteId] = useState(sites[0]?.id || '');
  const [sRoom, setSRoom] = useState('Living Room');
  const [sIssue, setSIssue] = useState('');
  const [sPriority, setSPriority] = useState<SnagPriority>('medium');
  const [sAssignee, setSAssignee] = useState('');
  const [snagFilter, setSnagFilter] = useState<'all' | 'open' | 'done'>('open');

  const visiblePhotos = useMemo(
    () => (stageFilter === 'all' ? photos : photos.filter((p) => p.stage === stageFilter)),
    [photos, stageFilter]
  );

  const visibleSnags = useMemo(() => {
    if (snagFilter === 'open') return snags.filter((s) => !s.done);
    if (snagFilter === 'done') return snags.filter((s) => s.done);
    return snags;
  }, [snags, snagFilter]);

  const doneCount = snags.filter((s) => s.done).length;
  const snagPct = snags.length > 0 ? Math.round((doneCount / snags.length) * 100) : 0;

  const handleUploadPhoto = async (file?: File) => {
    if (!file) return;
    setPhotoError(null);
    if (file.size > 12 * 1024 * 1024) {
      setPhotoError('Photo must be 12 MB or smaller.');
      return;
    }
    setPhotoBusy(true);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      onAddPhoto({
        siteId: pSiteId || undefined,
        stage: pStage,
        caption: pCaption.trim() || `${pStage.toUpperCase()} photo`,
        dateIso: todayIso(),
        dataUrl,
      });
      setPCaption('');
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Failed to save photo.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleSubmitSnag = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sIssue.trim()) return;
    onAddSnag({
      siteId: sSiteId || undefined,
      room: sRoom.trim() || 'General',
      issue: sIssue.trim(),
      priority: sPriority,
      assignedTo: sAssignee.trim() || undefined,
      done: false,
    });
    setSIssue('');
    setSAssignee('');
  };

  return (
    <div className="space-y-4">
      {/* Site Photo Timeline */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
          <ImageIcon className="h-4 w-4 text-sky-500" />
          Site Photo Timeline (Before / Progress / After)
        </h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
          <select value={pSiteId} onChange={(e) => setPSiteId(e.target.value)} className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-3">
            <option value="">General Site</option>
            {sites.map((s) => <option key={s.id} value={s.id}>{s.projectName}</option>)}
          </select>
          <select value={pStage} onChange={(e) => setPStage(e.target.value as SitePhotoStage)} className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-2">
            <option value="before">Before</option>
            <option value="progress">Progress</option>
            <option value="after">After</option>
          </select>
          <input type="text" value={pCaption} onChange={(e) => setPCaption(e.target.value)} placeholder="Caption (e.g. False ceiling framing done)" className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-4" />
          <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => void handleUploadPhoto(e.target.files?.[0])} />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={photoBusy}
            className="flex items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-600 disabled:opacity-50 sm:col-span-3"
          >
            <Camera className="h-3.5 w-3.5" /> {photoBusy ? 'Saving...' : 'Add Photo'}
          </button>
        </div>
        {photoError && <p className="mt-2 text-xs text-rose-500">{photoError}</p>}

        <div className="mt-3 flex gap-1">
          {(['all', 'before', 'progress', 'after'] as const).map((st) => (
            <button key={st} type="button" onClick={() => setStageFilter(st)} className={`rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize ${stageFilter === st ? 'bg-sky-500 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
              {st}
            </button>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {visiblePhotos.length === 0 ? (
            <p className="col-span-full py-4 text-center text-xs text-slate-500 dark:text-slate-400">
              No site photos uploaded yet. Photos are auto-compressed for fast offline storage.
            </p>
          ) : (
            visiblePhotos.map((ph) => {
              const sName = sites.find((s) => s.id === ph.siteId)?.projectName;
              return (
                <div key={ph.id} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
                  <button type="button" onClick={() => setLightbox(ph)} className="block w-full">
                    <img src={ph.dataUrl} alt={ph.caption} className="h-32 w-full object-cover" />
                  </button>
                  <div className="p-2">
                    <div className="flex items-center justify-between gap-1">
                      <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                        ph.stage === 'after'
                          ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                          : ph.stage === 'before'
                            ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300'
                            : 'bg-sky-500/20 text-sky-600 dark:text-sky-300'
                      }`}>
                        {ph.stage}
                      </span>
                      <button type="button" onClick={() => onDeletePhoto(ph.id)} className="text-slate-400 hover:text-rose-500">
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                    <p className="mt-1 truncate text-[11px] font-semibold text-slate-900 dark:text-white">{ph.caption}</p>
                    <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                      {sName ? `${sName} · ` : ''}{ph.dateIso}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Snag / Punch List */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
            <CheckSquare className="h-4 w-4 text-emerald-500" />
            Snag / Punch List (Handover Checklist)
          </h2>
          <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
            {doneCount} / {snags.length} Cleared ({snagPct}%)
          </span>
        </div>
        {snags.length > 0 && (
          <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div className="h-full bg-emerald-500 transition-all" style={{ width: `${snagPct}%` }} />
          </div>
        )}

        <form onSubmit={handleSubmitSnag} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
          <select value={sSiteId} onChange={(e) => setSSiteId(e.target.value)} className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-3">
            <option value="">General Site</option>
            {sites.map((s) => <option key={s.id} value={s.id}>{s.projectName}</option>)}
          </select>
          <input type="text" value={sRoom} onChange={(e) => setSRoom(e.target.value)} placeholder="Room" className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-2" />
          <input type="text" value={sIssue} onChange={(e) => setSIssue(e.target.value)} placeholder="Pending issue (e.g. Loose hinge on pantry)" className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-4" />
          <select value={sPriority} onChange={(e) => setSPriority(e.target.value as SnagPriority)} className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-1">
            <option value="high">High</option>
            <option value="medium">Med</option>
            <option value="low">Low</option>
          </select>
          <button type="submit" className="flex items-center justify-center gap-1 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-600 sm:col-span-2">
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
          <input type="text" value={sAssignee} onChange={(e) => setSAssignee(e.target.value)} placeholder="Assign to mistri/team (optional)" className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-12" />
        </form>

        <div className="mt-3 flex gap-1">
          {(['open', 'done', 'all'] as const).map((f) => (
            <button key={f} type="button" onClick={() => setSnagFilter(f)} className={`rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize ${snagFilter === f ? 'bg-sky-500 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
              {f}
            </button>
          ))}
        </div>

        <div className="mt-2.5 space-y-1.5">
          {visibleSnags.length === 0 ? (
            <p className="py-2 text-center text-xs text-slate-500 dark:text-slate-400">
              No {snagFilter === 'all' ? '' : snagFilter} snag items.
            </p>
          ) : (
            visibleSnags.map((sn) => {
              const sName = sites.find((s) => s.id === sn.siteId)?.projectName;
              return (
                <div key={sn.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60">
                  <button type="button" onClick={() => onToggleSnag(sn.id)} className="flex min-w-0 flex-1 items-start gap-2 text-left">
                    {sn.done ? (
                      <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    ) : (
                      <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    )}
                    <div className="min-w-0">
                      <p className={`text-xs font-semibold ${sn.done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                        {sn.issue}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        {sn.room}{sName ? ` · ${sName}` : ''}{sn.assignedTo ? ` · Assigned: ${sn.assignedTo}` : ''} · {sn.priority.toUpperCase()}
                      </p>
                    </div>
                  </button>
                  <button type="button" onClick={() => onDeleteSnag(sn.id)} className="text-slate-400 hover:text-rose-500">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Lightbox Modal */}
      {lightbox && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setLightbox(null)}>
          <div className="max-w-lg w-full rounded-2xl bg-[#0B1220] p-3 border border-sky-500/30" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between text-white">
              <span className="text-xs font-bold truncate">{lightbox.caption} ({lightbox.stage.toUpperCase()})</span>
              <div className="flex items-center gap-2">
                <a href={lightbox.dataUrl} download={`${lightbox.stage}_${lightbox.dateIso}.jpg`} className="rounded p-1 hover:bg-slate-800">
                  <Download className="h-4 w-4" />
                </a>
                <button type="button" onClick={() => setLightbox(null)} className="rounded p-1 hover:bg-slate-800">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <img src={lightbox.dataUrl} alt={lightbox.caption} className="max-h-[70vh] w-full rounded-xl object-contain" />
          </div>
        </div>
      )}
    </div>
  );
}
