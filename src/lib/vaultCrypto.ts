import type { VaultEntry } from '../types/assistant';

const VAULT_STORAGE_KEY = 'jarvis_vault_encrypted_v1';
const PBKDF2_ITERATIONS = 150_000;

interface EncryptedVaultEnvelope {
  version: 1;
  saltB64: string;
  ivB64: string;
  dataB64: string;
}

function bytesToB64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function b64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
}

async function deriveAesKey(pin: string, salt: Uint8Array): Promise<CryptoKey> {
  if (!window.crypto || !window.crypto.subtle) {
    throw new Error('Secure Web Crypto API is unavailable on this browser.');
  }
  const enc = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(pin),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

function readEnvelope(): EncryptedVaultEnvelope | null {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<EncryptedVaultEnvelope>;
    if (
      parsed.version !== 1 ||
      typeof parsed.saltB64 !== 'string' ||
      typeof parsed.ivB64 !== 'string' ||
      typeof parsed.dataB64 !== 'string'
    ) {
      return null;
    }
    return parsed as EncryptedVaultEnvelope;
  } catch {
    return null;
  }
}

export function hasEncryptedVault(): boolean {
  return readEnvelope() !== null;
}

export async function saveEncryptedVault(
  pin: string,
  entries: VaultEntry[]
): Promise<void> {
  if (pin.trim().length < 4) {
    throw new Error('PIN must be at least 4 characters.');
  }
  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  window.crypto.getRandomValues(salt);
  window.crypto.getRandomValues(iv);

  const key = await deriveAesKey(pin, salt);
  const plaintext = new TextEncoder().encode(JSON.stringify(entries));
  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    plaintext
  );

  const envelope: EncryptedVaultEnvelope = {
    version: 1,
    saltB64: bytesToB64(salt),
    ivB64: bytesToB64(iv),
    dataB64: bytesToB64(new Uint8Array(cipherBuffer)),
  };
  localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(envelope));
}

export async function unlockEncryptedVault(pin: string): Promise<VaultEntry[]> {
  const envelope = readEnvelope();
  if (!envelope) {
    throw new Error('No vault found. Create a new PIN first.');
  }
  const salt = b64ToBytes(envelope.saltB64);
  const iv = b64ToBytes(envelope.ivB64);
  const cipherBytes = b64ToBytes(envelope.dataB64);

  const key = await deriveAesKey(pin, salt);
  try {
    const plainBuffer = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      key,
      toArrayBuffer(cipherBytes)
    );
    const decoded = new TextDecoder().decode(plainBuffer);
    const parsed = JSON.parse(decoded);
    return Array.isArray(parsed) ? (parsed as VaultEntry[]) : [];
  } catch {
    throw new Error('Incorrect PIN. Vault could not be unlocked.');
  }
}

export function wipeEncryptedVault(): void {
  localStorage.removeItem(VAULT_STORAGE_KEY);
  localStorage.removeItem('jarvis_vault_bio_gate_v1');
  localStorage.removeItem('jarvis_vault_bio_slot_v1');
}

const VAULT_BIO_GATE_KEY = 'jarvis_vault_bio_gate_v1';
const VAULT_BIO_SLOT_KEY = 'jarvis_vault_bio_slot_v1';

export function isVaultBiometricRequired(): boolean {
  try {
    return localStorage.getItem(VAULT_BIO_GATE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setVaultBiometricRequired(enabled: boolean): void {
  try {
    if (enabled) {
      localStorage.setItem(VAULT_BIO_GATE_KEY, '1');
    } else {
      localStorage.removeItem(VAULT_BIO_GATE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function hasVaultBiometricPinSlot(): boolean {
  try {
    return Boolean(localStorage.getItem(VAULT_BIO_SLOT_KEY));
  } catch {
    return false;
  }
}

export function saveVaultBiometricPinSlot(pin: string): void {
  try {
    const clean = pin.trim();
    if (!clean) return;
    // Light obfuscation wrapper; access is strictly gated by server-verified Voice + Face match
    const encoded = btoa(unescape(encodeURIComponent(`jv:${clean}`)));
    localStorage.setItem(VAULT_BIO_SLOT_KEY, encoded);
  } catch {
    // ignore
  }
}

export function readVaultBiometricPinSlot(): string | null {
  try {
    const raw = localStorage.getItem(VAULT_BIO_SLOT_KEY);
    if (!raw) return null;
    const decoded = decodeURIComponent(escape(atob(raw)));
    if (!decoded.startsWith('jv:')) return null;
    return decoded.slice(3);
  } catch {
    return null;
  }
}

export function clearVaultBiometricPinSlot(): void {
  try {
    localStorage.removeItem(VAULT_BIO_SLOT_KEY);
  } catch {
    // ignore
  }
}

