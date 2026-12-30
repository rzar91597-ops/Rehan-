import type { LocationSnapshot, LocationTimelineEntry, MemoryItem } from '../types/assistant';

export const LOCATION_TIMELINE_KEY = 'jarvis_location_timeline_v1';
export const AUTO_TIMELINE_ENABLED_KEY = 'jarvis_auto_timeline_enabled_v1';
export const TIMELINE_EVENT = 'jarvis_location_timeline_updated';

const MAX_TIMELINE_ENTRIES = 500;
const NEW_STOP_DISTANCE_METERS = 120;
const SAME_LABEL_MAX_DISTANCE_METERS = 400;

export function localDateIso(ms: number = Date.now()): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function yesterdayDateIso(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return localDateIso(d.getTime());
}

export function formatTimeLabel(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return new Date(ms).toTimeString().slice(0, 5);
  }
}

export function formatDateHeading(dateIso: string): string {
  const today = localDateIso();
  const yesterday = yesterdayDateIso();
  if (dateIso === today) return 'Aaj (Today)';
  if (dateIso === yesterday) return 'Kal (Yesterday)';
  try {
    const [y, m, d] = dateIso.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateIso;
  }
}

export function formatDurationLabel(ms: number): string {
  const mins = Math.max(0, Math.round(ms / 60_000));
  if (mins < 1) return '< 1 min';
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function emitTimelineUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(TIMELINE_EVENT));
  }
}

export function isAutoTimelineEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(AUTO_TIMELINE_ENABLED_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function setAutoTimelineEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUTO_TIMELINE_ENABLED_KEY, String(enabled));
    emitTimelineUpdated();
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocationTimeline(): LocationTimelineEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCATION_TIMELINE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (x): x is LocationTimelineEntry =>
          x &&
          typeof x.id === 'string' &&
          typeof x.lat === 'number' &&
          typeof x.lng === 'number' &&
          typeof x.arrivedAt === 'number'
      )
      .sort((a, b) => b.arrivedAt - a.arrivedAt);
  } catch {
    return [];
  }
}

export function saveLocationTimeline(entries: LocationTimelineEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = [...entries]
      .sort((a, b) => b.arrivedAt - a.arrivedAt)
      .slice(0, MAX_TIMELINE_ENTRIES);
    window.localStorage.setItem(LOCATION_TIMELINE_KEY, JSON.stringify(trimmed));
    emitTimelineUpdated();
  } catch {
    // Ignore storage errors
  }
}

export function clearLocationTimeline(): void {
  saveLocationTimeline([]);
}

export function deleteTimelineEntry(id: string): void {
  const next = loadLocationTimeline().filter((e) => e.id !== id);
  saveLocationTimeline(next);
}

function normalizeLabel(s?: string): string {
  return (s || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function isGenericLabel(s?: string): boolean {
  const n = normalizeLabel(s);
  return !n || n.startsWith('gps ') || /^[\d.,\-\s]+$/.test(n);
}

/**
 * Records a visit stop in the local timeline with smart deduplication.
 * If the user is still at the same spot today, updates `leftAt` (dwell duration)
 * instead of creating duplicate entries.
 */
export function recordLocationVisit(
  loc: LocationSnapshot,
  opts?: { source?: 'gps' | 'live' | 'manual'; note?: string; forceNew?: boolean }
): LocationTimelineEntry {
  const source = opts?.source || 'gps';
  const note = opts?.note?.trim() || undefined;
  const now = loc.updatedAt || Date.now();
  const today = localDateIso(now);
  const existing = loadLocationTimeline();
  const latest = existing[0];

  const mapsUrl =
    loc.googleMapsUrl ||
    `https://www.google.com/maps/search/?api=1&query=${loc.lat},${loc.lng}`;

  if (latest && latest.dateIso === today && !opts?.forceNew) {
    const dist = haversineMeters(latest.lat, latest.lng, loc.lat, loc.lng);
    const sameLabel =
      !isGenericLabel(loc.shortLabel) &&
      !isGenericLabel(latest.shortLabel) &&
      normalizeLabel(loc.shortLabel) === normalizeLabel(latest.shortLabel);

    const isSameStop =
      dist < NEW_STOP_DISTANCE_METERS ||
      (sameLabel && dist < SAME_LABEL_MAX_DISTANCE_METERS);

    if (isSameStop) {
      const preferNewLabel =
        isGenericLabel(latest.shortLabel) && !isGenericLabel(loc.shortLabel);
      const updated: LocationTimelineEntry = {
        ...latest,
        leftAt: Math.max(latest.leftAt, now),
        lat: loc.lat,
        lng: loc.lng,
        shortLabel: preferNewLabel ? loc.shortLabel : latest.shortLabel,
        formattedAddress: preferNewLabel
          ? loc.formattedAddress
          : latest.formattedAddress || loc.formattedAddress,
        area: latest.area || loc.area,
        city: latest.city || loc.city,
        googleMapsUrl: mapsUrl,
        source: note ? 'manual' : latest.source,
        note: note || latest.note,
      };
      const next = [updated, ...existing.slice(1)];
      saveLocationTimeline(next);
      return updated;
    }
  }

  const entry: LocationTimelineEntry = {
    id: `loc_${now}_${Math.random().toString(36).slice(2, 6)}`,
    dateIso: today,
    arrivedAt: now,
    leftAt: now,
    lat: loc.lat,
    lng: loc.lng,
    shortLabel:
      loc.shortLabel?.trim() || `${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}`,
    area: loc.area,
    city: loc.city,
    formattedAddress:
      loc.formattedAddress?.trim() ||
      `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}`,
    googleMapsUrl: mapsUrl,
    source,
    note,
  };

  saveLocationTimeline([entry, ...existing]);
  return entry;
}

/**
 * Updates only the dwell timestamp (`leftAt`) on the latest entry when the user
 * stays within ~120m during continuous live tracking. Avoids excessive rewrites
 * by writing at most once every 30 seconds.
 */
export function touchLatestTimelineDwell(lat: number, lng: number, now = Date.now()): void {
  const existing = loadLocationTimeline();
  const latest = existing[0];
  if (!latest) return;
  if (latest.dateIso !== localDateIso(now)) return;
  if (now - latest.leftAt < 30_000) return;
  const dist = haversineMeters(latest.lat, latest.lng, lat, lng);
  if (dist > NEW_STOP_DISTANCE_METERS) return;
  const updated: LocationTimelineEntry = {
    ...latest,
    leftAt: now,
  };
  saveLocationTimeline([updated, ...existing.slice(1)]);
}

/**
 * Builds compact MemoryItem records injected into `/api/chat` so Jarvis can
 * answer nuanced natural-language questions about where the user visited.
 */
export function formatTimelineSummaryForMemory(
  entries: LocationTimelineEntry[]
): MemoryItem[] {
  if (!entries.length) return [];

  const byDate = new Map<string, LocationTimelineEntry[]>();
  for (const e of entries) {
    const list = byDate.get(e.dateIso) || [];
    list.push(e);
    byDate.set(e.dateIso, list);
  }

  const dates = Array.from(byDate.keys()).sort((a, b) => b.localeCompare(a)).slice(0, 7);
  const items: MemoryItem[] = [];

  for (const dateIso of dates) {
    const dayStops = (byDate.get(dateIso) || [])
      .slice()
      .sort((a, b) => a.arrivedAt - b.arrivedAt);
    const stopLines = dayStops.slice(0, 12).map((s) => {
      const dwell = s.leftAt - s.arrivedAt;
      const dur = dwell >= 60_000 ? ` (${formatDurationLabel(dwell)} ruke)` : '';
      const note = s.note ? ` [Note: ${s.note}]` : '';
      return `${formatTimeLabel(s.arrivedAt)}: ${s.shortLabel}${note}${dur}`;
    });
    const extra = dayStops.length > 12 ? ` (+${dayStops.length - 12} aur stops)` : '';
    items.push({
      id: `mem_timeline_${dateIso}`,
      category: 'personal',
      fact: `Location Timeline ${formatDateHeading(dateIso)} (${dateIso}): ${stopLines.join(' -> ')}${extra}.`,
      createdAt: dayStops[dayStops.length - 1]?.leftAt || Date.now(),
    });
  }

  return items;
}

function formatDayReply(dateIso: string, entries: LocationTimelineEntry[]): string {
  const dayStops = entries
    .filter((e) => e.dateIso === dateIso)
    .sort((a, b) => a.arrivedAt - b.arrivedAt);

  if (!dayStops.length) {
    return `${formatDateHeading(dateIso)} ki koi location timeline memory saved nahi hai. Location tab me "Where Am I?" dabakar ya Auto-Timeline ON rakhkar stops save kar sakte hain.`;
  }

  const lines = dayStops.map((s, idx) => {
    const arr = formatTimeLabel(s.arrivedAt);
    const dwell = s.leftAt - s.arrivedAt;
    const isLatestToday =
      dateIso === localDateIso() && idx === dayStops.length - 1 && Date.now() - s.leftAt < 10 * 60_000;
    const durText = isLatestToday
      ? 'abhi yahin'
      : dwell >= 60_000
      ? `${formatDurationLabel(dwell)} ruke`
      : 'check-in';
    const noteText = s.note ? ` — "${s.note}"` : '';
    return `${idx + 1}. **${s.shortLabel}**${noteText} (${arr}, ${durText})`;
  });

  return `**${formatDateHeading(dateIso)} ki Location Timeline (${dayStops.length} ${dayStops.length === 1 ? 'jagah' : 'jagah'}):**\n${lines.join('\n')}`;
}

/**
 * Detects direct Hinglish/Hindi/English queries asking where the user went
 * and returns an instant, accurate answer from saved Location Timeline memory.
 */
export function tryAnswerTimelineQuery(rawText: string): string | null {
  const t = rawText.trim().toLowerCase();
  if (!t) return null;

  // Avoid catching "mai abhi kahan hoon?" (current location question)
  const asksCurrentOnly =
    /\b(abhi\s+kaha|abhi\s+kahan|right\s+now|where\s+am\s+i)\b/i.test(t) &&
    !/(gaya|gya|gye|gaye|tha|the|timeline|history|visited|stops)/i.test(t);
  if (asksCurrentOnly) return null;

  const isTimelineAsk =
    /(kaha+\s+kaha+|kahan\s+kahan|kha+\s+kha+|kis\s+kis\s+jagah|kaun\s+si\s+jagah)/i.test(t) &&
    /(gaya|gya|gye|gaye|tha|the|ja\s+ke|ghuma|visited|bata|btao|batao|yaad)/i.test(t) ||
    /\b(location\s+timeline|location\s+history|visit\s+history|meri\s+timeline|travel\s+history|my\s+timeline)\b/i.test(t) ||
    /\b(where\s+did\s+i\s+go|places\s+i\s+visited|where\s+have\s+i\s+been)\b/i.test(t) ||
    /\b(aaj|kal|parso)\b.*\b(kaha+|kahan|kha+|kidhar)\b.*\b(gaya|gya|gye|gaye|tha|the)\b/i.test(t) ||
    /\b(kaha+|kahan|kha+)\b.*\b(gaya|gya|gye|gaye)\s*(tha|the)\b/i.test(t);

  if (!isTimelineAsk) return null;

  const entries = loadLocationTimeline();
  if (!entries.length) {
    return 'Abhi tak koi Location Timeline save nahi hui hai, Rehan. Location tab me "Auto-Timeline ON" rakhein ya "Where Am I?" / "Save Spot" karein — uske baad aap jab bhi poochenge, main bata dunga aap kahan-kahan gaye the.';
  }

  const today = localDateIso();
  const yesterday = yesterdayDateIso();
  const parsoDate = new Date();
  parsoDate.setDate(parsoDate.getDate() - 2);
  const parso = localDateIso(parsoDate.getTime());

  if (/\b(parso|day\s+before\s+yesterday)\b/i.test(t)) {
    return formatDayReply(parso, entries);
  }
  if (/\b(kal|yesterday)\b/i.test(t)) {
    return formatDayReply(yesterday, entries);
  }
  if (/\b(aaj|today)\b/i.test(t)) {
    return formatDayReply(today, entries);
  }

  // General query ("mai kahan kahan gaya tha"): show today first if present,
  // otherwise recent days summary (up to 3 most recent active dates)
  const todayStops = entries.filter((e) => e.dateIso === today);
  const uniqueDates = Array.from(new Set(entries.map((e) => e.dateIso)))
    .sort((a, b) => b.localeCompare(a))
    .slice(0, 3);

  if (todayStops.length && uniqueDates.length === 1) {
    return formatDayReply(today, entries);
  }

  const sections = uniqueDates.map((d) => formatDayReply(d, entries));
  return sections.join('\n\n');
}
