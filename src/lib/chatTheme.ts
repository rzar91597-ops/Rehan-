export type ChatThemeId =
  | 'cyber'
  | 'gold'
  | 'emerald'
  | 'rose'
  | 'minimal';

export interface ChatThemeConfig {
  id: ChatThemeId;
  wallpaperDataUrl?: string;
  wallpaperOpacity: number; // 0.08 to 0.5
}

export const CHAT_THEME_KEY = 'jarvis_chat_theme_v1';

export const CHAT_THEME_PRESETS: Array<{
  id: ChatThemeId;
  label: string;
  swatch: string;
  surfaceClass: string;
  userBubbleClass: string;
}> = [
  {
    id: 'cyber',
    label: 'Cyber Blue',
    swatch: 'from-sky-500 to-cyan-700',
    surfaceClass: '',
    userBubbleClass:
      'bg-sky-500/10 border-sky-500/30 text-zinc-900 dark:text-zinc-100',
  },
  {
    id: 'gold',
    label: 'Midnight Gold',
    swatch: 'from-amber-400 to-yellow-700',
    surfaceClass:
      'bg-gradient-to-b from-amber-500/[0.04] via-transparent to-amber-900/[0.08]',
    userBubbleClass:
      'bg-amber-500/15 border-amber-500/35 text-zinc-900 dark:text-amber-50',
  },
  {
    id: 'emerald',
    label: 'Emerald Calm',
    swatch: 'from-emerald-400 to-teal-700',
    surfaceClass:
      'bg-gradient-to-b from-emerald-500/[0.05] via-transparent to-teal-900/[0.08]',
    userBubbleClass:
      'bg-emerald-500/15 border-emerald-500/35 text-zinc-900 dark:text-emerald-50',
  },
  {
    id: 'rose',
    label: 'Sunset Rose',
    swatch: 'from-rose-400 to-purple-700',
    surfaceClass:
      'bg-gradient-to-b from-rose-500/[0.05] via-transparent to-purple-900/[0.09]',
    userBubbleClass:
      'bg-rose-500/15 border-rose-500/35 text-zinc-900 dark:text-rose-50',
  },
  {
    id: 'minimal',
    label: 'Pure Dark',
    swatch: 'from-zinc-500 to-zinc-900',
    surfaceClass: 'bg-zinc-950/[0.02] dark:bg-black/30',
    userBubbleClass:
      'bg-zinc-200/70 dark:bg-zinc-800/80 border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100',
  },
];

export function loadChatTheme(): ChatThemeConfig {
  if (typeof window === 'undefined') {
    return { id: 'cyber', wallpaperOpacity: 0.22 };
  }
  try {
    const raw = window.localStorage.getItem(CHAT_THEME_KEY);
    if (!raw) return { id: 'cyber', wallpaperOpacity: 0.22 };
    const parsed = JSON.parse(raw) as Partial<ChatThemeConfig>;
    return {
      id: CHAT_THEME_PRESETS.some((p) => p.id === parsed.id) ? parsed.id! : 'cyber',
      wallpaperDataUrl:
        typeof parsed.wallpaperDataUrl === 'string'
          ? parsed.wallpaperDataUrl
          : undefined,
      wallpaperOpacity:
        typeof parsed.wallpaperOpacity === 'number'
          ? Math.max(0.08, Math.min(0.5, parsed.wallpaperOpacity))
          : 0.22,
    };
  } catch {
    return { id: 'cyber', wallpaperOpacity: 0.22 };
  }
}

export function saveChatTheme(cfg: ChatThemeConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CHAT_THEME_KEY, JSON.stringify(cfg));
  } catch {
    // Fallback without wallpaper if quota exceeded
    try {
      window.localStorage.setItem(
        CHAT_THEME_KEY,
        JSON.stringify({ id: cfg.id, wallpaperOpacity: cfg.wallpaperOpacity })
      );
    } catch {
      // Ignore
    }
  }
}

export function compressWallpaperFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image'));
      img.onload = () => {
        const maxDim = 900;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable'));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.68));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
