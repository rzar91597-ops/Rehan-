import { apiFetch } from './apiBase';
import { DEFAULT_SYSTEM_PERMISSIONS, mergeDefaultPermissions } from './permissions';
import { clearCachedAccessToken } from './googleAuth';
import type {
  AiRepairAdvice,
  Conversation,
  DiagnosticCheckItem,
  ExternalBridgeConfig,
  SelfHealIncident,
  SelfHealRepairActionId,
  ServerHealthSnapshot,
  SystemPermissionPolicy,
  UserProfile,
} from '../types/assistant';

const INCIDENTS_STORAGE_KEY = 'jarvis_incidents_v1';
const MAX_INCIDENTS = 30;

const ARRAY_STORAGE_KEYS = [
  'saathi_memories',
  'saathi_tasks',
  'saathi_notes',
  'saathi_conversations',
  'jarvis_contacts_v1',
  'jarvis_call_logs_v1',
  'jarvis_connected_apps_v1',
  'jarvis_smart_devices_v1',
  'jarvis_smart_routines_v1',
  'jarvis_system_permissions_v1',
  'jarvis_permission_audit_v1',
  'jarvis_vision_scans_v1',
] as const;

const OBJECT_STORAGE_KEYS = [
  'jarvis_profile_v2',
  'jarvis_iot_hub_v1',
  'jarvis_external_bridge_v1',
] as const;

const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

type IncidentListener = (incidents: SelfHealIncident[]) => void;
const incidentListeners = new Set<IncidentListener>();

export function sanitizeDiagnosticText(input: string, maxLen = 400): string {
  return String(input || '')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/AIza[0-9A-Za-z_-]{16,}/g, '[API_KEY_REDACTED]')
    .replace(/\bsk-[A-Za-z0-9_-]{12,}/g, '[SECRET_REDACTED]')
    .replace(/ya29\.[A-Za-z0-9._-]+/g, '[OAUTH_TOKEN_REDACTED]')
    .trim()
    .slice(0, maxLen);
}

export function getJarvisIncidents(): SelfHealIncident[] {
  try {
    const raw = window.localStorage.getItem(INCIDENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SelfHealIncident[]) : [];
  } catch {
    return [];
  }
}

function saveJarvisIncidents(list: SelfHealIncident[]): void {
  try {
    window.localStorage.setItem(
      INCIDENTS_STORAGE_KEY,
      JSON.stringify(list.slice(0, MAX_INCIDENTS))
    );
  } catch {
    // Ignore storage quota errors while logging incidents
  }
  for (const listener of incidentListeners) {
    try {
      listener(list);
    } catch {
      // Never allow listener errors to cascade
    }
  }
}

export function subscribeSelfHealIncidents(listener: IncidentListener): () => void {
  incidentListeners.add(listener);
  return () => {
    incidentListeners.delete(listener);
  };
}

export function recordJarvisIncident(input: {
  source: SelfHealIncident['source'];
  message: string;
  detail?: string;
}): SelfHealIncident {
  const cleanMsg = sanitizeDiagnosticText(input.message || 'Unknown error', 240);
  const cleanDetail = input.detail
    ? sanitizeDiagnosticText(input.detail, 400)
    : undefined;
  const existing = getJarvisIncidents();

  // Deduplicate identical unresolved messages within the last 10 seconds
  const now = Date.now();
  const duplicate = existing.find(
    (item) =>
      !item.resolved &&
      item.source === input.source &&
      item.message === cleanMsg &&
      now - item.timestamp < 10_000
  );
  if (duplicate) return duplicate;

  const entry: SelfHealIncident = {
    id:
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${now}_${Math.random().toString(36).slice(2, 8)}`,
    timestamp: now,
    source: input.source,
    message: cleanMsg,
    detail: cleanDetail,
    resolved: false,
  };

  saveJarvisIncidents([entry, ...existing].slice(0, MAX_INCIDENTS));
  return entry;
}

export function markAllIncidentsResolved(fixApplied: string): void {
  const existing = getJarvisIncidents();
  if (existing.length === 0) return;
  const cleanFix = sanitizeDiagnosticText(fixApplied, 160);
  const updated = existing.map((item) =>
    item.resolved ? item : { ...item, resolved: true, fixApplied: cleanFix }
  );
  saveJarvisIncidents(updated);
}

export function clearJarvisIncidents(): void {
  saveJarvisIncidents([]);
}

export function installGlobalErrorWatchers(): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleError = (event: ErrorEvent) => {
    const msg = String(event.message || event.error?.message || '');
    if (!msg) return;
    if (
      msg.includes('ResizeObserver loop') ||
      msg.toLowerCase().includes('websocket') && msg.toLowerCase().includes('hmr')
    ) {
      return;
    }
    recordJarvisIncident({
      source: 'runtime',
      message: msg,
      detail: event.filename
        ? `${event.filename.split('/').pop() || 'script'}:${event.lineno || 0}`
        : undefined,
    });
  };

  const handleRejection = (event: PromiseRejectionEvent) => {
    const reason = event.reason;
    const msg =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
          ? reason
          : 'Unhandled async error';
    if (!msg || msg.includes('AbortError')) return;
    recordJarvisIncident({
      source: 'runtime',
      message: msg,
    });
  };

  window.addEventListener('error', handleError);
  window.addEventListener('unhandledrejection', handleRejection);
  return () => {
    window.removeEventListener('error', handleError);
    window.removeEventListener('unhandledrejection', handleRejection);
  };
}

export function clearStuckStreamsFromConversations(
  conversations: Conversation[],
  forceAll = true
): { cleaned: Conversation[]; fixedMessages: number } {
  const now = Date.now();
  let fixedMessages = 0;

  const cleaned = conversations.map((conv) => {
    let convChanged = false;
    const nextMessages = conv.messages.map((msg) => {
      const ageMs = now - (msg.createdAt || now);
      const isStuckStream = Boolean(msg.isStreaming) && (forceAll || ageMs > 45_000);
      const isStuckPhoto = Boolean(msg.photosLoading) && (forceAll || ageMs > 45_000);
      const hasStuckGraphic =
        Array.isArray(msg.generatedImages) &&
        msg.generatedImages.some((g) => Boolean(g.isLoading) && (forceAll || ageMs > 45_000));
      const hasStuckSong =
        Array.isArray(msg.generatedSongs) &&
        msg.generatedSongs.some((s) => Boolean(s.isLoading) && (forceAll || ageMs > 45_000));

      if (!isStuckStream && !isStuckPhoto && !hasStuckGraphic && !hasStuckSong) {
        return msg;
      }

      convChanged = true;
      fixedMessages += 1;
      return {
        ...msg,
        isStreaming: false,
        photosLoading: false,
        content:
          msg.content ||
          (isStuckStream
            ? 'Previous response was interrupted and auto-recovered by Jarvis Self-Heal.'
            : msg.content),
        generatedImages: msg.generatedImages?.map((g) =>
          g.isLoading
            ? {
                ...g,
                isLoading: false,
                error: g.error || 'Generation interrupted — auto-recovered.',
              }
            : g
        ),
        generatedSongs: msg.generatedSongs?.map((s) =>
          s.isLoading
            ? {
                ...s,
                isLoading: false,
                error: s.error || 'Song generation interrupted — auto-recovered.',
              }
            : s
        ),
      };
    });

    return convChanged ? { ...conv, messages: nextMessages } : conv;
  });

  return { cleaned, fixedMessages };
}

export function repairStorageIntegritySync(): {
  fixedKeys: string[];
  actionsTaken: string[];
} {
  const fixedKeys: string[] = [];
  const actionsTaken: string[] = [];
  if (typeof window === 'undefined') {
    return { fixedKeys, actionsTaken };
  }

  for (const key of ARRAY_STORAGE_KEYS) {
    const raw = window.localStorage.getItem(key);
    if (raw === null) continue;
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        window.localStorage.setItem(key, JSON.stringify([]));
        fixedKeys.push(key);
        actionsTaken.push(`Normalized non-array storage slice "${key}"`);
      } else if (key === 'saathi_conversations') {
        const { cleaned, fixedMessages } = clearStuckStreamsFromConversations(
          parsed as Conversation[],
          true
        );
        if (fixedMessages > 0) {
          window.localStorage.setItem(key, JSON.stringify(cleaned));
          actionsTaken.push(
            `Recovered ${fixedMessages} stuck chat/image stream(s) in storage`
          );
        }
      }
    } catch {
      window.localStorage.setItem(key, JSON.stringify([]));
      fixedKeys.push(key);
      actionsTaken.push(`Recovered corrupted JSON slice "${key}"`);
    }
  }

  for (const key of OBJECT_STORAGE_KEYS) {
    const raw = window.localStorage.getItem(key);
    if (raw === null) continue;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        window.localStorage.removeItem(key);
        fixedKeys.push(key);
        actionsTaken.push(`Reset malformed settings slice "${key}"`);
      } else if (key === 'jarvis_profile_v2') {
        const prof = parsed as Partial<UserProfile>;
        let changed = false;
        if (prof.voiceLockEnabled && !prof.ownerVoicePrint?.audioBase64) {
          prof.voiceLockEnabled = false;
          changed = true;
          actionsTaken.push('Disabled orphaned Voice Lock (missing voiceprint)');
        }
        if (prof.voiceName && !ALLOWED_VOICES.has(prof.voiceName)) {
          prof.voiceName = 'Charon';
          changed = true;
          actionsTaken.push('Reset unsupported voice preset to Charon');
        }
        if (changed) {
          window.localStorage.setItem(key, JSON.stringify(prof));
        }
      }
    } catch {
      window.localStorage.removeItem(key);
      fixedKeys.push(key);
      actionsTaken.push(`Removed corrupted settings slice "${key}"`);
    }
  }

  const themeRaw = window.localStorage.getItem('jarvis_theme_v2');
  if (themeRaw !== null) {
    try {
      const parsedTheme = JSON.parse(themeRaw);
      if (parsedTheme !== 'light' && parsedTheme !== 'dark') {
        window.localStorage.setItem('jarvis_theme_v2', JSON.stringify('dark'));
        fixedKeys.push('jarvis_theme_v2');
        actionsTaken.push('Restored valid dark/light theme preference');
      }
    } catch {
      window.localStorage.setItem('jarvis_theme_v2', JSON.stringify('dark'));
      fixedKeys.push('jarvis_theme_v2');
      actionsTaken.push('Recovered corrupted theme preference');
    }
  }

  return { fixedKeys, actionsTaken };
}

export function runClientDiagnostics(context?: {
  conversations?: Conversation[];
  isGenerating?: boolean;
  profile?: UserProfile;
  systemPermissions?: SystemPermissionPolicy[];
  externalBridge?: ExternalBridgeConfig;
  voiceStatus?: string;
  voiceError?: string | null;
}): DiagnosticCheckItem[] {
  const checks: DiagnosticCheckItem[] = [];

  // 1. Storage JSON Integrity
  const corruptKeys: string[] = [];
  if (typeof window !== 'undefined') {
    for (const key of ARRAY_STORAGE_KEYS) {
      const raw = window.localStorage.getItem(key);
      if (raw === null) continue;
      try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) corruptKeys.push(key);
      } catch {
        corruptKeys.push(key);
      }
    }
    for (const key of OBJECT_STORAGE_KEYS) {
      const raw = window.localStorage.getItem(key);
      if (raw === null) continue;
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          corruptKeys.push(key);
        }
      } catch {
        corruptKeys.push(key);
      }
    }
    const themeRaw = window.localStorage.getItem('jarvis_theme_v2');
    if (themeRaw !== null) {
      try {
        const themeParsed = JSON.parse(themeRaw);
        if (themeParsed !== 'light' && themeParsed !== 'dark') {
          corruptKeys.push('jarvis_theme_v2');
        }
      } catch {
        corruptKeys.push('jarvis_theme_v2');
      }
    }
  }

  checks.push({
    id: 'storage_integrity',
    label: 'Local State & Storage Integrity',
    category: 'storage',
    status: corruptKeys.length > 0 ? 'fail' : 'pass',
    detail:
      corruptKeys.length > 0
        ? `Detected corrupted storage slice(s): ${corruptKeys.join(', ')}`
        : 'All 16 local workspace slices parsed cleanly.',
    autoFixable: corruptKeys.length > 0,
    actionId: corruptKeys.length > 0 ? 'repair_storage' : undefined,
  });

  // 2. Chat Stream / Stuck Loading Check
  const conversations = context?.conversations || [];
  let stuckCount = 0;
  const now = Date.now();
  for (const conv of conversations) {
    for (const msg of conv.messages) {
      const stale = now - (msg.createdAt || now) > 45_000 || !context?.isGenerating;
      if (
        stale &&
        (msg.isStreaming ||
          msg.photosLoading ||
          msg.generatedImages?.some((g) => g.isLoading) ||
          msg.generatedSongs?.some((s) => s.isLoading))
      ) {
        stuckCount += 1;
      }
    }
  }

  checks.push({
    id: 'chat_streams',
    label: 'Chat & Media Stream State',
    category: 'chat',
    status: stuckCount > 0 ? 'warn' : 'pass',
    detail:
      stuckCount > 0
        ? `${stuckCount} message(s) stuck in streaming/loading state.`
        : 'No hung chat streams or orphaned loading cards.',
    autoFixable: stuckCount > 0,
    actionId: stuckCount > 0 ? 'clear_stuck_streams' : undefined,
  });

  // 3. Voice Lock & Audio Pipeline Consistency
  const profile = context?.profile;
  const orphanedVoiceLock = Boolean(
    profile?.voiceLockEnabled && !profile?.ownerVoicePrint?.audioBase64
  );
  const badVoiceName = Boolean(
    profile?.voiceName && !ALLOWED_VOICES.has(profile.voiceName)
  );
  const voiceErrored = context?.voiceStatus === 'error' || Boolean(context?.voiceError);

  if (orphanedVoiceLock || badVoiceName) {
    checks.push({
      id: 'voice_lock_config',
      label: 'Voice Lock & Persona Config',
      category: 'voice',
      status: 'warn',
      detail: orphanedVoiceLock
        ? 'Voice Lock is ON without an enrolled owner voiceprint (can block mic/live commands).'
        : 'Unsupported voice preset selected in profile.',
      autoFixable: true,
      actionId: 'fix_voicelock_mismatch',
    });
  } else {
    checks.push({
      id: 'voice_lock_config',
      label: 'Voice Lock & Persona Config',
      category: 'voice',
      status: 'pass',
      detail: profile?.voiceLockEnabled
        ? 'Biometric Voice Lock armed with valid owner voiceprint.'
        : 'Voice profile and speaker preset are consistent.',
      autoFixable: false,
    });
  }

  const micApiAvailable =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function');

  checks.push({
    id: 'voice_engine',
    label: 'Live Voice & Audio Pipeline',
    category: 'voice',
    status: voiceErrored ? 'fail' : !micApiAvailable ? 'warn' : 'pass',
    detail: voiceErrored
      ? context?.voiceError || 'Live Voice link is in an error state.'
      : !micApiAvailable
        ? 'Browser mediaDevices API unavailable in current context.'
        : `Live Voice status: ${context?.voiceStatus || 'standby'}. Audio capture ready.`,
    autoFixable: voiceErrored,
    actionId: voiceErrored ? 'reset_voice_session' : undefined,
  });

  // 4. Permissions Governance Check
  const perms = context?.systemPermissions || [];
  const missingPolicies = perms.length < DEFAULT_SYSTEM_PERMISSIONS.length;
  const internalControlDenied = perms.some(
    (p) => p.id === 'internal_app_control' && p.accessLevel === 'deny'
  );
  checks.push({
    id: 'permissions_integrity',
    label: 'System Permission Policies',
    category: 'permissions',
    status: missingPolicies || internalControlDenied ? 'warn' : 'pass',
    detail: missingPolicies
      ? 'Some system permission policies are missing and should be resynced.'
      : internalControlDenied
        ? 'Internal App Control is set to Deny (blocks Jarvis UI & self-repair commands).'
        : `${perms.length || DEFAULT_SYSTEM_PERMISSIONS.length} permission policies loaded cleanly.`,
    autoFixable: missingPolicies || internalControlDenied,
    actionId: missingPolicies || internalControlDenied ? 'reset_permissions_defaults' : undefined,
  });

  // 5. External Bridge Check (only if enabled)
  if (context?.externalBridge?.enabled) {
    const mode = context.externalBridge.pairingMode || 'cloud_pair';
    if (mode === 'cloud_pair') {
      const pairedOnline = Boolean(
        context.externalBridge.connected && context.externalBridge.pairId
      );
      checks.push({
        id: 'external_bridge',
        label: 'External OS App Bridge (Cloud Pair)',
        category: 'bridge',
        status: pairedOnline ? 'pass' : 'warn',
        detail: pairedOnline
          ? context.externalBridge.lastStatus ||
            `Paired with ${context.externalBridge.pairedDeviceName || 'Device'}.`
          : 'Cloud Pair enabled — generate or enter a Pair Code in Apps tab to pair device.',
        autoFixable: pairedOnline,
        actionId: pairedOnline ? 'test_external_bridge' : undefined,
      });
    } else {
      const missingUrl = !context.externalBridge.endpointUrl?.trim();
      checks.push({
        id: 'external_bridge',
        label: 'External OS App Bridge (Local/Tunnel)',
        category: 'bridge',
        status: missingUrl
          ? 'fail'
          : context.externalBridge.connected === false
            ? 'warn'
            : 'pass',
        detail: missingUrl
          ? 'Local/Tunnel Bridge is enabled without an endpoint URL.'
          : context.externalBridge.lastStatus ||
            `Configured for ${context.externalBridge.targetOs}.`,
        autoFixable: !missingUrl,
        actionId: !missingUrl ? 'test_external_bridge' : undefined,
      });
    }
  }

  return checks;
}

export async function fetchServerHealth(
  probeModels = false
): Promise<ServerHealthSnapshot> {
  try {
    const res = await apiFetch(
      `/api/system/health${probeModels ? '?probe=1' : ''}`,
      { cache: 'no-store' }
    );
    const data = (await res.json()) as ServerHealthSnapshot;
    if (!res.ok) {
      return {
        ...data,
        ok: false,
        checkedAt: Date.now(),
        error: data.error || `Server health returned HTTP ${res.status}`,
      };
    }
    return data;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to reach Jarvis backend server.';
    recordJarvisIncident({
      source: 'api',
      message: `Health check failed: ${message}`,
    });
    return {
      ok: false,
      checkedAt: Date.now(),
      geminiConfigured: false,
      nodeVersion: 'unknown',
      uptimeSec: 0,
      memoryMb: 0,
      wsLiveReady: false,
      googleClientConfigured: false,
      error: message,
    };
  }
}

export async function requestAiSelfDiagnosis(payload: {
  incidents: SelfHealIncident[];
  checks: DiagnosticCheckItem[];
  symptom?: string;
  languageMode?: string;
  serverHealth?: ServerHealthSnapshot | null;
}): Promise<AiRepairAdvice> {
  const sanitizedPayload = {
    symptom: payload.symptom ? sanitizeDiagnosticText(payload.symptom, 300) : undefined,
    languageMode: payload.languageMode || 'auto',
    incidents: payload.incidents.slice(0, 10).map((inc) => ({
      source: inc.source,
      message: sanitizeDiagnosticText(inc.message, 200),
      detail: inc.detail ? sanitizeDiagnosticText(inc.detail, 200) : undefined,
      resolved: inc.resolved,
    })),
    checks: payload.checks.map((c) => ({
      id: c.id,
      category: c.category,
      status: c.status,
      detail: sanitizeDiagnosticText(c.detail, 200),
      actionId: c.actionId,
    })),
    serverHealth: payload.serverHealth
      ? {
          ok: payload.serverHealth.ok,
          geminiConfigured: payload.serverHealth.geminiConfigured,
          wsLiveReady: payload.serverHealth.wsLiveReady,
          modelProbe: payload.serverHealth.modelProbe,
          error: payload.serverHealth.error,
        }
      : undefined,
  };

  const res = await apiFetch('/api/system/self-heal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(sanitizedPayload),
  });

  const data = (await res.json()) as AiRepairAdvice & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Self-heal advisor returned HTTP ${res.status}`);
  }
  return data;
}

export async function applyClientSelfRepairs(
  actionIds: SelfHealRepairActionId[] | 'all',
  callbacks: {
    getConversations: () => Conversation[];
    setConversations: (next: Conversation[]) => void;
    getProfile: () => UserProfile;
    setProfile: (updater: (prev: UserProfile) => UserProfile) => void;
    getPermissions: () => SystemPermissionPolicy[];
    setPermissions: (next: SystemPermissionPolicy[]) => void;
    onResetVoiceSession?: () => void;
    onTestExternalBridge?: () => Promise<string | void>;
  }
): Promise<{
  fixedCount: number;
  actionsTaken: string[];
}> {
  const actionsTaken: string[] = [];
  let fixedCount = 0;

  const shouldRun = (id: SelfHealRepairActionId) =>
    actionIds === 'all' || actionIds.includes(id);

  if (shouldRun('repair_storage')) {
    const res = repairStorageIntegritySync();
    if (res.actionsTaken.length > 0) {
      actionsTaken.push(...res.actionsTaken);
      fixedCount += res.actionsTaken.length;
    }
  }

  if (shouldRun('clear_stuck_streams')) {
    const current = callbacks.getConversations();
    const { cleaned, fixedMessages } = clearStuckStreamsFromConversations(current, true);
    if (fixedMessages > 0) {
      callbacks.setConversations(cleaned);
      actionsTaken.push(`Cleared ${fixedMessages} stuck chat/media loading state(s)`);
      fixedCount += fixedMessages;
    }
  }

  if (shouldRun('fix_voicelock_mismatch')) {
    const prof = callbacks.getProfile();
    const updates: Partial<UserProfile> = {};
    if (prof.voiceLockEnabled && !prof.ownerVoicePrint?.audioBase64) {
      updates.voiceLockEnabled = false;
      actionsTaken.push('Turned off Voice Lock because no owner voiceprint is enrolled');
      fixedCount += 1;
    }
    if (prof.voiceName && !ALLOWED_VOICES.has(prof.voiceName)) {
      updates.voiceName = 'Charon';
      actionsTaken.push('Restored valid Charon voice preset');
      fixedCount += 1;
    }
    if (Object.keys(updates).length > 0) {
      callbacks.setProfile((prev) => ({ ...prev, ...updates }));
    }
  }

  if (shouldRun('reset_permissions_defaults')) {
    const currentPerms = callbacks.getPermissions();
    const merged = mergeDefaultPermissions(currentPerms).map((p) =>
      p.id === 'internal_app_control' && p.accessLevel === 'deny'
        ? { ...p, accessLevel: 'allow' as const }
        : p
    );
    callbacks.setPermissions(merged);
    actionsTaken.push('Resynced system permission defaults (kept Internal App Control enabled)');
    fixedCount += 1;
  }

  if (shouldRun('clear_google_token')) {
    clearCachedAccessToken();
    actionsTaken.push('Cleared cached Google OAuth session token for clean re-auth');
    fixedCount += 1;
  }

  if (shouldRun('reset_voice_session')) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        await ctx.close();
      }
    } catch {
      // Ignore temporary AudioContext probe error
    }
    callbacks.onResetVoiceSession?.();
    actionsTaken.push('Triggered Live Voice WebSocket & audio session recovery');
    fixedCount += 1;
  }

  if (shouldRun('test_external_bridge') && callbacks.onTestExternalBridge) {
    const msg = await callbacks.onTestExternalBridge();
    actionsTaken.push(msg ? `External Bridge check: ${msg}` : 'Tested External Bridge connectivity');
    fixedCount += 1;
  }

  if (fixedCount > 0) {
    markAllIncidentsResolved(actionsTaken.join(' | '));
  }

  return { fixedCount, actionsTaken };
}
