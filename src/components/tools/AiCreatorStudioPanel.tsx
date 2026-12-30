import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Film,
  Github,
  Globe,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Minimize2,
  Monitor,
  Music,
  Play,
  RefreshCw,
  Send,
  Smartphone,
  Sparkles,
  Square,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GitHubSyncPanel, type PendingGitHubArtifact } from './GitHubSyncPanel';
import {
  buildOfflineStudioHtml,
  buildOfflineStudioPhoto,
  buildOfflineVideoStoryboard,
} from '../../lib/offlineStudio';

type StudioMode = 'photo' | 'video' | 'website' | 'app' | 'github';

interface PhotoResult {
  kind: 'raster' | 'svg';
  imageDataUrl?: string;
  svgCode?: string;
  title?: string;
  promptUsed: string;
  width: number;
  height: number;
  aspectRatio: '1:1' | '16:9' | '9:16';
  style: string;
}

interface VideoScene {
  heading: string;
  caption: string;
  accent: string;
  bgTop: string;
  bgBottom: string;
  imageDataUrl: string | null;
}

interface VideoResult {
  title: string;
  format: '9:16' | '16:9';
  scenes: VideoScene[];
}

const PHOTO_STYLES = ['Realistic', '3D Render', 'Cinematic', 'Poster', 'Minimal'];
const VIDEO_STYLES = ['Cinematic', 'Motivational', 'Tech', 'Travel'];

const PHOTO_EXAMPLES = [
  'Luxury modern living room sunset lighting warm wood interior',
  'Futuristic electric sports car neon rain street night',
  'Cute glowing robot drinking chai on rooftop India',
  'Minimalist golden coffee shop counter marble aesthetic',
];

const VIDEO_EXAMPLES = [
  'Subah jaldi uthne ke 4 jabardast fayde',
  'Modern luxury home interior transformation idea',
  '2025 me naye smartphone tips aur tricks',
  'Kashmir winter travel guide short reel',
];

const WEBSITE_EXAMPLES = [
  'Premium interior design studio portfolio website with projects gallery, services and WhatsApp contact button',
  'Modern cafe & bakery website with menu, specials, gallery and contact form',
  'Fitness gym website with membership plans, trainers and class timings',
  'Digital marketing agency landing page with stats, services and testimonials',
];

const WEBSITE_THEMES = [
  'Modern Dark',
  'Clean Light',
  'Luxury Gold',
  'Vibrant Gradient',
  'Minimalist',
];

const WEBSITE_EDIT_CHIPS = [
  'Color black aur gold luxury theme kar do',
  'Pura text Hindi/Hinglish me kar do',
  'WhatsApp contact button aur pricing cards add karo',
  'Gallery section aur client reviews add karo',
];

const APP_EXAMPLES = [
  'Loan EMI calculator app with monthly EMI, interest chart and breakdown',
  'Pomodoro focus timer app with start, pause, reset and session counter',
  'Daily expense tracker app with add expense, category filter and total balance',
  'Shop billing & GST invoice calculator app with item list and grand total',
  'Hindi & English general knowledge quiz game app with score and timer',
];

const APP_THEMES = [
  'Dark Neon',
  'Clean Light',
  'Gold Luxury',
  'Gradient Pop',
  'Minimal',
];

const APP_EDIT_CHIPS = [
  'Pura app Hindi/Hinglish me kar do',
  'Reset button aur saved history list add karo',
  'Dark aur gold luxury color theme kar do',
  'Smooth animations aur better buttons add karo',
];

const VIDEO_VOICES: { id: string; label: string }[] = [
  { id: 'Kore', label: 'Kore (Female)' },
  { id: 'Charon', label: 'Charon (Deep Male)' },
  { id: 'Puck', label: 'Puck (Energetic)' },
  { id: 'Fenrir', label: 'Fenrir (Bold Male)' },
  { id: 'Zephyr', label: 'Zephyr (Soft)' },
];

const SCENE_DURATION_MS = 3200;
const FADE_DURATION_MS = 450;

function ensureWavArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  // Check for RIFF magic header ("RIFF")
  const hasRiff =
    bytes.byteLength > 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46;
  if (hasRiff) {
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  }
  // Wrap raw 16-bit mono 24kHz PCM inside a standard 44-byte WAV header
  const sampleRate = 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const wav = new ArrayBuffer(44 + bytes.byteLength);
  const view = new DataView(wav);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + bytes.byteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, bytes.byteLength, true);
  new Uint8Array(wav, 44).set(bytes);
  return wav;
}

async function decodeBase64ToAudioBuffer(
  ctx: AudioContext,
  base64: string
): Promise<AudioBuffer> {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const wavBuf = ensureWavArrayBuffer(bytes);
  return await ctx.decodeAudioData(wavBuf);
}

function computeSceneTimings(
  sceneCount: number,
  buffers: (AudioBuffer | null)[],
  voiceEnabled: boolean
): { durationsMs: number[]; startsMs: number[]; totalMs: number } {
  const durationsMs: number[] = [];
  const startsMs: number[] = [];
  let acc = 0;
  for (let i = 0; i < sceneCount; i++) {
    const buf = voiceEnabled ? buffers[i] : null;
    const dur = buf
      ? Math.max(SCENE_DURATION_MS, Math.round(buf.duration * 1000) + 450)
      : SCENE_DURATION_MS;
    startsMs.push(acc);
    durationsMs.push(dur);
    acc += dur;
  }
  return { durationsMs, startsMs, totalMs: Math.max(SCENE_DURATION_MS, acc) };
}

function scheduleAmbientBgPad(
  ctx: AudioContext,
  targets: AudioNode[],
  startAt: number,
  totalSec: number
): OscillatorNode[] {
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, startAt);
  master.gain.linearRampToValueAtTime(0.045, startAt + Math.min(1.2, totalSec * 0.2));
  master.gain.setValueAtTime(0.045, Math.max(startAt + 0.5, startAt + totalSec - 1.2));
  master.gain.linearRampToValueAtTime(0.0001, startAt + totalSec);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 620;
  filter.connect(master);
  targets.forEach((t) => master.connect(t));

  // Warm ambient triad (A2, E3, C#4 subtle)
  const freqs = [110, 164.81, 220, 261.63];
  const oscs = freqs.map((freq, idx) => {
    const osc = ctx.createOscillator();
    osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, startAt);
    osc.connect(filter);
    osc.start(startAt);
    osc.stop(startAt + totalSec + 0.05);
    return osc;
  });
  return oscs;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawSceneOnCanvas(
  ctx: CanvasRenderingContext2D,
  scene: VideoScene,
  img: HTMLImageElement | null,
  canvasW: number,
  canvasH: number,
  localProgress: number,
  alpha: number,
  title: string,
  sceneIndex: number,
  totalScenes: number
) {
  ctx.save();
  ctx.globalAlpha = alpha;

  // Base gradient background
  const bgGrad = ctx.createLinearGradient(0, 0, 0, canvasH);
  bgGrad.addColorStop(0, scene.bgTop || '#0B1220');
  bgGrad.addColorStop(1, scene.bgBottom || '#1E293B');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, canvasW, canvasH);

  // Subtle decorative glow orbs (gives richness when raster image fails or complements it)
  const accent = scene.accent || '#38BDF8';
  const orbX = canvasW * (0.25 + 0.5 * localProgress);
  const orbY = canvasH * (0.28 + 0.1 * Math.sin(localProgress * Math.PI));
  const orb = ctx.createRadialGradient(orbX, orbY, 10, orbX, orbY, canvasW * 0.65);
  orb.addColorStop(0, `${accent}55`);
  orb.addColorStop(1, `${accent}00`);
  ctx.fillStyle = orb;
  ctx.fillRect(0, 0, canvasW, canvasH);

  // Ken-Burns zoomed raster image
  if (img && img.complete && img.naturalWidth > 0) {
    const scale = 1.04 + 0.1 * localProgress;
    const panX = (localProgress - 0.5) * 18 * (sceneIndex % 2 === 0 ? 1 : -1);
    const panY = (localProgress - 0.5) * 12;

    const imgRatio = img.naturalWidth / img.naturalHeight;
    const canvasRatio = canvasW / canvasH;
    let drawW = canvasW;
    let drawH = canvasH;
    if (imgRatio > canvasRatio) {
      drawH = canvasH;
      drawW = canvasH * imgRatio;
    } else {
      drawW = canvasW;
      drawH = canvasW / imgRatio;
    }
    const finalW = drawW * scale;
    const finalH = drawH * scale;
    const dx = (canvasW - finalW) / 2 + panX;
    const dy = (canvasH - finalH) / 2 + panY;
    ctx.drawImage(img, dx, dy, finalW, finalH);
  } else {
    // Crisp geometric accent ring when image is unavailable
    ctx.save();
    ctx.strokeStyle = `${accent}44`;
    ctx.lineWidth = 3;
    const ringRadius = Math.min(canvasW, canvasH) * (0.22 + 0.04 * localProgress);
    ctx.beginPath();
    ctx.arc(canvasW / 2, canvasH * 0.4, ringRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `${accent}22`;
    ctx.beginPath();
    ctx.arc(canvasW / 2, canvasH * 0.4, ringRadius * 1.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Top readability gradient scrim
  const topScrim = ctx.createLinearGradient(0, 0, 0, canvasH * 0.25);
  topScrim.addColorStop(0, 'rgba(3, 7, 18, 0.72)');
  topScrim.addColorStop(1, 'rgba(3, 7, 18, 0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, canvasW, canvasH * 0.25);

  // Bottom readability gradient scrim
  const botScrim = ctx.createLinearGradient(0, canvasH * 0.42, 0, canvasH);
  botScrim.addColorStop(0, 'rgba(3, 7, 18, 0)');
  botScrim.addColorStop(0.55, 'rgba(3, 7, 18, 0.72)');
  botScrim.addColorStop(1, 'rgba(3, 7, 18, 0.94)');
  ctx.fillStyle = botScrim;
  ctx.fillRect(0, canvasH * 0.42, canvasW, canvasH * 0.58);

  const isPortrait = canvasH > canvasW;
  const padX = Math.round(canvasW * 0.075);

  // Top title pill
  ctx.font = `600 ${isPortrait ? 16 : 15}px system-ui, -apple-system, sans-serif`;
  const shortTitle = title.length > 34 ? `${title.slice(0, 32)}…` : title;
  const titleW = Math.min(canvasW - padX * 2, ctx.measureText(shortTitle).width + 28);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  drawRoundedRect(ctx, padX, 28, titleW, 34, 17);
  ctx.fill();
  ctx.strokeStyle = `${accent}99`;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#F8FAFC';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(shortTitle, padX + 14, 45);

  // Scene counter on top right
  const badgeText = `${sceneIndex + 1} / ${totalScenes}`;
  ctx.font = `700 ${isPortrait ? 14 : 13}px system-ui, -apple-system, sans-serif`;
  const bw = ctx.measureText(badgeText).width + 22;
  ctx.fillStyle = `${accent}DD`;
  drawRoundedRect(ctx, canvasW - padX - bw, 31, bw, 28, 14);
  ctx.fill();
  ctx.fillStyle = '#0B1220';
  ctx.textAlign = 'center';
  ctx.fillText(badgeText, canvasW - padX - bw / 2, 45);

  // Animated entrance for text block
  const easeOut = 1 - Math.pow(1 - Math.min(1, localProgress * 3.2), 3);
  const slideY = (1 - easeOut) * 28;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Accent bar
  const contentBottomY = canvasH - (isPortrait ? 86 : 56);

  // Prepare caption lines first so heading sits cleanly above them
  const captionFontSize = isPortrait ? 24 : 22;
  ctx.font = `500 ${captionFontSize}px system-ui, -apple-system, sans-serif`;
  const captionLines = wrapCanvasText(ctx, scene.caption, canvasW - padX * 2);
  const captionLineH = captionFontSize * 1.35;
  const captionBlockH = captionLines.length * captionLineH;

  const headingFontSize = isPortrait ? 40 : 38;
  ctx.font = `800 ${headingFontSize}px system-ui, -apple-system, sans-serif`;
  const headingLines = wrapCanvasText(ctx, scene.heading, canvasW - padX * 2);
  const headingLineH = headingFontSize * 1.15;
  const headingBlockH = headingLines.length * headingLineH;

  const barY = contentBottomY - captionBlockH - headingBlockH - 36 + slideY;
  ctx.fillStyle = accent;
  drawRoundedRect(ctx, padX, barY, 54, 6, 3);
  ctx.fill();

  // Draw heading
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 12;
  let cursorY = barY + 18 + headingFontSize * 0.85;
  for (const line of headingLines) {
    ctx.fillText(line, padX, cursorY);
    cursorY += headingLineH;
  }

  // Draw caption
  ctx.shadowBlur = 8;
  ctx.font = `500 ${captionFontSize}px system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = '#E2E8F0';
  cursorY += 10;
  for (const line of captionLines) {
    ctx.fillText(line, padX, cursorY);
    cursorY += captionLineH;
  }

  ctx.restore();
}

function triggerFileDownload(href: string, filename: string) {
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export interface StudioRequest {
  mode: 'photo' | 'video' | 'website' | 'app' | 'github';
  prompt: string;
  token: number;
}

interface AiCreatorStudioPanelProps {
  studioRequest?: StudioRequest | null;
}

export function AiCreatorStudioPanel({ studioRequest }: AiCreatorStudioPanelProps = {}) {
  const [mode, setMode] = useState<StudioMode>(studioRequest?.mode || 'website');

  // --- AI Photo state ---
  const [photoPrompt, setPhotoPrompt] = useState('');
  const [photoRatio, setPhotoRatio] = useState<'1:1' | '16:9' | '9:16'>('1:1');
  const [photoStyle, setPhotoStyle] = useState('Realistic');
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoResult, setPhotoResult] = useState<PhotoResult | null>(null);
  const [photoHistory, setPhotoHistory] = useState<PhotoResult[]>([]);
  const [downloadingPng, setDownloadingPng] = useState(false);

  // --- AI Video state ---
  const [videoTopic, setVideoTopic] = useState('');
  const [videoFormat, setVideoFormat] = useState<'9:16' | '16:9'>('9:16');
  const [videoStyle, setVideoStyle] = useState('Cinematic');
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [videoResult, setVideoResult] = useState<VideoResult | null>(null);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [bgMusicEnabled, setBgMusicEnabled] = useState(true);
  const [videoVoice, setVideoVoice] = useState('Kore');
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [voiceReadyCount, setVoiceReadyCount] = useState(0);
  const [usingBrowserVoiceFallback, setUsingBrowserVoiceFallback] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordProgress, setRecordProgress] = useState(0);
  const [recordedVideoUrl, setRecordedVideoUrl] = useState<string | null>(null);
  const [mediaSupported, setMediaSupported] = useState(true);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImagesRef = useRef<(HTMLImageElement | null)[]>([]);
  const sceneAudioBuffersRef = useRef<(AudioBuffer | null)[]>([]);
  const activeAudioCtxRef = useRef<AudioContext | null>(null);
  const activeSourcesRef = useRef<Array<AudioBufferSourceNode | OscillatorNode>>([]);
  const lastSpokenSceneRef = useRef<number>(-1);
  const rafRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedUrlRef = useRef<string | null>(null);

  // --- Website Builder state ---
  const [webPrompt, setWebPrompt] = useState('');
  const [webTheme, setWebTheme] = useState('Modern Dark');
  const [webEditPrompt, setWebEditPrompt] = useState('');
  const [webLoading, setWebLoading] = useState(false);
  const [webError, setWebError] = useState<string | null>(null);
  const [webHtml, setWebHtml] = useState('');
  const [webViewport, setWebViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [webShowCode, setWebShowCode] = useState(false);
  const [webCopied, setWebCopied] = useState(false);
  const [webFullscreen, setWebFullscreen] = useState(false);
  const [webHistory, setWebHistory] = useState<Array<{ label: string; html: string }>>([]);

  // --- App Builder state ---
  const [appPrompt, setAppPrompt] = useState('');
  const [appTheme, setAppTheme] = useState('Dark Neon');
  const [appEditPrompt, setAppEditPrompt] = useState('');
  const [appLoading, setAppLoading] = useState(false);
  const [appError, setAppError] = useState<string | null>(null);
  const [appHtml, setAppHtml] = useState('');
  const [appShowCode, setAppShowCode] = useState(false);
  const [appCopied, setAppCopied] = useState(false);
  const [appFullscreen, setAppFullscreen] = useState(false);
  const [appHistory, setAppHistory] = useState<Array<{ label: string; html: string }>>([]);
  const [githubArtifact, setGithubArtifact] = useState<PendingGitHubArtifact | null>(null);
  const [githubConnected, setGithubConnected] = useState(false);

  const lastAutoTokenRef = useRef<number | null>(null);

  // Check MediaRecorder availability once
  useEffect(() => {
    setMediaSupported(
      typeof window !== 'undefined' &&
        typeof MediaRecorder !== 'undefined' &&
        typeof HTMLCanvasElement !== 'undefined' &&
        typeof HTMLCanvasElement.prototype.captureStream === 'function'
    );
  }, []);

  // Cleanup animation loop, recorder, and object URLs on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (recordedUrlRef.current) {
        URL.revokeObjectURL(recordedUrlRef.current);
      }
      if (activeAudioCtxRef.current) {
        activeAudioCtxRef.current.close().catch(() => {});
        activeAudioCtxRef.current = null;
      }
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // ignore
      }
    };
  }, []);

  // Preload images for the video storyboard whenever scenes change
  useEffect(() => {
    if (!videoResult) {
      loadedImagesRef.current = [];
      return;
    }
    const imgs: (HTMLImageElement | null)[] = videoResult.scenes.map((sc) => {
      if (!sc.imageDataUrl) return null;
      const img = new Image();
      img.src = sc.imageDataUrl;
      return img;
    });
    loadedImagesRef.current = imgs;

    // Draw initial cover frame once canvas mounts and images load
    const renderStatic = () => {
      const canvas = canvasRef.current;
      if (!canvas || !videoResult.scenes[0]) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawSceneOnCanvas(
        ctx,
        videoResult.scenes[0],
        imgs[0],
        canvas.width,
        canvas.height,
        0.35,
        1,
        videoResult.title,
        0,
        videoResult.scenes.length
      );
      // Draw subtle progress bar
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(0, canvas.height - 8, canvas.width, 8);
      ctx.fillStyle = videoResult.scenes[0].accent || '#38BDF8';
      ctx.fillRect(0, canvas.height - 8, canvas.width * 0.12, 8);
    };

    const t = window.setTimeout(renderStatic, 80);
    imgs.forEach((img) => {
      if (img) {
        img.onload = () => {
          if (!isPlaying && !isRecording) renderStatic();
        };
      }
    });
    return () => window.clearTimeout(t);
  }, [videoResult, isPlaying, isRecording]);

  const stopActiveAudio = useCallback(() => {
    for (const node of activeSourcesRef.current) {
      try {
        node.stop();
      } catch {
        // ignore
      }
    }
    activeSourcesRef.current = [];
    if (activeAudioCtxRef.current) {
      activeAudioCtxRef.current.close().catch(() => {});
      activeAudioCtxRef.current = null;
    }
    lastSpokenSceneRef.current = -1;
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
  }, []);

  const stopVideoAnimation = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    stopActiveAudio();
    setIsPlaying(false);
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
  }, [stopActiveAudio]);

  const generateVoiceovers = useCallback(
    async (scenes: VideoScene[], voiceName: string) => {
      if (scenes.length === 0) return;
      setVoiceLoading(true);
      setUsingBrowserVoiceFallback(false);
      setVoiceReadyCount(0);
      setVoiceStatus(`Voiceover ban raha hai (0/${scenes.length})...`);

      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtxCtor) {
        setVoiceLoading(false);
        setUsingBrowserVoiceFallback(true);
        setVoiceStatus('Device voice fallback active.');
        return;
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        sceneAudioBuffersRef.current = Array(scenes.length).fill(null);
        setVoiceLoading(false);
        setUsingBrowserVoiceFallback(true);
        setVoiceStatus('Offline Mode: Preview me device voice + background music chalegi.');
        return;
      }

      const decodeCtx = new AudioCtxCtor();
      const buffers: (AudioBuffer | null)[] = Array(scenes.length).fill(null);
      let readyCount = 0;
      let hitFallback = false;

      for (let i = 0; i < scenes.length; i++) {
        const sc = scenes[i];
        const spokenText = `${sc.heading}. ${sc.caption}`.trim();
        setVoiceStatus(`Voiceover ban raha hai (${i + 1}/${scenes.length})...`);
        try {
          const resp = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: spokenText, voiceName }),
          });
          const data = await resp.json();
          if (data?.audioBase64) {
            buffers[i] = await decodeBase64ToAudioBuffer(decodeCtx, data.audioBase64);
            readyCount += 1;
            setVoiceReadyCount(readyCount);
          } else {
            hitFallback = true;
          }
        } catch {
          hitFallback = true;
        }
      }

      decodeCtx.close().catch(() => {});
      sceneAudioBuffersRef.current = buffers;
      setVoiceLoading(false);
      setUsingBrowserVoiceFallback(hitFallback && readyCount === 0);
      if (readyCount === scenes.length) {
        setVoiceStatus(`Voice ready (${readyCount}/${scenes.length} scenes) — Export me audio save hoga!`);
      } else if (readyCount > 0) {
        setVoiceStatus(`Partial voice ready (${readyCount}/${scenes.length} scenes).`);
      } else {
        setVoiceStatus('Free cloud voice abhi busy hai — Preview me device voice chalegi.');
      }
    },
    []
  );

  const renderFrameAtTime = useCallback(
    (
      elapsedMs: number,
      result: VideoResult,
      timings: { durationsMs: number[]; startsMs: number[]; totalMs: number }
    ): number => {
      const canvas = canvasRef.current;
      if (!canvas) return 0;
      const ctx = canvas.getContext('2d');
      if (!ctx) return 0;
      const totalScenes = result.scenes.length;
      if (totalScenes === 0) return 0;

      const clampedMs = Math.min(elapsedMs, timings.totalMs - 1);
      let idx = 0;
      for (let i = 0; i < totalScenes; i++) {
        if (clampedMs >= timings.startsMs[i]) idx = i;
      }
      const sceneDur = timings.durationsMs[idx] || SCENE_DURATION_MS;
      const localMs = clampedMs - timings.startsMs[idx];
      const localProgress = Math.min(1, Math.max(0, localMs / sceneDur));

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Draw current scene
      drawSceneOnCanvas(
        ctx,
        result.scenes[idx],
        loadedImagesRef.current[idx] || null,
        canvas.width,
        canvas.height,
        localProgress,
        1,
        result.title,
        idx,
        totalScenes
      );

      // Smooth crossfade to next scene near end of scene slot
      const remaining = sceneDur - localMs;
      if (remaining < FADE_DURATION_MS && idx + 1 < totalScenes) {
        const fadeAlpha = 1 - remaining / FADE_DURATION_MS;
        drawSceneOnCanvas(
          ctx,
          result.scenes[idx + 1],
          loadedImagesRef.current[idx + 1] || null,
          canvas.width,
          canvas.height,
          0.02,
          fadeAlpha,
          result.title,
          idx + 1,
          totalScenes
        );
      }

      // Overall progress bar along the bottom edge
      const progress = Math.min(1, elapsedMs / timings.totalMs);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(0, canvas.height - 8, canvas.width, 8);
      ctx.fillStyle = result.scenes[idx].accent || '#38BDF8';
      ctx.fillRect(0, canvas.height - 8, canvas.width * progress, 8);
      return idx;
    },
    []
  );

  const scheduleVideoAudio = useCallback(
    (
      timings: { durationsMs: number[]; startsMs: number[]; totalMs: number },
      includeDestinationStream: boolean
    ): MediaStream | null => {
      stopActiveAudio();
      if (!voiceEnabled && !bgMusicEnabled) return null;

      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtxCtor) return null;

      const ctx = new AudioCtxCtor();
      activeAudioCtxRef.current = ctx;
      void ctx.resume().catch(() => {});

      const targets: AudioNode[] = [ctx.destination];
      let destStream: MediaStream | null = null;
      if (includeDestinationStream) {
        const dest = ctx.createMediaStreamDestination();
        targets.push(dest);
        destStream = dest.stream;
      }

      const startAt = ctx.currentTime + 0.05;
      const sources: Array<AudioBufferSourceNode | OscillatorNode> = [];

      if (voiceEnabled) {
        sceneAudioBuffersRef.current.forEach((buf, i) => {
          if (!buf) return;
          const src = ctx.createBufferSource();
          src.buffer = buf;
          const gain = ctx.createGain();
          gain.gain.value = 1.0;
          src.connect(gain);
          targets.forEach((t) => gain.connect(t));
          src.start(startAt + timings.startsMs[i] / 1000);
          sources.push(src);
        });
      }

      if (bgMusicEnabled) {
        const padOscs = scheduleAmbientBgPad(
          ctx,
          targets,
          startAt,
          timings.totalMs / 1000
        );
        sources.push(...padOscs);
      }

      activeSourcesRef.current = sources;
      return destStream;
    },
    [stopActiveAudio, voiceEnabled, bgMusicEnabled]
  );

  const handlePlayPreview = useCallback(() => {
    if (!videoResult || isRecording) return;
    if (isPlaying) {
      stopVideoAnimation();
      return;
    }

    const timings = computeSceneTimings(
      videoResult.scenes.length,
      sceneAudioBuffersRef.current,
      voiceEnabled
    );
    scheduleVideoAudio(timings, false);
    lastSpokenSceneRef.current = -1;
    setIsPlaying(true);
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      if (elapsed >= timings.totalMs) {
        renderFrameAtTime(timings.totalMs - 1, videoResult, timings);
        stopActiveAudio();
        setIsPlaying(false);
        rafRef.current = null;
        return;
      }
      const activeIdx = renderFrameAtTime(elapsed, videoResult, timings);
      // Fallback to browser device voice during preview if cloud TTS was unavailable
      if (
        voiceEnabled &&
        usingBrowserVoiceFallback &&
        !sceneAudioBuffersRef.current[activeIdx] &&
        activeIdx !== lastSpokenSceneRef.current &&
        typeof window !== 'undefined' &&
        'speechSynthesis' in window
      ) {
        lastSpokenSceneRef.current = activeIdx;
        try {
          window.speechSynthesis.cancel();
          const sc = videoResult.scenes[activeIdx];
          const utter = new SpeechSynthesisUtterance(`${sc.heading}. ${sc.caption}`);
          utter.lang = 'hi-IN';
          utter.rate = 1.02;
          window.speechSynthesis.speak(utter);
        } catch {
          // ignore
        }
      }
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  }, [
    videoResult,
    isPlaying,
    isRecording,
    voiceEnabled,
    usingBrowserVoiceFallback,
    stopVideoAnimation,
    stopActiveAudio,
    scheduleVideoAudio,
    renderFrameAtTime,
  ]);

  const handleRecordVideo = useCallback(() => {
    if (!videoResult || !canvasRef.current || isRecording) return;
    if (!mediaSupported) {
      setVideoError('Is browser me video export (MediaRecorder) support nahi hai. Chrome ya Edge try karein.');
      return;
    }

    stopVideoAnimation();
    setVideoError(null);
    setRecordProgress(0);
    setIsRecording(true);

    if (recordedUrlRef.current) {
      URL.revokeObjectURL(recordedUrlRef.current);
      recordedUrlRef.current = null;
      setRecordedVideoUrl(null);
    }

    const timings = computeSceneTimings(
      videoResult.scenes.length,
      sceneAudioBuffersRef.current,
      voiceEnabled
    );

    const canvas = canvasRef.current;
    const videoStream = canvas.captureStream(30);
    const audioStream = scheduleVideoAudio(timings, true);

    const combinedStream = new MediaStream();
    videoStream.getVideoTracks().forEach((t) => combinedStream.addTrack(t));
    if (audioStream) {
      audioStream.getAudioTracks().forEach((t) => combinedStream.addTrack(t));
    }

    const candidates = audioStream
      ? [
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm',
        ]
      : [
          'video/webm;codecs=vp9',
          'video/webm;codecs=vp8',
          'video/webm',
        ];
    const mimeType = candidates.find((t) => MediaRecorder.isTypeSupported(t)) || '';
    const chunks: BlobPart[] = [];

    let recorder: MediaRecorder;
    try {
      recorder = mimeType
        ? new MediaRecorder(combinedStream, {
            mimeType,
            videoBitsPerSecond: 2_500_000,
            audioBitsPerSecond: audioStream ? 128_000 : undefined,
          })
        : new MediaRecorder(combinedStream);
    } catch {
      stopActiveAudio();
      setIsRecording(false);
      setVideoError('Video recorder start nahi ho paya. Dobara try karein.');
      return;
    }

    recorderRef.current = recorder;
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
      const url = URL.createObjectURL(blob);
      recordedUrlRef.current = url;
      setRecordedVideoUrl(url);
      setIsRecording(false);
      setRecordProgress(100);
      stopActiveAudio();
      combinedStream.getTracks().forEach((t) => t.stop());
      videoStream.getTracks().forEach((t) => t.stop());
    };
    recorder.onerror = () => {
      stopActiveAudio();
      setIsRecording(false);
      setVideoError('Video recording me dikkat aayi.');
      combinedStream.getTracks().forEach((t) => t.stop());
      videoStream.getTracks().forEach((t) => t.stop());
    };

    renderFrameAtTime(0, videoResult, timings);
    recorder.start(120);
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      setRecordProgress(Math.min(99, Math.round((elapsed / timings.totalMs) * 100)));
      if (elapsed >= timings.totalMs) {
        renderFrameAtTime(timings.totalMs - 1, videoResult, timings);
        if (recorder.state === 'recording') recorder.stop();
        rafRef.current = null;
        return;
      }
      renderFrameAtTime(elapsed, videoResult, timings);
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  }, [
    videoResult,
    isRecording,
    mediaSupported,
    voiceEnabled,
    stopVideoAnimation,
    stopActiveAudio,
    scheduleVideoAudio,
    renderFrameAtTime,
  ]);

  const handleGeneratePhoto = async () => {
    if (!photoPrompt.trim() || photoLoading) return;
    setPhotoLoading(true);
    setPhotoError(null);
    const applyOfflinePhoto = () => {
      const offline = buildOfflineStudioPhoto(photoPrompt.trim(), photoRatio, photoStyle);
      setPhotoResult(offline);
      setPhotoHistory((prev) => [offline, ...prev.slice(0, 5)]);
    };

    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        applyOfflinePhoto();
        return;
      }
      const resp = await fetch('/api/studio/photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: photoPrompt.trim(),
          aspectRatio: photoRatio,
          style: photoStyle,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Photo ban nahi payi.');
      }
      const next: PhotoResult = {
        kind: data.kind,
        imageDataUrl: data.imageDataUrl,
        svgCode: data.svgCode,
        title: data.title,
        promptUsed: data.promptUsed || photoPrompt.trim(),
        width: data.width || 768,
        height: data.height || 768,
        aspectRatio: photoRatio,
        style: photoStyle,
      };
      setPhotoResult(next);
      setPhotoHistory((prev) => [next, ...prev.slice(0, 5)]);
    } catch {
      applyOfflinePhoto();
    } finally {
      setPhotoLoading(false);
    }
  };

  const getSafePhotoSrc = (item: PhotoResult): string => {
    if (item.kind === 'raster' && item.imageDataUrl) return item.imageDataUrl;
    if (item.kind === 'svg' && item.svgCode) {
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(item.svgCode)}`;
    }
    return '';
  };

  const handleDownloadPhotoPng = async (item: PhotoResult) => {
    const src = getSafePhotoSrc(item);
    if (!src) return;
    const slug = (item.title || photoPrompt || 'ai-photo')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 32);

    if (item.kind === 'raster' && src.startsWith('data:image/png')) {
      triggerFileDownload(src, `${slug}.png`);
      return;
    }

    setDownloadingPng(true);
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image load failed'));
        img.src = src;
      });
      const outCanvas = document.createElement('canvas');
      outCanvas.width = item.width * (item.kind === 'svg' ? 1.5 : 1);
      outCanvas.height = item.height * (item.kind === 'svg' ? 1.5 : 1);
      const ctx = outCanvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(img, 0, 0, outCanvas.width, outCanvas.height);
      const pngUrl = outCanvas.toDataURL('image/png');
      triggerFileDownload(pngUrl, `${slug || 'ai-photo'}.png`);
    } catch {
      triggerFileDownload(src, `${slug || 'ai-photo'}.${item.kind === 'svg' ? 'svg' : 'png'}`);
    } finally {
      setDownloadingPng(false);
    }
  };

  const handleGenerateVideo = async () => {
    if (!videoTopic.trim() || videoLoading) return;
    stopVideoAnimation();
    setVideoLoading(true);
    setVideoError(null);
    setRecordProgress(0);
    if (recordedUrlRef.current) {
      URL.revokeObjectURL(recordedUrlRef.current);
      recordedUrlRef.current = null;
      setRecordedVideoUrl(null);
    }
    const applyOfflineVideo = () => {
      const offlineBoard = buildOfflineVideoStoryboard(
        videoTopic.trim(),
        videoFormat,
        videoStyle
      );
      sceneAudioBuffersRef.current = [];
      setVoiceReadyCount(0);
      setVoiceStatus(null);
      setVideoResult(offlineBoard);
      if (voiceEnabled && offlineBoard.scenes.length > 0) {
        void generateVoiceovers(offlineBoard.scenes, videoVoice);
      }
    };

    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        applyOfflineVideo();
        return;
      }
      const resp = await fetch('/api/studio/video-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: videoTopic.trim(),
          format: videoFormat,
          style: videoStyle,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Video storyboard ban nahi paya.');
      }
      const nextScenes: VideoScene[] = Array.isArray(data.scenes) ? data.scenes : [];
      sceneAudioBuffersRef.current = [];
      setVoiceReadyCount(0);
      setVoiceStatus(null);
      setVideoResult({
        title: data.title || videoTopic.trim(),
        format: data.format === '16:9' ? '16:9' : '9:16',
        scenes: nextScenes,
      });
      if (voiceEnabled && nextScenes.length > 0) {
        void generateVoiceovers(nextScenes, videoVoice);
      }
    } catch {
      applyOfflineVideo();
    } finally {
      setVideoLoading(false);
    }
  };

  const handleUpdateSceneText = (
    idx: number,
    field: 'heading' | 'caption',
    value: string
  ) => {
    setVideoResult((prev) => {
      if (!prev) return prev;
      const nextScenes = prev.scenes.map((sc, i) =>
        i === idx ? { ...sc, [field]: value } : sc
      );
      return { ...prev, scenes: nextScenes };
    });
  };

  const handleGenerateCode = useCallback(
    async (kind: 'website' | 'app', overridePrompt?: string, isEdit = false) => {
      const promptText = (
        overridePrompt !== undefined
          ? overridePrompt
          : kind === 'website'
            ? isEdit
              ? webEditPrompt
              : webPrompt
            : isEdit
              ? appEditPrompt
              : appPrompt
      ).trim();
      if (!promptText) return;

      const existingHtml = isEdit ? (kind === 'website' ? webHtml : appHtml) : undefined;

      if (kind === 'website') {
        setWebLoading(true);
        setWebError(null);
        setWebShowCode(false);
      } else {
        setAppLoading(true);
        setAppError(null);
        setAppShowCode(false);
      }

      const applyOfflineCode = () => {
        const offlineHtml = buildOfflineStudioHtml(
          kind,
          promptText,
          kind === 'website' ? webTheme : appTheme
        );
        if (kind === 'website') {
          setWebHtml(offlineHtml);
          setGithubArtifact({ kind: 'website', html: offlineHtml, suggestedName: promptText });
          setWebHistory((prev) => [
            { label: `${promptText.slice(0, 22)} (Offline)`, html: offlineHtml },
            ...prev.filter((h) => h.html !== offlineHtml).slice(0, 4),
          ]);
        } else {
          setAppHtml(offlineHtml);
          setGithubArtifact({ kind: 'app', html: offlineHtml, suggestedName: promptText });
          setAppHistory((prev) => [
            { label: `${promptText.slice(0, 22)} (Offline)`, html: offlineHtml },
            ...prev.filter((h) => h.html !== offlineHtml).slice(0, 4),
          ]);
        }
      };

      try {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          applyOfflineCode();
          return;
        }
        const resp = await fetch('/api/studio/code', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            kind,
            prompt: promptText,
            currentHtml: existingHtml,
            themeStyle: kind === 'website' ? webTheme : appTheme,
          }),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok || !data.html) {
          throw new Error(
            data.error || `${kind === 'website' ? 'Website' : 'App'} code ban nahi paya.`
          );
        }
        if (kind === 'website') {
          setWebHtml(data.html);
          setGithubArtifact({ kind: 'website', html: data.html, suggestedName: promptText });
          if (isEdit) setWebEditPrompt('');
          setWebHistory((prev) => [
            { label: promptText.slice(0, 28), html: data.html },
            ...prev.filter((h) => h.html !== data.html).slice(0, 4),
          ]);
        } else {
          setAppHtml(data.html);
          setGithubArtifact({ kind: 'app', html: data.html, suggestedName: promptText });
          if (isEdit) setAppEditPrompt('');
          setAppHistory((prev) => [
            { label: promptText.slice(0, 28), html: data.html },
            ...prev.filter((h) => h.html !== data.html).slice(0, 4),
          ]);
        }
      } catch {
        applyOfflineCode();
      } finally {
        if (kind === 'website') setWebLoading(false);
        else setAppLoading(false);
      }
    },
    [webPrompt, webEditPrompt, webHtml, webTheme, appPrompt, appEditPrompt, appHtml, appTheme]
  );

  // Auto-launch from Chat when user asks to build a website/app/photo/video
  useEffect(() => {
    if (!studioRequest || lastAutoTokenRef.current === studioRequest.token) return;
    lastAutoTokenRef.current = studioRequest.token;
    setMode(studioRequest.mode);
    if (studioRequest.mode === 'website') {
      setWebPrompt(studioRequest.prompt);
      void handleGenerateCode('website', studioRequest.prompt, false);
    } else if (studioRequest.mode === 'app') {
      setAppPrompt(studioRequest.prompt);
      void handleGenerateCode('app', studioRequest.prompt, false);
    } else if (studioRequest.mode === 'photo') {
      setPhotoPrompt(studioRequest.prompt);
    } else if (studioRequest.mode === 'video') {
      setVideoTopic(studioRequest.prompt);
    }
  }, [studioRequest, handleGenerateCode]);

  // Close fullscreen preview on Escape
  useEffect(() => {
    if (!webFullscreen && !appFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setWebFullscreen(false);
        setAppFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [webFullscreen, appFullscreen]);

  const handleCopyCode = async (html: string, kind: 'website' | 'app') => {
    try {
      await navigator.clipboard.writeText(html);
      if (kind === 'website') {
        setWebCopied(true);
        window.setTimeout(() => setWebCopied(false), 1800);
      } else {
        setAppCopied(true);
        window.setTimeout(() => setAppCopied(false), 1800);
      }
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadHtml = (html: string, kind: 'website' | 'app', promptText: string) => {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const slug = promptText
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 28);
    triggerFileDownload(url, `${slug || kind}.html`);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const canvasDims =
    videoResult?.format === '16:9' ? { w: 960, h: 540 } : { w: 540, h: 960 };

  return (
    <div className="space-y-4">
      {/* Studio Mode Switcher */}
      <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="font-display font-bold text-sm sm:text-base text-zinc-900 dark:text-sky-100 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-sky-500" />
              Free AI Creator Studio
            </h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              100% Free — Bina kisi paid API key ke AI Photo, Video Reel (.webm), Website aur Working App banayein.
            </p>
          </div>
          <span className="self-start sm:self-center text-[10px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
            Free Mode
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {(
            [
              { id: 'photo', label: 'AI Photo', desc: 'HD PNG download', icon: ImageIcon },
              { id: 'video', label: 'AI Video / Reel', desc: 'Animated .webm', icon: Film },
              { id: 'website', label: 'AI Website', desc: 'Live + .html file', icon: Globe },
              { id: 'app', label: 'AI App Maker', desc: 'Phone frame app', icon: Smartphone },
              {
                id: 'github',
                label: 'GitHub Sync',
                desc: githubConnected ? 'Connected • Save/ZIP' : 'Connect & Download',
                icon: Github,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (mode === 'video' && item.id !== 'video') stopVideoAnimation();
                  setMode(item.id);
                }}
                className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-all ${
                  active
                    ? 'border-sky-500/60 bg-sky-500/15 text-sky-700 dark:text-sky-100 shadow-sm'
                    : 'border-zinc-200 dark:border-sky-500/15 bg-zinc-50 dark:bg-[#0D1626] text-zinc-600 dark:text-zinc-300 hover:border-sky-500/40'
                }`}
              >
                <div
                  className={`p-2 rounded-lg shrink-0 ${
                    active ? 'bg-sky-500 text-white' : 'bg-zinc-200 dark:bg-sky-500/15 text-zinc-600 dark:text-sky-300'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-display font-semibold truncate">{item.label}</div>
                  <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">{item.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================= 1. AI PHOTO ========================= */}
      {mode === 'photo' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          <div className="lg:col-span-2 rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 space-y-3">
            <div>
              <label className="block text-xs font-display font-semibold text-zinc-800 dark:text-sky-100 mb-1.5">
                Kaisi Photo Banani Hai?
              </label>
              <textarea
                value={photoPrompt}
                onChange={(e) => setPhotoPrompt(e.target.value)}
                rows={3}
                placeholder="Jaise: Luxury modern living room golden sunset lighting..."
                className="w-full rounded-xl border border-zinc-300 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#0D1626] px-3 py-2 text-xs text-zinc-900 dark:text-sky-100 placeholder:text-zinc-400 focus:outline-none focus:border-sky-500"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {PHOTO_EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => setPhotoPrompt(ex)}
                    className="text-[10px] px-2 py-1 rounded-lg bg-zinc-100 dark:bg-sky-500/10 text-zinc-600 dark:text-sky-200 hover:bg-sky-500/20 border border-zinc-200 dark:border-sky-500/15 truncate max-w-full"
                  >
                    {ex.slice(0, 36)}…
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 mb-1.5">Size / Ratio</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['1:1', '16:9', '9:16'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setPhotoRatio(r)}
                    className={`py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      photoRatio === r
                        ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-200'
                        : 'border-zinc-200 dark:border-sky-500/15 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {r === '1:1' ? '1:1 Square' : r === '16:9' ? '16:9 Wide' : '9:16 Reel'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 mb-1.5">Style</div>
              <div className="flex flex-wrap gap-1.5">
                {PHOTO_STYLES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setPhotoStyle(st)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                      photoStyle === st
                        ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-200'
                        : 'border-zinc-200 dark:border-sky-500/15 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {photoError && (
              <div className="text-xs text-rose-600 dark:text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
                {photoError}
              </div>
            )}

            <button
              type="button"
              onClick={handleGeneratePhoto}
              disabled={photoLoading || !photoPrompt.trim()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-white font-display font-semibold text-xs shadow-sm transition-colors"
            >
              {photoLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Photo Ban Rahi Hai...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Free AI Photo Banao
                </>
              )}
            </button>
          </div>

          <div className="lg:col-span-3 rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 flex flex-col">
            {!photoResult ? (
              <div className="flex-1 min-h-[300px] flex flex-col items-center justify-center text-center text-zinc-400 border border-dashed border-zinc-300 dark:border-sky-500/20 rounded-xl p-6">
                <ImageIcon className="w-10 h-10 mb-2 text-sky-500/50" />
                <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                  Aapki AI Photo yahan dikhegi
                </p>
                <p className="text-[11px] text-zinc-400 mt-1">
                  Hinglish ya English me likhein — AI use HD prompt me badal kar free me photo banayega.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-xl overflow-hidden border border-zinc-200 dark:border-sky-500/20 bg-zinc-950 flex items-center justify-center max-h-[460px]">
                  <img
                    src={getSafePhotoSrc(photoResult)}
                    alt={photoResult.title || photoResult.promptUsed}
                    className="max-h-[460px] w-auto object-contain"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {photoResult.kind === 'raster' ? 'AI Raster Photo' : 'AI Vector Artwork'} • {photoResult.aspectRatio} • {photoResult.style}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleGeneratePhoto}
                      disabled={photoLoading}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-sky-500/25 text-xs font-medium text-zinc-700 dark:text-sky-200 hover:bg-sky-500/10"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Nayi Banao
                    </button>
                    {photoResult.kind === 'svg' && photoResult.svgCode && (
                      <button
                        type="button"
                        onClick={() =>
                          triggerFileDownload(
                            getSafePhotoSrc(photoResult),
                            `${(photoResult.title || 'artwork').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}.svg`
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-sky-500/25 text-xs font-medium text-zinc-700 dark:text-sky-200 hover:bg-sky-500/10"
                      >
                        <Download className="w-3.5 h-3.5" />
                        SVG
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDownloadPhotoPng(photoResult)}
                      disabled={downloadingPng}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-semibold shadow-sm"
                    >
                      {downloadingPng ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                      Download HD PNG
                    </button>
                  </div>
                </div>
                {photoHistory.length > 1 && (
                  <div className="pt-2 border-t border-zinc-200 dark:border-sky-500/15">
                    <div className="text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">Recent (Is Session)</div>
                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      {photoHistory.map((item, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setPhotoResult(item)}
                          className={`w-14 h-14 rounded-lg overflow-hidden border shrink-0 ${
                            photoResult === item ? 'border-sky-500 ring-2 ring-sky-500/30' : 'border-zinc-200 dark:border-sky-500/20'
                          }`}
                        >
                          <img src={getSafePhotoSrc(item)} alt="" className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================= 2. AI VIDEO / REEL ========================= */}
      {mode === 'video' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          <div className="lg:col-span-2 rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 space-y-3">
            <div>
              <label className="block text-xs font-display font-semibold text-zinc-800 dark:text-sky-100 mb-1.5">
                Kis Topic Par Video / Reel Banani Hai?
              </label>
              <textarea
                value={videoTopic}
                onChange={(e) => setVideoTopic(e.target.value)}
                rows={3}
                placeholder="Jaise: Subah jaldi uthne ke 4 fayde..."
                className="w-full rounded-xl border border-zinc-300 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#0D1626] px-3 py-2 text-xs text-zinc-900 dark:text-sky-100 placeholder:text-zinc-400 focus:outline-none focus:border-sky-500"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {VIDEO_EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => setVideoTopic(ex)}
                    className="text-[10px] px-2 py-1 rounded-lg bg-zinc-100 dark:bg-sky-500/10 text-zinc-600 dark:text-sky-200 hover:bg-sky-500/20 border border-zinc-200 dark:border-sky-500/15"
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 mb-1.5">Format</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(['9:16', '16:9'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setVideoFormat(fmt)}
                    className={`py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      videoFormat === fmt
                        ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-200'
                        : 'border-zinc-200 dark:border-sky-500/15 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {fmt === '9:16' ? '9:16 Reel / Shorts' : '16:9 YouTube'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 mb-1.5">Mood / Style</div>
              <div className="flex flex-wrap gap-1.5">
                {VIDEO_STYLES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setVideoStyle(st)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                      videoStyle === st
                        ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-200'
                        : 'border-zinc-200 dark:border-sky-500/15 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Voiceover & Background Music Controls */}
            <div className="rounded-xl border border-zinc-200 dark:border-sky-500/15 bg-zinc-50 dark:bg-[#0D1626] p-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setVoiceEnabled((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                    voiceEnabled
                      ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-200'
                      : 'border-zinc-300 dark:border-sky-500/15 text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  AI Voiceover {voiceEnabled ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => setBgMusicEnabled((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                    bgMusicEnabled
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-200'
                      : 'border-zinc-300 dark:border-sky-500/15 text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  <Music className="w-3.5 h-3.5" />
                  BG Music {bgMusicEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
              {voiceEnabled && (
                <div className="flex flex-wrap gap-1">
                  {VIDEO_VOICES.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setVideoVoice(v.id)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-medium border transition-colors ${
                        videoVoice === v.id
                          ? 'border-sky-500 bg-sky-500 text-white'
                          : 'border-zinc-200 dark:border-sky-500/20 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              )}
              {voiceStatus && (
                <div className="text-[10px] text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                  {voiceLoading && <Loader2 className="w-3 h-3 animate-spin shrink-0" />}
                  <span>{voiceStatus}</span>
                </div>
              )}
            </div>

            {videoError && (
              <div className="text-xs text-rose-600 dark:text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
                {videoError}
              </div>
            )}

            <button
              type="button"
              onClick={handleGenerateVideo}
              disabled={videoLoading || isRecording || !videoTopic.trim()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-white font-display font-semibold text-xs shadow-sm transition-colors"
            >
              {videoLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  4 Scenes + Visuals Ban Rahe Hain...
                </>
              ) : (
                <>
                  <Film className="w-4 h-4" />
                  Free AI Video + Voice Banao
                </>
              )}
            </button>

            {/* Editable Storyboard */}
            {videoResult && (
              <div className="pt-2 border-t border-zinc-200 dark:border-sky-500/15 space-y-2 max-h-[260px] overflow-y-auto pr-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[11px] font-semibold text-zinc-600 dark:text-sky-200">
                    Scenes Edit Karein
                  </div>
                  {voiceEnabled && (
                    <button
                      type="button"
                      onClick={() => void generateVoiceovers(videoResult.scenes, videoVoice)}
                      disabled={voiceLoading || isRecording}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-sky-500/30 bg-sky-500/10 text-[10px] font-semibold text-sky-700 dark:text-sky-200 disabled:opacity-50"
                    >
                      {voiceLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                      Refresh Voice
                    </button>
                  )}
                </div>
                {videoResult.scenes.map((sc, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-zinc-200 dark:border-sky-500/15 bg-zinc-50 dark:bg-[#0D1626] p-2 space-y-1.5"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: sc.accent }}
                      />
                      <input
                        type="text"
                        value={sc.heading}
                        onChange={(e) => handleUpdateSceneText(idx, 'heading', e.target.value)}
                        className="flex-1 bg-transparent text-[11px] font-semibold text-zinc-800 dark:text-sky-100 focus:outline-none border-b border-transparent focus:border-sky-500"
                      />
                    </div>
                    <input
                      type="text"
                      value={sc.caption}
                      onChange={(e) => handleUpdateSceneText(idx, 'caption', e.target.value)}
                      className="w-full bg-transparent text-[11px] text-zinc-500 dark:text-zinc-300 focus:outline-none border-b border-transparent focus:border-sky-500"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-3 rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 flex flex-col gap-3">
            {!videoResult ? (
              <div className="flex-1 min-h-[320px] flex flex-col items-center justify-center text-center text-zinc-400 border border-dashed border-zinc-300 dark:border-sky-500/20 rounded-xl p-6">
                <Film className="w-10 h-10 mb-2 text-sky-500/50" />
                <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                  Aapka Animated AI Reel / Video yahan chalega
                </p>
                <p className="text-[11px] text-zinc-400 mt-1">
                  AI 4 scenes + Hinglish captions + visuals banayega, aur browser use real downloadable `.webm` video me export karega.
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-center bg-zinc-950 rounded-xl border border-zinc-200 dark:border-sky-500/20 p-3">
                  <canvas
                    ref={canvasRef}
                    width={canvasDims.w}
                    height={canvasDims.h}
                    className={`rounded-lg shadow-lg ${
                      videoResult.format === '9:16'
                        ? 'max-h-[420px] w-auto'
                        : 'w-full max-h-[360px] object-contain'
                    }`}
                  />
                </div>

                {isRecording && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-sky-600 dark:text-sky-300 font-medium">
                      <span>Video Record Ho Rahi Hai (tab khula rakhein)...</span>
                      <span>{recordProgress}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-zinc-200 dark:bg-sky-500/15 overflow-hidden">
                      <div
                        className="h-full bg-sky-500 transition-all duration-150"
                        style={{ width: `${recordProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePlayPreview}
                    disabled={isRecording}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-200 text-xs font-semibold hover:bg-sky-500/25 disabled:opacity-50"
                  >
                    {isPlaying ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {isPlaying ? 'Stop Preview' : 'Play Preview'}
                  </button>

                  <button
                    type="button"
                    onClick={handleRecordVideo}
                    disabled={isRecording || voiceLoading}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-white text-xs font-semibold shadow-sm"
                  >
                    {isRecording ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Video className="w-3.5 h-3.5" />}
                    {isRecording
                      ? `Exporting ${recordProgress}%...`
                      : voiceEnabled && voiceReadyCount > 0
                        ? 'Export Video + Voice (.webm)'
                        : 'Export Video (.webm)'}
                  </button>

                  {recordedVideoUrl && (
                    <a
                      href={recordedVideoUrl}
                      download={`${videoResult.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28) || 'ai-video'}.webm`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-semibold shadow-sm"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download .webm
                    </a>
                  )}
                </div>

                {recordedVideoUrl && (
                  <div className="pt-2 border-t border-zinc-200 dark:border-sky-500/15 space-y-1.5">
                    <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-300">
                      Video Ready Hai! Niche play karke dekhein ya Download karein:
                    </div>
                    <video
                      src={recordedVideoUrl}
                      controls
                      className={`rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-black ${
                        videoResult.format === '9:16' ? 'max-h-[300px] mx-auto' : 'w-full'
                      }`}
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* ========================= 3. AI WEBSITE BUILDER ========================= */}
      {mode === 'website' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 space-y-3">
            <label className="block text-xs font-display font-semibold text-zinc-800 dark:text-sky-100">
              Kaisi Website Banani Hai?
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <textarea
                value={webPrompt}
                onChange={(e) => setWebPrompt(e.target.value)}
                rows={2}
                placeholder="Jaise: Modern bakery website menu, prices, gallery aur contact form ke sath..."
                className="flex-1 rounded-xl border border-zinc-300 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#0D1626] px-3 py-2 text-xs text-zinc-900 dark:text-sky-100 placeholder:text-zinc-400 focus:outline-none focus:border-sky-500"
              />
              <button
                type="button"
                onClick={() => handleGenerateCode('website')}
                disabled={webLoading || !webPrompt.trim()}
                className="sm:w-44 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-white font-display font-semibold text-xs shadow-sm shrink-0"
              >
                {webLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
                {webLoading ? 'Ban Rahi Hai...' : 'Website Banao'}
              </button>
            </div>
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">Theme Style</div>
              <div className="flex flex-wrap gap-1.5">
                {WEBSITE_THEMES.map((th) => (
                  <button
                    key={th}
                    type="button"
                    onClick={() => setWebTheme(th)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                      webTheme === th
                        ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-200'
                        : 'border-zinc-200 dark:border-sky-500/15 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {th}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {WEBSITE_EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setWebPrompt(ex)}
                  className="text-[10px] px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-sky-500/10 text-zinc-600 dark:text-sky-200 hover:bg-sky-500/20 border border-zinc-200 dark:border-sky-500/15"
                >
                  {ex.slice(0, 44)}…
                </button>
              ))}
            </div>
            {webLoading && !webHtml && (
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-3 text-xs text-sky-700 dark:text-sky-200 flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                Aapki responsive website design aur code taiyar ho raha hai (10–20 second)...
              </div>
            )}
            {webError && (
              <div className="text-xs text-rose-600 dark:text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
                {webError}
              </div>
            )}
            {webHistory.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-zinc-200 dark:border-sky-500/15">
                <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-semibold">Recent:</span>
                {webHistory.map((item, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setWebHtml(item.html)}
                    className={`text-[10px] px-2 py-0.5 rounded-md border ${
                      webHtml === item.html
                        ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-200'
                        : 'border-zinc-200 dark:border-sky-500/15 text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {item.label}…
                  </button>
                ))}
              </div>
            )}
          </div>

          {webHtml && (
            <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-sky-500/20 p-0.5 bg-zinc-50 dark:bg-[#0D1626]">
                  <button
                    type="button"
                    onClick={() => setWebViewport('desktop')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium ${
                      webViewport === 'desktop' ? 'bg-sky-500 text-white' : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" /> Desktop
                  </button>
                  <button
                    type="button"
                    onClick={() => setWebViewport('mobile')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium ${
                      webViewport === 'mobile' ? 'bg-sky-500 text-white' : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" /> Mobile
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setWebFullscreen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 text-[11px] font-medium text-sky-700 dark:text-sky-200"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    Fullscreen
                  </button>
                  <button
                    type="button"
                    onClick={() => setWebShowCode((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-sky-500/25 text-[11px] font-medium text-zinc-700 dark:text-sky-200"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    {webShowCode ? 'Hide Code' : 'View Code'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(webHtml, 'website')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-sky-500/25 text-[11px] font-medium text-zinc-700 dark:text-sky-200"
                  >
                    {webCopied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    {webCopied ? 'Copied!' : 'Copy HTML'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadHtml(webHtml, 'website', webPrompt)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white text-[11px] font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download .html
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setGithubArtifact({
                        kind: 'website',
                        html: webHtml,
                        suggestedName: webPrompt || 'jarvis-website',
                      });
                      setMode('github');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-sky-500/20 dark:hover:bg-sky-500/30 border border-zinc-700 dark:border-sky-500/40 text-white dark:text-sky-100 text-[11px] font-semibold"
                  >
                    <Github className="w-3.5 h-3.5" />
                    Save to GitHub
                  </button>
                </div>
              </div>

              {webShowCode ? (
                <pre className="rounded-xl bg-zinc-950 text-sky-100 text-[11px] p-3 overflow-auto max-h-[520px] border border-sky-500/20">
                  <code>{webHtml}</code>
                </pre>
              ) : (
                <div className="flex justify-center bg-zinc-100 dark:bg-[#050A12] rounded-xl p-2 sm:p-4 border border-zinc-200 dark:border-sky-500/15">
                  <iframe
                    title="AI Generated Website Preview"
                    sandbox="allow-scripts"
                    srcDoc={webHtml}
                    className={`h-[560px] rounded-xl border border-zinc-300 dark:border-sky-500/25 bg-white shadow-lg transition-all duration-200 ${
                      webViewport === 'mobile' ? 'w-[375px] max-w-full' : 'w-full'
                    }`}
                  />
                </div>
              )}

              {/* Live Edit / Refine bar */}
              <div className="pt-2 border-t border-zinc-200 dark:border-sky-500/15 space-y-2">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={webEditPrompt}
                    onChange={(e) => setWebEditPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && webEditPrompt.trim() && !webLoading) {
                        void handleGenerateCode('website', webEditPrompt, true);
                      }
                    }}
                    placeholder="Is website me badlav likhein (jaise: color gold karo, WhatsApp button jodo)..."
                    className="flex-1 rounded-xl border border-zinc-300 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#0D1626] px-3 py-2 text-xs text-zinc-900 dark:text-sky-100 placeholder:text-zinc-400 focus:outline-none focus:border-sky-500"
                  />
                  <button
                    type="button"
                    onClick={() => void handleGenerateCode('website', webEditPrompt, true)}
                    disabled={webLoading || !webEditPrompt.trim()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-white text-xs font-semibold shrink-0"
                  >
                    {webLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    Update Website
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {WEBSITE_EDIT_CHIPS.map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => void handleGenerateCode('website', ch, true)}
                      disabled={webLoading}
                      className="text-[10px] px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-sky-500/10 text-zinc-600 dark:text-sky-200 hover:bg-sky-500/20 border border-zinc-200 dark:border-sky-500/15 disabled:opacity-50"
                    >
                      + {ch}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Fullscreen Website Preview Modal */}
          {webFullscreen && webHtml && (
            <div className="fixed inset-0 z-50 bg-zinc-950/95 flex flex-col">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-sky-500/25 bg-[#09101B]">
                <span className="text-xs font-display font-semibold text-sky-100">
                  Fullscreen Live Preview
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadHtml(webHtml, 'website', webPrompt)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white text-[11px] font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download .html
                  </button>
                  <button
                    type="button"
                    onClick={() => setWebFullscreen(false)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-sky-500/30 text-sky-200 text-[11px] font-medium hover:bg-sky-500/15"
                  >
                    <Minimize2 className="w-3.5 h-3.5" />
                    Close
                  </button>
                </div>
              </div>
              <iframe
                title="AI Generated Website Fullscreen Preview"
                sandbox="allow-scripts"
                srcDoc={webHtml}
                className="flex-1 w-full bg-white border-0"
              />
            </div>
          )}
        </div>
      )}

      {/* ========================= 4. AI APP BUILDER ========================= */}
      {mode === 'app' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 space-y-3">
            <label className="block text-xs font-display font-semibold text-zinc-800 dark:text-sky-100">
              Kaisa Working Mobile App Banana Hai?
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <textarea
                value={appPrompt}
                onChange={(e) => setAppPrompt(e.target.value)}
                rows={2}
                placeholder="Jaise: EMI Calculator app ya Daily Expense Tracker ya Quiz Game..."
                className="flex-1 rounded-xl border border-zinc-300 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#0D1626] px-3 py-2 text-xs text-zinc-900 dark:text-sky-100 placeholder:text-zinc-400 focus:outline-none focus:border-sky-500"
              />
              <button
                type="button"
                onClick={() => handleGenerateCode('app')}
                disabled={appLoading || !appPrompt.trim()}
                className="sm:w-44 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-white font-display font-semibold text-xs shadow-sm shrink-0"
              >
                {appLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Smartphone className="w-4 h-4" />}
                {appLoading ? 'App Ban Raha Hai...' : 'App Banao'}
              </button>
            </div>
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">App Look / Theme</div>
              <div className="flex flex-wrap gap-1.5">
                {APP_THEMES.map((th) => (
                  <button
                    key={th}
                    type="button"
                    onClick={() => setAppTheme(th)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                      appTheme === th
                        ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-200'
                        : 'border-zinc-200 dark:border-sky-500/15 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {th}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {APP_EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setAppPrompt(ex)}
                  className="text-[10px] px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-sky-500/10 text-zinc-600 dark:text-sky-200 hover:bg-sky-500/20 border border-zinc-200 dark:border-sky-500/15"
                >
                  {ex.slice(0, 44)}…
                </button>
              ))}
            </div>
            {appLoading && !appHtml && (
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-3 text-xs text-sky-700 dark:text-sky-200 flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                Aapka working mobile app ban raha hai (10–20 second)...
              </div>
            )}
            {appError && (
              <div className="text-xs text-rose-600 dark:text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
                {appError}
              </div>
            )}
            {appHistory.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-zinc-200 dark:border-sky-500/15">
                <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-semibold">Recent:</span>
                {appHistory.map((item, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setAppHtml(item.html)}
                    className={`text-[10px] px-2 py-0.5 rounded-md border ${
                      appHtml === item.html
                        ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-200'
                        : 'border-zinc-200 dark:border-sky-500/15 text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {item.label}…
                  </button>
                ))}
              </div>
            )}
          </div>

          {appHtml && (
            <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-display font-semibold text-zinc-800 dark:text-sky-100">
                  Live Working App Preview (Direct Use Karein)
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAppFullscreen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 text-[11px] font-medium text-sky-700 dark:text-sky-200"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    Fullscreen
                  </button>
                  <button
                    type="button"
                    onClick={() => setAppShowCode((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-sky-500/25 text-[11px] font-medium text-zinc-700 dark:text-sky-200"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    {appShowCode ? 'Hide Code' : 'View Code'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(appHtml, 'app')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-sky-500/25 text-[11px] font-medium text-zinc-700 dark:text-sky-200"
                  >
                    {appCopied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    {appCopied ? 'Copied!' : 'Copy Code'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadHtml(appHtml, 'app', appPrompt)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white text-[11px] font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download .html
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setGithubArtifact({
                        kind: 'app',
                        html: appHtml,
                        suggestedName: appPrompt || 'jarvis-app',
                      });
                      setMode('github');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-sky-500/20 dark:hover:bg-sky-500/30 border border-zinc-700 dark:border-sky-500/40 text-white dark:text-sky-100 text-[11px] font-semibold"
                  >
                    <Github className="w-3.5 h-3.5" />
                    Save to GitHub
                  </button>
                </div>
              </div>

              {appShowCode ? (
                <pre className="rounded-xl bg-zinc-950 text-sky-100 text-[11px] p-3 overflow-auto max-h-[560px] border border-sky-500/20">
                  <code>{appHtml}</code>
                </pre>
              ) : (
                <div className="flex justify-center py-2">
                  {/* Sleek Phone Frame */}
                  <div className="w-full max-w-[380px] rounded-[36px] border-[6px] border-zinc-800 dark:border-zinc-700 bg-zinc-950 shadow-2xl overflow-hidden">
                    <div className="h-6 bg-zinc-900 flex items-center justify-center">
                      <div className="w-16 h-1.5 rounded-full bg-zinc-700" />
                    </div>
                    <iframe
                      title="AI Generated App Preview"
                      sandbox="allow-scripts"
                      srcDoc={appHtml}
                      className="w-full h-[600px] bg-zinc-950 border-0"
                    />
                    <div className="h-4 bg-zinc-900 flex items-center justify-center">
                      <div className="w-20 h-1 rounded-full bg-zinc-700" />
                    </div>
                  </div>
                </div>
              )}

              {/* Live Edit / Refine bar for App */}
              <div className="pt-2 border-t border-zinc-200 dark:border-sky-500/15 space-y-2">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={appEditPrompt}
                    onChange={(e) => setAppEditPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && appEditPrompt.trim() && !appLoading) {
                        void handleGenerateCode('app', appEditPrompt, true);
                      }
                    }}
                    placeholder="Is app me naya feature ya badlav likhein..."
                    className="flex-1 rounded-xl border border-zinc-300 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#0D1626] px-3 py-2 text-xs text-zinc-900 dark:text-sky-100 placeholder:text-zinc-400 focus:outline-none focus:border-sky-500"
                  />
                  <button
                    type="button"
                    onClick={() => void handleGenerateCode('app', appEditPrompt, true)}
                    disabled={appLoading || !appEditPrompt.trim()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-white text-xs font-semibold shrink-0"
                  >
                    {appLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    Update App
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {APP_EDIT_CHIPS.map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => void handleGenerateCode('app', ch, true)}
                      disabled={appLoading}
                      className="text-[10px] px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-sky-500/10 text-zinc-600 dark:text-sky-200 hover:bg-sky-500/20 border border-zinc-200 dark:border-sky-500/15 disabled:opacity-50"
                    >
                      + {ch}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-[10px] text-zinc-500 dark:text-zinc-400 text-center">
                Tip: `.html` download karke phone ke browser (Chrome) me kholein aur offline mobile app ki tarah use karein.
              </p>
            </div>
          )}

          {/* Fullscreen App Preview Modal */}
          {appFullscreen && appHtml && (
            <div className="fixed inset-0 z-50 bg-zinc-950/95 flex flex-col">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-sky-500/25 bg-[#09101B]">
                <span className="text-xs font-display font-semibold text-sky-100">
                  Fullscreen App Preview
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadHtml(appHtml, 'app', appPrompt)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white text-[11px] font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download .html
                  </button>
                  <button
                    type="button"
                    onClick={() => setAppFullscreen(false)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-sky-500/30 text-sky-200 text-[11px] font-medium hover:bg-sky-500/15"
                  >
                    <Minimize2 className="w-3.5 h-3.5" />
                    Close
                  </button>
                </div>
              </div>
              <div className="flex-1 flex items-center justify-center p-2 sm:p-4 overflow-hidden">
                <iframe
                  title="AI Generated App Fullscreen Preview"
                  sandbox="allow-scripts"
                  srcDoc={appHtml}
                  className="w-full max-w-[440px] h-full rounded-2xl border border-sky-500/25 bg-zinc-950 shadow-2xl"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================= 5. GITHUB SYNC ========================= */}
      {mode === 'github' && (
        <GitHubSyncPanel
          artifact={githubArtifact}
          onStatusChange={setGithubConnected}
        />
      )}
    </div>
  );
}
