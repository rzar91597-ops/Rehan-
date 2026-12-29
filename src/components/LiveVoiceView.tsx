import React, { useEffect, useRef, useState } from 'react';
import {
  BatteryCharging,
  Bell,
  Bot,
  CheckCircle2,
  Hand,
  Layers,
  Lock,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  RefreshCw,
  Send,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Monitor,
  MonitorOff,
  MonitorSmartphone,
  Video,
  VideoOff,
} from 'lucide-react';
import {
  getBackgroundServiceStatus,
  requestBatteryOptimizationExemption,
} from '../lib/backgroundMode';
import { PWAInstallButton } from './PWAStatus';
import { JarvisCore } from './JarvisCore';
import {
  clearLockScreenMediaSession,
  createSilentWavBlobUrl,
  requestLockScreenNotificationPermission,
  sendLockScreenNotification,
  syncLockScreenMediaSession,
} from '../lib/lockScreenAudio';
import {
  captureWavVoiceSample,
  encodePcm16ToWavBase64,
  float32ChunksToInt16Base64,
  hasAudibleSpeech,
  mergeFloat32Chunks,
  resampleFloat32,
} from '../lib/voiceLock';
import { captureJpegFrameFromVideo } from '../lib/visionEngine';
import { collectVisibleScreenElements } from '../lib/screenOperator';
import { recordJarvisIncident } from '../lib/selfHeal';
import {
  apiFetch,
  getBackendBaseUrl,
  getClientTimeContext,
  getLiveWebSocketUrl,
  isNativeCapacitorApp,
  setBackendBaseUrl,
} from '../lib/apiBase';
import type { GoogleWorkspaceSnapshot } from '../lib/googleWorkspace';
import type {
  CallLogItem,
  ConnectedAppConfig,
  ContactItem,
  LocationSnapshot,
  MemoryItem,
  NoteItem,
  PermissionAccessLevel,
  SmartDevice,
  SmartRoutine,
  SystemPermissionPolicy,
  TaskItem,
  ToolAction,
  UserProfile,
} from '../types/assistant';

export interface VoiceHudState {
  status: 'idle' | 'connecting' | 'active' | 'error';
  isMuted: boolean;
  micLevel: number;
  aiLevel: number;
  needsGesture: boolean;
  isReconnecting: boolean;
  voiceGateStatus?: 'idle' | 'verifying' | 'verified' | 'rejected';
  blockedVoiceCount?: number;
  latestTranscript?: string;
  error?: string | null;
}

interface LiveVoiceViewProps {
  isVisible?: boolean;
  profile: UserProfile;
  memories: MemoryItem[];
  tasks: TaskItem[];
  notes: NoteItem[];
  contacts: ContactItem[];
  callLogs?: CallLogItem[];
  connectedApps?: ConnectedAppConfig[];
  smartDevices?: SmartDevice[];
  smartRoutines?: SmartRoutine[];
  systemPermissions?: SystemPermissionPolicy[];
  cameraPermissionLevel?: PermissionAccessLevel;
  screenPermissionLevel?: PermissionAccessLevel;
  activeView?: string;
  isScreenSharing?: boolean;
  screenStream?: MediaStream | null;
  screenDisplaySurface?: string | null;
  onStartScreenShare?: () => Promise<boolean>;
  onStopScreenShare?: () => void;
  onCaptureScreenFrame?: (
    maxWidth?: number,
    quality?: number
  ) => { base64: string; width: number; height: number } | null;
  externalBridge?: {
    enabled: boolean;
    targetOs: string;
    connected?: boolean;
  };
  googleWorkspace?: GoogleWorkspaceSnapshot;
  currentLocation?: LocationSnapshot | null;
  muteToggleTick?: number;
  activateTick?: number;
  onVoiceStateChange?: (state: VoiceHudState) => void;
  onOpenLockScreen?: () => void;
  onRecordVisionAudit?: (
    action: string,
    outcome: 'allowed' | 'blocked',
    detail: string
  ) => void;
  onToolAction: (name: ToolAction['name'], args: Record<string, unknown>) => string;
  onUpdateProfile: (next: UserProfile) => void;
}

interface TranscriptEntry {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
}

function float32ToInt16Base64(float32: Float32Array): {
  base64: string;
  rms: number;
} {
  const int16 = new Int16Array(float32.length);
  let sumSq = 0;
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    sumSq += s * s;
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return {
    base64: btoa(binary),
    rms: Math.sqrt(sumSq / float32.length),
  };
}

function base64Pcm24kToFloat32(base64: string): {
  float32: Float32Array;
  rms: number;
} {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  let sumSq = 0;
  for (let i = 0; i < int16.length; i++) {
    const v = int16[i] / 32768;
    float32[i] = v;
    sumSq += v * v;
  }
  return {
    float32,
    rms: float32.length > 0 ? Math.sqrt(sumSq / float32.length) : 0,
  };
}

export function LiveVoiceView({
  isVisible = true,
  profile,
  memories,
  tasks,
  notes,
  contacts,
  callLogs = [],
  connectedApps = [],
  smartDevices = [],
  smartRoutines = [],
  systemPermissions = [],
  cameraPermissionLevel = 'allow',
  screenPermissionLevel = 'allow',
  activeView = 'voice',
  isScreenSharing = false,
  screenStream = null,
  screenDisplaySurface = null,
  onStartScreenShare,
  onStopScreenShare,
  onCaptureScreenFrame,
  externalBridge,
  googleWorkspace,
  currentLocation,
  muteToggleTick = 0,
  activateTick = 0,
  onVoiceStateChange,
  onOpenLockScreen,
  onRecordVisionAudit,
  onToolAction,
  onUpdateProfile,
}: LiveVoiceViewProps) {
  const alwaysActive = profile.alwaysActive !== false;
  const backgroundMode = profile.backgroundMode !== false;
  const lockScreenMode = profile.lockScreenMode !== false;

  const [status, setStatus] = useState<
    'idle' | 'connecting' | 'active' | 'error'
  >('idle');
  const [isMuted, setIsMuted] = useState(false);
  const [keepScreenAwake, setKeepScreenAwake] = useState(false);
  const [needsGesture, setNeedsGesture] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [textInput, setTextInput] = useState('');
  const [micLevel, setMicLevel] = useState(0);
  const [aiLevel, setAiLevel] = useState(0);
  const [voiceGateStatus, setVoiceGateStatus] = useState<
    'idle' | 'verifying' | 'verified' | 'rejected'
  >('idle');
  const [voiceGateReason, setVoiceGateReason] = useState<string | null>(null);
  const [blockedVoiceCount, setBlockedVoiceCount] = useState(0);
  const [isEnrollingInline, setIsEnrollingInline] = useState(false);
  const [enrollProgressMs, setEnrollProgressMs] = useState(0);
  const [cameraStreamActive, setCameraStreamActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [backendUnreachable, setBackendUnreachable] = useState(false);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState(() => getBackendBaseUrl());
  const [serverTestStatus, setServerTestStatus] = useState<{
    state: 'idle' | 'testing' | 'ok' | 'fail';
    message?: string;
  }>({ state: 'idle' });
  const [nativeBgStatus, setNativeBgStatus] = useState<{
    ignoringBatteryOptimizations: boolean;
    serviceRunning: boolean;
  }>({
    ignoringBatteryOptimizations: !isNativeCapacitorApp(),
    serviceRunning: false,
  });

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const videoIntervalRef = useRef<number | null>(null);
  const screenPreviewVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenIntervalRef = useRef<number | null>(null);
  const activeViewRef = useRef(activeView);
  const isScreenSharingRef = useRef(isScreenSharing);
  const screenSurfaceRef = useRef(screenDisplaySurface);
  const onCaptureScreenFrameRef = useRef(onCaptureScreenFrame);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const isMutedRef = useRef(false);
  const isReadyRef = useRef(false);
  const isMountedRef = useRef(true);
  const sessionCounterRef = useRef(0);
  const statusRef = useRef(status);
  const profileRef = useRef(profile);
  const memoriesRef = useRef(memories);
  const tasksRef = useRef(tasks);
  const notesRef = useRef(notes);
  const contactsRef = useRef(contacts);
  const callLogsRef = useRef(callLogs);
  const connectedAppsRef = useRef(connectedApps);
  const smartDevicesRef = useRef(smartDevices);
  const smartRoutinesRef = useRef(smartRoutines);
  const systemPermissionsRef = useRef(systemPermissions);
  const externalBridgeRef = useRef(externalBridge);
  const googleWorkspaceRef = useRef(googleWorkspace);
  const currentLocationRef = useRef(currentLocation);
  const onToolActionRef = useRef(onToolAction);
  const onVoiceStateChangeRef = useRef(onVoiceStateChange);
  const pendingVoiceSavedConfirmRef = useRef(false);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const pendingAssistantNotifyRef = useRef('');

  // Always-Active Keepalive & Auto-Reconnect refs
  const manualStopRef = useRef(false);
  const needsGestureRef = useRef(false);
  const hasBootstrappedRef = useRef(false);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef(0);
  const heartbeatTimerRef = useRef<number | null>(null);
  const wsConnectTimerRef = useRef<number | null>(null);
  const watchdogTimerRef = useRef<number | null>(null);
  const lastHudEmitRef = useRef(0);

  // Voice Lock VAD & Speaker Gate refs
  const voiceLockEnabledRef = useRef(
    Boolean(profile.voiceLockEnabled && profile.ownerVoicePrint?.audioBase64)
  );
  const preRollChunkRef = useRef<Float32Array | null>(null);
  const isSpeakingRef = useRef(false);
  const speechChunksRef = useRef<Float32Array[]>([]);
  const silenceFramesRef = useRef(0);
  const aiCooldownUntilRef = useRef(0);
  const voiceGateTimerRef = useRef<number | null>(null);
  const enrollAbortRef = useRef<AbortController | null>(null);

  // Lock-Screen Background Keep-Alive & WakeLock refs
  const keepAliveAudioRef = useRef<HTMLAudioElement | null>(null);
  const keepAliveBlobUrlRef = useRef<string | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  const assistantName = profile.assistantName?.trim() || 'Jarvis';

  useEffect(() => {
    memoriesRef.current = memories;
    tasksRef.current = tasks;
    notesRef.current = notes;
    contactsRef.current = contacts;
    callLogsRef.current = callLogs;
    connectedAppsRef.current = connectedApps;
    smartDevicesRef.current = smartDevices;
    smartRoutinesRef.current = smartRoutines;
    systemPermissionsRef.current = systemPermissions;
    googleWorkspaceRef.current = googleWorkspace;
    currentLocationRef.current = currentLocation;
    onToolActionRef.current = onToolAction;
    onVoiceStateChangeRef.current = onVoiceStateChange;
    activeViewRef.current = activeView;
    isScreenSharingRef.current = isScreenSharing;
    screenSurfaceRef.current = screenDisplaySurface;
    onCaptureScreenFrameRef.current = onCaptureScreenFrame;
    externalBridgeRef.current = externalBridge;
  }, [
    memories,
    tasks,
    notes,
    contacts,
    callLogs,
    connectedApps,
    smartDevices,
    smartRoutines,
    systemPermissions,
    googleWorkspace,
    currentLocation,
    onToolAction,
    onVoiceStateChange,
    activeView,
    isScreenSharing,
    screenDisplaySurface,
    onCaptureScreenFrame,
    externalBridge,
  ]);

  useEffect(() => {
    const el = screenPreviewVideoRef.current;
    if (!el) return;
    if (isScreenSharing && !cameraStreamActive && screenStream) {
      el.srcObject = screenStream;
      void el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [isScreenSharing, cameraStreamActive, screenStream]);

  useEffect(() => {
    if (screenIntervalRef.current) {
      window.clearInterval(screenIntervalRef.current);
      screenIntervalRef.current = null;
    }
    if (status === 'active' && isScreenSharing && !cameraStreamActive) {
      screenIntervalRef.current = window.setInterval(() => {
        if (
          !isReadyRef.current ||
          statusRef.current !== 'active' ||
          wsRef.current?.readyState !== WebSocket.OPEN
        ) {
          return;
        }
        const frame = onCaptureScreenFrameRef.current?.(960, 0.72);
        if (frame && frame.base64) {
          wsRef.current.send(
            JSON.stringify({ type: 'video', data: frame.base64 })
          );
        }
      }, 1000);
    }
    return () => {
      if (screenIntervalRef.current) {
        window.clearInterval(screenIntervalRef.current);
        screenIntervalRef.current = null;
      }
    };
  }, [status, isScreenSharing, cameraStreamActive]);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    needsGestureRef.current = needsGesture;
  }, [needsGesture]);

  const latestTranscriptText =
    transcripts.length > 0 ? transcripts[transcripts.length - 1].text : undefined;

  useEffect(() => {
    const now = Date.now();
    const isLevelOnly = status === 'active' && !isReconnecting && !needsGesture;
    if (isLevelOnly && now - lastHudEmitRef.current < 150) {
      return;
    }
    lastHudEmitRef.current = now;
    onVoiceStateChangeRef.current?.({
      status,
      isMuted,
      micLevel,
      aiLevel,
      needsGesture,
      isReconnecting,
      voiceGateStatus,
      blockedVoiceCount,
      latestTranscript: latestTranscriptText,
      error: errorMsg,
    });
  }, [
    status,
    isMuted,
    micLevel,
    aiLevel,
    needsGesture,
    isReconnecting,
    voiceGateStatus,
    blockedVoiceCount,
    latestTranscriptText,
    errorMsg,
  ]);

  useEffect(() => {
    profileRef.current = profile;
    if (hasBootstrappedRef.current && profile.alwaysActive !== false) {
      if (
        !manualStopRef.current &&
        !needsGestureRef.current &&
        statusRef.current === 'idle'
      ) {
        void startVoiceSession(profile, false, true);
      }
    }
    const enabled = Boolean(
      profile.voiceLockEnabled && profile.ownerVoicePrint?.audioBase64
    );
    voiceLockEnabledRef.current = enabled;
    isSpeakingRef.current = false;
    speechChunksRef.current = [];
    silenceFramesRef.current = 0;
    preRollChunkRef.current = null;

    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'update_voice_lock',
          voiceLock: enabled
            ? {
                enabled: true,
                ownerAudioBase64: profile.ownerVoicePrint?.audioBase64,
                ownerMimeType: profile.ownerVoicePrint?.mimeType || 'audio/wav',
                ownerPitchHz: profile.ownerVoicePrint?.pitchHz,
                ownerPitchRangeHz: profile.ownerVoicePrint?.pitchRangeHz,
                ownerExtraSamples: profile.ownerVoicePrint?.extraSamples,
                ownerName: profile.userName || undefined,
              }
            : { enabled: false },
        })
      );
    }
  }, [profile]);

  useEffect(() => {
    isMutedRef.current = isMuted;
    if ('mediaSession' in navigator && status === 'active') {
      navigator.mediaSession.playbackState = isMuted ? 'paused' : 'playing';
    }
  }, [isMuted, status]);

  useEffect(() => {
    if (muteToggleTick > 0) {
      setIsMuted((m) => !m);
    }
  }, [muteToggleTick]);

  useEffect(() => {
    if (activateTick > 0) {
      manualStopRef.current = false;
      needsGestureRef.current = false;
      setNeedsGesture(false);
      reconnectAttemptRef.current = 0;
      void startVoiceSession(undefined, false, true, true);
    }
  }, [activateTick]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts]);

  // Manage Screen Wake Lock when requested
  useEffect(() => {
    let active = true;

    const requestWakeLock = async () => {
      if (!keepScreenAwake || status !== 'active') return;
      if ('wakeLock' in navigator) {
        try {
          const sentinel = await navigator.wakeLock.request('screen');
          if (active) {
            wakeLockRef.current = sentinel;
          } else {
            await sentinel.release();
          }
        } catch {
          // Wake lock not permitted on this device/state
        }
      }
    };

    const releaseWakeLock = async () => {
      if (wakeLockRef.current) {
        try {
          await wakeLockRef.current.release();
        } catch {
          // Ignore
        }
        wakeLockRef.current = null;
      }
    };

    if (keepScreenAwake && status === 'active') {
      void requestWakeLock();
    } else {
      void releaseWakeLock();
    }

    const onVisChange = () => {
      if (document.visibilityState === 'visible' && keepScreenAwake && status === 'active') {
        void requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisChange);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisChange);
      void releaseWakeLock();
    };
  }, [keepScreenAwake, status]);

  const stopPlaybackQueue = () => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped source
      }
    }
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    setAiLevel(0);
  };

  // Sync dynamic MediaSession widget on phone Lock Screen whenever voice state updates
  const isAiSpeakingNow = aiLevel > 0.05;
  useEffect(() => {
    if (
      status !== 'active' ||
      (profile.lockScreenMode === false && profile.backgroundMode === false)
    ) {
      return;
    }
    const statusLabel = isReconnecting
      ? 'Reconnecting...'
      : isAiSpeakingNow
        ? 'Speaking'
        : isMuted
          ? 'Muted'
          : 'Listening';
    syncLockScreenMediaSession({
      assistantName,
      statusLabel,
      voiceLockActive: Boolean(profile.voiceLockEnabled && profile.ownerVoicePrint),
      isMuted,
      onUnmute: () => {
        setIsMuted(false);
        void inputCtxRef.current?.resume().catch(() => {});
        void outputCtxRef.current?.resume().catch(() => {});
        if (keepAliveAudioRef.current?.paused) {
          void keepAliveAudioRef.current.play().catch(() => {});
        }
      },
      onMute: () => {
        setIsMuted(true);
      },
      onReconnect: () => {
        reconnectAttemptRef.current = 0;
        cleanupSession(false);
        void startVoiceSession(undefined, false, true);
      },
      onStop: () => {
        handleEndVoice();
      },
    });
  }, [
    status,
    isMuted,
    isAiSpeakingNow,
    isReconnecting,
    assistantName,
    profile.lockScreenMode,
    profile.backgroundMode,
    profile.voiceLockEnabled,
    profile.ownerVoicePrint,
  ]);

  useEffect(() => {
    if (!isNativeCapacitorApp()) return;
    const refreshNativeBg = () => {
      void getBackgroundServiceStatus().then((st) => {
        if (!isMountedRef.current) return;
        setNativeBgStatus({
          ignoringBatteryOptimizations: st.ignoringBatteryOptimizations,
          serviceRunning: st.serviceRunning,
        });
      });
    };
    refreshNativeBg();
    const onFocusOrVis = () => {
      if (document.visibilityState === 'visible') {
        refreshNativeBg();
      }
    };
    window.addEventListener('focus', refreshNativeBg);
    document.addEventListener('visibilitychange', onFocusOrVis);
    return () => {
      window.removeEventListener('focus', refreshNativeBg);
      document.removeEventListener('visibilitychange', onFocusOrVis);
    };
  }, [backgroundMode]);

  const startBackgroundKeepAlive = () => {
    if (
      profileRef.current.lockScreenMode === false &&
      profileRef.current.backgroundMode === false
    ) {
      return;
    }

    try {
      if (!keepAliveBlobUrlRef.current) {
        keepAliveBlobUrlRef.current = createSilentWavBlobUrl();
      }
      if (!keepAliveAudioRef.current) {
        const audioEl = new Audio(keepAliveBlobUrlRef.current);
        audioEl.setAttribute('playsinline', 'true');
        audioEl.loop = true;
        audioEl.volume = 0.01;
        keepAliveAudioRef.current = audioEl;
      }
      void keepAliveAudioRef.current.play().catch(() => {});
    } catch {
      // Ignore if audio element blocked before gesture
    }

    if (watchdogTimerRef.current) {
      window.clearInterval(watchdogTimerRef.current);
    }
    watchdogTimerRef.current = window.setInterval(() => {
      if (statusRef.current !== 'active') return;
      if (inputCtxRef.current?.state === 'suspended') {
        void inputCtxRef.current.resume().catch(() => {});
      }
      if (outputCtxRef.current?.state === 'suspended') {
        void outputCtxRef.current.resume().catch(() => {});
      }
      if (
        (profileRef.current.lockScreenMode !== false ||
          profileRef.current.backgroundMode !== false) &&
        keepAliveAudioRef.current &&
        keepAliveAudioRef.current.paused &&
        !isMutedRef.current
      ) {
        void keepAliveAudioRef.current.play().catch(() => {});
      }
    }, 4500);
  };

  const stopBackgroundKeepAlive = () => {
    if (watchdogTimerRef.current) {
      window.clearInterval(watchdogTimerRef.current);
      watchdogTimerRef.current = null;
    }
    if (keepAliveAudioRef.current) {
      keepAliveAudioRef.current.pause();
      keepAliveAudioRef.current.removeAttribute('src');
      keepAliveAudioRef.current = null;
    }
    if (keepAliveBlobUrlRef.current) {
      URL.revokeObjectURL(keepAliveBlobUrlRef.current);
      keepAliveBlobUrlRef.current = null;
    }
    clearLockScreenMediaSession();
  };

  const appendTranscript = (
    role: TranscriptEntry['role'],
    text: string,
    mergeLast = false
  ) => {
    if (!text.trim()) return;
    setTranscripts((prev) => {
      if (mergeLast && prev.length > 0 && prev[prev.length - 1].role === role) {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...updated[updated.length - 1],
          text: `${updated[updated.length - 1].text}${text}`,
        };
        return updated;
      }
      return [...prev, { id: crypto.randomUUID(), role, text }];
    });
  };

  const stopVoiceCamera = () => {
    if (videoIntervalRef.current) {
      window.clearInterval(videoIntervalRef.current);
      videoIntervalRef.current = null;
    }
    if (videoStreamRef.current) {
      videoStreamRef.current.getTracks().forEach((t) => t.stop());
      videoStreamRef.current = null;
    }
    if (videoElRef.current) {
      videoElRef.current.srcObject = null;
    }
    setCameraStreamActive(false);
  };

  const startVoiceCamera = async () => {
    if (cameraPermissionLevel === 'deny') {
      setCameraError('Camera access is denied in System Permissions.');
      onRecordVisionAudit?.(
        'live_voice_camera',
        'blocked',
        'Blocked by camera=deny policy'
      );
      return;
    }

    setCameraError(null);
    stopVoiceCamera();
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      videoStreamRef.current = camStream;
      if (videoElRef.current) {
        videoElRef.current.srcObject = camStream;
        await videoElRef.current.play().catch(() => {});
      }
      setCameraStreamActive(true);
      onRecordVisionAudit?.(
        'live_voice_camera',
        'allowed',
        '1 FPS camera stream attached to Live Voice'
      );

      videoIntervalRef.current = window.setInterval(() => {
        if (
          !isReadyRef.current ||
          statusRef.current !== 'active' ||
          wsRef.current?.readyState !== WebSocket.OPEN ||
          !videoElRef.current
        ) {
          return;
        }
        const frame = captureJpegFrameFromVideo(videoElRef.current, 640, 0.72);
        if (frame && frame.base64) {
          wsRef.current.send(
            JSON.stringify({ type: 'video', data: frame.base64 })
          );
        }
      }, 1000);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to start camera feed.';
      setCameraError(msg);
      stopVoiceCamera();
      onRecordVisionAudit?.('live_voice_camera', 'blocked', msg);
    }
  };

  const cleanupSession = (clearReconnect = true) => {
    sessionCounterRef.current += 1;
    isReadyRef.current = false;
    pendingAssistantNotifyRef.current = '';
    stopPlaybackQueue();
    stopBackgroundKeepAlive();
    stopVoiceCamera();
    if (screenIntervalRef.current) {
      window.clearInterval(screenIntervalRef.current);
      screenIntervalRef.current = null;
    }

    if (wsConnectTimerRef.current) {
      window.clearTimeout(wsConnectTimerRef.current);
      wsConnectTimerRef.current = null;
    }
    if (heartbeatTimerRef.current) {
      window.clearInterval(heartbeatTimerRef.current);
      heartbeatTimerRef.current = null;
    }
    if (clearReconnect && reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
      setIsReconnecting(false);
    }

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      const staleWs = wsRef.current;
      wsRef.current = null;
      staleWs.onopen = null;
      staleWs.onmessage = null;
      staleWs.onerror = null;
      staleWs.onclose = null;
      try {
        staleWs.close();
      } catch {
        // Ignore close error
      }
    }
    setMicLevel(0);
    setAiLevel(0);
  };

  const probeBackendHealth = async (contextLabel?: string): Promise<boolean> => {
    const activeBase = getBackendBaseUrl() || window.location.origin;
    const isManual = contextLabel === 'manual-test';
    const maxAttempts = isManual ? 1 : 2;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const controller = new AbortController();
      const timeoutMs = attempt === 1 ? 7000 : 12000;
      const timer = window.setTimeout(() => controller.abort(), timeoutMs);
      try {
        const resp = await apiFetch('/api/health', {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (resp.ok) {
          setBackendUnreachable(false);
          setErrorMsg(null);
          return true;
        }
        // Free-tier hosts like Render return 502/503 briefly while waking up.
        if ((resp.status === 502 || resp.status === 503 || resp.status === 504) && attempt < maxAttempts) {
          setErrorMsg('JARVIS server start ho raha hai... auto-connecting...');
          await new Promise((r) => window.setTimeout(r, 2500));
          continue;
        }
        setBackendUnreachable(true);
        const detail =
          resp.status === 502 || resp.status === 503 || resp.status === 504
            ? 'JARVIS server abhi sleep mode se jaag raha hai (502/503). 20-30 second baad Retry dabayein.'
            : resp.status === 404
              ? `JARVIS voice server (${activeBase}) offline hai (HTTP 404).`
              : resp.status === 401 || resp.status === 403 || resp.type === 'opaqueredirect'
                ? 'JARVIS server ko login/authorization chahiye.'
                : `JARVIS voice server returned HTTP ${resp.status}.`;
        setErrorMsg(detail);
        return false;
      } catch (err) {
        if (attempt < maxAttempts) {
          setErrorMsg('JARVIS server se auto-connect ho raha hai...');
          await new Promise((r) => window.setTimeout(r, 2000));
          continue;
        }
        setBackendUnreachable(true);
        const reason =
          contextLabel === 'timeout' || (err instanceof Error && err.name === 'AbortError')
            ? 'wake up hone mein time le raha hai'
            : 'abhi connect nahi ho pa raha';
        setErrorMsg(
          `JARVIS server ${reason}. Internet check karein ya Retry dabayein.`
        );
        return false;
      } finally {
        window.clearTimeout(timer);
      }
    }
    return false;
  };

  const MAX_AUTO_RECONNECT = 3;

  const scheduleReconnect = () => {
    if (
      !isMountedRef.current ||
      manualStopRef.current ||
      needsGestureRef.current ||
      profileRef.current.alwaysActive === false
    ) {
      setIsReconnecting(false);
      return;
    }
    if (reconnectTimerRef.current) return;

    const attempt = reconnectAttemptRef.current;
    if (attempt >= MAX_AUTO_RECONNECT) {
      setIsReconnecting(false);
      statusRef.current = 'error';
      setStatus('error');
      setErrorMsg((prev) =>
        prev && /HTTP \d+|unreachable|timed out|offline|published/i.test(prev)
          ? prev
          : 'Live voice link paused after repeated connection drops. Tap Activate Voice when ready.'
      );
      void probeBackendHealth('reconnect-limit');
      return;
    }

    reconnectAttemptRef.current = attempt + 1;
    const delayMs = Math.min(8000, Math.round(1500 * Math.pow(1.5, attempt)));
    setIsReconnecting(true);
    reconnectTimerRef.current = window.setTimeout(() => {
      reconnectTimerRef.current = null;
      if (
        !isMountedRef.current ||
        manualStopRef.current ||
        needsGestureRef.current ||
        profileRef.current.alwaysActive === false
      ) {
        setIsReconnecting(false);
        return;
      }
      void startVoiceSession(undefined, false, true);
    }, delayMs);
  };

  useEffect(() => {
    isMountedRef.current = true;

    const bootstrapVoice = async () => {
      if (profileRef.current.alwaysActive === false) return;
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        needsGestureRef.current = true;
        setNeedsGesture(true);
        return;
      }
      if (navigator.permissions?.query) {
        try {
          const perm = await navigator.permissions.query({
            name: 'microphone' as PermissionName,
          });
          if (!isMountedRef.current) return;
          if (perm.state === 'denied') {
            needsGestureRef.current = true;
            setNeedsGesture(true);
            setIsReconnecting(false);
            setErrorMsg(
              'Microphone permission denied. Allow Microphone in browser settings or tap Activate.'
            );
            return;
          }
        } catch {
          // Permissions query unsupported on this browser; proceed normally
        }
      }
      hasBootstrappedRef.current = true;
      void startVoiceSession();
    };

    void bootstrapVoice().finally(() => {
      hasBootstrappedRef.current = true;
    });

    const handleVisibilityRecovery = () => {
      if (document.visibilityState === 'hidden') {
        if (
          (profileRef.current.lockScreenMode !== false ||
            profileRef.current.backgroundMode !== false) &&
          keepAliveAudioRef.current &&
          keepAliveAudioRef.current.paused &&
          !isMutedRef.current
        ) {
          void keepAliveAudioRef.current.play().catch(() => {});
        }
        return;
      }
      if (inputCtxRef.current?.state === 'suspended') {
        void inputCtxRef.current.resume().catch(() => {});
      }
      if (outputCtxRef.current?.state === 'suspended') {
        void outputCtxRef.current.resume().catch(() => {});
      }
      if (keepAliveAudioRef.current && keepAliveAudioRef.current.paused) {
        void keepAliveAudioRef.current.play().catch(() => {});
      }
      if (
        profileRef.current.alwaysActive !== false &&
        !manualStopRef.current &&
        !needsGestureRef.current &&
        (statusRef.current === 'idle' || statusRef.current === 'error')
      ) {
        reconnectAttemptRef.current = 0;
        void startVoiceSession(undefined, false, true);
      }
    };

    const handleOnlineRecovery = () => {
      if (
        profileRef.current.alwaysActive !== false &&
        !manualStopRef.current &&
        !needsGestureRef.current &&
        (statusRef.current === 'idle' || statusRef.current === 'error')
      ) {
        reconnectAttemptRef.current = 0;
        void startVoiceSession(undefined, false, true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityRecovery);
    window.addEventListener('online', handleOnlineRecovery);

    return () => {
      isMountedRef.current = false;
      document.removeEventListener('visibilitychange', handleVisibilityRecovery);
      window.removeEventListener('online', handleOnlineRecovery);
      enrollAbortRef.current?.abort();
      if (voiceGateTimerRef.current) {
        window.clearTimeout(voiceGateTimerRef.current);
      }
      cleanupSession(true);
    };
  }, []);

  const startVoiceSession = async (
    overrideProfile?: UserProfile,
    announceVoiceSaved = false,
    preserveTranscripts = false,
    forceRestart = false
  ) => {
    if (forceRestart) {
      cleanupSession(true);
      statusRef.current = 'idle';
    } else if (
      statusRef.current === 'connecting' ||
      statusRef.current === 'active'
    ) {
      return;
    }
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    manualStopRef.current = false;
    const activeProfile = overrideProfile || profileRef.current;
    pendingVoiceSavedConfirmRef.current = announceVoiceSaved;
    const sessionId = ++sessionCounterRef.current;
    statusRef.current = 'connecting';
    setBackendUnreachable(false);
    setErrorMsg(null);
    setVoiceGateStatus('idle');
    setVoiceGateReason(null);
    setStatus('connecting');
    if (!preserveTranscripts) {
      setTranscripts([]);
    }

    try {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        throw Object.assign(
          new Error('Microphone API unavailable in this browser context.'),
          { name: 'NotAllowedError' }
        );
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (!isMountedRef.current || sessionCounterRef.current !== sessionId) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;

      const audioTrack = stream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.onended = () => {
          if (
            isMountedRef.current &&
            sessionCounterRef.current === sessionId &&
            !manualStopRef.current
          ) {
            statusRef.current = 'idle';
            setStatus('idle');
            cleanupSession(false);
            scheduleReconnect();
          }
        };
      }

      const createSafeAudioContext = (sampleRate: number): AudioContext => {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) {
          throw new Error('Web Audio API is unavailable in this browser.');
        }
        try {
          return new AudioCtx({ sampleRate });
        } catch {
          return new AudioCtx();
        }
      };

      const resumeAudioSafe = (ctx: AudioContext) =>
        Promise.race([
          ctx.resume().catch(() => {}),
          new Promise<void>((resolve) => window.setTimeout(resolve, 450)),
        ]);

      const inputCtx = createSafeAudioContext(16000);
      const outputCtx = createSafeAudioContext(24000);
      await resumeAudioSafe(inputCtx);
      await resumeAudioSafe(outputCtx);
      if (!isMountedRef.current || sessionCounterRef.current !== sessionId) {
        stream.getTracks().forEach((t) => t.stop());
        inputCtx.close().catch(() => {});
        outputCtx.close().catch(() => {});
        return;
      }
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = 0;

      const ws = new WebSocket(getLiveWebSocketUrl());
      wsRef.current = ws;

      wsConnectTimerRef.current = window.setTimeout(() => {
        if (sessionCounterRef.current !== sessionId || isReadyRef.current) return;
        const timeoutErr = 'Voice server connection timed out.';
        recordJarvisIncident({ source: 'voice', message: timeoutErr });
        setErrorMsg(timeoutErr);
        statusRef.current = 'error';
        setStatus('error');
        cleanupSession(false);
        void probeBackendHealth('timeout').then((ok) => {
          if (!isMountedRef.current) return;
          if (!ok) {
            manualStopRef.current = true;
            setIsReconnecting(false);
          } else {
            scheduleReconnect();
          }
        });
      }, 9000);

      ws.onopen = () => {
        if (heartbeatTimerRef.current) {
          window.clearInterval(heartbeatTimerRef.current);
        }
        heartbeatTimerRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 20000);

        const lockActive = Boolean(
          activeProfile.voiceLockEnabled &&
            activeProfile.ownerVoicePrint?.audioBase64
        );
        ws.send(
          JSON.stringify({
            type: 'setup',
            profile: activeProfile,
            memories: memoriesRef.current,
            tasks: tasksRef.current,
            notes: notesRef.current,
            contacts: contactsRef.current,
            recentCallLogs: callLogsRef.current.slice(0, 20),
            connectedApps: connectedAppsRef.current,
            smartDevices: smartDevicesRef.current,
            smartRoutines: smartRoutinesRef.current,
            systemPermissions: systemPermissionsRef.current.map((p) => ({
              id: p.id,
              label: p.label,
              accessLevel: p.accessLevel,
              requireVoiceLock: p.requireVoiceLock,
            })),
            googleWorkspace: googleWorkspaceRef.current,
            currentLocation: currentLocationRef.current || undefined,
            clientTimeContext: getClientTimeContext(),
            screenContext: {
              activeView: activeViewRef.current,
              isScreenSharing: isScreenSharingRef.current,
              displaySurface: screenSurfaceRef.current || undefined,
              visibleControls: collectVisibleScreenElements(30),
              externalBridge: externalBridgeRef.current,
            },
            voiceLock: lockActive
              ? {
                  enabled: true,
                  ownerAudioBase64: activeProfile.ownerVoicePrint?.audioBase64,
                  ownerMimeType:
                    activeProfile.ownerVoicePrint?.mimeType || 'audio/wav',
                  ownerPitchHz: activeProfile.ownerVoicePrint?.pitchHz,
                  ownerPitchRangeHz: activeProfile.ownerVoicePrint?.pitchRangeHz,
                  ownerExtraSamples: activeProfile.ownerVoicePrint?.extraSamples,
                  ownerName: activeProfile.userName || undefined,
                }
              : { enabled: false },
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            type:
              | 'ready'
              | 'pong'
              | 'audio'
              | 'input_transcript'
              | 'output_transcript'
              | 'interrupted'
              | 'turn_complete'
              | 'tool_call'
              | 'voice_verified'
              | 'voice_rejected'
              | 'voice_noise_ignored'
              | 'error'
              | 'closed';
            data?: string;
            text?: string;
            reason?: string;
            name?: ToolAction['name'];
            args?: Record<string, unknown>;
            message?: string;
          };

          if (msg.type === 'pong') {
            return;
          }

          if (msg.type === 'ready') {
            if (wsConnectTimerRef.current) {
              window.clearTimeout(wsConnectTimerRef.current);
              wsConnectTimerRef.current = null;
            }
            isReadyRef.current = true;
            reconnectAttemptRef.current = 0;
            needsGestureRef.current = false;
            setBackendUnreachable(false);
            setNeedsGesture(false);
            setIsReconnecting(false);
            statusRef.current = 'active';
            setStatus('active');
            startBackgroundKeepAlive();

            if (pendingVoiceSavedConfirmRef.current) {
              pendingVoiceSavedConfirmRef.current = false;
              appendTranscript(
                'system',
                'Voiceprint saved — Voice Lock ab active hai (sirf aapki awaaz).',
                false
              );
              ws.send(
                JSON.stringify({
                  type: 'text',
                  text: 'The owner just saved their voiceprint for Voice Lock. Reply in 1 short sentence confirming their voice is saved and from now on you will only recognize and answer their voice, nobody else.',
                })
              );
            }

            const source = inputCtx.createMediaStreamSource(stream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            processorRef.current = processor;
            const actualInputRate = inputCtx.sampleRate || 16000;

            processor.onaudioprocess = (e) => {
              if (!isReadyRef.current || isMutedRef.current) {
                setMicLevel(0);
                return;
              }
              if (ws.readyState !== WebSocket.OPEN) return;

              const rawChannel = e.inputBuffer.getChannelData(0);
              const channelData = resampleFloat32(rawChannel, actualInputRate, 16000);

              if (!voiceLockEnabledRef.current) {
                const { base64, rms } = float32ToInt16Base64(channelData);
                setMicLevel(Math.min(1, rms * 5));
                ws.send(JSON.stringify({ type: 'audio', data: base64 }));
                return;
              }

              // Owner Voice Lock active: buffer 16kHz speech turns via VAD and verify speaker before forwarding
              let sumSq = 0;
              for (let i = 0; i < channelData.length; i++) {
                sumSq += channelData[i] * channelData[i];
              }
              const rms = channelData.length > 0 ? Math.sqrt(sumSq / channelData.length) : 0;
              setMicLevel(Math.min(1, rms * 5));

              const aiPlaying =
                activeSourcesRef.current.size > 0 ||
                Date.now() < aiCooldownUntilRef.current;
              if (aiPlaying && rms < 0.08) {
                return;
              }

              const SPEECH_THRESHOLD = 0.014;
              const SILENCE_THRESHOLD = 0.01;
              // Target ~750ms pause to finish utterance & ~9s max utterance regardless of device hardware sample rate
              const totalCapturedSamples = speechChunksRef.current.reduce(
                (acc, c) => acc + c.length,
                0
              );
              const silenceChunkSamples = channelData.length || 1365;
              const requiredSilenceFrames = Math.max(
                3,
                Math.round((16000 * 0.72) / silenceChunkSamples)
              );

              if (!isSpeakingRef.current) {
                if (rms >= SPEECH_THRESHOLD) {
                  isSpeakingRef.current = true;
                  silenceFramesRef.current = 0;
                  speechChunksRef.current = preRollChunkRef.current
                    ? [preRollChunkRef.current, new Float32Array(channelData)]
                    : [new Float32Array(channelData)];
                  preRollChunkRef.current = null;
                } else {
                  preRollChunkRef.current = new Float32Array(channelData);
                }
              } else {
                speechChunksRef.current.push(new Float32Array(channelData));
                if (rms < SILENCE_THRESHOLD) {
                  silenceFramesRef.current += 1;
                } else {
                  silenceFramesRef.current = 0;
                }

                const newTotalSamples = totalCapturedSamples + channelData.length;
                const shouldFlush =
                  (silenceFramesRef.current >= requiredSilenceFrames &&
                    newTotalSamples >= 9600) ||
                  newTotalSamples >= 16000 * 9;

                if (shouldFlush) {
                  const capturedChunks = speechChunksRef.current;
                  isSpeakingRef.current = false;
                  silenceFramesRef.current = 0;
                  speechChunksRef.current = [];
                  preRollChunkRef.current = null;

                  const merged = mergeFloat32Chunks(capturedChunks);
                  if (hasAudibleSpeech(merged, 16000)) {
                    const wavBase64 = encodePcm16ToWavBase64([merged], 16000);
                    const pcmBase64 = float32ChunksToInt16Base64([merged]);
                    setVoiceGateStatus('verifying');
                    setVoiceGateReason(null);
                    ws.send(
                      JSON.stringify({
                        type: 'voice_turn',
                        wavBase64,
                        pcmBase64,
                      })
                    );
                  }
                }
              }
            };

            source.connect(processor);
            processor.connect(inputCtx.destination);
          } else if (msg.type === 'voice_verified') {
            setVoiceGateStatus('verified');
            setVoiceGateReason(null);
            if (voiceGateTimerRef.current) {
              window.clearTimeout(voiceGateTimerRef.current);
            }
            voiceGateTimerRef.current = window.setTimeout(() => {
              setVoiceGateStatus('idle');
            }, 1800);
          } else if (msg.type === 'voice_noise_ignored') {
            setVoiceGateStatus('idle');
            setVoiceGateReason(null);
          } else if (msg.type === 'voice_rejected') {
            setVoiceGateStatus('rejected');
            setBlockedVoiceCount((c) => c + 1);
            const reasonText =
              msg.reason || 'Unrecognized voice ignored.';
            setVoiceGateReason(reasonText);
            appendTranscript(
              'system',
              `Voice Lock: ${reasonText} — Doosre ki awaaz ignore ki gayi (Jarvis chup raha).`,
              false
            );
            if (voiceGateTimerRef.current) {
              window.clearTimeout(voiceGateTimerRef.current);
            }
            voiceGateTimerRef.current = window.setTimeout(() => {
              setVoiceGateStatus('idle');
              setVoiceGateReason(null);
            }, 3500);
          } else if (msg.type === 'audio' && msg.data) {
            const ctx = outputCtxRef.current;
            if (!ctx) return;
            if (ctx.state === 'suspended') {
              void ctx.resume();
            }

            const { float32, rms } = base64Pcm24kToFloat32(msg.data);
            setAiLevel(Math.min(1, rms * 4.5));

            const buffer = ctx.createBuffer(1, float32.length, 24000);
            buffer.getChannelData(0).set(float32);

            const src = ctx.createBufferSource();
            src.buffer = buffer;
            src.connect(ctx.destination);

            const now = ctx.currentTime;
            const startTime = Math.max(now, nextStartTimeRef.current);
            src.start(startTime);
            nextStartTimeRef.current = startTime + buffer.duration;

            activeSourcesRef.current.add(src);
            src.onended = () => {
              activeSourcesRef.current.delete(src);
              if (activeSourcesRef.current.size === 0) {
                aiCooldownUntilRef.current = Date.now() + 350;
                setAiLevel(0);
              }
            };
          } else if (msg.type === 'input_transcript' && msg.text) {
            appendTranscript('user', msg.text, true);
          } else if (msg.type === 'output_transcript' && msg.text) {
            pendingAssistantNotifyRef.current += msg.text;
            appendTranscript('assistant', msg.text, true);
          } else if (msg.type === 'turn_complete') {
            const spokenText = pendingAssistantNotifyRef.current.trim();
            pendingAssistantNotifyRef.current = '';
            if (
              spokenText &&
              document.visibilityState === 'hidden' &&
              profileRef.current.lockScreenAlerts
            ) {
              void sendLockScreenNotification(assistantName, spokenText);
            }
          } else if (msg.type === 'interrupted') {
            pendingAssistantNotifyRef.current = '';
            stopPlaybackQueue();
          } else if (msg.type === 'tool_call' && msg.name && msg.args) {
            const summary = onToolActionRef.current(msg.name, msg.args);
            appendTranscript('system', summary, false);
            if (
              document.visibilityState === 'hidden' &&
              profileRef.current.lockScreenAlerts
            ) {
              void sendLockScreenNotification(`${assistantName} Action`, summary);
            }
          } else if (msg.type === 'error') {
            const vErr = msg.message || 'Voice link encountered an error.';
            recordJarvisIncident({ source: 'voice', message: vErr });
            setErrorMsg(vErr);
            statusRef.current = 'error';
            setStatus('error');
            const isQuotaOrAuthError =
              /429|resource_exhausted|quota|rate limit|billing|api key|permission_denied|not configured|not found|404/i.test(
                vErr
              );
            cleanupSession(isQuotaOrAuthError);
            if (isQuotaOrAuthError) {
              manualStopRef.current = true;
              setIsReconnecting(false);
            } else {
              scheduleReconnect();
            }
          } else if (msg.type === 'closed') {
            const closeReason = msg.reason || '';
            const isFatalClose =
              /429|resource_exhausted|quota|rate limit|billing|api key|permission_denied|not configured|not found|404/i.test(
                closeReason
              );
            if (isFatalClose) {
              manualStopRef.current = true;
              setIsReconnecting(false);
              setErrorMsg(closeReason || 'Live voice session closed by API quota or policy.');
              statusRef.current = 'error';
              setStatus('error');
              cleanupSession(true);
            } else {
              statusRef.current = 'idle';
              setStatus('idle');
              cleanupSession(false);
              scheduleReconnect();
            }
          }
        } catch {
          // Ignore malformed packet
        }
      };

      ws.onerror = () => {
        if (sessionCounterRef.current !== sessionId) return;
        const wsErr = 'Unable to establish live voice connection.';
        recordJarvisIncident({ source: 'voice', message: wsErr });
        setErrorMsg(wsErr);
        statusRef.current = 'error';
        setStatus('error');
        cleanupSession(false);
        void probeBackendHealth('ws-error').then((ok) => {
          if (!isMountedRef.current) return;
          if (!ok) {
            manualStopRef.current = true;
            setIsReconnecting(false);
          } else {
            scheduleReconnect();
          }
        });
      };

      ws.onclose = (ev) => {
        if (sessionCounterRef.current !== sessionId) return;
        const closeReason = ev?.reason || '';
        const isQuotaOrAuthClose =
          /429|resource_exhausted|quota|rate limit|billing|api key|permission_denied|not configured|not found|404/i.test(
            closeReason
          );
        if (manualStopRef.current || isQuotaOrAuthClose) {
          if (isQuotaOrAuthClose) {
            manualStopRef.current = true;
            setErrorMsg(closeReason);
            statusRef.current = 'error';
            setStatus('error');
          }
          setIsReconnecting(false);
          cleanupSession(true);
          return;
        }
        const neverOpened = !isReadyRef.current;
        statusRef.current = 'idle';
        setStatus('idle');
        cleanupSession(false);
        if (neverOpened) {
          void probeBackendHealth('ws-close').then((ok) => {
            if (!isMountedRef.current) return;
            if (!ok) {
              manualStopRef.current = true;
              setIsReconnecting(false);
              statusRef.current = 'error';
              setStatus('error');
            } else {
              scheduleReconnect();
            }
          });
        } else {
          scheduleReconnect();
        }
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message.toLowerCase() : '';
      const errName = err instanceof Error ? err.name : '';
      const gestureBlocked =
        errName === 'NotAllowedError' ||
        errName === 'PermissionDeniedError' ||
        errMsg.includes('permission') ||
        errMsg.includes('denied') ||
        errMsg.includes('allowed') ||
        errMsg.includes('gesture');
      if (gestureBlocked) {
        needsGestureRef.current = true;
        setNeedsGesture(true);
      }
      setErrorMsg(
        gestureBlocked
          ? 'Tap the Jarvis core or Activate button once to allow always-active microphone access.'
          : 'Unable to start live voice microphone stream.'
      );
      statusRef.current = 'error';
      setStatus('error');
      cleanupSession(true);
    }
  };

  const handleEndVoice = () => {
    manualStopRef.current = true;
    cleanupSession(true);
    statusRef.current = 'idle';
    setStatus('idle');
  };

  const handleQuickEnrollVoiceLock = async () => {
    setErrorMsg(null);
    cleanupSession();
    statusRef.current = 'idle';
    setStatus('idle');
    const controller = new AbortController();
    enrollAbortRef.current = controller;
    setIsEnrollingInline(true);
    setEnrollProgressMs(0);

    try {
      const sample = await captureWavVoiceSample({
        durationMs: 4500,
        onLevel: setMicLevel,
        onProgress: setEnrollProgressMs,
        signal: controller.signal,
      });

      const nextProfile: UserProfile = {
        ...profileRef.current,
        voiceLockEnabled: true,
        ownerVoicePrint: {
          audioBase64: sample.audioBase64,
          mimeType: sample.mimeType,
          recordedAt: Date.now(),
          durationSec: sample.durationSec,
          pitchHz: sample.pitchHz,
          pitchRangeHz: sample.pitchHz ? [sample.pitchHz, sample.pitchHz] : undefined,
        },
      };
      profileRef.current = nextProfile;
      voiceLockEnabledRef.current = true;
      onUpdateProfile(nextProfile);
      setIsEnrollingInline(false);
      setEnrollProgressMs(0);
      setMicLevel(0);
      void startVoiceSession(nextProfile, true);
    } catch (err) {
      setIsEnrollingInline(false);
      setEnrollProgressMs(0);
      setMicLevel(0);
      if (!(err instanceof Error && err.message.includes('cancelled'))) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to record voiceprint.'
        );
      }
    } finally {
      enrollAbortRef.current = null;
    }
  };

  const handleSendQuickText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim() || wsRef.current?.readyState !== WebSocket.OPEN) return;
    const msgText = textInput.trim();
    wsRef.current.send(JSON.stringify({ type: 'text', text: msgText }));
    appendTranscript('user', msgText, false);
    setTextInput('');
  };

  return (
    <div
      className={
        isVisible
          ? 'flex-1 flex flex-col min-h-0 bg-transparent px-4 sm:px-6 py-6 overflow-y-auto'
          : 'hidden'
      }
    >
      <div className="max-w-3xl w-full mx-auto flex-1 flex flex-col justify-between gap-6">
        {/* Acoustic Core Visual & Controls */}
        <div className="flex flex-col items-center justify-center pt-2 sm:pt-4 space-y-5">
          <div className="relative flex items-center justify-center">
            <JarvisCore
              size="xl"
              micLevel={micLevel}
              aiLevel={aiLevel}
              active={status === 'active'}
              assistantName={assistantName}
              label={`Speak with ${assistantName}`}
              onClick={
                status !== 'active'
                  ? () => {
                      reconnectAttemptRef.current = 0;
                      void inputCtxRef.current?.resume().catch(() => {});
                      void outputCtxRef.current?.resume().catch(() => {});
                      void startVoiceSession(
                        undefined,
                        false,
                        true,
                        status === 'connecting'
                      );
                    }
                  : undefined
              }
            />
          </div>

          <div className="text-center space-y-1.5">
            <h2 className="font-display text-xl sm:text-2xl font-semibold tracking-wide text-zinc-900 dark:text-sky-100">
              {isEnrollingInline
                ? 'Recording Your Voiceprint...'
                : status === 'active'
                  ? voiceGateStatus === 'verifying'
                    ? 'Verifying your voice...'
                    : aiLevel > 0.05
                      ? `${assistantName} is speaking`
                      : isMuted
                        ? 'Microphone muted'
                        : 'Listening'
                  : status === 'connecting'
                    ? `Connecting to ${assistantName}...`
                    : `Tap ${assistantName} to speak`}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md">
              {isEnrollingInline
                ? `Say: "Hey ${assistantName}, yeh meri awaaz hai. Sirf meri baat sunna." (${(enrollProgressMs / 1000).toFixed(1)}s / 4.5s)`
                : 'Say commands like "Mom ko WhatsApp bhejo", "Play Spotify", or ask anything in Hinglish, Hindi, or English.'}
            </p>
          </div>

          {voiceGateStatus === 'rejected' && voiceGateReason && (
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-300">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>
                Voice Blocked: {voiceGateReason} — Doosre ki awaaz par {assistantName} chup rahega.
              </span>
            </div>
          )}

          {voiceGateStatus === 'verified' && (
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Owner Voice Verified — Processing your command</span>
            </div>
          )}

          {errorMsg && (
            <div className="w-full max-w-xl px-4 py-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 space-y-2">
              <p>{errorMsg}</p>
              {backendUnreachable && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={async () => {
                      setErrorMsg('Reconnecting to JARVIS server...');
                      const ok = await probeBackendHealth('retry');
                      if (ok) {
                        reconnectAttemptRef.current = 0;
                        void startVoiceSession(undefined, false, true, true);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-medium"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Retry Connect</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowServerConfig((v) => !v)}
                    className="text-[11px] underline text-zinc-600 dark:text-zinc-300 hover:text-sky-400"
                  >
                    {showServerConfig ? 'Hide server settings' : 'Advanced: Change server'}
                  </button>
                </div>
              )}
            </div>
          )}

          {showServerConfig && (
            <div className="w-full max-w-xl p-3.5 rounded-xl border border-sky-500/35 bg-white dark:bg-[#09101B]/95 text-xs space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-sky-700 dark:text-sky-300">
                  <Server className="w-4 h-4 shrink-0" />
                  <span>JARVIS Server Connection</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowServerConfig(false)}
                  className="text-[11px] text-zinc-500 hover:text-zinc-300"
                >
                  Hide
                </button>
              </div>
              <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                Android APK ko live voice aur chat ke liye published JARVIS backend URL chahiye (jaise Cloud Run / Render / Railway ya local Wi-Fi URL).
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={serverUrlInput}
                  onChange={(e) => setServerUrlInput(e.target.value)}
                  placeholder="https://your-jarvis-backend.run.app"
                  className="flex-1 px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-sky-500/30 text-xs text-zinc-900 dark:text-sky-100 focus:outline-none focus:border-sky-500"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      const clean = serverUrlInput.trim();
                      setBackendBaseUrl(clean);
                      setServerTestStatus({ state: 'testing', message: 'Testing...' });
                      const ok = await probeBackendHealth('manual-test');
                      setServerTestStatus(
                        ok
                          ? { state: 'ok', message: 'Server connected (200 OK)!' }
                          : { state: 'fail', message: 'Server check failed.' }
                      );
                      if (ok) {
                        reconnectAttemptRef.current = 0;
                        void startVoiceSession(undefined, false, true, true);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Save &amp; Connect</span>
                  </button>
                </div>
              </div>
              {serverTestStatus.state !== 'idle' && (
                <p
                  className={`text-[11px] flex items-center gap-1.5 ${
                    serverTestStatus.state === 'ok'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : serverTestStatus.state === 'fail'
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-sky-600 dark:text-sky-400'
                  }`}
                >
                  {serverTestStatus.state === 'ok' && (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{serverTestStatus.message}</span>
                </p>
              )}
            </div>
          )}

          {profile.ownerVoicePrint ? (
            <div
              className={`w-full max-w-xl px-3.5 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2.5 text-xs ${
                profile.voiceLockEnabled
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-800 dark:text-emerald-200'
                  : 'bg-zinc-100/80 dark:bg-[#0B1320] border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck
                  className={`w-4 h-4 shrink-0 ${
                    profile.voiceLockEnabled ? 'text-emerald-500' : 'text-zinc-400'
                  }`}
                />
                <div className="min-w-0">
                  <p className="font-semibold">
                    {profile.voiceLockEnabled
                      ? 'Owner Voice Lock ON — Sirf Aapki Awaaz Par Bolega'
                      : 'Owner Voice Lock Paused — Kisi Ki Bhi Awaaz Sunega'}
                  </p>
                  {profile.voiceLockEnabled && blockedVoiceCount > 0 && (
                    <p className="text-[11px] opacity-80">
                      {blockedVoiceCount} unauthorized voice{' '}
                      {blockedVoiceCount === 1 ? 'command' : 'commands'} blocked silently
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateProfile({
                    ...profile,
                    voiceLockEnabled: !profile.voiceLockEnabled,
                  })
                }
                className={`px-3 py-1 rounded-lg text-[11px] font-medium transition-colors shrink-0 ${
                  profile.voiceLockEnabled
                    ? 'bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-800 dark:text-emerald-200 border border-emerald-500/40'
                    : 'bg-sky-600 hover:bg-sky-700 text-white'
                }`}
              >
                {profile.voiceLockEnabled ? 'Pause Lock' : 'Enable Lock'}
              </button>
            </div>
          ) : (
            !isEnrollingInline && (
              <div className="w-full max-w-xl p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-zinc-700 dark:text-zinc-200">
                  <p className="font-semibold text-sky-700 dark:text-sky-300">
                    Sirf Aapki Awaaz Pehchane (My Voice Only)
                  </p>
                  <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5">
                    Apni awaaz record karke save karein — uske baad {assistantName} sirf aapke command par bolega, koi aur bole to chup rahega.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleQuickEnrollVoiceLock}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Record My Voice (4.5s)</span>
                </button>
              </div>
            )
          )}

          {/* Voice Session Controls */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            {status !== 'active' && status !== 'connecting' && (
              <button
                type="button"
                onClick={() => {
                  reconnectAttemptRef.current = 0;
                  manualStopRef.current = false;
                  needsGestureRef.current = false;
                  setNeedsGesture(false);
                  void inputCtxRef.current?.resume().catch(() => {});
                  void outputCtxRef.current?.resume().catch(() => {});
                  void startVoiceSession(undefined, false, true, true);
                }}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 shadow-[0_0_20px_rgba(14,165,233,0.35)]"
              >
                <Mic className="w-4 h-4" />
                <span>Activate Voice</span>
              </button>
            )}

            {(status === 'active' || status === 'connecting') && (
              <>
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isMuted
                      ? 'bg-amber-500/10 border-amber-500/40 text-amber-600 dark:text-amber-400'
                      : 'bg-white dark:bg-[#0E141D] border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {isMuted ? (
                    <>
                      <MicOff className="w-4 h-4" />
                      <span>Unmute</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4" />
                      <span>Mute</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    cameraStreamActive ? stopVoiceCamera() : void startVoiceCamera()
                  }
                  disabled={cameraPermissionLevel === 'deny'}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
                    cameraStreamActive
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                      : 'bg-white dark:bg-[#0E141D] border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {cameraStreamActive ? (
                    <>
                      <VideoOff className="w-4 h-4" />
                      <span>Stop Vision (1 FPS)</span>
                    </>
                  ) : (
                    <>
                      <Video className="w-4 h-4" />
                      <span>Share Camera</span>
                    </>
                  )}
                </button>

                {onStartScreenShare && onStopScreenShare && (
                  <button
                    type="button"
                    onClick={() => {
                      if (isScreenSharing) {
                        onStopScreenShare();
                      } else {
                        if (cameraStreamActive) stopVoiceCamera();
                        void onStartScreenShare();
                      }
                    }}
                    disabled={screenPermissionLevel === 'deny'}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
                      isScreenSharing
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                        : 'bg-white dark:bg-[#0E141D] border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {isScreenSharing ? (
                      <>
                        <MonitorOff className="w-4 h-4" />
                        <span>Stop Screen (1 FPS)</span>
                      </>
                    ) : (
                      <>
                        <Monitor className="w-4 h-4" />
                        <span>Share Screen</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleEndVoice}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>End Voice</span>
                </button>
              </>
            )}

            {onOpenLockScreen && (
              <button
                type="button"
                onClick={onOpenLockScreen}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <Lock className="w-4 h-4" />
                <span>Lock Screen Mode</span>
              </button>
            )}

            {(isNativeCapacitorApp() || backendUnreachable) && (
              <button
                type="button"
                onClick={() => setShowServerConfig((v) => !v)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-sky-500/25 bg-white dark:bg-[#0E141D] hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-sky-300 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <Server className="w-4 h-4" />
                <span>Server URL</span>
              </button>
            )}
          </div>

          {cameraError && (
            <div className="px-4 py-2 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-300">
              {cameraError}
            </div>
          )}

          <div
            className={
              cameraStreamActive
                ? 'w-full max-w-xs rounded-xl overflow-hidden border border-sky-500/40 bg-zinc-950 shadow-lg'
                : 'hidden'
            }
          >
            <video
              ref={videoElRef}
              playsInline
              muted
              autoPlay
              className="w-full aspect-video object-cover"
            />
            <div className="px-2.5 py-1 bg-[#060B14] text-[10px] font-mono text-sky-300 flex items-center justify-between">
              <span>LIVE VISION FEED · 1 FPS</span>
              <span>GEMINI LIVE</span>
            </div>
          </div>

          <div
            className={
              isScreenSharing && !cameraStreamActive
                ? 'w-full max-w-xs rounded-xl overflow-hidden border border-emerald-500/40 bg-zinc-950 shadow-lg'
                : 'hidden'
            }
          >
            <video
              ref={screenPreviewVideoRef}
              playsInline
              muted
              autoPlay
              className="w-full aspect-video object-contain"
            />
            <div className="px-2.5 py-1 bg-[#060B14] text-[10px] font-mono text-emerald-300 flex items-center justify-between">
              <span>LIVE SCREEN FEED · 1 FPS</span>
              <span>{screenDisplaySurface?.toUpperCase() || 'SCREEN'}</span>
            </div>
          </div>

          {/* Background, Voice Lock & Lock-Screen Options */}
          <div className="w-full max-w-2xl p-3.5 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 hud-corners backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              {profile.ownerVoicePrint ? (
                <label className="inline-flex items-center gap-2 cursor-pointer text-zinc-700 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={Boolean(profile.voiceLockEnabled)}
                    onChange={(e) =>
                      onUpdateProfile({
                        ...profile,
                        voiceLockEnabled: e.target.checked,
                      })
                    }
                    className="accent-sky-600 w-3.5 h-3.5"
                  />
                  <ShieldCheck className="w-3.5 h-3.5 text-sky-500" />
                  <span>My Voice Only</span>
                </label>
              ) : isEnrollingInline ? (
                <button
                  type="button"
                  onClick={() => enrollAbortRef.current?.abort()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline"
                >
                  <span>Cancel Enrollment ({Math.round((enrollProgressMs / 4500) * 100)}%)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleQuickEnrollVoiceLock}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Lock to My Voice</span>
                </button>
              )}

              <label className="inline-flex items-center gap-2 cursor-pointer text-zinc-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={alwaysActive}
                  onChange={(e) => {
                    const enabled = e.target.checked;
                    onUpdateProfile({
                      ...profile,
                      alwaysActive: enabled,
                    });
                    if (enabled) {
                      manualStopRef.current = false;
                      if (statusRef.current === 'idle' || statusRef.current === 'error') {
                        void startVoiceSession(
                          { ...profile, alwaysActive: true },
                          false,
                          true
                        );
                      }
                    }
                  }}
                  className="accent-sky-600 w-3.5 h-3.5"
                />
                <Radio className="w-3.5 h-3.5 text-sky-500" />
                <span>Always Active</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer text-zinc-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={backgroundMode}
                  onChange={(e) => {
                    const nextVal = e.target.checked;
                    onUpdateProfile({ ...profile, backgroundMode: nextVal });
                    if (nextVal && statusRef.current === 'active') {
                      startBackgroundKeepAlive();
                    } else if (!nextVal && !lockScreenMode) {
                      stopBackgroundKeepAlive();
                    }
                  }}
                  className="accent-sky-600 w-3.5 h-3.5"
                />
                <Layers className="w-3.5 h-3.5 text-sky-500" />
                <span>Background Mode</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer text-zinc-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={lockScreenMode}
                  onChange={(e) => {
                    const nextVal = e.target.checked;
                    onUpdateProfile({ ...profile, lockScreenMode: nextVal });
                    if (nextVal && statusRef.current === 'active') {
                      startBackgroundKeepAlive();
                    } else if (!nextVal && !backgroundMode) {
                      stopBackgroundKeepAlive();
                    }
                  }}
                  className="accent-sky-600 w-3.5 h-3.5"
                />
                <Lock className="w-3.5 h-3.5 text-sky-500" />
                <span>Lock-Screen Audio</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer text-zinc-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={Boolean(profile.lockScreenAlerts)}
                  onChange={async (e) => {
                    const wantsOn = e.target.checked;
                    if (!wantsOn) {
                      onUpdateProfile({ ...profile, lockScreenAlerts: false });
                      return;
                    }
                    const perm = await requestLockScreenNotificationPermission();
                    onUpdateProfile({
                      ...profile,
                      lockScreenAlerts: perm === 'granted',
                    });
                  }}
                  className="accent-sky-600 w-3.5 h-3.5"
                />
                <Bell className="w-3.5 h-3.5 text-zinc-400" />
                <span>Lock-Screen Alerts</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer text-zinc-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={keepScreenAwake}
                  onChange={(e) => setKeepScreenAwake(e.target.checked)}
                  className="accent-sky-600 w-3.5 h-3.5"
                />
                <MonitorSmartphone className="w-3.5 h-3.5 text-zinc-400" />
                <span>Keep Screen Awake</span>
              </label>
            </div>

            <div className="shrink-0 flex items-center gap-2">
              {isNativeCapacitorApp() ? (
                nativeBgStatus.ignoringBatteryOptimizations ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                    <BatteryCharging className="w-3.5 h-3.5" />
                    <span>Battery: Unrestricted</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await requestBatteryOptimizationExemption();
                      setNativeBgStatus({
                        ignoringBatteryOptimizations:
                          res.ignoringBatteryOptimizations,
                        serviceRunning: res.serviceRunning,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 text-[11px] font-medium text-amber-700 dark:text-amber-300 whitespace-nowrap transition-colors"
                  >
                    <BatteryCharging className="w-3.5 h-3.5" />
                    <span>Allow Background Battery</span>
                  </button>
                )
              ) : (
                <PWAInstallButton compact />
              )}
            </div>
          </div>
        </div>

        {/* Live Transcript Feed + Quick Text Prompt */}
        <div className="rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]/90 hud-corners backdrop-blur-md flex flex-col overflow-hidden min-h-[200px] max-h-[280px]">
          <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-sky-500/20 text-xs font-display font-medium tracking-wide text-zinc-500 dark:text-sky-300/80 flex items-center justify-between gap-2">
            <span>Live Transcript</span>
            <span className="text-[11px] font-sans font-normal text-zinc-400">
              {isNativeCapacitorApp()
                ? backgroundMode
                  ? 'Background Service active · Screen off me bhi chalega'
                  : 'Background Mode off · Enable above to run minimized'
                : 'Install app on phone for reliable background audio'}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 text-sm">
            {transcripts.length === 0 ? (
              <p className="text-xs text-zinc-400 dark:text-zinc-500 text-center py-6">
                {status === 'active'
                  ? 'Speak whenever you are ready...'
                  : status === 'connecting'
                    ? `Connecting to ${assistantName}...`
                    : `Tap ${assistantName} above to begin a real-time conversation.`}
              </p>
            ) : (
              transcripts.map((item) => (
                <div
                  key={item.id}
                  className={
                    item.role === 'system'
                      ? 'text-xs text-sky-600 dark:text-sky-400 border-t border-b border-zinc-200/70 dark:border-zinc-800/70 py-1.5'
                      : item.role === 'user'
                        ? 'text-zinc-900 dark:text-zinc-100'
                        : 'text-zinc-600 dark:text-zinc-300'
                  }
                >
                  {item.role !== 'system' && (
                    <span className="font-display font-semibold text-xs mr-2 text-zinc-500 dark:text-zinc-400">
                      {item.role === 'user' ? 'You:' : `${assistantName}:`}
                    </span>
                  )}
                  <span>{item.text}</span>
                </div>
              ))
            )}
            <div ref={transcriptEndRef} />
          </div>

          {status === 'active' && (
            <form
              onSubmit={handleSendQuickText}
              className="p-2.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center gap-2"
            >
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Or type a quick message into the voice session..."
                className="flex-1 px-3 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-500"
              />
              <button
                type="submit"
                disabled={!textInput.trim()}
                aria-label="Send text to voice session"
                className="p-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white disabled:opacity-40"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
