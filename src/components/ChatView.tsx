import React, { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../lib/apiBase';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowUp,
  AudioLines,
  Check,
  Copy,
  FileText,
  Globe,
  Mic,
  Palette,
  Paperclip,
  Pin,
  Search,
  SlidersHorizontal,
  Smile,
  Square,
  Volume2,
  X,
  ExternalLink,
  CheckCircle2,
  Bookmark,
  ListTodo,
  Brain,
  Phone,
  Calendar,
  Mail,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  MapPin,
  MessageCircle,
  Play,
  Radio,
  Share2,
  Smartphone,
  Lightbulb,
  Workflow,
  Camera,
  Shield,
  ImagePlus,
  Images,
  Monitor,
  MonitorOff,
  Music,
  Scan,
  Terminal,
  Trash2,
  Video,
  Wrench,
} from 'lucide-react';
import { JarvisCore } from './JarvisCore';
import { GeneratedGraphicCard } from './GeneratedGraphicCard';
import { GeneratedSongCard } from './GeneratedSongCard';
import { LocationCard } from './LocationCard';
import { PhotoGalleryCard } from './PhotoGalleryCard';
import { detectEmotionFromText } from '../lib/emotionEngine';
import {
  CHAT_THEME_PRESETS,
  compressWallpaperFile,
  loadChatTheme,
  saveChatTheme,
  type ChatThemeConfig,
} from '../lib/chatTheme';
import type {
  Attachment,
  ChatMessage,
  ImageAspectRatio,
  PermissionAccessLevel,
  ThinkingMode,
  UserProfile,
} from '../types/assistant';

interface ChatViewProps {
  messages: ChatMessage[];
  isGenerating: boolean;
  onSendMessage: (
    text: string,
    attachments: Attachment[],
    options: { useWebSearch: boolean; thinkingMode: ThinkingMode }
  ) => void;
  onGenerateGraphic?: (
    prompt: string,
    options: { aspectRatio: ImageAspectRatio; style: string }
  ) => void;
  onSearchPhotos?: (query: string) => void;
  onImagePngReady?: (
    messageId: string,
    imageId: string,
    pngDataUrl: string
  ) => void;
  onRegenerateLast: (options: {
    useWebSearch: boolean;
    thinkingMode: ThinkingMode;
  }) => void;
  onStopGenerating: () => void;
  profile: UserProfile;
  connectedAppsCount?: number;
  smartDevicesCount?: number;
  memoriesCount?: number;
  openTasksCount?: number;
  onOpenMemoryView: () => void;
  onOpenVoiceView: () => void;
  onOpenLocationView?: () => void;
  onShareLocation?: (loc?: ChatMessage['location']) => void;
  onToggleAutoSpeak: () => void;
  onToggleVoiceLock: () => void;
  onToggleAlwaysActive?: () => void;
  isScreenSharing?: boolean;
  screenPermissionLevel?: PermissionAccessLevel;
  onToggleScreenShare?: () => void;
  onCaptureScreenFrame?: (
    maxWidth?: number,
    quality?: number
  ) => { base64: string; width: number; height: number } | null;
  onAutoFixError?: (errorText: string) => void;
  onSingSong?: (
    prompt: string,
    options: { genre: string; language?: string }
  ) => void;
  activeConversationTitle?: string;
  onDeleteActiveChat?: () => void;
  onClearAllChats?: () => void;
  onDeleteAllMediaInChat?: () => void;
  onDeleteMessage?: (messageId: string) => void;
  onDeleteAttachment?: (messageId: string, attachmentId: string) => void;
  onDeletePhoto?: (messageId: string, photoId: string) => void;
  onDeleteAllPhotosInMessage?: (messageId: string) => void;
  onDeleteGeneratedImage?: (messageId: string, imageId: string) => void;
  onDeleteGeneratedSong?: (messageId: string, songId: string) => void;
  onToggleMessageReaction?: (messageId: string, emoji: string) => void;
  onToggleMessagePin?: (messageId: string) => void;
}

function getTimeGreeting(addressAs?: string): string {
  const hr = new Date().getHours();
  const base =
    hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const target = addressAs?.trim() || 'Sir';
  return `${base}, ${target}`;
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

interface EmojiCategory {
  id: string;
  label: string;
  emojis: string[];
}

const RECENT_EMOJIS_KEY = 'jarvis_recent_emojis_v1';

const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'smileys',
    label: 'Faces',
    emojis: [
      '😊', '😄', '😂', '🤣', '😍', '🥰', '😎', '🤩',
      '😉', '😇', '🤔', '😅', '😜', '🤗', '😌', '😴',
      '🥺', '😢', '😭', '😤', '😡', '🤯', '😱', '🫡',
    ],
  },
  {
    id: 'hands',
    label: 'Hands',
    emojis: [
      '👍', '👎', '🙏', '👏', '🤝', '💪', '👌', '✌️',
      '🤞', '🙌', '👋', '🫡', '❤️', '🔥', '💯', '✨',
      '🎉', '🥳', '🏆', '💎', '🌟', '💔', '🤗', '🫶',
    ],
  },
  {
    id: 'work',
    label: 'Kaam',
    emojis: [
      '🏗️', '🏠', '🪑', '📐', '🔨', '🧰', '💰', '💵',
      '📱', '💻', '📞', '📍', '🗺️', '⏰', '📅', '📝',
      '✅', '⚠️', '🚀', '⚡', '🎵', '🎬', '☕', '🍽️',
    ],
  },
];

function stripEmojisForSpeech(raw: string): string {
  return raw
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/[\uFE0F\u200D]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function ChatView({
  messages,
  isGenerating,
  onSendMessage,
  onGenerateGraphic,
  onSearchPhotos,
  onImagePngReady,
  onRegenerateLast,
  onStopGenerating,
  profile,
  connectedAppsCount = 0,
  smartDevicesCount = 0,
  memoriesCount = 0,
  openTasksCount = 0,
  onOpenMemoryView,
  onOpenVoiceView,
  onOpenLocationView,
  onShareLocation,
  onToggleAutoSpeak,
  onToggleVoiceLock,
  onToggleAlwaysActive,
  isScreenSharing = false,
  screenPermissionLevel = 'allow',
  onToggleScreenShare,
  onCaptureScreenFrame,
  onAutoFixError,
  onSingSong,
  activeConversationTitle,
  onDeleteActiveChat,
  onClearAllChats,
  onDeleteAllMediaInChat,
  onDeleteMessage,
  onDeleteAttachment,
  onDeletePhoto,
  onDeleteAllPhotosInMessage,
  onDeleteGeneratedImage,
  onDeleteGeneratedSong,
  onToggleMessageReaction,
  onToggleMessagePin,
}: ChatViewProps) {
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [thinkingMode, setThinkingMode] = useState<ThinkingMode>('smart');
  const [showComposerOptions, setShowComposerOptions] = useState(false);
  const [svgMode, setSvgMode] = useState(false);
  const [photoMode, setPhotoMode] = useState(false);
  const [songMode, setSongMode] = useState(false);
  const [songGenre, setSongGenre] = useState<string>('bollywood');
  const [svgAspectRatio, setSvgAspectRatio] = useState<ImageAspectRatio>('1:1');
  const [svgStyle, setSvgStyle] = useState<string>('illustration');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmChatAction, setConfirmChatAction] = useState<'delete' | 'clear_all' | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showPinnedOnly, setShowPinnedOnly] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [chatTheme, setChatTheme] = useState<ChatThemeConfig>(() => loadChatTheme());
  const wallpaperInputRef = useRef<HTMLInputElement | null>(null);
  const themePickerRef = useRef<HTMLDivElement | null>(null);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  // TTS playback state
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [loadingTtsId, setLoadingTtsId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const autoSpokenIdsRef = useRef<Set<string>>(new Set());

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Emoji picker state
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [emojiTab, setEmojiTab] = useState<string>('smileys');
  const [recentEmojis, setRecentEmojis] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const parsed = JSON.parse(window.localStorage.getItem(RECENT_EMOJIS_KEY) || '[]');
      return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
    } catch {
      return [];
    }
  });
  const emojiPickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!emojiOpen && !themeOpen) return;
    const onDown = (e: MouseEvent) => {
      if (emojiOpen && emojiPickerRef.current && !emojiPickerRef.current.contains(e.target as Node)) {
        setEmojiOpen(false);
      }
      if (themeOpen && themePickerRef.current && !themePickerRef.current.contains(e.target as Node)) {
        setThemeOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEmojiOpen(false);
        setThemeOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [emojiOpen, themeOpen]);

  const handleInsertEmoji = (emoji: string) => {
    const el = textareaRef.current;
    if (el) {
      const start = el.selectionStart ?? input.length;
      const end = el.selectionEnd ?? input.length;
      const next = input.slice(0, start) + emoji + input.slice(end);
      setInput(next);
      window.requestAnimationFrame(() => {
        el.focus();
        const pos = start + emoji.length;
        el.setSelectionRange(pos, pos);
      });
    } else {
      setInput((prev) => prev + emoji);
    }
    setRecentEmojis((prev) => {
      const next = [emoji, ...prev.filter((e) => e !== emoji)].slice(0, 12);
      try {
        window.localStorage.setItem(RECENT_EMOJIS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };
  const voiceLockRef = useRef({
    enabled: Boolean(profile.voiceLockEnabled),
    ownerVoicePrint: profile.ownerVoicePrint ?? null,
    ownerName: profile.userName || '',
  });

  useEffect(() => {
    voiceLockRef.current = {
      enabled: Boolean(profile.voiceLockEnabled),
      ownerVoicePrint: profile.ownerVoicePrint ?? null,
      ownerName: profile.userName || '',
    };
  }, [profile.voiceLockEnabled, profile.ownerVoicePrint, profile.userName]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, messages[messages.length - 1]?.content]);

  // Auto-speak completed assistant replies when enabled
  useEffect(() => {
    if (!profile.autoSpeak || messages.length === 0) return;
    const last = messages[messages.length - 1];
    if (
      last.role === 'assistant' &&
      !last.isStreaming &&
      !last.isError &&
      last.content &&
      !autoSpokenIdsRef.current.has(last.id)
    ) {
      autoSpokenIdsRef.current.add(last.id);
      void handleSpeak(last);
    }
  }, [messages, profile.autoSpeak]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isGenerating) return;
    if (photoMode && onSearchPhotos) {
      if (!input.trim()) return;
      onSearchPhotos(input.trim());
      setInput('');
      setPhotoMode(false);
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
      return;
    }
    if (svgMode && onGenerateGraphic) {
      if (!input.trim()) return;
      onGenerateGraphic(input.trim(), {
        aspectRatio: svgAspectRatio,
        style: svgStyle,
      });
      setInput('');
      setSvgMode(false);
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
      return;
    }
    if (songMode && onSingSong) {
      if (!input.trim()) return;
      onSingSong(input.trim(), { genre: songGenre });
      setInput('');
      setSongMode(false);
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
      return;
    }
    if (!input.trim() && attachments.length === 0) return;
    onSendMessage(input.trim(), attachments, { useWebSearch, thinkingMode });
    setInput('');
    setAttachments([]);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const next: Attachment[] = [];
    for (const file of files.slice(0, 4)) {
      if (file.size > 10 * 1024 * 1024) {
        setVoiceError(`"${file.name}" exceeds the 10 MB limit.`);
        continue;
      }
      const dataBase64 = await fileToBase64(file);
      const isMedia =
        file.type.startsWith('image/') || file.type.startsWith('video/');
      next.push({
        id: crypto.randomUUID(),
        name: file.name,
        mimeType: file.type || 'text/plain',
        dataBase64,
        size: file.size,
        previewUrl: isMedia ? `data:${file.type};base64,${dataBase64}` : undefined,
      });
    }
    setAttachments((prev) => [...prev, ...next].slice(0, 4));
    e.target.value = '';
  };

  const toggleRecording = async () => {
    setVoiceError(null);
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const candidateMimes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const supportedMime =
        typeof MediaRecorder !== 'undefined' &&
        typeof MediaRecorder.isTypeSupported === 'function'
          ? candidateMimes.find((m) => MediaRecorder.isTypeSupported(m))
          : undefined;
      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);
      const activeMimeType = recorder.mimeType || supportedMime || 'audio/webm';
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: activeMimeType });
        if (blob.size < 400) return;

        setIsTranscribing(true);
        try {
          const audioBase64 = await blobToBase64(blob);
          const lockState = voiceLockRef.current;
          const ownerVoice =
            lockState.enabled && lockState.ownerVoicePrint?.audioBase64
              ? {
                  audioBase64: lockState.ownerVoicePrint.audioBase64,
                  mimeType: lockState.ownerVoicePrint.mimeType,
                  pitchHz: lockState.ownerVoicePrint.pitchHz,
                  pitchRangeHz: lockState.ownerVoicePrint.pitchRangeHz,
                  extraSamples: lockState.ownerVoicePrint.extraSamples,
                  ownerName: lockState.ownerName || undefined,
                }
              : undefined;

          const resp = await apiFetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64,
              mimeType: activeMimeType,
              ownerVoice,
            }),
          });
          const data = await resp.json();
          if (!resp.ok) {
            throw new Error(data.error || 'Voice transcription failed.');
          }
          if (data.rejected) {
            setVoiceError(
              data.noiseOnly
                ? 'Koi saaf awaaz sunai nahi di — phir se bolein.'
                : `Voice Lock: ${data.reason || 'Unrecognized voice'} — Doosre ki awaaz ignore ki gayi (sirf aapki awaaz accept hogi).`
            );
            return;
          }
          if (data.text) {
            setInput((prev) => (prev ? `${prev} ${data.text}` : data.text));
            textareaRef.current?.focus();
          }
        } catch (err) {
          setVoiceError(
            err instanceof Error ? err.message : 'Unable to transcribe audio.'
          );
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setVoiceError('Microphone access was denied or unavailable.');
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleSpeak = async (msg: ChatMessage) => {
    if (loadingTtsId === msg.id) {
      ttsAbortRef.current?.abort();
      ttsAbortRef.current = null;
      setLoadingTtsId(null);
      return;
    }

    if (speakingMessageId === msg.id) {
      audioRef.current?.pause();
      audioRef.current = null;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setSpeakingMessageId(null);
      return;
    }

    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
      setSpeakingMessageId(null);
    }

    const controller = new AbortController();
    ttsAbortRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 14000);

    setLoadingTtsId(msg.id);
    setVoiceError(null);
    try {
      const resp = await apiFetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          text: msg.content,
          voiceName: profile.voiceName || 'Charon',
        }),
      });
      const data = (await resp.json()) as {
        audioBase64?: string;
        mimeType?: string;
        fallback?: string;
        error?: string;
      };
      if (data.fallback === 'browser_tts' || (!resp.ok && resp.status === 429)) {
        const spokenFallback = stripEmojisForSpeech(msg.content).slice(0, 1200);
        if (typeof window !== 'undefined' && 'speechSynthesis' in window && spokenFallback) {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(spokenFallback);
          utter.lang = /[\u0900-\u097F]/.test(spokenFallback) ? 'hi-IN' : 'en-IN';
          utter.onend = () => setSpeakingMessageId(null);
          utter.onerror = () => setSpeakingMessageId(null);
          setSpeakingMessageId(msg.id);
          window.speechSynthesis.speak(utter);
          return;
        }
        throw new Error('Device voice unavailable and cloud voice quota is reached.');
      }
      if (!resp.ok || !data.audioBase64) {
        throw new Error(data.error || 'Could not generate speech.');
      }

      const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
      audioRef.current = audio;
      setSpeakingMessageId(msg.id);
      audio.onended = () => {
        setSpeakingMessageId(null);
        audioRef.current = null;
      };
      audio.onerror = () => {
        setSpeakingMessageId(null);
        audioRef.current = null;
      };
      await audio.play();
    } catch (err) {
      if ((err as Error)?.name === 'AbortError' && !timedOut) {
        return;
      }
      if (
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        msg.content.trim()
      ) {
        try {
          const spokenFallback = stripEmojisForSpeech(msg.content).slice(0, 1200);
          if (!spokenFallback) return;
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(spokenFallback);
          utter.lang = /[\u0900-\u097F]/.test(spokenFallback) ? 'hi-IN' : 'en-IN';
          utter.onend = () => setSpeakingMessageId(null);
          utter.onerror = () => setSpeakingMessageId(null);
          setSpeakingMessageId(msg.id);
          window.speechSynthesis.speak(utter);
          return;
        } catch {
          // Fall through to error message
        }
      }
      setVoiceError(
        timedOut
          ? 'Audio loading took too long. Please tap Listen again.'
          : err instanceof Error
            ? err.message
            : 'Speech playback failed.'
      );
    } finally {
      window.clearTimeout(timeoutId);
      if (ttsAbortRef.current === controller) {
        ttsAbortRef.current = null;
      }
      setLoadingTtsId((current) => (current === msg.id ? null : current));
    }
  };

  const assistantName = profile.assistantName?.trim() || 'Jarvis';
  const greetingTarget =
    profile.addressAs?.trim() || profile.userName?.trim() || 'Sir';
  const hasMediaInChat = messages.some(
    (m) =>
      (m.photos && m.photos.length > 0) ||
      (m.generatedImages && m.generatedImages.length > 0) ||
      (m.generatedSongs && m.generatedSongs.length > 0) ||
      (m.attachments &&
        m.attachments.some(
          (a) =>
            a.mimeType.startsWith('image/') || a.mimeType.startsWith('video/')
        ))
  );

  const activeThemePreset =
    CHAT_THEME_PRESETS.find((t) => t.id === chatTheme.id) || CHAT_THEME_PRESETS[0];

  const updateTheme = (next: ChatThemeConfig) => {
    setChatTheme(next);
    saveChatTheme(next);
  };

  const handleWallpaperUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressWallpaperFile(file);
      updateTheme({ ...chatTheme, wallpaperDataUrl: dataUrl });
    } catch {
      // Ignore invalid image
    }
  };

  const pinnedCount = messages.filter((m) => m.pinned).length;
  const trimmedSearch = searchQuery.trim().toLowerCase();
  const visibleMessages = messages.filter((m) => {
    if (showPinnedOnly && !m.pinned) return false;
    if (trimmedSearch && !m.content.toLowerCase().includes(trimmedSearch)) return false;
    return true;
  });

  const QUICK_REACTIONS = ['👍', '❤️', '😂', '🔥', '🙏'];

  return (
    <div
      className={`relative flex-1 flex flex-col min-h-0 bg-transparent ${activeThemePreset.surfaceClass}`}
    >
      {chatTheme.wallpaperDataUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-cover bg-center bg-no-repeat"
          style={{
            backgroundImage: `url(${chatTheme.wallpaperDataUrl})`,
            opacity: chatTheme.wallpaperOpacity,
          }}
        />
      )}

      {messages.length > 0 && (
        <div className="relative z-20 px-4 sm:px-6 py-1.5 border-b border-zinc-200/70 dark:border-sky-500/15 bg-white/75 dark:bg-[#070E18]/75 backdrop-blur-sm shrink-0 space-y-1.5">
          <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0 text-zinc-500 dark:text-zinc-400">
              <span className="truncate font-medium text-zinc-700 dark:text-zinc-200">
                {activeConversationTitle || 'Active Chat'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums whitespace-nowrap shrink-0">
                {messages.length} {messages.length === 1 ? 'message' : 'messages'}
              </span>
              {pinnedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowPinnedOnly((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    showPinnedOnly
                      ? 'bg-amber-500/20 border-amber-500/40 text-amber-700 dark:text-amber-300'
                      : 'border-zinc-200 dark:border-sky-500/20 text-zinc-600 dark:text-zinc-300 hover:border-amber-500/40'
                  }`}
                >
                  <Pin className="w-3 h-3" />
                  <span>{pinnedCount} Pinned</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSearchOpen((v) => !v);
                  if (searchOpen) setSearchQuery('');
                }}
                title="Search chat messages"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  searchOpen
                    ? 'bg-sky-600/15 text-sky-700 dark:text-sky-300'
                    : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-sky-500/10'
                }`}
              >
                <Search className="w-3 h-3" />
                <span className="hidden sm:inline">Search</span>
              </button>

              <div ref={themePickerRef} className="relative">
                <button
                  type="button"
                  onClick={() => setThemeOpen((v) => !v)}
                  title="Chat Theme & Wallpaper"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    themeOpen
                      ? 'bg-sky-600/15 text-sky-700 dark:text-sky-300'
                      : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-sky-500/10'
                  }`}
                >
                  <Palette className="w-3 h-3" />
                  <span className="hidden sm:inline">Theme</span>
                </button>

                {themeOpen && (
                  <div className="absolute right-0 top-8 z-40 w-[260px] rounded-xl border border-zinc-200 dark:border-sky-500/25 bg-white dark:bg-[#0B1424] shadow-xl p-3 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-sky-100">
                        Chat Theme & Wallpaper
                      </span>
                      <button
                        type="button"
                        onClick={() => setThemeOpen(false)}
                        className="p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {CHAT_THEME_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          title={preset.label}
                          onClick={() => updateTheme({ ...chatTheme, id: preset.id })}
                          className={`h-8 rounded-lg bg-gradient-to-br ${preset.swatch} border-2 transition-transform ${
                            chatTheme.id === preset.id
                              ? 'border-white scale-105 shadow-md'
                              : 'border-transparent opacity-80 hover:opacity-100'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="space-y-2 pt-2 border-t border-zinc-200/70 dark:border-sky-500/15">
                      <input
                        ref={wallpaperInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleWallpaperUpload}
                        className="hidden"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => wallpaperInputRef.current?.click()}
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-medium"
                        >
                          {chatTheme.wallpaperDataUrl ? 'Change Photo' : 'Set Wallpaper'}
                        </button>
                        {chatTheme.wallpaperDataUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              updateTheme({ ...chatTheme, wallpaperDataUrl: undefined })
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-[11px] text-zinc-600 dark:text-zinc-300"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      {chatTheme.wallpaperDataUrl && (
                        <label className="block space-y-1">
                          <div className="flex justify-between text-[10px] text-zinc-500 dark:text-zinc-400">
                            <span>Wallpaper Darkness</span>
                            <span>{Math.round(chatTheme.wallpaperOpacity * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min={8}
                            max={50}
                            value={Math.round(chatTheme.wallpaperOpacity * 100)}
                            onChange={(e) =>
                              updateTheme({
                                ...chatTheme,
                                wallpaperOpacity: Number(e.target.value) / 100,
                              })
                            }
                            className="w-full accent-sky-500"
                          />
                        </label>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {hasMediaInChat && onDeleteAllMediaInChat && (
                <button
                  type="button"
                  onClick={onDeleteAllMediaInChat}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3 h-3" />
                  <span className="hidden sm:inline">Delete Media</span>
                </button>
              )}

                {confirmChatAction === 'delete' && onDeleteActiveChat ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteActiveChat();
                        setConfirmChatAction(null);
                      }}
                      className="px-2 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white text-[11px] font-medium whitespace-nowrap shrink-0"
                    >
                      Confirm Delete Chat
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmChatAction(null)}
                      className="px-2 py-1 rounded-md text-[11px] text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 whitespace-nowrap shrink-0"
                    >
                      Cancel
                    </button>
                  </div>
                ) : confirmChatAction === 'clear_all' && onClearAllChats ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onClearAllChats();
                        setConfirmChatAction(null);
                      }}
                      className="px-2 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white text-[11px] font-medium whitespace-nowrap shrink-0"
                    >
                      Confirm Clear All Chats
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmChatAction(null)}
                      className="px-2 py-1 rounded-md text-[11px] text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 whitespace-nowrap shrink-0"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <>
                    {onDeleteActiveChat && (
                      <button
                        type="button"
                        onClick={() => setConfirmChatAction('delete')}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete Chat</span>
                      </button>
                    )}
                    {onClearAllChats && (
                      <button
                        type="button"
                        onClick={() => setConfirmChatAction('clear_all')}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-zinc-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>Clear All</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

          {searchOpen && (
            <div className="max-w-3xl mx-auto flex items-center gap-2 pt-1">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Purani chat me keyword dhoondein..."
                  className="w-full pl-8 pr-8 py-1.5 rounded-lg text-xs bg-zinc-100/90 dark:bg-[#0D1726] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <span className="text-[11px] font-mono text-zinc-500 dark:text-sky-300/80 whitespace-nowrap">
                {visibleMessages.length} found
              </span>
            </div>
          )}
        </div>
      )}

      {/* Scrollable Message Viewport */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6">
        <div className="max-w-3xl mx-auto py-8">
          {messages.length === 0 ? (
            <div className="pt-6 sm:pt-12 pb-8 flex flex-col items-center text-center space-y-6">
              <div className="relative flex items-center justify-center">
                <JarvisCore
                  size="lg"
                  active
                  assistantName={assistantName}
                  label={`Activate ${assistantName} Voice`}
                  onClick={onOpenVoiceView}
                />
              </div>

              <div className="space-y-2.5">
                <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-wide text-zinc-900 dark:text-sky-100 text-balance">
                  {getTimeGreeting(greetingTarget)}. At your service.
                </h2>
                <p className="text-[15px] text-zinc-600 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
                  Speak or command anything in English, Hindi, or Hinglish — apps, calls, deep analysis, tasks, and Google Workspace.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-zinc-500 dark:text-sky-300/75">
                <span>{connectedAppsCount} Connected Apps</span>
                <span aria-hidden="true">·</span>
                <span>{smartDevicesCount} Smart Devices</span>
                <span aria-hidden="true">·</span>
                <span>{memoriesCount} Memories</span>
                <span aria-hidden="true">·</span>
                <span>{openTasksCount} Open Tasks</span>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-2 max-w-2xl mx-auto">
                {[
                  {
                    label: 'Faisla Lene Me Madad',
                    prompt:
                      'Mujhe ek important faisla lena hai — step-by-step pros, cons, risk aur best recommendation do. Pehle pucho situation kya hai.',
                  },
                  {
                    label: 'Emergency / Help',
                    prompt:
                      'Agar emergency situation ho to turant kya karna chahiye? Clear step-by-step safety checklist aur India emergency numbers do.',
                  },
                  {
                    label: 'Stress / Tension',
                    prompt:
                      'Mera dimag thoda tense hai — mujhe calm hone me madad karo aur simple steps me cheezein handle karna batao.',
                  },
                  {
                    label: 'Paisa / Budget Plan',
                    prompt:
                      'Mera monthly budget aur saving plan banane me madad karo — simple aur practical ₹ breakdown ke saath.',
                  },
                  {
                    label: 'Smart Reply Draft',
                    prompt:
                      'Mujhe ek difficult message ka calm, smart aur respectful reply likhna hai — batao kya likhun.',
                  },
                  {
                    label: 'Step-by-Step Plan',
                    prompt:
                      'Mere aaj ke important kaam ke liye ek clear, fast step-by-step action plan bana do.',
                  },
                  {
                    label: 'Joke Sunao (Hasi)',
                    prompt:
                      'Ek bahut hi mazedaar Hinglish joke sunao aur mere saath khul kar haso!',
                  },
                  {
                    label: 'Aaj Man Udas Hai',
                    prompt:
                      'Aaj mera man thoda udas aur thaka hua hai — ek sacche dost ki tarah baat karo.',
                  },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() =>
                      onSendMessage(chip.prompt, [], {
                        useWebSearch: false,
                        thinkingMode: 'smart',
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-sky-500/25 bg-white/90 dark:bg-[#09101B]/90 hover:border-sky-500/50 hover:text-sky-600 dark:hover:text-sky-300 text-xs font-medium text-zinc-700 dark:text-sky-200 whitespace-nowrap transition-colors"
                  >
                    <span>{chip.label}</span>
                  </button>
                ))}
                {onSingSong && (
                  <button
                    type="button"
                    onClick={() =>
                      onSingSong('Barish aur chai par ek pyara romantic Hindi gana', {
                        genre: 'bollywood',
                        language: 'hindi',
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-sky-500/25 bg-white/90 dark:bg-[#09101B]/90 hover:border-sky-500/50 text-xs font-medium text-zinc-700 dark:text-sky-200 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Music className="w-3.5 h-3.5 text-sky-500" />
                    <span>Ek pyara Hindi gana gao</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="relative z-10 space-y-8">
              {visibleMessages.length === 0 && (
                <div className="text-center py-10 text-xs text-zinc-500 dark:text-zinc-400 space-y-2">
                  <p>Koi matching message nahi mila.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setShowPinnedOnly(false);
                    }}
                    className="px-3 py-1 rounded-lg bg-sky-600/15 text-sky-600 dark:text-sky-300 font-medium"
                  >
                    Filters Reset Karein
                  </button>
                </div>
              )}
              {visibleMessages.map((msg) => {
                const isUser = msg.role === 'user';
                const emotionMeta = !isUser
                  ? detectEmotionFromText(msg.content)
                  : null;
                return (
                  <article
                    key={msg.id}
                    className={`flex gap-3.5 ${
                      isUser ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    {!isUser && (
                      <div className="shrink-0 mt-0.5">
                        <JarvisCore
                          size="xs"
                          active={Boolean(msg.isStreaming)}
                          emotion={emotionMeta?.id || 'calm'}
                          label={assistantName}
                        />
                      </div>
                    )}

                    <div
                      className={`min-w-0 ${
                        isUser
                          ? `max-w-[85%] sm:max-w-[75%] border px-4 py-3 rounded-2xl rounded-tr-sm ${activeThemePreset.userBubbleClass}`
                          : 'flex-1 max-w-full'
                      } ${msg.pinned ? 'ring-1 ring-amber-500/45' : ''}`}
                    >
                      {msg.pinned && (
                        <div className="flex items-center gap-1 text-[10px] font-medium text-amber-600 dark:text-amber-300 mb-1">
                          <Pin className="w-2.5 h-2.5" />
                          <span>Pinned</span>
                        </div>
                      )}
                      {!isUser && emotionMeta && emotionMeta.id !== 'calm' && !msg.isStreaming && (
                        <div className="mb-1.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-medium ${emotionMeta.badgeClass}`}
                          >
                            {emotionMeta.label}
                          </span>
                        </div>
                      )}
                      {/* Attachments on User Messages */}
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-2 mb-2.5">
                          {msg.attachments.map((att) =>
                            att.mimeType.startsWith('video/') && att.previewUrl ? (
                              <div key={att.id} className="relative group/att">
                                <video
                                  src={att.previewUrl}
                                  controls
                                  playsInline
                                  className="max-h-56 max-w-full rounded-lg border border-zinc-300/60 dark:border-zinc-700 bg-black"
                                />
                                {onDeleteAttachment && (
                                  <button
                                    type="button"
                                    onClick={() => onDeleteAttachment(msg.id, att.id)}
                                    title={`Delete video ${att.name}`}
                                    aria-label={`Delete video ${att.name}`}
                                    className="absolute top-2 right-2 p-1.5 rounded-md bg-black/70 text-zinc-200 hover:text-red-400 transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            ) : att.previewUrl ? (
                              <div key={att.id} className="relative group/att">
                                <img
                                  src={att.previewUrl}
                                  alt={att.name}
                                  referrerPolicy="no-referrer"
                                  className="max-h-44 rounded-lg border border-zinc-300/60 dark:border-zinc-700 object-cover"
                                />
                                {onDeleteAttachment && (
                                  <button
                                    type="button"
                                    onClick={() => onDeleteAttachment(msg.id, att.id)}
                                    title={`Delete photo ${att.name}`}
                                    aria-label={`Delete photo ${att.name}`}
                                    className="absolute top-1.5 right-1.5 p-1 rounded-md bg-black/65 text-zinc-200 hover:text-red-400 transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div
                                key={att.id}
                                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white/70 dark:bg-zinc-900/70 border border-zinc-300/60 dark:border-zinc-700 text-xs"
                              >
                                <FileText className="w-3.5 h-3.5 text-zinc-500" />
                                <span className="truncate max-w-[180px]">
                                  {att.name}
                                </span>
                                {onDeleteAttachment && (
                                  <button
                                    type="button"
                                    onClick={() => onDeleteAttachment(msg.id, att.id)}
                                    title={`Delete ${att.name}`}
                                    aria-label={`Delete ${att.name}`}
                                    className="p-0.5 rounded text-zinc-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            )
                          )}
                        </div>
                      )}

                      {/* Tool Execution Confirmations (Unboxed Hairline Style) */}
                      {!isUser && msg.toolActions && msg.toolActions.length > 0 && (
                        <div className="mb-3 space-y-1.5 border-b border-zinc-200/80 dark:border-zinc-800 pb-2.5">
                          {msg.toolActions.map((act) => (
                            <div
                              key={act.id}
                              className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400"
                            >
                              {(act.name === 'save_memory' || act.name === 'delete_memory') && (
                                <Brain className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {act.name === 'update_persona' && (
                                <SlidersHorizontal className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {act.name === 'set_app_control' && (
                                <Sparkles className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {(act.name === 'create_task' || act.name === 'delete_task') && (
                                <ListTodo className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {act.name === 'complete_task' && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {(act.name === 'save_note' || act.name === 'delete_note') && (
                                <Bookmark className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {act.name === 'place_call' && (
                                <Phone className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {act.name === 'schedule_calendar_event' && (
                                <Calendar className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {act.name === 'send_email' && (
                                <Mail className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {act.name === 'create_google_task' && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {(act.name === 'send_whatsapp' || act.name === 'send_sms') && (
                                <MessageCircle className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {(act.name === 'navigate_maps' || act.name === 'get_current_location') && (
                                <MapPin className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {act.name === 'play_media' && (
                                <Play className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {act.name === 'open_app' && (
                                <Smartphone className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {act.name === 'close_app' && (
                                <X className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {act.name === 'share_content' && (
                                <Share2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {act.name === 'control_smart_device' && (
                                <Lightbulb className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {(act.name === 'run_smart_routine' || act.name === 'manage_smart_routine') && (
                                <Workflow className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {act.name === 'analyze_vision' && (
                                <Camera className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {act.name === 'control_internal_app' && (
                                <SlidersHorizontal className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {act.name === 'set_permission_policy' && (
                                <Shield className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {act.name === 'generate_svg_image' && (
                                <ImagePlus className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {act.name === 'search_photos' && (
                                <Images className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {act.name === 'control_screen' && (
                                <Monitor className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {act.name === 'inspect_screen' && (
                                <Scan className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {act.name === 'control_external_app' && (
                                <Terminal className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {act.name === 'diagnose_and_repair_jarvis' && (
                                <Wrench className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {(act.name === 'sing_song' || act.name === 'control_music') && (
                                <Music className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {(act.name === 'delete_chat' || act.name === 'delete_media') && (
                                <Trash2 className="w-3.5 h-3.5 text-red-500 shrink-0" />
                              )}
                              <span className="truncate">{act.summary}</span>
                              {act.name === 'place_call' &&
                                typeof act.args?.resolvedPhone === 'string' &&
                                act.args.resolvedPhone && (
                                  <a
                                    href={`tel:${act.args.resolvedPhone}`}
                                    target={typeof window !== 'undefined' && window.self !== window.top ? '_top' : undefined}
                                    className="ml-auto inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline font-medium shrink-0"
                                  >
                                    <span>Dial Now</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              {typeof act.args?.launchUrl === 'string' &&
                                act.args.launchUrl && (
                                  <a
                                    href={act.args.launchUrl}
                                    target={
                                      act.args.isDirectProtocol === true
                                        ? undefined
                                        : '_blank'
                                    }
                                    rel={
                                      act.args.isDirectProtocol === true
                                        ? undefined
                                        : 'noopener noreferrer'
                                    }
                                    className="ml-auto inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline font-medium shrink-0"
                                  >
                                    <span>Open App</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Message Body */}
                      {isUser ? (
                        <div className="space-y-1.5">
                          {msg.content && (
                            <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">
                              {msg.content}
                            </p>
                          )}
                          {onDeleteMessage && (
                            <div className="flex items-center justify-end gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 pt-0.5">
                              <span className="tabular-nums">{formatTime(msg.createdAt)}</span>
                              <button
                                type="button"
                                onClick={() => onDeleteMessage(msg.id)}
                                title="Delete message"
                                aria-label="Delete message"
                                className="inline-flex items-center gap-1 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
                            </div>
                          )}
                        </div>
                      ) : msg.isError ? (
                        <div className="p-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300 space-y-2.5">
                          <div>{msg.content}</div>
                          <div className="flex items-center justify-end gap-2">
                            {onDeleteMessage && (
                              <button
                                type="button"
                                onClick={() => onDeleteMessage(msg.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-300 dark:border-red-800 text-xs font-medium hover:bg-red-100 dark:hover:bg-red-900/40 whitespace-nowrap shrink-0 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete</span>
                              </button>
                            )}
                            {onAutoFixError && (
                              <button
                                type="button"
                                onClick={() => onAutoFixError(msg.content)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                              >
                                <Wrench className="w-3.5 h-3.5" />
                                <span>Diagnose &amp; Auto-Fix</span>
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="prose-saathi text-zinc-900 dark:text-zinc-100 break-words">
                          {msg.content ? (
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                              {msg.content}
                            </ReactMarkdown>
                          ) : msg.isStreaming &&
                            (!msg.generatedImages || msg.generatedImages.length === 0) &&
                            (!msg.generatedSongs || msg.generatedSongs.length === 0) &&
                            !msg.location &&
                            !msg.photosLoading &&
                            (!msg.photos || msg.photos.length === 0) ? (
                            <span className="text-sm text-zinc-400">
                              Processing...
                            </span>
                          ) : null}
                        </div>
                      )}

                      {/* Inline Live GPS Location Card */}
                      {!isUser && msg.location && (
                        <div className="mt-3">
                          <LocationCard
                            location={msg.location}
                            compact
                            onShare={
                              onShareLocation
                                ? () => onShareLocation(msg.location)
                                : undefined
                            }
                            onOpenLocationTab={onOpenLocationView}
                          />
                        </div>
                      )}

                      {/* Inline Verified Photos Gallery */}
                      {!isUser &&
                        (msg.photosLoading ||
                          msg.photosError ||
                          (msg.photos && msg.photos.length > 0)) && (
                          <PhotoGalleryCard
                            photos={msg.photos}
                            loading={msg.photosLoading}
                            error={msg.photosError}
                            onDeletePhoto={
                              onDeletePhoto
                                ? (photoId) => onDeletePhoto(msg.id, photoId)
                                : undefined
                            }
                            onDeleteAllPhotos={
                              onDeleteAllPhotosInMessage
                                ? () => onDeleteAllPhotosInMessage(msg.id)
                                : undefined
                            }
                          />
                        )}

                      {/* Inline SVG / PNG Generated Graphics */}
                      {!isUser &&
                        msg.generatedImages &&
                        msg.generatedImages.length > 0 && (
                          <div className="mt-2 space-y-3">
                            {msg.generatedImages.map((imgItem) => (
                              <GeneratedGraphicCard
                                key={imgItem.id}
                                item={imgItem}
                                onPngReady={(imageId, pngDataUrl) =>
                                  onImagePngReady?.(msg.id, imageId, pngDataUrl)
                                }
                                onDelete={
                                  onDeleteGeneratedImage
                                    ? (imageId) =>
                                        onDeleteGeneratedImage(msg.id, imageId)
                                    : undefined
                                }
                              />
                            ))}
                          </div>
                        )}

                      {/* Inline Sung Songs & Audio Player */}
                      {!isUser &&
                        msg.generatedSongs &&
                        msg.generatedSongs.length > 0 && (
                          <div className="mt-2 space-y-3">
                            {msg.generatedSongs.map((songItem) => (
                              <GeneratedSongCard
                                key={songItem.id}
                                item={songItem}
                                onDelete={
                                  onDeleteGeneratedSong
                                    ? (songId) =>
                                        onDeleteGeneratedSong(msg.id, songId)
                                    : undefined
                                }
                              />
                            ))}
                          </div>
                        )}

                      {/* Grounding Web Sources */}
                      {!isUser && msg.sources && msg.sources.length > 0 && (
                        <div className="mt-3 pt-2.5 border-t border-zinc-200/80 dark:border-zinc-800/80">
                          <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                            Sources
                          </div>
                          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                            {msg.sources.map((src, idx) => (
                              <a
                                key={src.uri}
                                href={src.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-sky-600 dark:text-sky-400 hover:underline max-w-[240px]"
                              >
                                <span className="tabular-nums text-zinc-400">
                                  {idx + 1}.
                                </span>
                                <span className="truncate">{src.title}</span>
                                <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Assistant Message Footer Actions */}
                      {!isUser && !msg.isStreaming && !msg.isError && (msg.content || onDeleteMessage) && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                          <span className="tabular-nums">
                            {formatTime(msg.createdAt)}
                          </span>
                          {msg.content && (
                            <>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={() => handleCopy(msg.id, msg.content)}
                                className="inline-flex items-center gap-1 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
                              >
                                {copiedId === msg.id ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-sky-500" />
                                    <span>Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={() => handleSpeak(msg)}
                                disabled={loadingTtsId === msg.id}
                                className="inline-flex items-center gap-1 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors disabled:opacity-50"
                              >
                                {speakingMessageId === msg.id ? (
                                  <>
                                    <Square className="w-3 h-3 fill-current text-sky-500" />
                                    <span>Stop</span>
                                  </>
                                ) : (
                                  <>
                                    <Volume2 className="w-3.5 h-3.5" />
                                    <span>
                                      {loadingTtsId === msg.id ? 'Loading audio...' : 'Listen'}
                                    </span>
                                  </>
                                )}
                              </button>
                            </>
                          )}
                          {msg.id === messages[messages.length - 1]?.id &&
                            !isGenerating &&
                            msg.content && (
                              <>
                                <span aria-hidden="true">·</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onRegenerateLast({
                                      useWebSearch,
                                      thinkingMode,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Regenerate</span>
                                </button>
                              </>
                            )}
                          {onToggleMessagePin && (
                            <>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={() => onToggleMessagePin(msg.id)}
                                className={`inline-flex items-center gap-1 transition-colors ${
                                  msg.pinned
                                    ? 'text-amber-600 dark:text-amber-300 font-medium'
                                    : 'hover:text-zinc-700 dark:hover:text-zinc-200'
                                }`}
                              >
                                <Pin className="w-3.5 h-3.5" />
                                <span>{msg.pinned ? 'Unpin' : 'Pin'}</span>
                              </button>
                            </>
                          )}
                          {onDeleteMessage && (
                            <>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={() => onDeleteMessage(msg.id)}
                                className="inline-flex items-center gap-1 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete</span>
                              </button>
                            </>
                          )}
                          {onToggleMessageReaction && (
                            <div className="w-full flex flex-wrap items-center gap-1 pt-1">
                              {QUICK_REACTIONS.map((emoji) => {
                                const active = msg.reactions?.includes(emoji);
                                return (
                                  <button
                                    key={emoji}
                                    type="button"
                                    onClick={() => onToggleMessageReaction(msg.id, emoji)}
                                    className={`px-1.5 py-0.5 rounded-full text-xs border transition-all ${
                                      active
                                        ? 'bg-sky-500/20 border-sky-500/50 scale-105'
                                        : 'bg-zinc-100/70 dark:bg-zinc-800/60 border-transparent opacity-60 hover:opacity-100 hover:border-sky-500/30'
                                    }`}
                                  >
                                    {emoji}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
              <div ref={bottomRef} />
            </div>
          )}
        </div>
      </div>

      {/* Composer Region */}
      <div className="px-4 sm:px-6 pb-4 pt-2 bg-transparent shrink-0">
        <div className="max-w-3xl mx-auto">
          {voiceError && (
            <div className="mb-2 flex items-center justify-between px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
              <span>{voiceError}</span>
              <button
                type="button"
                onClick={() => setVoiceError(null)}
                aria-label="Dismiss error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="rounded-2xl bg-white dark:bg-[#09101B]/95 border border-zinc-200 dark:border-sky-500/25 focus-within:border-sky-600 dark:focus-within:border-sky-400 transition-colors hud-corners backdrop-blur-md"
          >
            {isScreenSharing && (
              <div className="px-3.5 pt-2.5 pb-1.5 border-b border-zinc-200/70 dark:border-sky-500/15 flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-medium truncate">
                  <Monitor className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Live Screen attached automatically to replies</span>
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  {onCaptureScreenFrame && (
                    <button
                      type="button"
                      onClick={() => {
                        const frame = onCaptureScreenFrame(1024, 0.8);
                        if (!frame?.base64) return;
                        setAttachments((prev) =>
                          [
                            ...prev,
                            {
                              id: crypto.randomUUID(),
                              name: `screen-${new Date().toLocaleTimeString('en-US', { hour12: false }).replace(/:/g, '-')}.jpg`,
                              mimeType: 'image/jpeg',
                              dataBase64: frame.base64,
                              size: Math.round((frame.base64.length * 3) / 4),
                              previewUrl: `data:image/jpeg;base64,${frame.base64}`,
                            },
                          ].slice(0, 4)
                        );
                      }}
                      className="text-sky-600 dark:text-sky-400 hover:underline font-medium whitespace-nowrap"
                    >
                      Attach Frame
                    </button>
                  )}
                  {onToggleScreenShare && (
                    <button
                      type="button"
                      onClick={onToggleScreenShare}
                      className="text-red-600 dark:text-red-400 hover:underline font-medium whitespace-nowrap"
                    >
                      Stop
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Pending Attachments Strip */}
            {attachments.length > 0 && (
              <div className="px-3.5 pt-3 flex flex-wrap gap-2">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="relative group flex items-center gap-2 pr-2 pl-1.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs"
                  >
                    {att.mimeType.startsWith('video/') ? (
                      <Video className="w-4 h-4 text-sky-500 ml-1 shrink-0" />
                    ) : att.previewUrl ? (
                      <img
                        src={att.previewUrl}
                        alt={att.name}
                        referrerPolicy="no-referrer"
                        className="w-7 h-7 rounded object-cover"
                      />
                    ) : (
                      <FileText className="w-4 h-4 text-zinc-500 ml-1" />
                    )}
                    <span className="max-w-[140px] truncate text-zinc-700 dark:text-zinc-200">
                      {att.name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachments((prev) =>
                          prev.filter((item) => item.id !== att.id)
                        )
                      }
                      aria-label={`Remove ${att.name}`}
                      className="p-0.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-500"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* SVG / PNG Studio Bar (when SVG/PNG mode is active) */}
            {svgMode && (
              <div className="px-3.5 pt-2.5 pb-1.5 border-b border-zinc-200/70 dark:border-sky-500/15 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  <span className="text-[11px] font-medium text-sky-700 dark:text-sky-300 whitespace-nowrap shrink-0">
                    SVG/PNG Mode
                  </span>
                  <span aria-hidden="true" className="text-zinc-400 text-xs">
                    ·
                  </span>
                  {(['1:1', '16:9', '4:3', '3:4'] as const).map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => setSvgAspectRatio(ratio)}
                      className={`px-2 py-0.5 rounded text-[11px] font-mono transition-colors whitespace-nowrap shrink-0 ${
                        svgAspectRatio === ratio
                          ? 'bg-sky-600 text-white'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                      }`}
                    >
                      {ratio}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 overflow-x-auto">
                  {(['illustration', 'hud', 'minimal', 'diagram', 'poster', 'icon'] as const).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setSvgStyle(st)}
                        className={`px-2 py-0.5 rounded text-[11px] capitalize transition-colors whitespace-nowrap shrink-0 ${
                          svgStyle === st
                            ? 'bg-zinc-900 dark:bg-sky-500/25 text-white dark:text-sky-200'
                            : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                        }`}
                      >
                        {st}
                      </button>
                    )
                  )}
                </div>
              </div>
            )}

            {/* Sing Song Studio Bar (when Sing mode is active) */}
            {songMode && (
              <div className="px-3.5 pt-2.5 pb-1.5 border-b border-zinc-200/70 dark:border-sky-500/15 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  <span className="text-[11px] font-medium text-sky-700 dark:text-sky-300 whitespace-nowrap shrink-0">
                    Sing Song Mode
                  </span>
                  <span aria-hidden="true" className="text-zinc-400 text-xs">
                    ·
                  </span>
                  {(
                    [
                      ['bollywood', 'Bollywood'],
                      ['lofi', 'Lo-Fi'],
                      ['acoustic', 'Acoustic'],
                      ['sufi', 'Sufi'],
                      ['rap', 'Rap'],
                      ['lullaby', 'Lullaby'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setSongGenre(val)}
                      className={`px-2 py-0.5 rounded text-[11px] transition-colors whitespace-nowrap shrink-0 ${
                        songGenre === val
                          ? 'bg-sky-600 text-white'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              placeholder={
                isRecording
                  ? `Listening... (${recordingSeconds}s) — click mic to stop`
                  : isTranscribing
                    ? 'Transcribing voice...'
                    : songMode
                      ? 'Describe the song topic or lyrics idea (e.g., dosti par Hindi song, birthday song)...'
                      : photoMode
                        ? 'Search any person, place, animal, or object photo (e.g., Taj Mahal, Einstein)...'
                        : svgMode
                          ? 'Describe the SVG / PNG artwork, logo, or diagram to generate...'
                          : `Give ${assistantName} a command or ask anything...`
              }
              className="w-full px-4 pt-3.5 pb-2 bg-transparent text-[15px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 resize-none focus:outline-none max-h-[180px]"
            />

            {/* Bottom Controls Row */}
            <div className="flex items-center justify-between px-3 pb-2.5 pt-1 gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,video/*,.txt,.md,.json,.csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach photo, video, or text file"
                  aria-label="Attach file"
                  className="p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  <Paperclip className="w-4 h-4" />
                </button>

                <div ref={emojiPickerRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setEmojiOpen((v) => !v)}
                    title="Emoji bhejein"
                    aria-label="Open emoji picker"
                    className={`p-2 rounded-lg transition-colors ${
                      emojiOpen
                        ? 'bg-sky-600/15 text-sky-600 dark:text-sky-300'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <Smile className="w-4 h-4" />
                  </button>

                  {emojiOpen && (
                    <div className="absolute bottom-11 left-0 z-40 w-[280px] sm:w-[300px] rounded-2xl border border-zinc-200 dark:border-sky-500/25 bg-white dark:bg-[#0B1424] shadow-xl p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-1 border-b border-zinc-200/70 dark:border-sky-500/15 pb-1.5">
                        <div className="flex items-center gap-1">
                          {EMOJI_CATEGORIES.map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setEmojiTab(cat.id)}
                              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                                emojiTab === cat.id
                                  ? 'bg-sky-600 text-white'
                                  : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-sky-500/10'
                              }`}
                            >
                              {cat.label}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => setEmojiOpen(false)}
                          aria-label="Close emoji picker"
                          className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {recentEmojis.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-400 px-1">
                            Recent
                          </div>
                          <div className="grid grid-cols-8 gap-0.5">
                            {recentEmojis.slice(0, 8).map((emoji) => (
                              <button
                                key={`rec_${emoji}`}
                                type="button"
                                onClick={() => handleInsertEmoji(emoji)}
                                className="h-8 w-8 flex items-center justify-center rounded-lg text-lg hover:bg-zinc-100 dark:hover:bg-sky-500/15 transition-colors"
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-8 gap-0.5 max-h-[144px] overflow-y-auto">
                        {(
                          EMOJI_CATEGORIES.find((c) => c.id === emojiTab) ||
                          EMOJI_CATEGORIES[0]
                        ).emojis.map((emoji, idx) => (
                          <button
                            key={`${emojiTab}_${idx}_${emoji}`}
                            type="button"
                            onClick={() => handleInsertEmoji(emoji)}
                            className="h-8 w-8 flex items-center justify-center rounded-lg text-lg hover:bg-zinc-100 dark:hover:bg-sky-500/15 transition-colors"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={toggleRecording}
                  disabled={isTranscribing}
                  title={
                    isRecording
                      ? 'Stop recording'
                      : profile.voiceLockEnabled && profile.ownerVoicePrint
                        ? 'Voice dictation (My Voice Only protected)'
                        : 'Voice dictation'
                  }
                  aria-label={isRecording ? 'Stop recording' : 'Voice dictation'}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isRecording
                      ? 'bg-red-600 text-white hover:bg-red-700'
                      : profile.voiceLockEnabled && profile.ownerVoicePrint
                        ? 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                  {profile.voiceLockEnabled &&
                    profile.ownerVoicePrint &&
                    !isRecording && (
                      <ShieldCheck className="w-3 h-3 opacity-90" />
                    )}
                  {isRecording && (
                    <span className="tabular-nums">{recordingSeconds}s</span>
                  )}
                </button>

                {onSearchPhotos && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoMode((v) => !v);
                      setSvgMode(false);
                      setSongMode(false);
                    }}
                    title="Search and display real photos"
                    aria-label="Search and display real photos"
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      photoMode
                        ? 'bg-sky-600/15 text-sky-700 dark:text-sky-300 border border-sky-500/30'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <Images className="w-3.5 h-3.5" />
                    <span>Photos</span>
                  </button>
                )}

                {onGenerateGraphic && (
                  <button
                    type="button"
                    onClick={() => {
                      setSvgMode((v) => !v);
                      setPhotoMode(false);
                      setSongMode(false);
                    }}
                    title="Generate SVG and PNG graphic"
                    aria-label="Generate SVG and PNG graphic"
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      svgMode
                        ? 'bg-sky-600/15 text-sky-700 dark:text-sky-300 border border-sky-500/30'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>SVG/PNG</span>
                  </button>
                )}

                {onSingSong && (
                  <button
                    type="button"
                    onClick={() => {
                      setSongMode((v) => !v);
                      setPhotoMode(false);
                      setSvgMode(false);
                    }}
                    title="Compose and sing a song"
                    aria-label="Compose and sing a song"
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      songMode
                        ? 'bg-sky-600/15 text-sky-700 dark:text-sky-300 border border-sky-500/30'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <Music className="w-3.5 h-3.5" />
                    <span>Sing</span>
                  </button>
                )}

                {onToggleScreenShare && (
                  <button
                    type="button"
                    onClick={onToggleScreenShare}
                    disabled={screenPermissionLevel === 'deny'}
                    title={
                      isScreenSharing
                        ? 'Stop live screen sharing'
                        : 'Give Jarvis live screen access'
                    }
                    aria-label={
                      isScreenSharing ? 'Stop screen share' : 'Share screen'
                    }
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
                      isScreenSharing
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {isScreenSharing ? (
                      <>
                        <MonitorOff className="w-3.5 h-3.5" />
                        <span>Sharing</span>
                      </>
                    ) : (
                      <>
                        <Monitor className="w-3.5 h-3.5" />
                        <span>Screen</span>
                      </>
                    )}
                  </button>
                )}

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowComposerOptions((v) => !v)}
                    title="Assistant options"
                    aria-label="Assistant options"
                    className={`p-2 rounded-lg transition-colors ${
                      showComposerOptions
                        ? 'bg-sky-600/10 text-sky-600 dark:text-sky-400'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                  </button>

                  {showComposerOptions && (
                    <div className="absolute bottom-11 left-0 z-30 w-56 p-2 rounded-xl bg-white dark:bg-[#0E141D] border border-zinc-200 dark:border-zinc-800 shadow-xl space-y-1">
                      <button
                        type="button"
                        onClick={() => setUseWebSearch((v) => !v)}
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Globe className="w-3.5 h-3.5 text-sky-500" />
                          <span>Web Search</span>
                        </span>
                        <span className="text-[11px] font-medium text-sky-600 dark:text-sky-400">
                          {useWebSearch ? 'On' : 'Off'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setThinkingMode((m) =>
                            m === 'smart' ? 'deep' : m === 'deep' ? 'fast' : 'smart'
                          )
                        }
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                          <span>Brain Depth</span>
                        </span>
                        <span className="text-[11px] font-medium text-sky-600 dark:text-sky-400">
                          {thinkingMode === 'deep'
                            ? 'Deep'
                            : thinkingMode === 'smart'
                              ? 'Smart'
                              : 'Fast'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={onToggleAutoSpeak}
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Volume2 className="w-3.5 h-3.5 text-sky-500" />
                          <span>Auto-Speak</span>
                        </span>
                        <span className="text-[11px] font-medium text-sky-600 dark:text-sky-400">
                          {profile.autoSpeak ? 'On' : 'Off'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (profile.ownerVoicePrint) {
                            onToggleVoiceLock();
                          } else {
                            setShowComposerOptions(false);
                            onOpenMemoryView();
                          }
                        }}
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <span className="inline-flex items-center gap-2">
                          <ShieldCheck className="w-3.5 h-3.5 text-sky-500" />
                          <span>Voice Lock</span>
                        </span>
                        <span className="text-[11px] font-medium text-sky-600 dark:text-sky-400">
                          {profile.ownerVoicePrint
                            ? profile.voiceLockEnabled
                              ? 'On'
                              : 'Off'
                            : 'Set Up'}
                        </span>
                      </button>

                      {onToggleAlwaysActive && (
                        <button
                          type="button"
                          onClick={onToggleAlwaysActive}
                          className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Radio className="w-3.5 h-3.5 text-sky-500" />
                            <span>Always Active</span>
                          </span>
                          <span className="text-[11px] font-medium text-sky-600 dark:text-sky-400">
                            {profile.alwaysActive !== false ? 'On' : 'Off'}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setShowComposerOptions(false);
                          onOpenMemoryView();
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 border-t border-zinc-200/70 dark:border-zinc-800 mt-1 pt-2"
                      >
                        <Brain className="w-3.5 h-3.5 text-zinc-400" />
                        <span>Persona & Memory</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onOpenVoiceView}
                  title="Switch to Live Voice Conversation"
                  aria-label="Live Voice Mode"
                  className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:text-sky-600 dark:hover:text-sky-400 hover:border-sky-500/50 transition-colors shrink-0"
                >
                  <AudioLines className="w-4 h-4" />
                </button>

                {isGenerating ? (
                  <button
                    type="button"
                    onClick={onStopGenerating}
                    aria-label="Stop generating"
                    className="p-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 transition-opacity shrink-0"
                  >
                    <Square className="w-4 h-4 fill-current" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim() && attachments.length === 0}
                    aria-label="Send message"
                    className="p-2 rounded-xl bg-sky-600 hover:bg-sky-700 dark:bg-sky-600 dark:hover:bg-sky-500 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
