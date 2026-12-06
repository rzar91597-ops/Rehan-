/**
 * Utilities for reliable Lock-Screen audio continuity, MediaSession controls,
 * and lock-screen notifications on mobile browsers and installed PWAs.
 */

export function createSilentWavBlobUrl(): string {
  const sampleRate = 8000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const durationSec = 1;
  const numSamples = sampleRate * durationSec;
  const dataSize = numSamples * numChannels * (bitsPerSample / 8);
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * (bitsPerSample / 8), true);
  view.setUint16(32, numChannels * (bitsPerSample / 8), true);
  view.setUint16(34, bitsPerSample, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  // Use +/-1 LSB alternating sample (~ -90 dBFS) so mobile OS media pipelines
  // treat this as active PCM audio rather than dropping a zero-byte stream.
  for (let i = 0; i < numSamples; i++) {
    view.setInt16(44 + i * 2, i % 2 === 0 ? 1 : -1, true);
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

export interface LockScreenMediaOptions {
  assistantName: string;
  statusLabel: string;
  voiceLockActive: boolean;
  isMuted: boolean;
  onUnmute: () => void;
  onMute: () => void;
  onReconnect: () => void;
  onStop: () => void;
}

export function syncLockScreenMediaSession(opts: LockScreenMediaOptions): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: `${opts.assistantName} · ${opts.statusLabel}`,
      artist: opts.voiceLockActive
        ? 'Voice Lock Active (Owner Only)'
        : 'Always-Active Voice Assistant',
      album: 'Lock-Screen Live Link',
      artwork: [
        { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
        { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
      ],
    });

    navigator.mediaSession.playbackState = opts.isMuted ? 'paused' : 'playing';

    if (typeof navigator.mediaSession.setPositionState === 'function') {
      try {
        navigator.mediaSession.setPositionState({
          duration: 60,
          playbackRate: opts.isMuted ? 0 : 1,
          position: 0,
        });
      } catch {
        // Ignore on browsers that reject position state on streams
      }
    }

    navigator.mediaSession.setActionHandler('play', opts.onUnmute);
    navigator.mediaSession.setActionHandler('pause', opts.onMute);
    navigator.mediaSession.setActionHandler('nexttrack', opts.onReconnect);
    navigator.mediaSession.setActionHandler('previoustrack', opts.onReconnect);
    navigator.mediaSession.setActionHandler('stop', opts.onStop);
  } catch {
    // MediaSession partially supported
  }
}

export function clearLockScreenMediaSession(): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.playbackState = 'none';
    navigator.mediaSession.setActionHandler('play', null);
    navigator.mediaSession.setActionHandler('pause', null);
    navigator.mediaSession.setActionHandler('nexttrack', null);
    navigator.mediaSession.setActionHandler('previoustrack', null);
    navigator.mediaSession.setActionHandler('stop', null);
  } catch {
    // Ignore
  }
}

export async function requestLockScreenNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function sendLockScreenNotification(
  title: string,
  body: string
): Promise<void> {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    Notification.permission !== 'granted'
  ) {
    return;
  }
  const cleanBody = body.trim().slice(0, 220);
  if (!cleanBody) return;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body: cleanBody,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: 'jarvis-lockscreen-reply',
        });
        return;
      }
    }
    new Notification(title, {
      body: cleanBody,
      icon: '/pwa-192x192.png',
      tag: 'jarvis-lockscreen-reply',
    });
  } catch {
    // Notification blocked or unsupported in background context
  }
}
