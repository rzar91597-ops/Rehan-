import { registerPlugin } from '@capacitor/core';
import { isNativeCapacitorApp } from './apiBase';
import type {
  DeviceNotificationItem,
  DeviceSystemState,
} from '../types/assistant';

export type SystemSettingsSection =
  | 'wifi'
  | 'bluetooth'
  | 'display'
  | 'sound'
  | 'battery'
  | 'dnd'
  | 'app'
  | 'settings';

interface JarvisDeviceNativePlugin {
  getDeviceState(): Promise<DeviceSystemState>;
  setTorch(options: { enabled: boolean }): Promise<{
    ok: boolean;
    torchOn?: boolean;
    error?: string;
  }>;
  setVolume(options: { percent: number }): Promise<{
    ok: boolean;
    volumePct?: number;
    error?: string;
  }>;
  setBrightness(options: { percent: number }): Promise<{
    ok: boolean;
    brightnessPct?: number;
    needsPermission?: boolean;
    error?: string;
  }>;
  setRingerMode(options: { mode: 'normal' | 'vibrate' | 'silent' }): Promise<{
    ok: boolean;
    ringerMode?: 'normal' | 'vibrate' | 'silent';
    needsPermission?: boolean;
    error?: string;
  }>;
  openSystemSettings(options: { section: SystemSettingsSection }): Promise<{
    ok: boolean;
    error?: string;
  }>;
  getRecentNotifications(options?: { limit?: number }): Promise<{
    granted: boolean;
    notifications: DeviceNotificationItem[];
  }>;
  replyToNotification(options: { key: string; message: string }): Promise<{
    ok: boolean;
    error?: string;
  }>;
  clearNotifications(): Promise<{ ok: boolean }>;
  openNotificationAccessSettings(): Promise<{ ok: boolean; error?: string }>;
  consumePendingAction(): Promise<{ action: string | null }>;
}

const JarvisDeviceNative =
  registerPlugin<JarvisDeviceNativePlugin>('JarvisDevice');

export const DEFAULT_DEVICE_STATE: DeviceSystemState = {
  nativeSupported: false,
  batteryPct: null,
  isCharging: false,
  torchOn: false,
  volumePct: null,
  brightnessPct: null,
  ringerMode: 'unknown',
  wifiEnabled: null,
  bluetoothEnabled: null,
  notificationAccessGranted: false,
  exactAlarmAllowed: true,
};

export function isNativeDeviceControlSupported(): boolean {
  return isNativeCapacitorApp();
}

export async function fetchDeviceSystemState(): Promise<DeviceSystemState> {
  if (isNativeCapacitorApp()) {
    try {
      const state = await JarvisDeviceNative.getDeviceState();
      return {
        ...DEFAULT_DEVICE_STATE,
        ...state,
        nativeSupported: true,
      };
    } catch {
      return { ...DEFAULT_DEVICE_STATE, nativeSupported: true };
    }
  }

  // Web Battery API fallback
  let batteryPct: number | null = null;
  let isCharging = false;
  try {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{ level: number; charging: boolean }>;
    };
    if (typeof nav.getBattery === 'function') {
      const battery = await nav.getBattery();
      batteryPct = Math.round(battery.level * 100);
      isCharging = Boolean(battery.charging);
    }
  } catch {
    // Battery API unavailable
  }

  return {
    ...DEFAULT_DEVICE_STATE,
    nativeSupported: false,
    batteryPct,
    isCharging,
  };
}

export async function setDeviceTorch(enabled: boolean): Promise<{
  ok: boolean;
  torchOn?: boolean;
  error?: string;
}> {
  if (!isNativeCapacitorApp()) {
    return { ok: false, error: 'Flashlight control requires the Android APK.' };
  }
  try {
    return await JarvisDeviceNative.setTorch({ enabled });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Flashlight toggle failed.',
    };
  }
}

export async function setDeviceVolume(percent: number): Promise<{
  ok: boolean;
  volumePct?: number;
  error?: string;
}> {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  if (!isNativeCapacitorApp()) {
    return { ok: false, error: 'System volume control requires the Android APK.' };
  }
  try {
    return await JarvisDeviceNative.setVolume({ percent: clamped });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Volume change failed.',
    };
  }
}

export async function setDeviceBrightness(percent: number): Promise<{
  ok: boolean;
  brightnessPct?: number;
  needsPermission?: boolean;
  error?: string;
}> {
  const clamped = Math.max(5, Math.min(100, Math.round(percent)));
  if (!isNativeCapacitorApp()) {
    return { ok: false, error: 'Brightness control requires the Android APK.' };
  }
  try {
    return await JarvisDeviceNative.setBrightness({ percent: clamped });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Brightness change failed.',
    };
  }
}

export async function setDeviceRingerMode(
  mode: 'normal' | 'vibrate' | 'silent'
): Promise<{
  ok: boolean;
  ringerMode?: 'normal' | 'vibrate' | 'silent';
  needsPermission?: boolean;
  error?: string;
}> {
  if (!isNativeCapacitorApp()) {
    return { ok: false, error: 'Ringer control requires the Android APK.' };
  }
  try {
    return await JarvisDeviceNative.setRingerMode({ mode });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Ringer mode change failed.',
    };
  }
}

export async function openDeviceSettings(
  section: SystemSettingsSection
): Promise<{ ok: boolean; error?: string }> {
  if (!isNativeCapacitorApp()) {
    return { ok: false, error: 'Phone settings shortcuts work on Android APK.' };
  }
  try {
    return await JarvisDeviceNative.openSystemSettings({ section });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not open settings.',
    };
  }
}

export async function fetchRecentNotifications(limit = 30): Promise<{
  granted: boolean;
  notifications: DeviceNotificationItem[];
}> {
  if (!isNativeCapacitorApp()) {
    return { granted: false, notifications: [] };
  }
  try {
    const res = await JarvisDeviceNative.getRecentNotifications({ limit });
    return {
      granted: Boolean(res.granted),
      notifications: Array.isArray(res.notifications) ? res.notifications : [],
    };
  } catch {
    return { granted: false, notifications: [] };
  }
}

export async function sendNotificationReply(
  key: string,
  message: string
): Promise<{ ok: boolean; error?: string }> {
  if (!isNativeCapacitorApp()) {
    return { ok: false, error: 'Notification quick reply requires Android APK.' };
  }
  try {
    return await JarvisDeviceNative.replyToNotification({ key, message });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Reply failed.',
    };
  }
}

export async function clearStoredNotifications(): Promise<boolean> {
  if (!isNativeCapacitorApp()) return false;
  try {
    const res = await JarvisDeviceNative.clearNotifications();
    return Boolean(res.ok);
  } catch {
    return false;
  }
}

export async function openNotificationAccessSettings(): Promise<boolean> {
  if (!isNativeCapacitorApp()) return false;
  try {
    const res = await JarvisDeviceNative.openNotificationAccessSettings();
    return Boolean(res.ok);
  } catch {
    return false;
  }
}

export async function consumePendingWidgetAction(): Promise<string | null> {
  if (!isNativeCapacitorApp()) return null;
  try {
    const res = await JarvisDeviceNative.consumePendingAction();
    return typeof res?.action === 'string' && res.action.trim()
      ? res.action.trim().toLowerCase()
      : null;
  } catch {
    return null;
  }
}
