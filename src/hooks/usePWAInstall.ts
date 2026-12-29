import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type BrowserKind =
  | 'in_app'
  | 'ios_safari'
  | 'ios_other'
  | 'samsung'
  | 'firefox'
  | 'android_chromium'
  | 'desktop';

function detectPlatform() {
  if (typeof window === 'undefined') {
    return {
      isInstalled: false,
      isIOS: false,
      isAndroid: false,
      isInAppBrowser: false,
      browserKind: 'desktop' as BrowserKind,
    };
  }

  const ua = window.navigator.userAgent || '';
  const uaLower = ua.toLowerCase();
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
    document.referrer.startsWith('android-app://');

  const isIPadOS =
    window.navigator.platform === 'MacIntel' &&
    window.navigator.maxTouchPoints > 1;
  const isIOS = /iphone|ipad|ipod/.test(uaLower) || isIPadOS;
  const isAndroid = /android/.test(uaLower);

  // Detect WhatsApp, Instagram, Facebook, Telegram, Snapchat, Line, WebView
  const isInAppBrowser =
    /whatsapp|instagram|fbav|fban|fb_iab|telegram|snapchat|line\/|twitter|micromessenger|wv\)/.test(
      uaLower
    ) ||
    (isIOS && !/safari/.test(uaLower) && !/crios|fxios|edgios/.test(uaLower));

  let browserKind: BrowserKind = 'desktop';
  if (isInAppBrowser) {
    browserKind = 'in_app';
  } else if (isIOS) {
    browserKind = /crios|fxios|edgios|opios/.test(uaLower) ? 'ios_other' : 'ios_safari';
  } else if (/samsungbrowser/.test(uaLower)) {
    browserKind = 'samsung';
  } else if (/firefox|fxios/.test(uaLower)) {
    browserKind = 'firefox';
  } else if (isAndroid) {
    browserKind = 'android_chromium';
  }

  return {
    isInstalled: isStandalone,
    isIOS,
    isAndroid,
    isInAppBrowser,
    browserKind,
  };
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [platform, setPlatform] = useState(() => detectPlatform());

  useEffect(() => {
    setPlatform(detectPlatform());

    const mql = window.matchMedia('(display-mode: standalone)');
    const onDisplayModeChange = () => setPlatform(detectPlatform());
    if (mql.addEventListener) {
      mql.addEventListener('change', onDisplayModeChange);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setPlatform((prev) => ({ ...prev, isInstalled: true }));
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      if (mql.removeEventListener) {
        mql.removeEventListener('change', onDisplayModeChange);
      }
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setPlatform((prev) => ({ ...prev, isInstalled: true }));
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled: platform.isInstalled,
    isIOS: platform.isIOS,
    isAndroid: platform.isAndroid,
    isInAppBrowser: platform.isInAppBrowser,
    browserKind: platform.browserKind,
    install,
  };
}
