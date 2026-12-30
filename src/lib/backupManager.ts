export const BACKUP_META_KEY = 'jarvis_auto_backup_meta_v1';
export const BACKUP_SNAPSHOT_KEY = 'jarvis_auto_backup_snapshot_v1';
export const AUTO_BACKUP_ENABLED_KEY = 'jarvis_auto_backup_enabled_v1';
export const AUTO_CLOUD_SYNC_ENABLED_KEY = 'jarvis_auto_cloud_sync_enabled_v1';

// Every localStorage key belonging to the user's Jarvis workspace (excluding ephemeral caches & biometrics if oversized)
const BACKUP_KEY_PREFIXES = ['jarvis_', 'saathi_'];
const EXCLUDED_KEYS = new Set<string>([
  BACKUP_SNAPSHOT_KEY,
  BACKUP_META_KEY,
]);

export interface BackupMeta {
  lastBackupAt: number;
  keyCount: number;
  sizeBytes: number;
}

export interface JarvisFullBackupFile {
  format: 'jarvis-full-backup-v1';
  owner: 'Rehan';
  exportedAt: number;
  keyCount: number;
  data: Record<string, string>;
}

export function collectAllJarvisLocalData(): Record<string, string> {
  const data: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || EXCLUDED_KEYS.has(k)) continue;
      if (BACKUP_KEY_PREFIXES.some((p) => k.startsWith(p))) {
        const val = localStorage.getItem(k);
        if (typeof val === 'string') {
          data[k] = val;
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return data;
}

export function createBackupFilePayload(): JarvisFullBackupFile {
  const data = collectAllJarvisLocalData();
  return {
    format: 'jarvis-full-backup-v1',
    owner: 'Rehan',
    exportedAt: Date.now(),
    keyCount: Object.keys(data).length,
    data,
  };
}

export function downloadFullBackupJson(): BackupMeta {
  const payload = createBackupFilePayload();
  const raw = JSON.stringify(payload, null, 2);
  const blob = new Blob([raw], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const a = document.createElement('a');
  a.href = url;
  a.download = `jarvis-rehan-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);

  const meta: BackupMeta = {
    lastBackupAt: Date.now(),
    keyCount: payload.keyCount,
    sizeBytes: raw.length,
  };
  try {
    localStorage.setItem(BACKUP_META_KEY, JSON.stringify(meta));
  } catch {
    // ignore
  }
  return meta;
}

export function saveRollingLocalSnapshot(): BackupMeta | null {
  try {
    const payload = createBackupFilePayload();
    const raw = JSON.stringify(payload);
    // Keep rolling snapshot safe under ~1.8 MB to avoid blowing localStorage 5MB quota
    if (raw.length > 1_800_000) {
      // Strip heavy media keys from auto-snapshot only
      const trimmed: Record<string, string> = {};
      for (const [k, v] of Object.entries(payload.data)) {
        if (v.length < 250_000) trimmed[k] = v;
      }
      const trimmedRaw = JSON.stringify({ ...payload, data: trimmed, keyCount: Object.keys(trimmed).length });
      if (trimmedRaw.length > 1_800_000) return null;
      localStorage.setItem(BACKUP_SNAPSHOT_KEY, trimmedRaw);
      const meta: BackupMeta = {
        lastBackupAt: Date.now(),
        keyCount: Object.keys(trimmed).length,
        sizeBytes: trimmedRaw.length,
      };
      localStorage.setItem(BACKUP_META_KEY, JSON.stringify(meta));
      return meta;
    }
    localStorage.setItem(BACKUP_SNAPSHOT_KEY, raw);
    const meta: BackupMeta = {
      lastBackupAt: Date.now(),
      keyCount: payload.keyCount,
      sizeBytes: raw.length,
    };
    localStorage.setItem(BACKUP_META_KEY, JSON.stringify(meta));
    return meta;
  } catch {
    return null;
  }
}

export function getLastBackupMeta(): BackupMeta | null {
  try {
    const raw = localStorage.getItem(BACKUP_META_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as BackupMeta;
  } catch {
    return null;
  }
}

export function restoreFromBackupJsonText(jsonText: string): {
  ok: boolean;
  restoredKeys: number;
  error?: string;
} {
  try {
    const parsed = JSON.parse(jsonText) as Partial<JarvisFullBackupFile>;
    if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object') {
      return { ok: false, restoredKeys: 0, error: 'Invalid backup file format.' };
    }
    let count = 0;
    for (const [k, v] of Object.entries(parsed.data)) {
      if (
        typeof k === 'string' &&
        typeof v === 'string' &&
        BACKUP_KEY_PREFIXES.some((p) => k.startsWith(p)) &&
        !EXCLUDED_KEYS.has(k)
      ) {
        localStorage.setItem(k, v);
        count += 1;
      }
    }
    if (count === 0) {
      return { ok: false, restoredKeys: 0, error: 'No Jarvis data keys found in backup.' };
    }
    return { ok: true, restoredKeys: count };
  } catch (err) {
    return {
      ok: false,
      restoredKeys: 0,
      error: err instanceof Error ? err.message : 'Could not read backup JSON.',
    };
  }
}

export function restoreFromRollingSnapshot(): {
  ok: boolean;
  restoredKeys: number;
  error?: string;
} {
  try {
    const raw = localStorage.getItem(BACKUP_SNAPSHOT_KEY);
    if (!raw) {
      return { ok: false, restoredKeys: 0, error: 'No auto-backup snapshot saved yet.' };
    }
    return restoreFromBackupJsonText(raw);
  } catch {
    return { ok: false, restoredKeys: 0, error: 'Failed to read auto-backup snapshot.' };
  }
}

export function isAutoBackupEnabled(): boolean {
  try {
    return localStorage.getItem(AUTO_BACKUP_ENABLED_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setAutoBackupEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_BACKUP_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export function isAutoCloudSyncEnabled(): boolean {
  try {
    return localStorage.getItem(AUTO_CLOUD_SYNC_ENABLED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setAutoCloudSyncEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_CLOUD_SYNC_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}
