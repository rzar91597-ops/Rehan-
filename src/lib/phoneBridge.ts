import { registerPlugin } from '@capacitor/core';
import { isNativeCapacitorApp } from './apiBase';
import {
  buildSmsUrl,
  buildWhatsAppUrl,
  normalizePhoneForWhatsApp,
  sanitizeDigits,
  triggerAppAnchor,
} from './appConnector';
import type { CallLogItem, ContactItem } from '../types/assistant';

export interface PhoneBridgeStatus {
  nativeSupported: boolean;
  readCallLog: boolean;
  readContacts: boolean;
  callPhone: boolean;
  sendSms: boolean;
  whatsappInstalled: boolean;
}

export interface NativeCallExecutionResult {
  ok: boolean;
  mode: 'direct_call' | 'dialer' | 'web_tel';
  phone: string;
  error?: string;
}

export interface NativeSmsExecutionResult {
  ok: boolean;
  mode: 'direct_sms' | 'sms_composer' | 'web_sms';
  phone: string;
  error?: string;
}

export interface NativeWhatsAppExecutionResult {
  ok: boolean;
  mode: 'whatsapp_app' | 'whatsapp_web';
  error?: string;
}

interface JarvisPhoneNativePlugin {
  getStatus(): Promise<Omit<PhoneBridgeStatus, 'nativeSupported'>>;
  requestPhonePermissions(): Promise<Omit<PhoneBridgeStatus, 'nativeSupported'>>;
  getCallLog(options?: { limit?: number }): Promise<{
    granted: boolean;
    entries: Array<{
      id: string;
      contactName: string;
      phone: string;
      callType?: 'incoming' | 'outgoing' | 'missed' | 'rejected' | 'unknown';
      durationSec?: number;
      timestamp: number;
      initiatedBy?: 'manual' | 'device';
      source?: 'device_call_log';
    }>;
    error?: string;
  }>;
  getDeviceContacts(options?: { limit?: number }): Promise<{
    granted: boolean;
    contacts: Array<{
      id: string;
      name: string;
      phone: string;
      relation: string;
      source?: 'device';
    }>;
    error?: string;
  }>;
  placeCall(options: { phone: string }): Promise<{
    ok: boolean;
    mode: 'direct_call' | 'dialer';
    phone: string;
  }>;
  sendSms(options: {
    phone: string;
    message?: string;
    direct?: boolean;
  }): Promise<{
    ok: boolean;
    mode: 'direct_sms' | 'sms_composer';
    phone: string;
  }>;
  sendWhatsApp(options: {
    phone?: string;
    message?: string;
  }): Promise<{
    ok: boolean;
    mode: 'whatsapp_app' | 'whatsapp_web';
  }>;
  openAppSettings(): Promise<{ ok: boolean }>;
}

const JarvisPhoneNative =
  registerPlugin<JarvisPhoneNativePlugin>('JarvisPhone');

export function isNativePhoneBridgeSupported(): boolean {
  return isNativeCapacitorApp();
}

export async function getPhoneBridgeStatus(): Promise<PhoneBridgeStatus> {
  if (!isNativeCapacitorApp()) {
    return {
      nativeSupported: false,
      readCallLog: false,
      readContacts: false,
      callPhone: false,
      sendSms: false,
      whatsappInstalled: false,
    };
  }
  try {
    const status = await JarvisPhoneNative.getStatus();
    return {
      nativeSupported: true,
      ...status,
    };
  } catch {
    return {
      nativeSupported: true,
      readCallLog: false,
      readContacts: false,
      callPhone: false,
      sendSms: false,
      whatsappInstalled: false,
    };
  }
}

export async function requestPhoneBridgePermissions(): Promise<PhoneBridgeStatus> {
  if (!isNativeCapacitorApp()) {
    return {
      nativeSupported: false,
      readCallLog: false,
      readContacts: false,
      callPhone: false,
      sendSms: false,
      whatsappInstalled: false,
    };
  }
  try {
    const status = await JarvisPhoneNative.requestPhonePermissions();
    return {
      nativeSupported: true,
      ...status,
    };
  } catch {
    return getPhoneBridgeStatus();
  }
}

export async function fetchDeviceCallLog(limit = 60): Promise<{
  granted: boolean;
  entries: CallLogItem[];
  error?: string;
}> {
  if (!isNativeCapacitorApp()) {
    return { granted: false, entries: [] };
  }
  try {
    const res = await JarvisPhoneNative.getCallLog({ limit });
    const entries: CallLogItem[] = Array.isArray(res.entries)
      ? res.entries.map((entry) => ({
          id: entry.id,
          contactName: entry.contactName || entry.phone,
          phone: entry.phone,
          initiatedBy: entry.initiatedBy || 'device',
          callType: entry.callType || 'unknown',
          durationSec: typeof entry.durationSec === 'number' ? entry.durationSec : 0,
          timestamp: Number(entry.timestamp) || Date.now(),
          source: 'device_call_log',
        }))
      : [];
    return { granted: Boolean(res.granted), entries, error: res.error };
  } catch (err) {
    return {
      granted: false,
      entries: [],
      error: err instanceof Error ? err.message : 'Failed to read device call log.',
    };
  }
}

export async function fetchDeviceContacts(limit = 1000): Promise<{
  granted: boolean;
  contacts: Array<Omit<ContactItem, 'createdAt'>>;
  error?: string;
}> {
  if (!isNativeCapacitorApp()) {
    return { granted: false, contacts: [] };
  }
  try {
    const res = await JarvisPhoneNative.getDeviceContacts({ limit });
    return {
      granted: Boolean(res.granted),
      contacts: Array.isArray(res.contacts)
        ? res.contacts.map((c) => ({
            id: c.id,
            name: c.name,
            phone: c.phone,
            relation: c.relation || 'Phone',
            source: 'device',
          }))
        : [],
      error: res.error,
    };
  } catch (err) {
    return {
      granted: false,
      contacts: [],
      error: err instanceof Error ? err.message : 'Failed to read phone contacts.',
    };
  }
}

export async function executeDirectPhoneCall(
  phone: string
): Promise<NativeCallExecutionResult> {
  const cleanPhone = sanitizeDigits(phone);
  if (!cleanPhone) {
    return { ok: false, mode: 'web_tel', phone: '', error: 'Invalid phone number.' };
  }
  if (isNativeCapacitorApp()) {
    try {
      const res = await JarvisPhoneNative.placeCall({ phone: cleanPhone });
      return {
        ok: Boolean(res.ok),
        mode: res.mode || 'dialer',
        phone: res.phone || cleanPhone,
      };
    } catch {
      // Fall back to tel: anchor
    }
  }
  const launched = triggerAppAnchor(`tel:${cleanPhone}`);
  return {
    ok: launched,
    mode: 'web_tel',
    phone: cleanPhone,
  };
}

export async function executeDirectSms(
  phone: string,
  message: string,
  preferDirect = true
): Promise<NativeSmsExecutionResult> {
  const cleanPhone = sanitizeDigits(phone);
  if (!cleanPhone) {
    return { ok: false, mode: 'web_sms', phone: '', error: 'Invalid phone number.' };
  }
  if (isNativeCapacitorApp()) {
    try {
      const res = await JarvisPhoneNative.sendSms({
        phone: cleanPhone,
        message,
        direct: preferDirect,
      });
      return {
        ok: Boolean(res.ok),
        mode: res.mode || 'sms_composer',
        phone: res.phone || cleanPhone,
      };
    } catch {
      // Fall back to sms: anchor
    }
  }
  const url = buildSmsUrl(cleanPhone, message);
  const launched = triggerAppAnchor(url);
  return {
    ok: launched,
    mode: 'web_sms',
    phone: cleanPhone,
  };
}

export async function executeWhatsAppMessage(
  phone: string,
  message: string
): Promise<NativeWhatsAppExecutionResult> {
  const phoneDigits = phone ? normalizePhoneForWhatsApp(phone) : '';
  if (isNativeCapacitorApp()) {
    try {
      const res = await JarvisPhoneNative.sendWhatsApp({
        phone: phoneDigits,
        message,
      });
      return {
        ok: Boolean(res.ok),
        mode: res.mode || 'whatsapp_app',
      };
    } catch {
      // Fall back to wa.me URL
    }
  }
  const url = buildWhatsAppUrl(phoneDigits, message);
  const launched = triggerAppAnchor(url);
  return {
    ok: launched,
    mode: 'whatsapp_web',
  };
}

export async function openPhoneAppSettings(): Promise<boolean> {
  if (!isNativeCapacitorApp()) return false;
  try {
    const res = await JarvisPhoneNative.openAppSettings();
    return Boolean(res.ok);
  } catch {
    return false;
  }
}
