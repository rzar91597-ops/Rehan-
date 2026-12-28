import type {
  CallLogItem,
  ConnectedAppConfig,
  ContactItem,
} from '../types/assistant';

export const DEFAULT_CONNECTED_APPS: ConnectedAppConfig[] = [
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    category: 'communication',
    description: 'Send pre-filled WhatsApp chats to saved contacts or numbers.',
    enabled: true,
    launchUrl: 'https://wa.me/',
    nativeProtocolUrl: 'whatsapp://send?text={q}',
    searchUrlTemplate: 'https://wa.me/?text={q}',
  },
  {
    id: 'phone',
    name: 'Phone Dialer',
    category: 'communication',
    description: 'Place voice calls directly using your phone dialer.',
    enabled: true,
    launchUrl: 'tel:',
    nativeProtocolUrl: 'tel:{q}',
  },
  {
    id: 'sms',
    name: 'Messages (SMS)',
    category: 'communication',
    description: 'Compose and send SMS messages from your phone.',
    enabled: true,
    launchUrl: 'sms:',
    nativeProtocolUrl: 'sms:?body={q}',
  },
  {
    id: 'telegram',
    name: 'Telegram',
    category: 'communication',
    description: 'Open Telegram chats and share updates quickly.',
    enabled: true,
    launchUrl: 'https://t.me/',
    nativeProtocolUrl: 'tg://resolve?domain={q}',
    searchUrlTemplate: 'https://t.me/share/url?text={q}',
  },
  {
    id: 'gmail',
    name: 'Gmail',
    category: 'google',
    description: 'Read inbox and send emails via Google Workspace or Gmail app.',
    enabled: true,
    launchUrl: 'https://mail.google.com/',
    nativeProtocolUrl: 'mailto:?subject={q}',
    searchUrlTemplate: 'https://mail.google.com/mail/u/0/#search/{q}',
  },
  {
    id: 'google_maps',
    name: 'Google Maps',
    category: 'navigation',
    description: 'Start turn-by-turn navigation or search places nearby.',
    enabled: true,
    launchUrl: 'https://www.google.com/maps',
    nativeProtocolUrl: 'google.navigation:q={q}',
    searchUrlTemplate: 'https://www.google.com/maps/search/?api=1&query={q}',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    category: 'media',
    description: 'Search and play videos, tutorials, or songs on YouTube.',
    enabled: true,
    launchUrl: 'https://www.youtube.com/',
    nativeProtocolUrl: 'vnd.youtube://results?search_query={q}',
    searchUrlTemplate: 'https://www.youtube.com/results?search_query={q}',
  },
  {
    id: 'spotify',
    name: 'Spotify',
    category: 'media',
    description: 'Search and play tracks, albums, and playlists on Spotify.',
    enabled: true,
    launchUrl: 'https://open.spotify.com/',
    nativeProtocolUrl: 'spotify:search:{q}',
    searchUrlTemplate: 'https://open.spotify.com/search/{q}',
  },
  {
    id: 'yt_music',
    name: 'YouTube Music',
    category: 'media',
    description: 'Stream music and playlists in YouTube Music.',
    enabled: true,
    launchUrl: 'https://music.youtube.com/',
    searchUrlTemplate: 'https://music.youtube.com/search?q={q}',
  },
  {
    id: 'google_calendar',
    name: 'Google Calendar',
    category: 'google',
    description: 'Check schedule and create Calendar events with Jarvis.',
    enabled: true,
    launchUrl: 'https://calendar.google.com/',
  },
  {
    id: 'google_tasks',
    name: 'Google Tasks',
    category: 'google',
    description: 'Sync and complete Google Tasks directly.',
    enabled: true,
    launchUrl: 'https://tasks.google.com/',
  },
  {
    id: 'google_drive',
    name: 'Google Drive',
    category: 'google',
    description: 'Open or search files inside your Google Drive.',
    enabled: true,
    launchUrl: 'https://drive.google.com/',
    searchUrlTemplate: 'https://drive.google.com/drive/search?q={q}',
  },
  {
    id: 'google_photos',
    name: 'Google Photos',
    category: 'google',
    description: 'Open Google Photos or search saved photos by keyword.',
    enabled: true,
    launchUrl: 'https://photos.google.com/',
    searchUrlTemplate: 'https://photos.google.com/search/{q}',
  },
  {
    id: 'google_meet',
    name: 'Google Meet',
    category: 'google',
    description: 'Launch or join video meetings in Google Meet.',
    enabled: true,
    launchUrl: 'https://meet.google.com/',
  },
  {
    id: 'instagram',
    name: 'Instagram',
    category: 'social',
    description: 'Launch Instagram feed, reels, or messages.',
    enabled: true,
    launchUrl: 'https://www.instagram.com/',
    nativeProtocolUrl: 'instagram://app',
  },
  {
    id: 'x_twitter',
    name: 'X (Twitter)',
    category: 'social',
    description: 'Open X feed or search trending topics.',
    enabled: true,
    launchUrl: 'https://x.com/',
    nativeProtocolUrl: 'twitter://search?query={q}',
    searchUrlTemplate: 'https://x.com/search?q={q}',
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    category: 'social',
    description: 'Open LinkedIn network or search people and jobs.',
    enabled: true,
    launchUrl: 'https://www.linkedin.com/',
    nativeProtocolUrl: 'linkedin://',
    searchUrlTemplate: 'https://www.linkedin.com/search/results/all/?keywords={q}',
  },
  {
    id: 'amazon',
    name: 'Amazon',
    category: 'shopping',
    description: 'Search products and orders on Amazon.',
    enabled: true,
    launchUrl: 'https://www.amazon.in/',
    searchUrlTemplate: 'https://www.amazon.in/s?k={q}',
  },
  {
    id: 'flipkart',
    name: 'Flipkart',
    category: 'shopping',
    description: 'Search deals and products on Flipkart.',
    enabled: true,
    launchUrl: 'https://www.flipkart.com/',
    searchUrlTemplate: 'https://www.flipkart.com/search?q={q}',
  },
  {
    id: 'zomato',
    name: 'Zomato',
    category: 'shopping',
    description: 'Find restaurants or food delivery on Zomato.',
    enabled: true,
    launchUrl: 'https://www.zomato.com/',
    searchUrlTemplate: 'https://www.zomato.com/search?q={q}',
  },
  {
    id: 'uber',
    name: 'Uber',
    category: 'navigation',
    description: 'Open Uber to book a ride quickly.',
    enabled: true,
    launchUrl: 'https://m.uber.com/',
    nativeProtocolUrl: 'uber://',
  },
];

export function mergeDefaultConnectedApps(
  saved: ConnectedAppConfig[]
): ConnectedAppConfig[] {
  if (!Array.isArray(saved) || saved.length === 0) {
    return DEFAULT_CONNECTED_APPS;
  }
  const savedMap = new Map(saved.map((a) => [a.id, a]));
  const mergedBuiltIns = DEFAULT_CONNECTED_APPS.map((def) => {
    const existing = savedMap.get(def.id);
    if (!existing) return def;
    return {
      ...def,
      enabled: existing.enabled,
    };
  });
  const customApps = saved.filter(
    (a) => a.isCustom && !DEFAULT_CONNECTED_APPS.some((d) => d.id === a.id)
  );
  return [...mergedBuiltIns, ...customApps];
}

export function sanitizeDigits(raw: string): string {
  return raw.replace(/[^\d+]/g, '');
}

export function normalizePhoneForWhatsApp(rawPhone: string): string {
  const trimmed = rawPhone.trim();
  const digitsOnly = trimmed.replace(/\D/g, '');
  if (!digitsOnly) return '';
  if (trimmed.startsWith('+')) {
    return digitsOnly;
  }
  if (digitsOnly.length === 10) {
    // Default India country code if 10-digit local number entered without code
    return `91${digitsOnly}`;
  }
  if (digitsOnly.startsWith('0') && digitsOnly.length === 11) {
    return `91${digitsOnly.slice(1)}`;
  }
  return digitsOnly;
}

export function resolveContactByTarget(
  target: string,
  contacts: ContactItem[]
): { name: string; phone: string } | null {
  return resolveRecipientTarget(target, contacts, []);
}

function normalizeLookupText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getLookupTokens(raw: string): string[] {
  return normalizeLookupText(raw)
    .split(' ')
    .map((t) => t.trim())
    .filter(
      (t) =>
        t.length >= 2 &&
        ![
          'call',
          'phone',
          'contact',
          'contacts',
          'number',
          'lagao',
          'karo',
          'kr',
          'ko',
          'se',
          'pe',
          'par',
          'bhai',
          'ji',
        ].includes(t)
    );
}

export function resolveRecipientTarget(
  target: string,
  contacts: ContactItem[],
  callLogs: CallLogItem[] = [],
  options?: {
    preferCallLog?: boolean;
    callTypeFilter?: 'any' | 'missed' | 'incoming' | 'outgoing';
  }
): { name: string; phone: string; matchedFrom?: 'contact' | 'call_log' | 'number' } | null {
  const cleanTarget = target.trim();
  if (!cleanTarget) return null;
  const lower = cleanTarget.toLowerCase();
  const normalizedLower = normalizeLookupText(cleanTarget);
  const queryTokens = getLookupTokens(cleanTarget);
  const targetDigits = cleanTarget.replace(/\D/g, '');
  const targetLast10 = targetDigits.length >= 10 ? targetDigits.slice(-10) : targetDigits;
  const preferCallLog =
    Boolean(options?.preferCallLog) ||
    /\b(call\s*log|recent\s*calls?|pichli\s*call|last\s*call|aakhri\s*call|akhiri\s*call|missed|incoming|outgoing)\b/i.test(
      lower
    );

  if (callLogs.length > 0) {
    const reqFilter = options?.callTypeFilter;
    if (
      reqFilter === 'missed' ||
      /\b(last|latest|recent|aakhri|akhiri|pichh?li|pichla)\b.*\b(missed)\b|\bmissed\s*call\b/i.test(
        lower
      )
    ) {
      const missed = callLogs.find((l) => l.callType === 'missed');
      if (missed?.phone) {
        return {
          name: missed.contactName || missed.phone,
          phone: missed.phone,
          matchedFrom: 'call_log',
        };
      }
    }
    if (
      reqFilter === 'incoming' ||
      /\b(last|latest|recent|aakhri|akhiri|pichh?li|pichla)\b.*\b(incoming|aay[ia])\b/i.test(
        lower
      )
    ) {
      const incoming = callLogs.find((l) => l.callType === 'incoming');
      if (incoming?.phone) {
        return {
          name: incoming.contactName || incoming.phone,
          phone: incoming.phone,
          matchedFrom: 'call_log',
        };
      }
    }
    if (
      reqFilter === 'outgoing' ||
      /\b(last|latest|recent|aakhri|akhiri|pichh?li|pichla)\b.*\b(outgoing|dialed|kiya)\b/i.test(
        lower
      )
    ) {
      const outgoing = callLogs.find(
        (l) =>
          l.callType === 'outgoing' ||
          l.initiatedBy === 'manual' ||
          l.initiatedBy === 'jarvis'
      );
      if (outgoing?.phone) {
        return {
          name: outgoing.contactName || outgoing.phone,
          phone: outgoing.phone,
          matchedFrom: 'call_log',
        };
      }
    }
    if (
      /^(last\s*call|last\s*number|recent\s*call|aakhri\s*call|akhiri\s*call|pichli\s*call|pichla\s*call|last\s*caller|recent\s*caller|redial|call\s*back|call\s*log)$/i.test(
        lower
      ) ||
      /\b(last|aakhri|akhiri|pichh?li|pichla|top|first|pehl[ei])\b.*\b(call|number|caller|call\s*log)\b/i.test(
        lower
      )
    ) {
      const latest = callLogs[0];
      if (latest?.phone) {
        return {
          name: latest.contactName || latest.phone,
          phone: latest.phone,
          matchedFrom: 'call_log',
        };
      }
    }
  }

  const scoreCandidate = (candidateName: string, candidatePhone: string, relation = ''): number => {
    const phoneDigits = candidatePhone.replace(/\D/g, '');
    if (targetLast10.length >= 6 && phoneDigits.endsWith(targetLast10)) {
      return 100;
    }
    const rawLower = candidateName.toLowerCase().trim();
    const normName = normalizeLookupText(candidateName);
    const normRelation = normalizeLookupText(relation);
    const compactName = normName.replace(/\s+/g, '');
    const compactQuery = normalizedLower.replace(/\s+/g, '');

    if (!normName && !normRelation) return 0;
    if (rawLower === lower || (normName && normName === normalizedLower)) return 98;
    if (compactName && compactQuery && compactName === compactQuery) return 94;
    if (normRelation && normRelation === normalizedLower) return 90;
    if (normName && normalizedLower && normName.startsWith(normalizedLower)) return 85;
    if (
      queryTokens.length > 0 &&
      queryTokens.every(
        (tok) => normName.includes(tok) || normRelation.includes(tok)
      )
    ) {
      return 80;
    }
    if (normName && normalizedLower && normName.includes(normalizedLower)) return 72;
    if (normName.length >= 2 && normalizedLower.includes(normName)) return 64;
    if (
      normRelation &&
      normalizedLower &&
      (normRelation.includes(normalizedLower) || normalizedLower.includes(normRelation))
    ) {
      return 55;
    }
    if (
      queryTokens.length > 1 &&
      queryTokens.some((tok) => tok.length >= 3 && normName.includes(tok))
    ) {
      return 45;
    }
    return 0;
  };

  const findInCallLogs = (): {
    name: string;
    phone: string;
    matchedFrom: 'call_log';
  } | null => {
    let bestScore = 0;
    let best: CallLogItem | null = null;
    for (const log of callLogs) {
      if (!log.phone) continue;
      const s = scoreCandidate(log.contactName || '', log.phone);
      if (s > bestScore) {
        bestScore = s;
        best = log;
      }
    }
    if (best && bestScore >= 45) {
      return {
        name: best.contactName || best.phone,
        phone: best.phone,
        matchedFrom: 'call_log',
      };
    }
    return null;
  };

  const findInContacts = (): {
    name: string;
    phone: string;
    matchedFrom: 'contact';
  } | null => {
    let bestScore = 0;
    let best: ContactItem | null = null;
    for (const c of contacts) {
      if (!c.phone) continue;
      const s = scoreCandidate(c.name || '', c.phone, c.relation || '');
      if (s > bestScore) {
        bestScore = s;
        best = c;
      }
    }
    if (best && bestScore >= 45) {
      return {
        name: best.name,
        phone: best.phone,
        matchedFrom: 'contact',
      };
    }
    return null;
  };

  if (preferCallLog) {
    const fromLog = findInCallLogs();
    if (fromLog) return fromLog;
    const fromContacts = findInContacts();
    if (fromContacts) return fromContacts;
  } else {
    const fromContacts = findInContacts();
    if (fromContacts) return fromContacts;
    const fromLog = findInCallLogs();
    if (fromLog) return fromLog;
  }

  if (targetDigits.length >= 4) {
    return {
      name: cleanTarget,
      phone: sanitizeDigits(cleanTarget),
      matchedFrom: 'number',
    };
  }
  return null;
}

export function buildWhatsAppUrl(phoneDigits: string, message?: string): string {
  const textParam = message?.trim()
    ? `text=${encodeURIComponent(message.trim())}`
    : '';
  if (phoneDigits) {
    return textParam
      ? `https://wa.me/${phoneDigits}?${textParam}`
      : `https://wa.me/${phoneDigits}`;
  }
  return textParam ? `https://wa.me/?${textParam}` : 'https://wa.me/';
}

export function buildSmsUrl(phone: string, message?: string): string {
  const cleanPhone = sanitizeDigits(phone);
  const body = message?.trim() ? `?body=${encodeURIComponent(message.trim())}` : '';
  return `sms:${cleanPhone}${body}`;
}

export function buildMapsUrl(
  destination: string,
  origin?: string,
  mode?: 'driving' | 'walking' | 'transit'
): string {
  const dest = destination.trim();
  if (origin?.trim() || mode) {
    const params = new URLSearchParams({ api: '1', destination: dest });
    if (origin?.trim()) params.set('origin', origin.trim());
    if (mode) params.set('travelmode', mode);
    return `https://www.google.com/maps/dir/?${params.toString()}`;
  }
  const params = new URLSearchParams({ api: '1', query: dest });
  return `https://www.google.com/maps/search/?${params.toString()}`;
}

export function buildMediaUrl(
  platform: 'youtube' | 'spotify' | 'ytmusic',
  query: string
): string {
  const q = query.trim();
  if (platform === 'spotify') {
    return q
      ? `https://open.spotify.com/search/${encodeURIComponent(q)}`
      : 'https://open.spotify.com/';
  }
  if (platform === 'ytmusic') {
    return q
      ? `https://music.youtube.com/search?q=${encodeURIComponent(q)}`
      : 'https://music.youtube.com/';
  }
  return q
    ? `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`
    : 'https://www.youtube.com/';
}

const APP_ALIASES: Record<string, string> = {
  wa: 'whatsapp',
  'whats app': 'whatsapp',
  whatsapp: 'whatsapp',
  dialer: 'phone',
  call: 'phone',
  phone: 'phone',
  message: 'sms',
  messages: 'sms',
  sms: 'sms',
  tg: 'telegram',
  telegram: 'telegram',
  mail: 'gmail',
  email: 'gmail',
  gmail: 'gmail',
  maps: 'google_maps',
  map: 'google_maps',
  'google maps': 'google_maps',
  yt: 'youtube',
  youtube: 'youtube',
  spotify: 'spotify',
  ytmusic: 'yt_music',
  'yt music': 'yt_music',
  'youtube music': 'yt_music',
  calendar: 'google_calendar',
  'google calendar': 'google_calendar',
  tasks: 'google_tasks',
  'google tasks': 'google_tasks',
  drive: 'google_drive',
  'google drive': 'google_drive',
  photos: 'google_photos',
  'google photos': 'google_photos',
  gallery: 'google_photos',
  meet: 'google_meet',
  'google meet': 'google_meet',
  insta: 'instagram',
  instagram: 'instagram',
  x: 'x_twitter',
  twitter: 'x_twitter',
  linkedin: 'linkedin',
  amazon: 'amazon',
  flipkart: 'flipkart',
  zomato: 'zomato',
  uber: 'uber',
};

export function findConnectedApp(
  appNameOrId: string,
  apps: ConnectedAppConfig[]
): ConnectedAppConfig | null {
  const normalized = appNameOrId.trim().toLowerCase();
  if (!normalized) return null;
  const aliasId = APP_ALIASES[normalized];
  if (aliasId) {
    const byAlias = apps.find((a) => a.id === aliasId);
    if (byAlias) return byAlias;
  }
  return (
    apps.find(
      (a) =>
        a.id.toLowerCase() === normalized ||
        a.name.toLowerCase() === normalized ||
        a.name.toLowerCase().includes(normalized) ||
        normalized.includes(a.name.toLowerCase())
    ) || null
  );
}

export function buildAppLaunchUrl(
  app: ConnectedAppConfig,
  query?: string,
  overrideUrl?: string
): string {
  if (overrideUrl?.trim() && /^https?:\/\//i.test(overrideUrl.trim())) {
    return overrideUrl.trim();
  }
  const cleanQuery = query?.trim();
  if (cleanQuery && app.searchUrlTemplate) {
    return app.searchUrlTemplate.replace('{q}', encodeURIComponent(cleanQuery));
  }
  return app.launchUrl;
}

export function buildNativeProtocolUrl(
  app: ConnectedAppConfig,
  query?: string
): string | undefined {
  if (!app.nativeProtocolUrl) return undefined;
  const cleanQuery = query?.trim() || '';
  if (!cleanQuery) {
    if (app.id === 'whatsapp') return 'whatsapp://';
    if (app.id === 'phone') return 'tel:';
    if (app.id === 'sms') return 'sms:';
    if (app.id === 'telegram') return 'tg://';
    if (app.id === 'gmail') return 'mailto:';
    if (app.id === 'google_maps') return 'google.navigation:';
    if (app.id === 'youtube') return 'vnd.youtube://';
    if (app.id === 'spotify') return 'spotify:';
    if (app.id === 'x_twitter') return 'twitter://';
  }
  return app.nativeProtocolUrl.replace('{q}', encodeURIComponent(cleanQuery));
}

export function isDirectProtocolUrl(url: string): boolean {
  return /^(tel:|sms:|mailto:|intent:|whatsapp:|tg:|spotify:|vnd\.youtube:|instagram:|twitter:|linkedin:|uber:|google\.navigation:)/i.test(
    url
  );
}

export function triggerAppAnchor(url: string): boolean {
  if (!url) return false;
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    if (!isDirectProtocolUrl(url)) {
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
    } else if (typeof window !== 'undefined' && window.self !== window.top) {
      anchor.target = '_top';
    }
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    return true;
  } catch {
    return false;
  }
}

export async function shareViaSystemSheet(payload: {
  title?: string;
  text: string;
  url?: string;
}): Promise<'shared' | 'copied' | 'unsupported'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: payload.title,
        text: payload.text,
        url: payload.url,
      });
      return 'shared';
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        return 'shared';
      }
    }
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(payload.text);
      return 'copied';
    }
  } catch {
    // Ignore clipboard failure
  }
  return 'unsupported';
}
