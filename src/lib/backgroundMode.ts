import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isNativeCapacitorApp } from './apiBase';

export interface JarvisBackgroundStatus {
  active: boolean;
  serviceRunning: boolean;
  prefEnabled?: boolean;
  ignoringBatteryOptimizations: boolean;
  androidSdk?: number;
  prompted?: boolean;
}

interface JarvisBackgroundNativePlugin {
  enable(options?: {
    title?: string;
    subtitle?: string;
  }): Promise<JarvisBackgroundStatus>;
  disable(): Promise<JarvisBackgroundStatus>;
  updateStatus(options?: {
    title?: string;
    subtitle?: string;
  }): Promise<JarvisBackgroundStatus>;
  getStatus(): Promise<JarvisBackgroundStatus>;
  requestIgnoreBatteryOptimizations(): Promise<JarvisBackgroundStatus>;
  addListener(
    eventName: 'backgroundStateChanged',
    listenerFunc: (data: { active: boolean; serviceRunning: boolean }) => void
  ): Promise<PluginListenerHandle>;
}

const JarvisBackgroundNative =
  registerPlugin<JarvisBackgroundNativePlugin>('JarvisBackground');

export function isNativeBackgroundSupported(): boolean {
  return isNativeCapacitorApp();
}

export async function enableBackgroundService(options?: {
  title?: string;
  subtitle?: string;
}): Promise<JarvisBackgroundStatus> {
  if (!isNativeCapacitorApp()) {
    return {
      active: true,
      serviceRunning: false,
      ignoringBatteryOptimizations: true,
    };
  }
  try {
    return await JarvisBackgroundNative.enable(options);
  } catch {
    return {
      active: false,
      serviceRunning: false,
      ignoringBatteryOptimizations: false,
    };
  }
}

export async function disableBackgroundService(): Promise<JarvisBackgroundStatus> {
  if (!isNativeCapacitorApp()) {
    return {
      active: false,
      serviceRunning: false,
      ignoringBatteryOptimizations: true,
    };
  }
  try {
    return await JarvisBackgroundNative.disable();
  } catch {
    return {
      active: false,
      serviceRunning: false,
      ignoringBatteryOptimizations: false,
    };
  }
}

export async function updateBackgroundServiceStatus(options: {
  title?: string;
  subtitle?: string;
}): Promise<void> {
  if (!isNativeCapacitorApp()) return;
  try {
    await JarvisBackgroundNative.updateStatus(options);
  } catch {
    // Ignore background update error
  }
}

export async function getBackgroundServiceStatus(): Promise<JarvisBackgroundStatus> {
  if (!isNativeCapacitorApp()) {
    return {
      active: false,
      serviceRunning: false,
      ignoringBatteryOptimizations: true,
    };
  }
  try {
    return await JarvisBackgroundNative.getStatus();
  } catch {
    return {
      active: false,
      serviceRunning: false,
      ignoringBatteryOptimizations: false,
    };
  }
}

export async function requestBatteryOptimizationExemption(): Promise<JarvisBackgroundStatus> {
  if (!isNativeCapacitorApp()) {
    return {
      active: false,
      serviceRunning: false,
      ignoringBatteryOptimizations: true,
      prompted: false,
    };
  }
  try {
    return await JarvisBackgroundNative.requestIgnoreBatteryOptimizations();
  } catch {
    return {
      active: false,
      serviceRunning: false,
      ignoringBatteryOptimizations: false,
      prompted: false,
    };
  }
}

export function subscribeBackgroundStateChanges(
  callback: (data: { active: boolean; serviceRunning: boolean }) => void
): () => void {
  if (!isNativeCapacitorApp()) {
    return () => {};
  }
  let handle: PluginListenerHandle | null = null;
  let disposed = false;
  void JarvisBackgroundNative.addListener('backgroundStateChanged', callback)
    .then((h) => {
      if (disposed) {
        void h.remove();
      } else {
        handle = h;
      }
    })
    .catch(() => {});

  return () => {
    disposed = true;
    if (handle) {
      void handle.remove();
    }
  };
}
