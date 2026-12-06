import { apiFetch } from './apiBase';
import type {
  ExternalBridgeConfig,
  ExternalBridgeOs,
  ExternalBridgeSecrets,
} from '../types/assistant';

export const DEFAULT_EXTERNAL_BRIDGE_CONFIG: ExternalBridgeConfig = {
  enabled: false,
  endpointUrl: 'http://127.0.0.1:4789',
  targetOs: 'windows',
  connected: false,
};

export interface ExternalCommandPayload {
  action: 'open_app' | 'close_app' | 'click_xy' | 'type_text' | 'press_key' | 'scroll' | 'open_url';
  appName?: string;
  xPct?: number;
  yPct?: number;
  text?: string;
  key?: string;
  direction?: 'up' | 'down' | 'left' | 'right';
}

export interface ExternalBridgeResult {
  ok: boolean;
  message: string;
  os?: string;
  error?: string;
}

export function isLoopbackBridgeUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]';
  } catch {
    return false;
  }
}

export function normalizeBridgeBaseUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/\/+$/, '');
}

export function generateBridgeAuthToken(): string {
  const bytes = new Uint8Array(24);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export interface BridgePairCreateResult {
  ok: boolean;
  pairId?: string;
  pairCode?: string;
  ownerSecret?: string;
  expiresInSec?: number;
  error?: string;
}

export interface BridgePairStatusResult {
  ok: boolean;
  status?: 'waiting' | 'paired';
  online?: boolean;
  deviceName?: string | null;
  deviceOs?: string | null;
  lastSeenAt?: number;
  message: string;
  error?: string;
}

export interface BridgePairClaimResult {
  ok: boolean;
  pairId?: string;
  agentToken?: string;
  deviceName?: string;
  deviceOs?: string;
  message?: string;
  error?: string;
}

export async function createBridgePairSession(): Promise<BridgePairCreateResult> {
  try {
    const res = await apiFetch('/api/bridge/pair/create', { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'Could not create pairing session.' };
    }
    return data as BridgePairCreateResult;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error creating pair code.',
    };
  }
}

export async function checkBridgePairStatus(
  pairId: string,
  ownerSecret: string
): Promise<BridgePairStatusResult> {
  try {
    const res = await apiFetch('/api/bridge/pair/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pairId, ownerSecret }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        online: false,
        message: data?.error || 'Pairing session expired or unreachable.',
        error: data?.error,
      };
    }
    return data as BridgePairStatusResult;
  } catch (err) {
    return {
      ok: false,
      online: false,
      message: err instanceof Error ? err.message : 'Failed to check pair status.',
    };
  }
}

export async function unpairBridgeSession(
  pairId: string,
  ownerSecret?: string
): Promise<void> {
  if (!pairId || !ownerSecret) return;
  try {
    await apiFetch('/api/bridge/pair/unpair', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pairId, ownerSecret }),
    });
  } catch {
    // Ignore unpair cleanup errors
  }
}

export async function claimBridgePairSession(
  pairCode: string,
  deviceName: string,
  deviceOs: string
): Promise<BridgePairClaimResult> {
  try {
    const res = await apiFetch('/api/bridge/pair/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pairCode, deviceName, deviceOs }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || 'Invalid or expired pairing code.',
      };
    }
    return data as BridgePairClaimResult;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to claim pair code.',
    };
  }
}

export async function pollBridgeAgentNext(
  pairId: string,
  agentToken: string,
  signal?: AbortSignal
): Promise<{
  ok: boolean;
  unauthorized?: boolean;
  command?: (ExternalCommandPayload & { id: string; targetOs?: string }) | null;
}> {
  try {
    const res = await apiFetch(`/api/bridge/agent/next?pairId=${encodeURIComponent(pairId)}`, {
      method: 'GET',
      headers: {
        'x-bridge-id': pairId,
        Authorization: `Bearer ${agentToken}`,
      },
      signal,
    });
    if (res.status === 401) {
      return { ok: false, unauthorized: true };
    }
    const data = await res.json().catch(() => ({}));
    return {
      ok: Boolean(res.ok && data?.ok),
      command: data?.command || null,
    };
  } catch {
    return { ok: false };
  }
}

export async function sendBridgeAgentResult(
  pairId: string,
  agentToken: string,
  payload: { id: string; ok: boolean; message: string; os?: string }
): Promise<void> {
  try {
    await apiFetch('/api/bridge/agent/result', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-bridge-id': pairId,
        Authorization: `Bearer ${agentToken}`,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    // Ignore ack error
  }
}

export async function testExternalBridgeConnection(
  config: ExternalBridgeConfig,
  secrets: ExternalBridgeSecrets
): Promise<ExternalBridgeResult> {
  if (config.pairingMode === 'cloud_pair') {
    if (!config.pairId || !secrets.ownerSecret) {
      return {
        ok: false,
        message: 'No active paired device session. Create or enter a Pair Code to pair Jarvis.',
      };
    }
    const status = await checkBridgePairStatus(config.pairId, secrets.ownerSecret);
    return {
      ok: Boolean(status.ok && status.online),
      message: status.message,
      os: status.deviceOs || config.pairedOs || config.targetOs,
    };
  }

  const baseUrl = normalizeBridgeBaseUrl(config.endpointUrl);
  if (!baseUrl) {
    return { ok: false, message: 'Bridge endpoint URL is required.' };
  }

  const headers: Record<string, string> = {};
  if (secrets.authToken.trim()) {
    headers.Authorization = `Bearer ${secrets.authToken.trim()}`;
  }

  try {
    if (isLoopbackBridgeUrl(baseUrl)) {
      const res = await fetch(`${baseUrl}/jarvis/health`, {
        method: 'GET',
        headers,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          ok: false,
          message: data?.error || `Bridge responded with HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        message: data?.message || `Connected to ${data?.os || config.targetOs} device agent`,
        os: typeof data?.os === 'string' ? data.os : config.targetOs,
      };
    }

    const res = await apiFetch('/api/automation/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpointUrl: baseUrl,
        authToken: secrets.authToken.trim() || undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        message: data?.error || data?.message || `Bridge check failed (${res.status})`,
      };
    }
    return {
      ok: true,
      message: data?.message || 'Remote external bridge connected',
      os: typeof data?.os === 'string' ? data.os : config.targetOs,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `${err.message}. Make sure jarvis-device-bridge.mjs is running.`
          : 'Could not reach external device bridge.',
    };
  }
}

export async function dispatchExternalBridgeCommand(
  config: ExternalBridgeConfig,
  secrets: ExternalBridgeSecrets,
  command: ExternalCommandPayload
): Promise<ExternalBridgeResult> {
  if (!config.enabled) {
    return { ok: false, message: 'External device bridge is disabled.' };
  }

  if (config.pairingMode === 'cloud_pair') {
    if (!config.pairId || !secrets.ownerSecret) {
      return {
        ok: false,
        message: 'Jarvis device pairing is inactive. Pair a device in the Apps tab first.',
      };
    }
    try {
      const res = await apiFetch('/api/bridge/relay/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pairId: config.pairId,
          ownerSecret: secrets.ownerSecret,
          targetOs: config.targetOs,
          command,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        return {
          ok: false,
          message: data?.error || `Paired relay dispatch failed (${res.status})`,
        };
      }
      return {
        ok: true,
        message: data?.message || `Executed ${command.action} on paired device`,
        os: typeof data?.os === 'string' ? data.os : config.pairedOs,
      };
    } catch (err) {
      return {
        ok: false,
        message:
          err instanceof Error ? err.message : 'Unable to reach paired Jarvis device relay.',
      };
    }
  }

  const baseUrl = normalizeBridgeBaseUrl(config.endpointUrl);
  if (!baseUrl) {
    return { ok: false, message: 'External bridge endpoint URL is empty.' };
  }

  const payload = {
    targetOs: config.targetOs,
    ...command,
  };

  try {
    if (isLoopbackBridgeUrl(baseUrl)) {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (secrets.authToken.trim()) {
        headers.Authorization = `Bearer ${secrets.authToken.trim()}`;
      }
      const res = await fetch(`${baseUrl}/jarvis/action`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.ok === false) {
        return {
          ok: false,
          message: data?.error || data?.message || `Bridge action failed (${res.status})`,
        };
      }
      return {
        ok: true,
        message: data?.message || `Executed ${command.action} on ${config.targetOs}`,
      };
    }

    const res = await apiFetch('/api/automation/dispatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpointUrl: baseUrl,
        authToken: secrets.authToken.trim() || undefined,
        targetOs: config.targetOs,
        command,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.ok === false) {
      return {
        ok: false,
        message: data?.error || data?.message || `Remote dispatch failed (${res.status})`,
      };
    }
    return {
      ok: true,
      message: data?.message || `Dispatched ${command.action} via remote bridge`,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `${err.message} (Start jarvis-device-bridge.mjs to run external apps)`
          : 'Failed to contact external device bridge.',
    };
  }
}

export function buildDeviceBridgeScript(
  token: string,
  defaultOs: ExternalBridgeOs,
  pairOptions?: { hubUrl?: string; pairCode?: string }
): string {
  const safeToken = token.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeDefaultOs =
    defaultOs === 'macos' || defaultOs === 'linux' || defaultOs === 'android_adb'
      ? defaultOs
      : 'windows';
  const safeHubUrl = (pairOptions?.hubUrl || '').trim().replace(/\/+$/, '');
  const safePairCode = (pairOptions?.pairCode || '').replace(/[^a-zA-Z0-9]/g, '');

  return `#!/usr/bin/env node
/**
 * Jarvis External Device Bridge Agent (Zero Dependencies, Node >= 18)
 * Supports BOTH:
 *  1) Cloud Pair Relay (--pair <CODE> --hub <JARVIS_URL>) so your Phone can control PC/ADB from anywhere
 *  2) Local HTTP listener on 127.0.0.1:4789
 */
import http from 'node:http';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

function readCliFlag(name) {
  const idx = process.argv.indexOf(name);
  return idx >= 0 && process.argv[idx + 1] ? String(process.argv[idx + 1]).trim() : '';
}

const PORT = Number(process.env.JARVIS_BRIDGE_PORT || 4789);
const HOST = '127.0.0.1';
const AUTH_TOKEN = process.env.JARVIS_BRIDGE_TOKEN || ${JSON.stringify(safeToken)};
const DEFAULT_OS = process.env.JARVIS_TARGET_OS || ${JSON.stringify(safeDefaultOs)};
const HUB_URL = (readCliFlag('--hub') || process.env.JARVIS_HUB_URL || ${JSON.stringify(safeHubUrl)}).replace(/\\/+$/, '');
const PAIR_CODE = (readCliFlag('--pair') || process.env.JARVIS_PAIR_CODE || ${JSON.stringify(safePairCode)}).trim();

const ALLOWED_ACTIONS = new Set([
  'open_app',
  'close_app',
  'click_xy',
  'type_text',
  'press_key',
  'scroll',
  'open_url',
]);

const ALLOWED_KEYS = new Set([
  'ENTER',
  'ESCAPE',
  'TAB',
  'BACKSPACE',
  'SPACE',
  'UP',
  'DOWN',
  'LEFT',
  'RIGHT',
  'HOME',
  'BACK',
  'ALT_TAB',
  'CTRL_C',
  'CTRL_V',
  'CTRL_S',
  'CTRL_W',
  'MEDIA_PLAY_PAUSE',
  'MEDIA_NEXT',
  'MEDIA_PREV',
  'VOLUME_UP',
  'VOLUME_DOWN',
  'VOLUME_MUTE',
]);

function detectHostOs() {
  if (DEFAULT_OS === 'android_adb') return 'android_adb';
  if (process.platform === 'win32') return 'windows';
  if (process.platform === 'darwin') return 'macos';
  return 'linux';
}

function timingSafeMatch(provided, expected) {
  if (!expected) return true;
  if (typeof provided !== 'string') return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function sanitizeAppName(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!/^[a-zA-Z0-9 ._+-]{1,64}$/.test(trimmed)) return '';
  return trimmed;
}

function sanitizeHttpUrl(raw) {
  if (typeof raw !== 'string') return '';
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.toString();
  } catch {
    return '';
  }
}

function clampPct(val, fallback = 50) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, n));
}

function resolveWindowsAppAlias(name) {
  const key = name.toLowerCase();
  const map = {
    calculator: 'calc.exe',
    calc: 'calc.exe',
    notepad: 'notepad.exe',
    paint: 'mspaint.exe',
    explorer: 'explorer.exe',
    'file explorer': 'explorer.exe',
    cmd: 'cmd.exe',
    terminal: 'wt.exe',
    powershell: 'powershell.exe',
    chrome: 'chrome.exe',
    'google chrome': 'chrome.exe',
    edge: 'msedge.exe',
    'microsoft edge': 'msedge.exe',
    firefox: 'firefox.exe',
    vlc: 'vlc.exe',
    spotify: 'spotify.exe',
    whatsapp: 'whatsapp:',
    settings: 'ms-settings:',
    vscode: 'code',
    'vs code': 'code',
    excel: 'excel.exe',
    word: 'winword.exe',
    powerpoint: 'powerpnt.exe',
  };
  return map[key] || name;
}

function resolveAndroidPackageAlias(name) {
  const key = name.toLowerCase();
  const map = {
    whatsapp: 'com.whatsapp',
    youtube: 'com.google.android.youtube',
    chrome: 'com.android.chrome',
    maps: 'com.google.android.apps.maps',
    'google maps': 'com.google.android.apps.maps',
    spotify: 'com.spotify.music',
    instagram: 'com.instagram.android',
    telegram: 'org.telegram.messenger',
    gmail: 'com.google.android.gm',
    camera: 'com.android.camera2',
    settings: 'com.android.settings',
    calculator: 'com.google.android.calculator',
    phone: 'com.google.android.dialer',
  };
  return map[key] || name;
}

async function runWindowsAction(body) {
  const { action } = body;
  if (action === 'open_app') {
    const app = sanitizeAppName(body.appName);
    if (!app) throw new Error('Invalid appName');
    const target = resolveWindowsAppAlias(app);
    await execFileAsync('powershell.exe', [
      '-NoProfile',
      '-Command',
      'Start-Process -FilePath $args[0]',
      target,
    ]);
    return \`Launched \${app} on Windows\`;
  }
  if (action === 'close_app') {
    const app = sanitizeAppName(body.appName);
    if (!app) throw new Error('Invalid appName');
    const exe = resolveWindowsAppAlias(app).replace(/\\.exe$/i, '');
    await execFileAsync('taskkill.exe', ['/IM', \`\${exe}.exe\`, '/F']);
    return \`Closed \${app} on Windows\`;
  }
  if (action === 'open_url') {
    const url = sanitizeHttpUrl(body.text);
    if (!url) throw new Error('Invalid http/https URL');
    await execFileAsync('powershell.exe', [
      '-NoProfile',
      '-Command',
      'Start-Process -FilePath $args[0]',
      url,
    ]);
    return \`Opened URL in default browser\`;
  }
  if (action === 'click_xy') {
    const xPct = clampPct(body.xPct, 50) / 100;
    const yPct = clampPct(body.yPct, 50) / 100;
    const psScript = \`
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class JarvisMouse {
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
  [DllImport("user32.dll")] public static extern void mouse_event(int dwFlags, int dx, int dy, int cButtons, int dwExtraInfo);
}
"@
$bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$tx = [int]($bounds.Width * \${xPct.toFixed(4)})
$ty = [int]($bounds.Height * \${yPct.toFixed(4)})
[JarvisMouse]::SetCursorPos($tx, $ty) | Out-Null
Start-Sleep -Milliseconds 40
[JarvisMouse]::mouse_event(0x0002, 0, 0, 0, 0)
[JarvisMouse]::mouse_event(0x0004, 0, 0, 0, 0)
\`;
    await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psScript]);
    return \`Clicked (\${Math.round(xPct * 100)}%, \${Math.round(yPct * 100)}%) on Windows\`;
  }
  if (action === 'type_text') {
    const text = typeof body.text === 'string' ? body.text.slice(0, 500) : '';
    if (!text) throw new Error('Missing text');
    const b64 = Buffer.from(text, 'utf8').toString('base64');
    const psScript = \`
Add-Type -AssemblyName System.Windows.Forms
$bytes = [Convert]::FromBase64String('\${b64}')
$raw = [System.Text.Encoding]::UTF8.GetString($bytes)
$escaped = [System.Text.RegularExpressions.Regex]::Replace($raw, '([+^%~(){}\\[\\]])', '{$1}')
[System.Windows.Forms.SendKeys]::SendWait($escaped)
\`;
    await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psScript]);
    return \`Typed text on active Windows app\`;
  }
  if (action === 'scroll') {
    const dir = body.direction === 'up' ? 360 : -360;
    const psScript = \`
Add-Type @"
using System.Runtime.InteropServices;
public class JarvisWheel {
  [DllImport("user32.dll")] public static extern void mouse_event(int dwFlags, int dx, int dy, int dwData, int dwExtraInfo);
}
"@
[JarvisWheel]::mouse_event(0x0800, 0, 0, \${dir}, 0)
\`;
    await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psScript]);
    return \`Scrolled \${body.direction || 'down'} on Windows\`;
  }
  if (action === 'press_key') {
    const key = String(body.key || '').toUpperCase();
    if (!ALLOWED_KEYS.has(key)) throw new Error('Unsupported key');
    const keyMap = {
      ENTER: '{ENTER}',
      ESCAPE: '{ESC}',
      TAB: '{TAB}',
      BACKSPACE: '{BACKSPACE}',
      SPACE: ' ',
      UP: '{UP}',
      DOWN: '{DOWN}',
      LEFT: '{LEFT}',
      RIGHT: '{RIGHT}',
      HOME: '{HOME}',
      ALT_TAB: '%{TAB}',
      CTRL_C: '^c',
      CTRL_V: '^v',
      CTRL_S: '^s',
      CTRL_W: '^w',
    };
    if (keyMap[key]) {
      await execFileAsync('powershell.exe', [
        '-NoProfile',
        '-Command',
        'Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait($args[0])',
        keyMap[key],
      ]);
    } else {
      const vkMap = {
        VOLUME_MUTE: 0xAD,
        VOLUME_DOWN: 0xAE,
        VOLUME_UP: 0xAF,
        MEDIA_NEXT: 0xB0,
        MEDIA_PREV: 0xB1,
        MEDIA_PLAY_PAUSE: 0xB3,
      };
      const vk = vkMap[key] || 0xB3;
      const psMedia = \`
Add-Type @"
using System.Runtime.InteropServices;
public class JarvisKey {
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, int dwFlags, int dwExtraInfo);
}
"@
[JarvisKey]::keybd_event(\${vk}, 0, 0, 0)
[JarvisKey]::keybd_event(\${vk}, 0, 2, 0)
\`;
      await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psMedia]);
    }
    return \`Pressed \${key} on Windows\`;
  }
  throw new Error('Unsupported action');
}

async function runMacAction(body) {
  const { action } = body;
  if (action === 'open_app') {
    const app = sanitizeAppName(body.appName);
    if (!app) throw new Error('Invalid appName');
    await execFileAsync('open', ['-a', app]);
    return \`Launched \${app} on macOS\`;
  }
  if (action === 'close_app') {
    const app = sanitizeAppName(body.appName);
    if (!app) throw new Error('Invalid appName');
    await execFileAsync('osascript', ['-e', \`tell application "\${app}" to quit\`]);
    return \`Closed \${app} on macOS\`;
  }
  if (action === 'open_url') {
    const url = sanitizeHttpUrl(body.text);
    if (!url) throw new Error('Invalid URL');
    await execFileAsync('open', [url]);
    return \`Opened URL on macOS\`;
  }
  if (action === 'type_text') {
    const text = typeof body.text === 'string' ? body.text.slice(0, 500) : '';
    if (!text) throw new Error('Missing text');
    const b64 = Buffer.from(text, 'utf8').toString('base64');
    await execFileAsync('osascript', [
      '-e',
      \`on run argv\ntell application "System Events" to keystroke (do shell script "echo " & quoted form of item 1 of argv & " | base64 -D")\nend run\`,
      b64,
    ]);
    return \`Typed text on macOS\`;
  }
  if (action === 'press_key') {
    const key = String(body.key || '').toUpperCase();
    if (!ALLOWED_KEYS.has(key)) throw new Error('Unsupported key');
    const codeMap = { ENTER: 36, ESCAPE: 53, TAB: 48, BACKSPACE: 51, SPACE: 49, UP: 126, DOWN: 125, LEFT: 123, RIGHT: 124 };
    if (codeMap[key] !== undefined) {
      await execFileAsync('osascript', ['-e', \`tell application "System Events" to key code \${codeMap[key]}\`]);
    } else if (key === 'VOLUME_UP') {
      await execFileAsync('osascript', ['-e', 'set volume output volume ((output volume of (get volume settings)) + 10)']);
    } else if (key === 'VOLUME_DOWN') {
      await execFileAsync('osascript', ['-e', 'set volume output volume ((output volume of (get volume settings)) - 10)']);
    } else if (key === 'VOLUME_MUTE') {
      await execFileAsync('osascript', ['-e', 'set volume with output muted']);
    }
    return \`Pressed \${key} on macOS\`;
  }
  if (action === 'click_xy') {
    // Requires cliclick or Accessibility permission on macOS
    const xPct = clampPct(body.xPct, 50);
    const yPct = clampPct(body.yPct, 50);
    const { stdout } = await execFileAsync('osascript', [
      '-e',
      'tell application "Finder" to get bounds of window of desktop',
    ]);
    const parts = stdout.trim().split(',').map((s) => Number(s.trim()));
    const w = parts[2] || 1440;
    const h = parts[3] || 900;
    const tx = Math.round((w * xPct) / 100);
    const ty = Math.round((h * yPct) / 100);
    await execFileAsync('cliclick', [\`c:\${tx},\${ty}\`]);
    return \`Clicked (\${Math.round(xPct)}%, \${Math.round(yPct)}%) on macOS\`;
  }
  if (action === 'scroll') {
    const code = body.direction === 'up' ? 116 : 121; // Page Up / Page Down
    await execFileAsync('osascript', ['-e', \`tell application "System Events" to key code \${code}\`]);
    return \`Scrolled \${body.direction || 'down'} on macOS\`;
  }
  throw new Error('Unsupported action');
}

async function runLinuxAction(body) {
  const { action } = body;
  if (action === 'open_app') {
    const app = sanitizeAppName(body.appName);
    if (!app) throw new Error('Invalid appName');
    await execFileAsync('gtk-launch', [app]).catch(() => execFileAsync(app, []));
    return \`Launched \${app} on Linux\`;
  }
  if (action === 'close_app') {
    const app = sanitizeAppName(body.appName);
    if (!app) throw new Error('Invalid appName');
    await execFileAsync('pkill', ['-f', app]);
    return \`Closed \${app} on Linux\`;
  }
  if (action === 'open_url') {
    const url = sanitizeHttpUrl(body.text);
    if (!url) throw new Error('Invalid URL');
    await execFileAsync('xdg-open', [url]);
    return \`Opened URL on Linux\`;
  }
  if (action === 'click_xy') {
    const xPct = clampPct(body.xPct, 50) / 100;
    const yPct = clampPct(body.yPct, 50) / 100;
    const { stdout } = await execFileAsync('xdotool', ['getdisplaygeometry']);
    const [w, h] = stdout.trim().split(/\\s+/).map(Number);
    const tx = Math.round((w || 1920) * xPct);
    const ty = Math.round((h || 1080) * yPct);
    await execFileAsync('xdotool', ['mousemove', String(tx), String(ty), 'click', '1']);
    return \`Clicked (\${Math.round(xPct * 100)}%, \${Math.round(yPct * 100)}%) on Linux\`;
  }
  if (action === 'type_text') {
    const text = typeof body.text === 'string' ? body.text.slice(0, 500) : '';
    if (!text) throw new Error('Missing text');
    await execFileAsync('xdotool', ['type', '--delay', '10', text]);
    return \`Typed text on Linux\`;
  }
  if (action === 'scroll') {
    const btn = body.direction === 'up' ? '4' : '5';
    await execFileAsync('xdotool', ['click', '--repeat', '4', btn]);
    return \`Scrolled \${body.direction || 'down'} on Linux\`;
  }
  if (action === 'press_key') {
    const key = String(body.key || '').toUpperCase();
    if (!ALLOWED_KEYS.has(key)) throw new Error('Unsupported key');
    const xdoMap = {
      ENTER: 'Return',
      ESCAPE: 'Escape',
      TAB: 'Tab',
      BACKSPACE: 'BackSpace',
      SPACE: 'space',
      UP: 'Up',
      DOWN: 'Down',
      LEFT: 'Left',
      RIGHT: 'Right',
      ALT_TAB: 'Alt+Tab',
      CTRL_C: 'ctrl+c',
      CTRL_V: 'ctrl+v',
      CTRL_S: 'ctrl+s',
      CTRL_W: 'ctrl+w',
      MEDIA_PLAY_PAUSE: 'XF86AudioPlay',
      VOLUME_UP: 'XF86AudioRaiseVolume',
      VOLUME_DOWN: 'XF86AudioLowerVolume',
      VOLUME_MUTE: 'XF86AudioMute',
    };
    await execFileAsync('xdotool', ['key', xdoMap[key] || 'Return']);
    return \`Pressed \${key} on Linux\`;
  }
  throw new Error('Unsupported action');
}

async function runAndroidAdbAction(body) {
  const { action } = body;
  if (action === 'open_app') {
    const app = sanitizeAppName(body.appName);
    if (!app) throw new Error('Invalid appName');
    const pkg = resolveAndroidPackageAlias(app);
    await execFileAsync('adb', ['shell', 'monkey', '-p', pkg, '-c', 'android.intent.category.LAUNCHER', '1']);
    return \`Launched \${app} (\${pkg}) via ADB\`;
  }
  if (action === 'close_app') {
    const app = sanitizeAppName(body.appName);
    if (!app) throw new Error('Invalid appName');
    const pkg = resolveAndroidPackageAlias(app);
    await execFileAsync('adb', ['shell', 'am', 'force-stop', pkg]);
    return \`Force-stopped \${pkg} via ADB\`;
  }
  if (action === 'open_url') {
    const url = sanitizeHttpUrl(body.text);
    if (!url) throw new Error('Invalid URL');
    await execFileAsync('adb', ['shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', url]);
    return \`Opened URL on Android via ADB\`;
  }
  if (action === 'click_xy') {
    const xPct = clampPct(body.xPct, 50) / 100;
    const yPct = clampPct(body.yPct, 50) / 100;
    const { stdout } = await execFileAsync('adb', ['shell', 'wm', 'size']);
    const match = stdout.match(/(\\d+)x(\\d+)/);
    const w = match ? Number(match[1]) : 1080;
    const h = match ? Number(match[2]) : 2400;
    const tx = Math.round(w * xPct);
    const ty = Math.round(h * yPct);
    await execFileAsync('adb', ['shell', 'input', 'tap', String(tx), String(ty)]);
    return \`Tapped (\${Math.round(xPct * 100)}%, \${Math.round(yPct * 100)}%) on Android\`;
  }
  if (action === 'type_text') {
    const text = typeof body.text === 'string' ? body.text.slice(0, 250) : '';
    if (!text) throw new Error('Missing text');
    const adbText = text.replace(/ /g, '%s').replace(/["'\\\\$&|;<>()]/g, '');
    await execFileAsync('adb', ['shell', 'input', 'text', adbText]);
    return \`Typed text on Android via ADB\`;
  }
  if (action === 'scroll') {
    const { stdout } = await execFileAsync('adb', ['shell', 'wm', 'size']);
    const match = stdout.match(/(\\d+)x(\\d+)/);
    const w = match ? Number(match[1]) : 1080;
    const h = match ? Number(match[2]) : 2400;
    const cx = Math.round(w / 2);
    const yStart = body.direction === 'up' ? Math.round(h * 0.35) : Math.round(h * 0.7);
    const yEnd = body.direction === 'up' ? Math.round(h * 0.7) : Math.round(h * 0.35);
    await execFileAsync('adb', ['shell', 'input', 'swipe', String(cx), String(yStart), String(cx), String(yEnd), '280']);
    return \`Swiped \${body.direction || 'down'} on Android\`;
  }
  if (action === 'press_key') {
    const key = String(body.key || '').toUpperCase();
    if (!ALLOWED_KEYS.has(key)) throw new Error('Unsupported key');
    const adbKeyMap = {
      ENTER: '66',
      BACK: '4',
      ESCAPE: '111',
      HOME: '3',
      BACKSPACE: '67',
      SPACE: '62',
      UP: '19',
      DOWN: '20',
      LEFT: '21',
      RIGHT: '22',
      MEDIA_PLAY_PAUSE: '85',
      MEDIA_NEXT: '87',
      MEDIA_PREV: '88',
      VOLUME_UP: '24',
      VOLUME_DOWN: '25',
      VOLUME_MUTE: '164',
    };
    await execFileAsync('adb', ['shell', 'input', 'keyevent', adbKeyMap[key] || '66']);
    return \`Sent keyevent \${key} to Android\`;
  }
  throw new Error('Unsupported action');
}

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function sendJson(res, status, data) {
  setCors(res);
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

async function executeBridgeAction(body) {
  const osMode = detectHostOs();
  if (!ALLOWED_ACTIONS.has(body.action)) {
    throw new Error('Unsupported automation action');
  }
  const target = body.targetOs === 'android_adb' ? 'android_adb' : osMode;
  let message = '';
  if (target === 'android_adb') {
    message = await runAndroidAdbAction(body);
  } else if (target === 'windows') {
    message = await runWindowsAction(body);
  } else if (target === 'macos') {
    message = await runMacAction(body);
  } else {
    message = await runLinuxAction(body);
  }
  return { target, message };
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    setCors(res);
    res.writeHead(204);
    res.end();
    return;
  }

  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!timingSafeMatch(bearer, AUTH_TOKEN)) {
    sendJson(res, 401, { ok: false, error: 'Unauthorized: Bearer token mismatch.' });
    return;
  }

  const osMode = detectHostOs();

  if (req.method === 'GET' && req.url === '/jarvis/health') {
    sendJson(res, 200, {
      ok: true,
      os: osMode,
      message: \`Jarvis Device Bridge online (\${osMode})\`,
    });
    return;
  }

  if (req.method === 'POST' && req.url === '/jarvis/action') {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 64_000) req.destroy();
    });
    req.on('end', async () => {
      try {
        const body = JSON.parse(raw || '{}');
        const { target, message } = await executeBridgeAction(body);
        sendJson(res, 200, { ok: true, os: target, message });
      } catch (err) {
        sendJson(res, 500, {
          ok: false,
          error: err instanceof Error ? err.message : 'Device action failed',
        });
      }
    });
    return;
  }

  sendJson(res, 404, { ok: false, error: 'Not found' });
});

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE' && HUB_URL && PAIR_CODE) {
    console.log(\`[Jarvis Bridge] Local port \${PORT} in use; continuing in Cloud Pair Relay mode.\`);
    return;
  }
  console.error('[Jarvis Bridge] Local listener error:', err);
});

server.listen(PORT, HOST, () => {
  console.log(\`[Jarvis Bridge] Local endpoint listening on http://\${HOST}:\${PORT} (mode: \${detectHostOs()})\`);
});

async function startCloudPairRelay() {
  if (!HUB_URL || !PAIR_CODE) return;
  const hostName = os.hostname() || 'Jarvis-Device';
  const osMode = detectHostOs();
  console.log(\`[Jarvis Pair] Pairing "\${hostName}" (\${osMode}) with code \${PAIR_CODE} -> \${HUB_URL}...\`);

  const claimRes = await fetch(\`\${HUB_URL}/api/bridge/pair/claim\`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      pairCode: PAIR_CODE,
      deviceName: hostName,
      deviceOs: osMode,
    }),
  });
  const claimData = await claimRes.json();
  if (!claimRes.ok || !claimData.ok) {
    console.error('[Jarvis Pair] Pairing failed:', claimData.error || claimRes.status);
    process.exit(1);
  }

  const { pairId, agentToken } = claimData;
  console.log(\`[Jarvis Pair] Paired successfully as "\${claimData.deviceName}"! Listening for Jarvis commands...\`);

  while (true) {
    try {
      const pollRes = await fetch(\`\${HUB_URL}/api/bridge/agent/next?pairId=\${encodeURIComponent(pairId)}\`, {
        method: 'GET',
        headers: {
          'x-bridge-id': pairId,
          Authorization: \`Bearer \${agentToken}\`,
        },
      });
      if (pollRes.status === 401) {
        console.error('[Jarvis Pair] Session unpaired or expired. Exiting.');
        process.exit(0);
      }
      const pollData = await pollRes.json().catch(() => ({}));
      if (pollData.command && pollData.command.id) {
        const cmd = pollData.command;
        try {
          const { target, message } = await executeBridgeAction(cmd);
          await fetch(\`\${HUB_URL}/api/bridge/agent/result\`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-bridge-id': pairId,
              Authorization: \`Bearer \${agentToken}\`,
            },
            body: JSON.stringify({ id: cmd.id, ok: true, os: target, message }),
          });
          console.log(\`[Jarvis Pair] Executed \${cmd.action}: \${message}\`);
        } catch (err) {
          await fetch(\`\${HUB_URL}/api/bridge/agent/result\`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-bridge-id': pairId,
              Authorization: \`Bearer \${agentToken}\`,
            },
            body: JSON.stringify({
              id: cmd.id,
              ok: false,
              error: err instanceof Error ? err.message : 'Action failed',
            }),
          });
        }
      }
    } catch {
      await new Promise((r) => setTimeout(r, 2500));
    }
  }
}

void startCloudPairRelay();
`;
}
