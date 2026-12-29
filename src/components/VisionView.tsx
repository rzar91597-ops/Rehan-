import React, { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../lib/apiBase';
import {
  Camera,
  CameraOff,
  Check,
  Copy,
  Eye,
  FileText,
  Flashlight,
  History,
  QrCode,
  RefreshCw,
  Scan,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  BookmarkPlus,
  ExternalLink,
  Monitor,
  MonitorOff,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  analyzeVideoFrameMetrics,
  captureJpegFrameFromVideo,
  detectBarcodesInSource,
  drawVisionDetectionsOverlay,
  isSafeExternalWebUrl,
  type FrameVisionMetrics,
} from '../lib/visionEngine';
import type {
  PermissionAccessLevel,
  VisionAnalysisMode,
  VisionScanResult,
} from '../types/assistant';

interface VisionViewProps {
  scans: VisionScanResult[];
  cameraPermissionLevel: PermissionAccessLevel;
  screenPermissionLevel?: PermissionAccessLevel;
  isScreenSharing?: boolean;
  screenStream?: MediaStream | null;
  screenDisplaySurface?: string | null;
  screenShareError?: string | null;
  onStartScreenShare?: () => Promise<boolean>;
  onStopScreenShare?: () => void;
  pendingTrigger?: {
    id: string;
    mode: VisionAnalysisMode;
    prompt?: string;
    source?: 'camera' | 'screen';
  } | null;
  onConsumeTrigger?: () => void;
  onAddScan: (scan: VisionScanResult) => void;
  onDeleteScan?: (scanId: string) => void;
  onClearScans: () => void;
  onSaveNote: (title: string, content: string) => void;
  onSendToChat?: (summaryText: string) => void;
  onRecordAudit: (
    action: string,
    outcome: 'allowed' | 'blocked' | 'prompted',
    detail: string
  ) => void;
  onOpenPermissions: () => void;
  onRefreshBrowserPermissions: () => void;
  onSpeakText?: (text: string) => void;
}

const MODE_LABELS: Array<{
  id: VisionAnalysisMode;
  label: string;
  desc: string;
}> = [
  { id: 'detect', label: 'Object Detect', desc: 'Bounding boxes & classes' },
  { id: 'ocr', label: 'OCR / Read', desc: 'Documents, labels & codes' },
  { id: 'describe', label: 'Scene Analysis', desc: 'Full spatial context' },
  { id: 'security', label: 'Security Audit', desc: 'Hazards, doors & safety' },
  { id: 'troubleshoot', label: 'Repair Guru', desc: 'Bike lights, wires, errors' },
];

export function VisionView({
  scans,
  cameraPermissionLevel,
  screenPermissionLevel = 'allow',
  isScreenSharing = false,
  screenStream = null,
  screenDisplaySurface = null,
  screenShareError = null,
  onStartScreenShare,
  onStopScreenShare,
  pendingTrigger,
  onConsumeTrigger,
  onAddScan,
  onDeleteScan,
  onClearScans,
  onSaveNote,
  onSendToChat,
  onRecordAudit,
  onOpenPermissions,
  onRefreshBrowserPermissions,
  onSpeakText,
}: VisionViewProps) {
  const [feedSource, setFeedSource] = useState<'camera' | 'screen'>(() =>
    isScreenSharing ? 'screen' : 'camera'
  );
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [mode, setMode] = useState<VisionAnalysisMode>('detect');
  const [customPrompt, setCustomPrompt] = useState('');
  const [autoScan, setAutoScan] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<Omit<FrameVisionMetrics, 'nextLumaBuffer'>>({
    brightnessPct: 0,
    motionPct: 0,
    edgeDensityPct: 0,
  });
  const [liveBarcodes, setLiveBarcodes] = useState<string[]>([]);
  const [activeScan, setActiveScan] = useState<VisionScanResult | null>(
    () => scans[0] || null
  );
  const [copiedOcr, setCopiedOcr] = useState(false);
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null);

  useEffect(() => {
    if (activeScan && !scans.some((s) => s.id === activeScan.id)) {
      setActiveScan(scans[0] || null);
    }
  }, [scans, activeScan]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const prevLumaRef = useRef<Uint8Array | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const cameraCaptureInputRef = useRef<HTMLInputElement | null>(null);
  const lastConsumedTriggerRef = useRef<string | null>(null);

  const stopCamera = () => {
    setAutoScan(false);
    setTorchOn(false);
    setTorchSupported(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    prevLumaRef.current = null;
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const startCamera = async (requestedFacing = facingMode): Promise<boolean> => {
    if (cameraPermissionLevel === 'deny') {
      setErrorMsg('Camera access is currently blocked by your System Permissions policy.');
      onRecordAudit(
        'camera_stream_start',
        'blocked',
        'Blocked by camera=deny policy'
      );
      return false;
    }

    setErrorMsg(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      const msg =
        'Live WebRTC camera is unavailable in this browser context. Use "Take Photo" or "Upload Frame" below.';
      setErrorMsg(msg);
      onRecordAudit('camera_stream_start', 'blocked', msg);
      return false;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: requestedFacing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      const track = stream.getVideoTracks()[0];
      if (track) {
        try {
          const caps = track.getCapabilities?.() as
            | (MediaTrackCapabilities & { torch?: boolean })
            | undefined;
          setTorchSupported(Boolean(caps?.torch));
        } catch {
          setTorchSupported(false);
        }
      }

      setCameraActive(true);
      onRecordAudit(
        'camera_stream_start',
        'allowed',
        `Camera active (${requestedFacing})`
      );
      onRefreshBrowserPermissions();
      return true;
    } catch (err) {
      const rawMsg =
        err instanceof Error
          ? err.message
          : 'Unable to access camera. Check browser permissions.';
      const errName = err instanceof Error ? err.name : '';
      const inIframe = typeof window !== 'undefined' && window.self !== window.top;
      const isDenied =
        errName === 'NotAllowedError' ||
        errName === 'PermissionDeniedError' ||
        /permission|denied|not allowed/i.test(rawMsg);
      const friendlyMsg = isDenied
        ? inIframe
          ? 'Browser preview frame ne live camera permission block ki hai. Niche "Take Photo" dabakar seedha phone camera use karein, ya "Open Tab" me kholen.'
          : 'Camera permission denied. Browser site settings me Camera Allow karein ya niche "Take Photo" use karein.'
        : rawMsg;
      setErrorMsg(friendlyMsg);
      setCameraActive(false);
      onRecordAudit('camera_stream_start', 'blocked', rawMsg);
      onRefreshBrowserPermissions();
      return false;
    }
  };

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleFlipCamera = async () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    if (cameraActive) {
      await startCamera(nextFacing);
    }
  };

  const activeFeedLive =
    feedSource === 'screen' ? isScreenSharing && Boolean(screenStream) : cameraActive;

  const activeFeedLiveRef = useRef(activeFeedLive);
  const feedSourceRef = useRef(feedSource);
  const isAnalyzingRef = useRef(isAnalyzing);
  useEffect(() => {
    activeFeedLiveRef.current = activeFeedLive;
  }, [activeFeedLive]);
  useEffect(() => {
    feedSourceRef.current = feedSource;
  }, [feedSource]);
  useEffect(() => {
    isAnalyzingRef.current = isAnalyzing;
  }, [isAnalyzing]);

  // Bind screen stream to video element when feedSource === 'screen'
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (feedSource === 'screen') {
      if (isScreenSharing && screenStream) {
        video.srcObject = screenStream;
        void video.play().catch(() => {});
      } else {
        video.srcObject = null;
      }
      prevLumaRef.current = null;
    } else if (streamRef.current) {
      video.srcObject = streamRef.current;
      void video.play().catch(() => {});
    } else {
      video.srcObject = null;
    }
  }, [feedSource, isScreenSharing, screenStream]);

  // Real-time 250ms pixel CV analysis + optional BarcodeDetector
  useEffect(() => {
    if (!activeFeedLive) return;

    let cancelled = false;
    let inFlight = false;
    let tickCount = 0;
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;

      const cv = analyzeVideoFrameMetrics(video, prevLumaRef.current);
      if (cv) {
        prevLumaRef.current = cv.nextLumaBuffer;
        setMetrics({
          brightnessPct: cv.brightnessPct,
          motionPct: cv.motionPct,
          edgeDensityPct: cv.edgeDensityPct,
        });
      }

      tickCount += 1;
      if (tickCount % 4 === 0 && !inFlight) {
        inFlight = true;
        void detectBarcodesInSource(video)
          .then((codes) => {
            if (!cancelled && codes.length > 0) {
              setLiveBarcodes(codes);
            }
          })
          .catch(() => {
            // Ignore transient frame decode failures
          })
          .finally(() => {
            inFlight = false;
          });
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeFeedLive]);

  // Draw bounding boxes onto overlay canvas whenever activeScan updates
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width || 640));
    const h = Math.max(180, Math.round(rect.height || 360));
    drawVisionDetectionsOverlay(
      canvas,
      activeScan?.detectedObjects || [],
      w,
      h
    );
  }, [activeScan, activeFeedLive]);

  const runNeuralAnalysis = async (
    base64: string,
    mimeType: string,
    dataUrl: string,
    targetMode: VisionAnalysisMode,
    targetPrompt: string,
    qrPayloads: string[]
  ) => {
    if (feedSourceRef.current === 'camera' && cameraPermissionLevel === 'deny') {
      setErrorMsg('Neural vision analysis is disabled by your Camera permission policy.');
      return;
    }
    if (feedSourceRef.current === 'screen' && screenPermissionLevel === 'deny') {
      setErrorMsg('Screen vision analysis is disabled by your Screen Share & UI Control permission policy.');
      return;
    }

    setIsAnalyzing(true);
    setErrorMsg(null);
    try {
      const resp = await apiFetch('/api/vision/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType,
          mode: targetMode,
          prompt: targetPrompt,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Neural vision analysis failed.');
      }

      const result: VisionScanResult = {
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        mode: targetMode,
        sceneSummary: data.sceneSummary || 'Analysis completed.',
        detectedObjects: Array.isArray(data.detectedObjects)
          ? data.detectedObjects
          : [],
        extractedText: data.extractedText || '',
        qrPayloads: qrPayloads.length > 0 ? qrPayloads : undefined,
        suggestedAction: data.suggestedAction || '',
        imagePreviewDataUrl: dataUrl,
        modelUsed: data.modelUsed || 'gemini-4-hydrogen',
      };

      setActiveScan(result);
      onAddScan(result);
      onRecordAudit(
        `vision_${targetMode}`,
        'allowed',
        `${result.detectedObjects.length} objects detected`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to process visual frame.';
      setErrorMsg(msg);
      onRecordAudit(`vision_${targetMode}`, 'blocked', msg);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleCaptureAndAnalyze = async (
    overrideMode?: VisionAnalysisMode,
    overridePrompt?: string
  ) => {
    const video = videoRef.current;
    if (!video || !activeFeedLiveRef.current) {
      setErrorMsg(
        feedSourceRef.current === 'screen'
          ? 'Start Screen Share or upload a screenshot first.'
          : 'Start the camera or upload an image first.'
      );
      return;
    }

    const frame = captureJpegFrameFromVideo(video, 1024, 0.82);
    if (!frame || !frame.base64) {
      setErrorMsg('Video frame is not ready yet.');
      return;
    }

    const barcodes = await detectBarcodesInSource(video);
    const mergedCodes = Array.from(new Set([...liveBarcodes, ...barcodes]));
    await runNeuralAnalysis(
      frame.base64,
      'image/jpeg',
      frame.dataUrl,
      overrideMode || mode,
      overridePrompt !== undefined ? overridePrompt : customPrompt,
      mergedCodes
    );
  };

  // Auto-scan timer (every 5 seconds when toggled on)
  useEffect(() => {
    if (!autoScan || !activeFeedLive) return;
    const timer = window.setInterval(() => {
      if (!isAnalyzingRef.current) {
        void handleCaptureAndAnalyze();
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [autoScan, activeFeedLive, mode, customPrompt]);

  // Handle AI-triggered analyze_vision or inspect_screen tool
  useEffect(() => {
    if (!pendingTrigger || lastConsumedTriggerRef.current === pendingTrigger.id) {
      return;
    }
    lastConsumedTriggerRef.current = pendingTrigger.id;
    const requestedSource = pendingTrigger.source || 'camera';
    setFeedSource(requestedSource);
    setMode(pendingTrigger.mode);
    if (pendingTrigger.prompt) {
      setCustomPrompt(pendingTrigger.prompt);
    }
    onConsumeTrigger?.();

    if (requestedSource === 'screen') {
      if (screenPermissionLevel === 'deny') {
        setErrorMsg('Screen Share & UI Control is set to Deny in Security & Permissions.');
        return;
      }
      if (isScreenSharing && screenStream) {
        window.setTimeout(() => {
          void handleCaptureAndAnalyze(
            pendingTrigger.mode,
            pendingTrigger.prompt || ''
          );
        }, 350);
      } else if (onStartScreenShare) {
        void onStartScreenShare().then((ok) => {
          if (ok) {
            window.setTimeout(() => {
              void handleCaptureAndAnalyze(
                pendingTrigger.mode,
                pendingTrigger.prompt || ''
              );
            }, 900);
          }
        });
      }
      return;
    }

    if (cameraPermissionLevel === 'deny') {
      setErrorMsg('Camera access is set to Deny in Security & Permissions.');
      return;
    }

    if (cameraActive) {
      void handleCaptureAndAnalyze(
        pendingTrigger.mode,
        pendingTrigger.prompt || ''
      );
    } else {
      void startCamera().then((ok) => {
        if (ok) {
          window.setTimeout(() => {
            void handleCaptureAndAnalyze(
              pendingTrigger.mode,
              pendingTrigger.prompt || ''
            );
          }, 900);
        }
      });
    }
  }, [pendingTrigger]);

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
      setErrorMsg('Please select an image file (JPEG, PNG, or WebP).');
      return;
    }

    setErrorMsg(null);
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Unable to decode selected image.'));
        el.src = objectUrl;
      });

      const maxDim = 1280;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const targetW = Math.max(1, Math.round((img.width || 640) * scale));
      const targetH = Math.max(1, Math.round((img.height || 480) * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Image processing canvas unavailable.');
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const outMime =
        file.type === 'image/png' || file.type === 'image/webp'
          ? file.type
          : 'image/jpeg';
      const dataUrl = canvas.toDataURL(outMime, 0.86);
      const commaIdx = dataUrl.indexOf(',');
      const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
      if (!base64) {
        throw new Error('Could not read encoded image data.');
      }
      await runNeuralAnalysis(base64, outMime, dataUrl, mode, customPrompt, []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load selected image.'
      );
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  const handleCopyOcr = async () => {
    if (!activeScan?.extractedText) return;
    try {
      await navigator.clipboard.writeText(activeScan.extractedText);
      setCopiedOcr(true);
      setTimeout(() => setCopiedOcr(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSaveScanAsNote = () => {
    if (!activeScan) return;
    const title = `Vision ${activeScan.mode.toUpperCase()} · ${new Date(
      activeScan.timestamp
    ).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;
    const bodyParts = [
      `Summary: ${activeScan.sceneSummary}`,
      activeScan.detectedObjects.length > 0
        ? `Objects: ${activeScan.detectedObjects
            .map((o) => `${o.label} (${Math.round(o.confidence * 100)}%)`)
            .join(', ')}`
        : '',
      activeScan.extractedText ? `Extracted Text:\n${activeScan.extractedText}` : '',
      activeScan.qrPayloads?.length
        ? `QR / Barcodes: ${activeScan.qrPayloads.join(', ')}`
        : '',
    ].filter(Boolean);
    onSaveNote(title, bodyParts.join('\n\n'));
    setSavedNoteId(activeScan.id);
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-sky-500/20 pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-wide text-zinc-900 dark:text-sky-100 flex items-center gap-2">
              <Eye className="w-5 h-5 text-sky-500" />
              <span>Computer Vision & Neural Recognition</span>
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Live WebRTC camera feed, real-time pixel motion/edge metrics, QR decoding, and neural object & OCR recognition.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-sky-500/25 bg-white dark:bg-[#09101B] text-zinc-700 dark:text-sky-300">
              Policy: {cameraPermissionLevel.toUpperCase()}
            </span>
            <button
              type="button"
              onClick={onOpenPermissions}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 font-sans font-medium transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Permissions</span>
            </button>
          </div>
        </div>

        {cameraPermissionLevel === 'deny' && (
          <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Camera & Neural Vision is set to DENY</p>
                <p className="opacity-85 mt-0.5">
                  System-level permission governance is blocking camera capture. Allow Camera access in Security & Permissions to run live vision scans.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenPermissions}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium whitespace-nowrap shrink-0"
            >
              Manage Permission
            </button>
          </div>
        )}

        {(errorMsg || (feedSource === 'screen' && screenShareError)) && (
          <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 space-y-2.5 text-xs text-amber-900 dark:text-amber-200">
            <div className="flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div className="space-y-1">
                <p className="font-medium">
                  {errorMsg || (feedSource === 'screen' ? screenShareError : null)}
                </p>
              </div>
            </div>
            {errorMsg && /permission|denied|block|frame|unavailable/i.test(errorMsg) && (
              <div className="flex flex-wrap items-center gap-2 pl-6">
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => cameraCaptureInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium transition-colors"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Take Photo (Direct Camera)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRefreshBrowserPermissions();
                    void startCamera();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-400/50 hover:bg-amber-500/15 text-xs font-medium transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Camera</span>
                </button>
                {typeof window !== 'undefined' && window.self !== window.top && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 text-xs font-medium transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Standalone Tab</span>
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {/* Main Viewport + Analysis Column */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Camera Feed & CV Telemetry (7 cols) */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]/90 hud-corners overflow-hidden">
              {/* Feed Source Switcher (Camera vs Live Screen Share) */}
              <div className="px-3.5 py-2.5 border-b border-zinc-200 dark:border-sky-500/20 flex items-center justify-between gap-2 bg-zinc-50/70 dark:bg-[#060B14]/70">
                <div className="flex items-center gap-1 p-0.5 rounded-lg bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setFeedSource('camera')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      feedSource === 'camera'
                        ? 'bg-white dark:bg-sky-500/20 text-zinc-900 dark:text-sky-200 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Camera</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFeedSource('screen')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      feedSource === 'screen'
                        ? 'bg-white dark:bg-sky-500/20 text-zinc-900 dark:text-sky-200 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    <span>Screen Share</span>
                  </button>
                </div>

                <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                  {feedSource === 'screen'
                    ? isScreenSharing
                      ? `LIVE · ${(screenDisplaySurface || 'SCREEN').toUpperCase()}`
                      : 'SCREEN STANDBY'
                    : cameraActive
                      ? `LIVE · ${facingMode === 'environment' ? 'REAR' : 'FRONT'}`
                      : 'CAMERA STANDBY'}
                </span>
              </div>

              <div className="relative aspect-video bg-zinc-950 flex items-center justify-center overflow-hidden">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className={`w-full h-full ${
                    feedSource === 'screen' ? 'object-contain' : 'object-cover'
                  } ${activeFeedLive ? 'block' : 'hidden'}`}
                />
                {!activeFeedLive && activeScan?.imagePreviewDataUrl && (
                  <img
                    src={activeScan.imagePreviewDataUrl}
                    alt="Last analyzed frame"
                    className="w-full h-full object-contain bg-zinc-950"
                  />
                )}
                {!activeFeedLive && !activeScan?.imagePreviewDataUrl && (
                  <div className="text-center p-6 space-y-3">
                    {feedSource === 'screen' ? (
                      <Monitor className="w-10 h-10 text-sky-400/70 mx-auto" />
                    ) : (
                      <Camera className="w-10 h-10 text-sky-400/70 mx-auto" />
                    )}
                    <div className="space-y-1">
                      <p className="text-sm font-display font-medium text-sky-100">
                        {feedSource === 'screen'
                          ? 'Screen Vision Standby'
                          : 'Optical Sensor Standby'}
                      </p>
                      <p className="text-xs text-zinc-400 max-w-xs mx-auto">
                        {feedSource === 'screen'
                          ? 'Share your desktop screen, app window, or browser tab so Jarvis can read UI, detect elements, and guide or operate workflows.'
                          : 'Activate your device camera or upload an image for object localization, OCR text reading, and security checks.'}
                      </p>
                    </div>
                  </div>
                )}

                <canvas
                  ref={overlayCanvasRef}
                  className="absolute inset-0 w-full h-full pointer-events-none"
                />

                {isAnalyzing && (
                  <div className="absolute inset-0 bg-sky-950/35 backdrop-blur-[1px] flex items-center justify-center">
                    <div className="px-4 py-2 rounded-lg bg-[#060B14]/90 border border-sky-400/40 text-xs font-display tracking-wide text-sky-200 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-sky-400 animate-spin" />
                      <span>Running Neural Vision Pass...</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Pixel-level Computer Vision Telemetry Strip */}
              <div className="px-4 py-2.5 border-t border-zinc-200 dark:border-sky-500/20 bg-zinc-50/80 dark:bg-[#060B14]/80 flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono tabular-nums text-zinc-600 dark:text-sky-300/85">
                <div className="flex flex-wrap items-center gap-4">
                  <span>LUMA: {activeFeedLive ? `${metrics.brightnessPct}%` : '--'}</span>
                  <span>MOTION: {activeFeedLive ? `${metrics.motionPct}%` : '--'}</span>
                  <span>EDGES: {activeFeedLive ? `${metrics.edgeDensityPct}%` : '--'}</span>
                  <span>
                    QR:{' '}
                    {liveBarcodes.length > 0
                      ? `${liveBarcodes.length} DETECTED`
                      : '0'}
                  </span>
                </div>
                <span className="text-zinc-500 dark:text-zinc-400">
                  {activeFeedLive
                    ? feedSource === 'screen'
                      ? `FEED: ${(screenDisplaySurface || 'SCREEN').toUpperCase()}`
                      : `FEED: ${facingMode === 'environment' ? 'REAR' : 'FRONT'}`
                    : 'FEED: OFF'}
                </span>
              </div>

              {/* Camera / Screen Controls */}
              <div className="p-3.5 border-t border-zinc-200 dark:border-sky-500/20 flex flex-wrap items-center gap-2">
                {feedSource === 'screen' ? (
                  !isScreenSharing ? (
                    <button
                      type="button"
                      disabled={screenPermissionLevel === 'deny'}
                      onClick={() => void onStartScreenShare?.()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                    >
                      <Monitor className="w-3.5 h-3.5" />
                      <span>Start Screen Share</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onStopScreenShare?.()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                    >
                      <MonitorOff className="w-3.5 h-3.5" />
                      <span>Stop Screen Share</span>
                    </button>
                  )
                ) : !cameraActive ? (
                  <button
                    type="button"
                    disabled={cameraPermissionLevel === 'deny'}
                    onClick={() => void startCamera()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Start Camera</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                  >
                    <CameraOff className="w-3.5 h-3.5" />
                    <span>Stop Camera</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={!activeFeedLive || isAnalyzing}
                  onClick={() => void handleCaptureAndAnalyze()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  <Scan className="w-3.5 h-3.5" />
                  <span>Capture & Analyze</span>
                </button>

                {feedSource === 'camera' && (
                  <button
                    type="button"
                    onClick={() => void handleFlipCamera()}
                    title="Switch front/rear camera"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Flip</span>
                  </button>
                )}

                {feedSource === 'camera' && torchSupported && cameraActive && (
                  <button
                    type="button"
                    onClick={() => void handleToggleTorch()}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs transition-colors whitespace-nowrap shrink-0 ${
                      torchOn
                        ? 'border-amber-500/50 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
                    }`}
                  >
                    <Flashlight className="w-3.5 h-3.5" />
                    <span>Torch</span>
                  </button>
                )}

                <input
                  ref={cameraCaptureInputRef}
                  type="file"
                  accept="image/*"
                  capture={facingMode === 'user' ? 'user' : 'environment'}
                  onChange={handleUploadImage}
                  className="hidden"
                />
                {feedSource === 'camera' && (
                  <button
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() => cameraCaptureInputRef.current?.click()}
                    title="Snap a photo directly with your phone camera"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-xs text-sky-700 dark:text-sky-200 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Take Photo</span>
                  </button>
                )}

                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/*"
                  onChange={handleUploadImage}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => uploadInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Frame</span>
                </button>

                <label className="ml-auto inline-flex items-center gap-1.5 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={autoScan}
                    disabled={!activeFeedLive}
                    onChange={(e) => setAutoScan(e.target.checked)}
                    className="accent-sky-600 w-3.5 h-3.5"
                  />
                  <span>Auto-Scan (5s)</span>
                </label>
              </div>
            </div>

            {/* Live QR / Barcode Strip */}
            {liveBarcodes.length > 0 && (
              <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]/90 space-y-2">
                <div className="flex items-center justify-between text-xs font-display font-semibold text-zinc-800 dark:text-sky-200">
                  <span className="inline-flex items-center gap-1.5">
                    <QrCode className="w-4 h-4 text-sky-500" />
                    <span>Decoded QR / Barcodes</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setLiveBarcodes([])}
                    className="text-[11px] font-sans font-normal text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                  >
                    Clear
                  </button>
                </div>
                <div className="space-y-1.5">
                  {liveBarcodes.map((code) => (
                    <div
                      key={code}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200/80 dark:border-zinc-800 text-xs font-mono"
                    >
                      <span className="truncate text-zinc-800 dark:text-zinc-200">
                        {code}
                      </span>
                      {isSafeExternalWebUrl(code) && (
                        <a
                          href={code}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline font-sans shrink-0"
                        >
                          <span>Open URL</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Mode Selector + Neural Results Panel (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            {/* Mode & Focus Card */}
            <div className="p-4 rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]/90 hud-corners space-y-3">
              <div className="text-xs font-display font-semibold tracking-wide text-zinc-800 dark:text-sky-200">
                Neural Analysis Mode
              </div>
              <div className="grid grid-cols-2 gap-2">
                {MODE_LABELS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMode(item.id)}
                    className={`p-2.5 rounded-lg border text-left transition-colors ${
                      mode === item.id
                        ? 'border-sky-500 bg-sky-500/10 text-sky-800 dark:text-sky-200'
                        : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    <div className="text-xs font-semibold">{item.label}</div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {item.desc}
                    </div>
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder={
                  mode === 'troubleshoot'
                    ? 'e.g. Bike warning light kyu jal rahi hai? / AC E4 error'
                    : 'Optional focus (e.g. Find keys, Read invoice total)'
                }
                className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-500"
              />
            </div>

            {/* Active Scan Results */}
            <div className="p-4 rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]/90 hud-corners space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-display font-semibold tracking-wide text-zinc-800 dark:text-sky-200">
                  Recognition Output
                </span>
                {activeScan && (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                      {activeScan.mode.toUpperCase()} · {activeScan.detectedObjects.length} objects
                    </span>
                    {onDeleteScan && (
                      <button
                        type="button"
                        onClick={() => onDeleteScan(activeScan.id)}
                        title="Delete this captured photo"
                        aria-label="Delete this captured photo"
                        className="p-1 rounded text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {!activeScan ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 py-6 text-center">
                  No frame analyzed yet. Start camera and click Capture & Analyze, or upload an image.
                </p>
              ) : (
                <div className="space-y-3.5">
                  <div className="text-xs leading-relaxed text-zinc-800 dark:text-zinc-200">
                    {activeScan.sceneSummary}
                  </div>

                  {activeScan.suggestedAction && (
                    <div className="p-2.5 rounded-lg bg-sky-500/10 border border-sky-500/25 text-xs text-sky-800 dark:text-sky-300">
                      <span className="font-semibold">Suggested Action: </span>
                      <span>{activeScan.suggestedAction}</span>
                    </div>
                  )}

                  {activeScan.detectedObjects.length > 0 && (
                    <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-zinc-50 dark:bg-[#060B14] text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                          <tr>
                            <th className="px-3 py-1.5 font-medium">Object</th>
                            <th className="px-3 py-1.5 font-medium">Category</th>
                            <th className="px-3 py-1.5 font-medium text-right">Conf</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                          {activeScan.detectedObjects.map((obj, idx) => (
                            <tr key={`${obj.label}-${idx}`}>
                              <td className="px-3 py-1.5 font-medium text-zinc-900 dark:text-zinc-100">
                                {obj.label}
                              </td>
                              <td className="px-3 py-1.5 text-zinc-500 dark:text-zinc-400">
                                {obj.category}
                              </td>
                              <td className="px-3 py-1.5 text-right font-mono tabular-nums text-sky-600 dark:text-sky-400">
                                {Math.round(obj.confidence * 100)}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {activeScan.extractedText && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="inline-flex items-center gap-1">
                          <FileText className="w-3.5 h-3.5" />
                          <span>Extracted OCR Text</span>
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyOcr}
                          className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline"
                        >
                          {copiedOcr ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="p-2.5 rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono whitespace-pre-wrap text-zinc-800 dark:text-zinc-200 max-h-36 overflow-y-auto">
                        {activeScan.extractedText}
                      </pre>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleSaveScanAsNote}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5 text-sky-500" />
                      <span>
                        {savedNoteId === activeScan.id ? 'Saved to Notes' : 'Save as Note'}
                      </span>
                    </button>

                    {onSpeakText && (
                      <button
                        type="button"
                        onClick={() =>
                          onSpeakText(
                            `${activeScan.sceneSummary}${
                              activeScan.suggestedAction
                                ? `. ${activeScan.suggestedAction}`
                                : ''
                            }`
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-medium"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Speak Fix Steps</span>
                      </button>
                    )}

                    {onSendToChat && (
                      <button
                        type="button"
                        onClick={() =>
                          onSendToChat(
                            `Vision Scan (${activeScan.mode.toUpperCase()}): ${activeScan.sceneSummary}${
                              activeScan.extractedText
                                ? `\n\nExtracted Text:\n${activeScan.extractedText}`
                                : ''
                            }`
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Ask Jarvis About Scan</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Scan History Strip */}
        {scans.length > 0 && (
          <div className="p-4 rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]/90 hud-corners space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-display font-semibold tracking-wide text-zinc-800 dark:text-sky-200">
                <History className="w-4 h-4 text-sky-500" />
                <span>Recent Vision Captures ({scans.length})</span>
              </div>
              <button
                type="button"
                onClick={onClearScans}
                className="text-xs text-zinc-500 hover:text-red-500 transition-colors"
              >
                Clear History
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
              {scans.slice(0, 12).map((item) => (
                <div
                  key={item.id}
                  className={`relative group rounded-lg border overflow-hidden transition-colors ${
                    activeScan?.id === item.id
                      ? 'border-sky-500 ring-1 ring-sky-500/40'
                      : 'border-zinc-200 dark:border-zinc-800 hover:border-sky-500/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveScan(item)}
                    className="w-full text-left block"
                  >
                    {item.imagePreviewDataUrl ? (
                      <img
                        src={item.imagePreviewDataUrl}
                        alt={item.mode}
                        className="w-full h-20 object-cover bg-zinc-950"
                      />
                    ) : (
                      <div className="w-full h-20 bg-zinc-900 flex items-center justify-center">
                        <Eye className="w-5 h-5 text-zinc-600" />
                      </div>
                    )}
                    <div className="p-1.5 text-[10px] font-mono truncate text-zinc-700 dark:text-zinc-300">
                      {item.mode.toUpperCase()} · {item.detectedObjects.length} obj
                    </div>
                  </button>
                  {onDeleteScan && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteScan(item.id);
                      }}
                      title="Delete capture"
                      aria-label={`Delete ${item.mode} capture`}
                      className="absolute top-1.5 right-1.5 p-1 rounded bg-black/65 text-zinc-200 hover:text-red-400 opacity-85 lg:opacity-0 lg:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
