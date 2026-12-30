import type { ViewMode } from '../types/assistant';

export const SECURITY_CONFIG_KEY = 'jarvis_security_lock_v1';
export const ENCRYPTED_VAULT_KEY = 'jarvis_encrypted_vault_v1';

export type AutoLockMinutes = 0 | 1 | 5 | 15;

export interface SecurityLockConfig {
  enabled: boolean;
  pinLength: 4 | 6;
  masterSalt: string;
  masterHash: string;
  panicSalt?: string;
  panicHash?: string;
  voiceUnlockEnabled: boolean;
  autoLockMinutes: AutoLockMinutes;
  protectedViews: ViewMode[];
  lockChatInDecoy: boolean;
  failedAttempts: number;
  lockoutUntilMs: number;
}

export type VaultCategory = 'login' | 'wifi' | 'bank' | 'id' | 'other';

export interface VaultEntry {
  id: string;
  title: string;
  category: VaultCategory;
  username: string;
  secret: string;
  url?: string;
  notes?: string;
  updatedAt: number;
}

export interface EncryptedVaultBlob {
  v: 1;
  salt: string;
  iv: string;
  data: string;
}

const DEFAULT_PROTECTED_VIEWS: ViewMode[] = [
  'hisab',
  'memory',
  'docs',
  'contractor',
];

export const DEFAULT_SECURITY_CONFIG: SecurityLockConfig = {
  enabled: false,
  pinLength: 4,
  masterSalt: '',
  masterHash: '',
  voiceUnlockEnabled: true,
  autoLockMinutes: 5,
  protectedViews: DEFAULT_PROTECTED_VIEWS,
  lockChatInDecoy: true,
  failedAttempts: 0,
  lockoutUntilMs: 0,
};

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/[^0-9a-f]/gi, '');
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function isWebCryptoAvailable(): boolean {
  return typeof window !== 'undefined' && Boolean(window.crypto?.subtle);
}

export function generateSaltHex(len = 16): string {
  const buf = new Uint8Array(len);
  window.crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

export async function hashPin(pin: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBytes = hexToBytes(saltHex);
  const bits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer.slice(
        saltBytes.byteOffset,
        saltBytes.byteOffset + saltBytes.byteLength
      ) as ArrayBuffer,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

export async function verifyPinAgainstConfig(
  pin: string,
  config: SecurityLockConfig
): Promise<'master' | 'decoy' | 'invalid'> {
  if (!config.enabled || !config.masterHash || !config.masterSalt) return 'invalid';
  const masterAttempt = await hashPin(pin, config.masterSalt);
  if (constantTimeHexEqual(masterAttempt, config.masterHash)) {
    return 'master';
  }
  if (config.panicHash && config.panicSalt) {
    const panicAttempt = await hashPin(pin, config.panicSalt);
    if (constantTimeHexEqual(panicAttempt, config.panicHash)) {
      return 'decoy';
    }
  }
  return 'invalid';
}

async function deriveVaultKey(pin: string, saltBytes: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(pin),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return await window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer.slice(
        saltBytes.byteOffset,
        saltBytes.byteOffset + saltBytes.byteLength
      ) as ArrayBuffer,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptVaultEntries(
  entries: VaultEntry[],
  masterPin: string
): Promise<EncryptedVaultBlob> {
  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  window.crypto.getRandomValues(salt);
  window.crypto.getRandomValues(iv);
  const key = await deriveVaultKey(masterPin, salt);
  const enc = new TextEncoder();
  const plaintext = enc.encode(JSON.stringify(entries));
  const cipher = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plaintext
  );
  return {
    v: 1,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    data: bytesToBase64(new Uint8Array(cipher)),
  };
}

export async function decryptVaultEntries(
  blob: EncryptedVaultBlob,
  masterPin: string
): Promise<VaultEntry[]> {
  const salt = base64ToBytes(blob.salt);
  const iv = base64ToBytes(blob.iv);
  const cipher = base64ToBytes(blob.data);
  const key = await deriveVaultKey(masterPin, salt);
  const plainBuf = await window.crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: iv.buffer.slice(iv.byteOffset, iv.byteOffset + iv.byteLength) as ArrayBuffer,
    },
    key,
    cipher.buffer.slice(cipher.byteOffset, cipher.byteOffset + cipher.byteLength) as ArrayBuffer
  );
  const dec = new TextDecoder();
  const parsed = JSON.parse(dec.decode(plainBuf));
  return Array.isArray(parsed) ? (parsed as VaultEntry[]) : [];
}

export function loadSecurityConfig(): SecurityLockConfig {
  try {
    const raw = localStorage.getItem(SECURITY_CONFIG_KEY);
    if (!raw) return DEFAULT_SECURITY_CONFIG;
    const parsed = JSON.parse(raw) as Partial<SecurityLockConfig>;
    return {
      ...DEFAULT_SECURITY_CONFIG,
      ...parsed,
      protectedViews: Array.isArray(parsed.protectedViews)
        ? parsed.protectedViews
        : DEFAULT_PROTECTED_VIEWS,
    };
  } catch {
    return DEFAULT_SECURITY_CONFIG;
  }
}

export function saveSecurityConfig(config: SecurityLockConfig): void {
  try {
    localStorage.setItem(SECURITY_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function loadEncryptedVaultBlob(): EncryptedVaultBlob | null {
  try {
    const raw = localStorage.getItem(ENCRYPTED_VAULT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as EncryptedVaultBlob;
    if (parsed && parsed.v === 1 && parsed.salt && parsed.iv && parsed.data) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveEncryptedVaultBlob(blob: EncryptedVaultBlob): void {
  try {
    localStorage.setItem(ENCRYPTED_VAULT_KEY, JSON.stringify(blob));
  } catch {
    // ignore storage errors
  }
}

export function clearEncryptedVault(): void {
  try {
    localStorage.removeItem(ENCRYPTED_VAULT_KEY);
  } catch {
    // ignore
  }
}

export function generateStrongPassword(length = 16): string {
  const chars =
    'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*_-+=';
  const buf = new Uint8Array(length);
  window.crypto.getRandomValues(buf);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[buf[i] % chars.length];
  }
  return out;
}
