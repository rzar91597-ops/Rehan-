import React, { useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Calendar,
  Clock,
  ExternalLink,
  History,
  Home,
  MapPin,
  MessageSquare,
  Radio,
  Trash2,
} from 'lucide-react';
import type {
  LocationSnapshot,
  LocationTimelineEntry,
  SavedPlace,
} from '../types/assistant';
import {
  clearLocationTimeline,
  deleteTimelineEntry,
  formatDateHeading,
  formatDurationLabel,
  formatTimeLabel,
  isAutoTimelineEnabled,
  loadLocationTimeline,
  localDateIso,
  recordLocationVisit,
  setAutoTimelineEnabled,
  TIMELINE_EVENT,
  yesterdayDateIso,
} from '../lib/locationTimeline';
import {
  addSavedPlace,
  deleteSavedPlace,
  loadSavedPlaces,
  SAVED_PLACES_EVENT,
} from '../lib/savedPlaces';

interface LocationTimelinePanelProps {
  currentLocation: LocationSnapshot | null;
  isLocating: boolean;
  onRefreshLocation: () => void;
  onAskTimeline?: (prompt: string) => void;
}

type FilterMode = 'today' | 'yesterday' | 'all' | 'custom';

export function LocationTimelinePanel({
  currentLocation,
  isLocating,
  onRefreshLocation,
  onAskTimeline,
}: LocationTimelinePanelProps) {
  const [entries, setEntries] = useState<LocationTimelineEntry[]>(() =>
    loadLocationTimeline()
  );
  const [autoEnabled, setAutoEnabled] = useState<boolean>(() =>
    isAutoTimelineEnabled()
  );
  const [filterMode, setFilterMode] = useState<FilterMode>('today');
  const [customDate, setCustomDate] = useState<string>(() => localDateIso());
  const [noteInput, setNoteInput] = useState<string>('');
  const [confirmClear, setConfirmClear] = useState<boolean>(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>(() => loadSavedPlaces());
  const [placeName, setPlaceName] = useState('');
  const [placeReminder, setPlaceReminder] = useState('');
  const [placeRadius, setPlaceRadius] = useState('150');

  useEffect(() => {
    const sync = () => {
      setEntries(loadLocationTimeline());
      setAutoEnabled(isAutoTimelineEnabled());
      setSavedPlaces(loadSavedPlaces());
    };
    window.addEventListener(TIMELINE_EVENT, sync);
    window.addEventListener(SAVED_PLACES_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(TIMELINE_EVENT, sync);
      window.removeEventListener(SAVED_PLACES_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const handleSavePlace = () => {
    if (!currentLocation) {
      onRefreshLocation();
      setSaveFeedback('Pehle GPS location le rahe hain...');
      return;
    }
    const cleanName = placeName.trim();
    if (!cleanName) {
      setSaveFeedback('Place ka naam likhein (jaise Home, Shop, ya Site).');
      return;
    }
    addSavedPlace({
      name: cleanName,
      lat: currentLocation.lat,
      lng: currentLocation.lng,
      radiusMeters: Number(placeRadius) || 150,
      reminderText: placeReminder.trim() || undefined,
    });
    setPlaceName('');
    setPlaceReminder('');
    setSaveFeedback(`Saved Place pin ho gaya: ${cleanName} (${placeRadius}m radius)`);
  };

  useEffect(() => {
    if (!saveFeedback) return;
    const t = window.setTimeout(() => setSaveFeedback(null), 2600);
    return () => window.clearTimeout(t);
  }, [saveFeedback]);

  const todayIso = localDateIso();
  const yesterdayIso = yesterdayDateIso();

  const groupedByDate = useMemo(() => {
    const filtered = entries.filter((e) => {
      if (filterMode === 'today') return e.dateIso === todayIso;
      if (filterMode === 'yesterday') return e.dateIso === yesterdayIso;
      if (filterMode === 'custom') return e.dateIso === customDate;
      return true;
    });

    const map = new Map<string, LocationTimelineEntry[]>();
    for (const item of filtered) {
      const list = map.get(item.dateIso) || [];
      list.push(item);
      map.set(item.dateIso, list);
    }

    return Array.from(map.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([dateIso, list]) => ({
        dateIso,
        stops: list.slice().sort((a, b) => a.arrivedAt - b.arrivedAt),
      }));
  }, [entries, filterMode, todayIso, yesterdayIso, customDate]);

  const totalShown = useMemo(
    () => groupedByDate.reduce((sum, g) => sum + g.stops.length, 0),
    [groupedByDate]
  );

  const handleToggleAuto = () => {
    const next = !autoEnabled;
    setAutoTimelineEnabled(next);
    setAutoEnabled(next);
  };

  const handleManualCheckIn = () => {
    if (!currentLocation) {
      onRefreshLocation();
      setSaveFeedback('Pehle GPS location le rahe hain...');
      return;
    }
    const labelNote = noteInput.trim() || undefined;
    recordLocationVisit(
      { ...currentLocation, updatedAt: Date.now() },
      { source: 'manual', note: labelNote, forceNew: Boolean(labelNote) }
    );
    setNoteInput('');
    setFilterMode('today');
    setSaveFeedback(
      labelNote
        ? `Check-in saved: ${labelNote}`
        : `Spot saved: ${currentLocation.shortLabel}`
    );
  };

  const handleAsk = () => {
    if (!onAskTimeline) return;
    if (filterMode === 'today') {
      onAskTimeline('Aaj mai kahan kahan gaya tha?');
    } else if (filterMode === 'yesterday') {
      onAskTimeline('Kal mai kahan kahan gaya tha?');
    } else {
      onAskTimeline('Mai kahan kahan gaya tha? Meri location timeline batao.');
    }
  };

  const handleClear = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      window.setTimeout(() => setConfirmClear(false), 4500);
      return;
    }
    clearLocationTimeline();
    setConfirmClear(false);
    setSaveFeedback('Location timeline clear ho gayi.');
  };

  const sourceLabel = (s: LocationTimelineEntry['source']) => {
    if (s === 'live') return 'Live';
    if (s === 'manual') return 'Check-in';
    return 'GPS';
  };

  return (
    <div className="p-4 rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]/90 space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-semibold tracking-wide text-zinc-900 dark:text-sky-100 flex items-center gap-2">
            <History className="w-4 h-4 text-sky-500" />
            <span>Location Timeline Memory</span>
            <span className="text-[11px] font-mono font-normal text-zinc-500 dark:text-sky-300/70">
              ({entries.length} saved)
            </span>
          </h3>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
            Jahan bhi jaate hain automatic memory me save hota hai. Poochhein: &ldquo;Mai kahan kahan gaya tha?&rdquo;
          </p>
        </div>

        <button
          type="button"
          onClick={handleToggleAuto}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors self-start sm:self-center shrink-0 whitespace-nowrap ${
            autoEnabled
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
              : 'bg-zinc-50 dark:bg-[#060C16] border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
          }`}
        >
          <Radio className={`w-3.5 h-3.5 ${autoEnabled ? 'animate-pulse' : ''}`} />
          <span>{autoEnabled ? 'Auto-Memory ON' : 'Auto-Memory OFF'}</span>
        </button>
      </div>

      {/* Quick Manual Check-In Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <input
          type="text"
          value={noteInput}
          onChange={(e) => setNoteInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleManualCheckIn();
          }}
          placeholder="Optional note (e.g. Site Visit - Sharma Ji)"
          className="flex-1 min-w-0 px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-sky-500"
        />
        <button
          type="button"
          onClick={handleManualCheckIn}
          disabled={isLocating && !currentLocation}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-50"
        >
          <BookmarkPlus className="w-3.5 h-3.5" />
          <span>{currentLocation ? 'Save Spot' : 'Locate & Save'}</span>
        </button>
      </div>

      {saveFeedback && (
        <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-3 py-1.5">
          {saveFeedback}
        </div>
      )}

      {/* Filter Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-zinc-200/70 dark:border-sky-500/15">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'today', label: 'Aaj' },
              { id: 'yesterday', label: 'Kal' },
              { id: 'all', label: 'Saare Din' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                filterMode === tab.id
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'bg-zinc-50 dark:bg-[#060C16] border-zinc-200 dark:border-sky-500/20 text-zinc-700 dark:text-zinc-300 hover:border-sky-500/50'
              }`}
            >
              {tab.label}
            </button>
          ))}
          <label className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-zinc-200 dark:border-sky-500/20 bg-zinc-50 dark:bg-[#060C16] text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
            <Calendar className="w-3 h-3 text-sky-500" />
            <input
              type="date"
              value={customDate}
              onChange={(e) => {
                setCustomDate(e.target.value);
                setFilterMode('custom');
              }}
              className="bg-transparent text-[11px] focus:outline-none dark:[color-scheme:dark]"
            />
          </label>
        </div>

        <div className="flex items-center gap-1.5">
          {onAskTimeline && (
            <button
              type="button"
              onClick={handleAsk}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-600/10 hover:bg-sky-600/20 border border-sky-500/30 text-[11px] font-medium text-sky-700 dark:text-sky-300 transition-colors whitespace-nowrap"
            >
              <MessageSquare className="w-3 h-3" />
              <span>Jarvis se poochho</span>
            </button>
          )}
          {entries.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap ${
                confirmClear
                  ? 'bg-red-600 text-white border-red-600'
                  : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400'
              }`}
            >
              <Trash2 className="w-3 h-3" />
              <span>{confirmClear ? 'Confirm Clear?' : 'Clear'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Timeline Content */}
      {totalShown === 0 ? (
        <div className="py-6 px-4 rounded-lg border border-dashed border-zinc-200 dark:border-sky-500/20 text-center space-y-1.5">
          <MapPin className="w-5 h-5 mx-auto text-sky-500/70" />
          <p className="text-xs font-medium text-zinc-700 dark:text-zinc-200">
            Is din ki koi location memory saved nahi hai
          </p>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            &ldquo;Where Am I?&rdquo; ya &ldquo;Save Spot&rdquo; dabayein, ya continuous record ke liye &ldquo;Live Tracking ON&rdquo; rakhein.
          </p>
        </div>
      ) : (
        <div className="space-y-4 max-h-[420px] overflow-y-auto pr-1">
          {groupedByDate.map((group) => (
            <div key={group.dateIso} className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-600 dark:text-sky-300/90 uppercase tracking-wider">
                <span>{formatDateHeading(group.dateIso)}</span>
                <span className="font-mono font-normal opacity-80">
                  {group.stops.length} {group.stops.length === 1 ? 'stop' : 'stops'}
                </span>
              </div>

              <div className="relative pl-5 space-y-2.5 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-sky-500/30">
                {group.stops.map((stop, idx) => {
                  const dwellMs = stop.leftAt - stop.arrivedAt;
                  const isCurrent =
                    group.dateIso === todayIso &&
                    idx === group.stops.length - 1 &&
                    Date.now() - stop.leftAt < 10 * 60_000;

                  return (
                    <div
                      key={stop.id}
                      className="relative rounded-lg border border-zinc-200/80 dark:border-sky-500/15 bg-zinc-50/70 dark:bg-[#060C16]/85 p-3"
                    >
                      <span
                        className={`absolute -left-[18px] top-3.5 w-2.5 h-2.5 rounded-full border-2 ${
                          isCurrent
                            ? 'bg-emerald-400 border-emerald-200 dark:border-emerald-900 shadow-[0_0_8px_rgba(52,211,153,0.7)]'
                            : 'bg-sky-500 border-white dark:border-[#09101B]'
                        }`}
                      />

                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500 dark:text-sky-300/80 font-mono">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatTimeLabel(stop.arrivedAt)}
                            </span>
                            {isCurrent ? (
                              <span className="text-emerald-600 dark:text-emerald-400 font-sans font-medium">
                                Abhi yahin
                              </span>
                            ) : dwellMs >= 60_000 ? (
                              <span className="font-sans">
                                · {formatDurationLabel(dwellMs)} ruke
                              </span>
                            ) : null}
                            <span className="font-sans text-[10px] opacity-75">
                              · {sourceLabel(stop.source)}
                            </span>
                          </div>

                          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 break-words">
                            {stop.shortLabel}
                          </div>

                          {stop.note && (
                            <div className="text-[11px] font-medium text-sky-700 dark:text-sky-300">
                              Note: {stop.note}
                            </div>
                          )}

                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2 break-words">
                            {stop.formattedAddress}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <a
                            href={stop.googleMapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open in Google Maps"
                            className="p-1.5 rounded-md border border-zinc-200 dark:border-sky-500/20 text-zinc-600 dark:text-sky-300 hover:bg-sky-500/15 transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => deleteTimelineEntry(stop.id)}
                            title="Remove stop"
                            className="p-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Saved Places & Geofence Auto-Name Section */}
      <div className="pt-3 border-t border-zinc-200/70 dark:border-sky-500/15 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-display font-semibold text-zinc-900 dark:text-sky-100">
            <Home className="w-3.5 h-3.5 text-sky-500" />
            <span>Saved Places &amp; Geofence Alerts</span>
          </div>
          <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
            {savedPlaces.length} pinned
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input
            type="text"
            value={placeName}
            onChange={(e) => setPlaceName(e.target.value)}
            placeholder="Naam (Home / Shop / Site)"
            className="px-2.5 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
          />
          <input
            type="text"
            value={placeReminder}
            onChange={(e) => setPlaceReminder(e.target.value)}
            placeholder="Reminder (optional)"
            className="px-2.5 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
          />
          <select
            value={placeRadius}
            onChange={(e) => setPlaceRadius(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
          >
            <option value="100">100m radius</option>
            <option value="150">150m radius</option>
            <option value="300">300m radius</option>
            <option value="500">500m radius</option>
          </select>
          <button
            type="button"
            onClick={handleSavePlace}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium whitespace-nowrap"
          >
            Pin Current GPS
          </button>
        </div>

        {savedPlaces.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {savedPlaces.map((p) => (
              <div
                key={p.id}
                className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-emerald-800 dark:text-emerald-200">
                    {p.name}
                  </span>
                  <span className="text-[10px] text-emerald-700/80 dark:text-emerald-300/70 ml-1.5">
                    ({p.radiusMeters}m)
                  </span>
                  {p.reminderText && (
                    <div className="text-[10px] text-zinc-600 dark:text-zinc-300 truncate max-w-[180px]">
                      Alert: {p.reminderText}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => deleteSavedPlace(p.id)}
                  title="Remove saved place"
                  className="text-zinc-400 hover:text-red-500"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
