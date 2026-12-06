import { useCallback, useEffect, useRef, useState } from 'react';
import { captureJpegFrameFromVideo } from '../lib/visionEngine';
import type { PermissionAccessLevel } from '../types/assistant';

export interface ScreenShareResolution {
  width: number;
  height: number;
}

interface UseScreenShareOptions {
  permissionLevel: PermissionAccessLevel;
  onRecordAudit: (
    action: string,
    outcome: 'allowed' | 'blocked',
    detail: string
  ) => void;
  onPermissionStateSync?: () => void;
}

export function useScreenShare({
  permissionLevel,
  onRecordAudit,
  onPermissionStateSync,
}: UseScreenShareOptions) {
  const [isSharing, setIsSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [displaySurface, setDisplaySurface] = useState<string | null>(null);
  const [resolution, setResolution] = useState<ScreenShareResolution | null>(
    null
  );
  const [stream, setStream] = useState<MediaStream | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const hiddenVideoRef = useRef<HTMLVideoElement | null>(null);
  const permissionLevelRef = useRef(permissionLevel);

  useEffect(() => {
    permissionLevelRef.current = permissionLevel;
  }, [permissionLevel]);

  const getOrCreateVideo = useCallback((): HTMLVideoElement => {
    if (hiddenVideoRef.current) return hiddenVideoRef.current;
    const video = document.createElement('video');
    video.playsInline = true;
    video.muted = true;
    video.autoplay = true;
    video.style.position = 'fixed';
    video.style.width = '1px';
    video.style.height = '1px';
    video.style.opacity = '0';
    video.style.pointerEvents = 'none';
    video.style.left = '-9999px';
    document.body.appendChild(video);
    hiddenVideoRef.current = video;
    return video;
  }, []);

  const stopScreenShare = useCallback(
    (silent = false) => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => {
          track.onended = null;
          track.stop();
        });
        streamRef.current = null;
      }
      if (hiddenVideoRef.current) {
        hiddenVideoRef.current.srcObject = null;
      }
      setStream(null);
      setIsSharing(false);
      setDisplaySurface(null);
      setResolution(null);
      if (!silent) {
        onRecordAudit('screen_share_stop', 'allowed', 'Screen sharing ended');
      }
      onPermissionStateSync?.();
    },
    [onPermissionStateSync, onRecordAudit]
  );

  const startScreenShare = useCallback(async (): Promise<boolean> => {
    if (permissionLevelRef.current === 'deny') {
      const msg =
        'Screen Share & UI Control is blocked by your Security & Permissions policy.';
      setError(msg);
      onRecordAudit('screen_share_start', 'blocked', 'Blocked by policy = DENY');
      return false;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getDisplayMedia !== 'function'
    ) {
      const isMobile =
        typeof navigator !== 'undefined' &&
        /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
      const msg = isMobile
        ? 'Mobile browser live Screen Share (getDisplayMedia) support nahi karta. Vision tab me Screenshot/Photo upload karein ya Desktop browser use karein.'
        : 'Screen sharing (getDisplayMedia) is not supported on this browser or device.';
      setError(msg);
      onRecordAudit('screen_share_start', 'blocked', msg);
      return false;
    }

    setError(null);
    stopScreenShare(true);

    try {
      const mediaStream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 4, max: 10 },
        },
        audio: false,
      });

      const track = mediaStream.getVideoTracks()[0];
      if (!track) {
        mediaStream.getTracks().forEach((t) => t.stop());
        throw new Error('No video track selected from screen share.');
      }

      const settings = track.getSettings?.() as MediaTrackSettings & {
        displaySurface?: string;
      };
      const surface = settings?.displaySurface || 'screen';
      const res =
        settings?.width && settings?.height
          ? { width: settings.width, height: settings.height }
          : null;

      track.onended = () => {
        stopScreenShare(false);
      };

      const video = getOrCreateVideo();
      video.srcObject = mediaStream;
      await video.play().catch(() => {});

      streamRef.current = mediaStream;
      setStream(mediaStream);
      setIsSharing(true);
      setDisplaySurface(surface);
      setResolution(res);

      onRecordAudit(
        'screen_share_start',
        'allowed',
        `Shared ${surface}${res ? ` (${res.width}x${res.height})` : ''}`
      );
      onPermissionStateSync?.();
      return true;
    } catch (err) {
      const errName = err instanceof Error ? err.name : '';
      const rawMsg = err instanceof Error ? err.message : '';
      const inIframe = typeof window !== 'undefined' && window.self !== window.top;
      const friendly =
        errName === 'NotAllowedError'
          ? inIframe
            ? 'Screen share browser ya preview frame ne block kiya hai. Standalone tab me kholen ya Vision me screenshot upload karein.'
            : 'Screen share cancelled or blocked by browser permissions.'
          : rawMsg || 'Unable to start screen sharing.';
      setError(friendly);
      setIsSharing(false);
      onRecordAudit('screen_share_start', 'blocked', friendly);
      onPermissionStateSync?.();
      return false;
    }
  }, [getOrCreateVideo, onPermissionStateSync, onRecordAudit, stopScreenShare]);

  const captureFrame = useCallback(
    (maxWidth = 1024, quality = 0.82) => {
      const video = hiddenVideoRef.current;
      if (!video || !streamRef.current) return null;
      return captureJpegFrameFromVideo(video, maxWidth, quality);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (hiddenVideoRef.current) {
        hiddenVideoRef.current.srcObject = null;
        hiddenVideoRef.current.remove();
        hiddenVideoRef.current = null;
      }
    };
  }, []);

  return {
    isSharing,
    error,
    clearError: () => setError(null),
    displaySurface,
    resolution,
    stream,
    startScreenShare,
    stopScreenShare,
    captureFrame,
  };
}
