import { registerPlugin } from '@capacitor/core';
import { isNativeCapacitorApp } from './apiBase';
import type { AlarmItem } from '../types/assistant';

interface JarvisAlarmNativePlugin {
  scheduleAlarm(options: {
    id: string;
    label: string;
    kind: 'alarm' | 'reminder';
    triggerAt: number;
  }): Promise<{ ok: boolean; exact?: boolean; id?: string }>;
  cancelAlarm(options: { id: string }): Promise<{ ok: boolean }>;
  openSystemAlarm(options: {
    hour: number;
    minute: number;
    label: string;
  }): Promise<{ ok: boolean; error?: string }>;
  openSystemTimer(options: {
    seconds: number;
    label: string;
  }): Promise<{ ok: boolean; error?: string }>;
  canScheduleExactAlarms(): Promise<{ allowed: boolean }>;
  openExactAlarmSettings(): Promise<{ ok: boolean; error?: string }>;
}

const JarvisAlarmNative =
  registerPlugin<JarvisAlarmNativePlugin>('JarvisAlarm');

export function isNativeAlarmSupported(): boolean {
  return isNativeCapacitorApp();
}

export function computeNextTriggerFromHHMM(timeHHMM: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeHHMM.trim());
  if (!match) {
    return Date.now() + 60_000;
  }
  const hour = Math.max(0, Math.min(23, Number(match[1])));
  const minute = Math.max(0, Math.min(59, Number(match[2])));
  const now = new Date();
  const target = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    hour,
    minute,
    0,
    0
  );
  if (target.getTime() <= now.getTime() + 1500) {
    target.setDate(target.getDate() + 1);
  }
  return target.getTime();
}

export async function scheduleNativeAlarm(
  alarm: AlarmItem
): Promise<{ ok: boolean; exact?: boolean; native: boolean }> {
  if (!isNativeCapacitorApp()) {
    return { ok: true, native: false };
  }
  try {
    const res = await JarvisAlarmNative.scheduleAlarm({
      id: alarm.id,
      label: alarm.label,
      kind: alarm.kind,
      triggerAt: alarm.triggerAt,
    });
    return { ok: Boolean(res.ok), exact: res.exact, native: true };
  } catch {
    return { ok: false, native: true };
  }
}

export async function cancelNativeAlarm(id: string): Promise<boolean> {
  if (!isNativeCapacitorApp()) return true;
  try {
    const res = await JarvisAlarmNative.cancelAlarm({ id });
    return Boolean(res.ok);
  } catch {
    return false;
  }
}

export async function openAndroidSystemAlarm(
  hour: number,
  minute: number,
  label: string
): Promise<{ ok: boolean; error?: string }> {
  if (!isNativeCapacitorApp()) {
    return { ok: false, error: 'System Clock intent works on Android APK.' };
  }
  try {
    return await JarvisAlarmNative.openSystemAlarm({ hour, minute, label });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not open Clock app.',
    };
  }
}

export async function openAndroidSystemTimer(
  seconds: number,
  label: string
): Promise<{ ok: boolean; error?: string }> {
  if (!isNativeCapacitorApp()) {
    return { ok: false, error: 'System Clock timer intent works on Android APK.' };
  }
  try {
    return await JarvisAlarmNative.openSystemTimer({ seconds, label });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not open Clock timer.',
    };
  }
}

export async function checkExactAlarmPermission(): Promise<boolean> {
  if (!isNativeCapacitorApp()) return true;
  try {
    const res = await JarvisAlarmNative.canScheduleExactAlarms();
    return Boolean(res.allowed);
  } catch {
    return true;
  }
}

export async function openExactAlarmPermissionSettings(): Promise<boolean> {
  if (!isNativeCapacitorApp()) return false;
  try {
    const res = await JarvisAlarmNative.openExactAlarmSettings();
    return Boolean(res.ok);
  } catch {
    return false;
  }
}

export function playAlarmChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [880, 1174.66, 880, 1318.51];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + i * 0.22;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.21);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1500);
  } catch {
    // Audio playback blocked or unavailable
  }
}

export async function showBrowserNotification(
  title: string,
  body: string
): Promise<boolean> {
  if (typeof Notification === 'undefined') return false;
  try {
    if (Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    if (Notification.permission === 'granted') {
      new Notification(title, { body });
      return true;
    }
  } catch {
    // Ignore notification errors in restricted iframes
  }
  return false;
}
