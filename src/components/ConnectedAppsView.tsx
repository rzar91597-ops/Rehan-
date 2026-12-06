import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Activity,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Globe,
  KeyRound,
  Link2,
  MapPin,
  MessageCircle,
  Play,
  Plus,
  QrCode,
  Radio,
  Search,
  Share2,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Terminal,
  Trash2,
  Unlink,
} from 'lucide-react';
import {
  buildAppLaunchUrl,
  buildNativeProtocolUrl,
  findConnectedApp,
  isDirectProtocolUrl,
  shareViaSystemSheet,
  triggerAppAnchor,
} from '../lib/appConnector';
import {
  buildDeviceBridgeScript,
  checkBridgePairStatus,
  claimBridgePairSession,
  createBridgePairSession,
  generateBridgeAuthToken,
  isLoopbackBridgeUrl,
  pollBridgeAgentNext,
  sendBridgeAgentResult,
  unpairBridgeSession,
  type ExternalCommandPayload,
} from '../lib/externalBridge';
import type {
  AppCategory,
  ConnectedAppConfig,
  ExternalBridgeConfig,
  ExternalBridgeOs,
  ExternalBridgeSecrets,
} from '../types/assistant';

interface ConnectedAppsViewProps {
  apps: ConnectedAppConfig[];
  googleUser: { email: string; displayName: string } | null;
  needsGoogleAuth: boolean;
  isSyncingGoogle: boolean;
  externalBridgeConfig: ExternalBridgeConfig;
  externalBridgeSecrets: ExternalBridgeSecrets;
  initialPairCode?: string | null;
  onConsumeInitialPairCode?: () => void;
  onUpdateExternalBridge: (next: ExternalBridgeConfig) => void;
  onUpdateExternalBridgeSecrets: (next: ExternalBridgeSecrets) => void;
  onTestExternalBridge: () => Promise<{ ok: boolean; message: string }>;
  onQuickTestExternalAction: (
    command: ExternalCommandPayload
  ) => Promise<{ ok: boolean; message: string }>;
  onToggleApp: (id: string) => void;
  onEnableAllApps: () => void;
  onAddCustomApp: (app: {
    name: string;
    launchUrl: string;
    searchUrlTemplate?: string;
    description?: string;
  }) => void;
  onDeleteCustomApp: (id: string) => void;
  onConnectGoogle: () => void;
  onOpenGoogleView: () => void;
}

const CATEGORY_LABELS: Array<{ id: 'all' | AppCategory; label: string }> = [
  { id: 'all', label: 'All Apps' },
  { id: 'communication', label: 'Messaging & Calls' },
  { id: 'google', label: 'Google Apps' },
  { id: 'media', label: 'Music & Video' },
  { id: 'navigation', label: 'Maps & Travel' },
  { id: 'social', label: 'Social' },
  { id: 'shopping', label: 'Shopping & Food' },
  { id: 'custom', label: 'Custom' },
];

function getCategoryIcon(category: AppCategory) {
  switch (category) {
    case 'communication':
      return MessageCircle;
    case 'google':
      return Sparkles;
    case 'media':
      return Play;
    case 'navigation':
      return MapPin;
    case 'shopping':
      return ShoppingBag;
    case 'social':
      return Globe;
    default:
      return Smartphone;
  }
}

export function ConnectedAppsView({
  apps,
  googleUser,
  needsGoogleAuth,
  isSyncingGoogle,
  externalBridgeConfig,
  externalBridgeSecrets,
  initialPairCode,
  onConsumeInitialPairCode,
  onUpdateExternalBridge,
  onUpdateExternalBridgeSecrets,
  onTestExternalBridge,
  onQuickTestExternalAction,
  onToggleApp,
  onEnableAllApps,
  onAddCustomApp,
  onDeleteCustomApp,
  onConnectGoogle,
  onOpenGoogleView,
}: ConnectedAppsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | AppCategory>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  const [customSearchUrl, setCustomSearchUrl] = useState('');
  const [shareDraft, setShareDraft] = useState('');
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [bridgeFeedback, setBridgeFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [isTestingBridge, setIsTestingBridge] = useState(false);
  const [copiedCommand, setCopiedCommand] = useState(false);
  const [copiedPairCode, setCopiedPairCode] = useState(false);
  const [isCreatingPair, setIsCreatingPair] = useState(false);
  const [pairQrDataUrl, setPairQrDataUrl] = useState<string | null>(null);
  const [joinPairCodeInput, setJoinPairCodeInput] = useState('');
  const [joinDeviceNameInput, setJoinDeviceNameInput] = useState(() =>
    typeof navigator !== 'undefined' && /Android|iPhone|iPad|Mobi/i.test(navigator.userAgent)
      ? 'My Phone'
      : 'My Browser Device'
  );
  const [isClaimingPair, setIsClaimingPair] = useState(false);
  const [receiverSession, setReceiverSession] = useState<{
    pairId: string;
    agentToken: string;
    deviceName: string;
    lastCommand?: string;
    pendingActionUrl?: string;
  } | null>(null);

  const bridgeConfigRef = useRef(externalBridgeConfig);
  useEffect(() => {
    bridgeConfigRef.current = externalBridgeConfig;
  }, [externalBridgeConfig]);

  const appsRef = useRef(apps);
  useEffect(() => {
    appsRef.current = apps;
  }, [apps]);

  const pairingMode = externalBridgeConfig.pairingMode || 'cloud_pair';
  const isHostPaired =
    pairingMode === 'cloud_pair'
      ? Boolean(
          externalBridgeConfig.connected &&
            externalBridgeConfig.pairId &&
            externalBridgeSecrets.ownerSecret
        )
      : externalBridgeConfig.connected;
  const hubOrigin =
    typeof window !== 'undefined' ? window.location.origin : '';

  useEffect(() => {
    if (initialPairCode && initialPairCode.trim()) {
      setJoinPairCodeInput(initialPairCode.trim());
      const latest = bridgeConfigRef.current;
      if (latest.pairingMode !== 'cloud_pair') {
        onUpdateExternalBridge({
          ...latest,
          pairingMode: 'cloud_pair',
        });
      }
      onConsumeInitialPairCode?.();
    }
  }, [initialPairCode, onConsumeInitialPairCode, onUpdateExternalBridge]);

  useEffect(() => {
    const code = externalBridgeConfig.pairCode;
    if (!code || pairingMode !== 'cloud_pair' || isHostPaired) {
      setPairQrDataUrl(null);
      return;
    }
    const pairLink = `${hubOrigin}/?pair=${encodeURIComponent(code)}`;
    let cancelled = false;
    void QRCode.toDataURL(pairLink, {
      width: 180,
      margin: 1,
      color: { dark: '#e0f2fe', light: '#060B14' },
    })
      .then((url) => {
        if (!cancelled) setPairQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setPairQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [externalBridgeConfig.pairCode, isHostPaired, pairingMode, hubOrigin]);

  // Poll server while waiting for remote device to claim our Pair Code
  useEffect(() => {
    const pairId = externalBridgeConfig.pairId;
    const ownerSecret = externalBridgeSecrets.ownerSecret;
    if (
      pairingMode !== 'cloud_pair' ||
      !pairId ||
      !ownerSecret ||
      isHostPaired
    ) {
      return;
    }

    let cancelled = false;
    const checkNow = async () => {
      const status = await checkBridgePairStatus(pairId, ownerSecret);
      if (cancelled) return;
      if (!status.ok) {
        return;
      }
      if (status.status === 'paired' && status.online) {
        const latest = bridgeConfigRef.current;
        onUpdateExternalBridge({
          ...latest,
          enabled: true,
          pairingMode: 'cloud_pair',
          connected: true,
          pairedDeviceName: status.deviceName || 'Paired Device',
          pairedOs: status.deviceOs || latest.targetOs,
          pairedAt: Date.now(),
          lastPingAt: Date.now(),
          lastStatus: status.message,
        });
        setBridgeFeedback({ ok: true, message: status.message });
      }
    };

    const timer = window.setInterval(() => {
      void checkNow();
    }, 2500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [
    pairingMode,
    externalBridgeConfig.pairId,
    externalBridgeConfig.connected,
    externalBridgeSecrets.ownerSecret,
  ]);

  // Companion Receiver Loop: when THIS phone/browser is paired to another Jarvis Hub
  useEffect(() => {
    if (!receiverSession) return;
    const controller = new AbortController();
    let active = true;

    const loop = async () => {
      while (active && !controller.signal.aborted) {
        const res = await pollBridgeAgentNext(
          receiverSession.pairId,
          receiverSession.agentToken,
          controller.signal
        );
        if (!active || controller.signal.aborted) break;
        if (res.unauthorized) {
          setReceiverSession(null);
          setBridgeFeedback({
            ok: false,
            message: 'Jarvis Hub unpaired this device.',
          });
          break;
        }
        const cmd = res.command;
        if (cmd && cmd.id) {
          let ok = true;
          let msg = `Executed ${cmd.action} on ${receiverSession.deviceName}`;
          let actionUrl: string | undefined;

          if (cmd.action === 'open_app' && cmd.appName) {
            const matched = findConnectedApp(cmd.appName, appsRef.current);
            if (matched) {
              actionUrl = buildAppLaunchUrl(matched);
              triggerAppAnchor(actionUrl);
              msg = `Launched ${matched.name} on ${receiverSession.deviceName}`;
            } else {
              msg = `Received open_app "${cmd.appName}" on ${receiverSession.deviceName}`;
            }
          } else if (cmd.action === 'open_url' && cmd.text) {
            try {
              const parsed = new URL(cmd.text);
              if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                actionUrl = parsed.toString();
                triggerAppAnchor(actionUrl);
                msg = `Opened ${parsed.hostname} on ${receiverSession.deviceName}`;
              } else {
                ok = false;
                msg = 'Blocked non-HTTP URL';
              }
            } catch {
              ok = false;
              msg = 'Invalid URL received';
            }
          } else {
            msg = `Delivered "${cmd.action}" (${cmd.text || cmd.key || cmd.appName || 'screen'}) to browser receiver`;
          }

          setReceiverSession((prev) =>
            prev
              ? {
                  ...prev,
                  lastCommand: `${cmd.action}${cmd.appName ? `: ${cmd.appName}` : ''}`,
                  pendingActionUrl: actionUrl,
                }
              : null
          );

          await sendBridgeAgentResult(
            receiverSession.pairId,
            receiverSession.agentToken,
            {
              id: cmd.id,
              ok,
              os: 'browser',
              message: msg,
            }
          );
        }
        if (!res.ok) {
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
    };

    void loop();
    return () => {
      active = false;
      controller.abort();
    };
  }, [receiverSession?.pairId, receiverSession?.agentToken]);

  const enabledCount = useMemo(
    () => apps.filter((a) => a.enabled).length,
    [apps]
  );

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return apps.filter((app) => {
      if (selectedCategory !== 'all' && app.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        app.name.toLowerCase().includes(q) ||
        app.description.toLowerCase().includes(q) ||
        app.category.toLowerCase().includes(q)
      );
    });
  }, [apps, searchQuery, selectedCategory]);

  const handleAddCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = customName.trim();
    const rawUrl = customUrl.trim();
    if (!name || !rawUrl) return;
    const normalizedUrl = /^[a-z][a-z0-9+.-]*:/i.test(rawUrl)
      ? rawUrl
      : `https://${rawUrl}`;
    onAddCustomApp({
      name,
      launchUrl: normalizedUrl,
      searchUrlTemplate: customSearchUrl.trim() || undefined,
      description: `Custom shortcut for ${name}.`,
    });
    setCustomName('');
    setCustomUrl('');
    setCustomSearchUrl('');
    setShowAddForm(false);
  };

  const handleShareToAnyPhoneApp = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = shareDraft.trim();
    if (!text) return;
    const res = await shareViaSystemSheet({
      title: 'Shared from Jarvis',
      text,
    });
    if (res === 'shared') {
      setShareFeedback('Opened your phone share sheet to pick any installed app.');
      setShareDraft('');
    } else if (res === 'copied') {
      setShareFeedback('Copied message to clipboard (share sheet unavailable here).');
    } else {
      setShareFeedback('Direct system share is not supported in this browser.');
    }
    setTimeout(() => setShareFeedback(null), 3500);
  };

  const handleDownloadAgent = () => {
    const tokenToUse =
      externalBridgeSecrets.authToken.trim() || generateBridgeAuthToken();
    if (!externalBridgeSecrets.authToken.trim()) {
      onUpdateExternalBridgeSecrets({
        ...externalBridgeSecrets,
        authToken: tokenToUse,
      });
    }
    const script = buildDeviceBridgeScript(
      tokenToUse,
      externalBridgeConfig.targetOs,
      pairingMode === 'cloud_pair' && externalBridgeConfig.pairCode
        ? {
            hubUrl: hubOrigin,
            pairCode: externalBridgeConfig.pairCode,
          }
        : undefined
    );
    const blob = new Blob([script], { type: 'text/javascript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'jarvis-device-bridge.mjs';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setBridgeFeedback({
      ok: true,
      message:
        pairingMode === 'cloud_pair' && externalBridgeConfig.pairCode
          ? `Downloaded pre-paired jarvis-device-bridge.mjs (Pair Code ${externalBridgeConfig.pairCode} embedded). Run it on your PC to auto-pair!`
          : 'Downloaded jarvis-device-bridge.mjs with your current session token embedded.',
    });
  };

  const handleCopyRunCmd = async () => {
    const cmd =
      pairingMode === 'cloud_pair' && externalBridgeConfig.pairCode && hubOrigin
        ? `node jarvis-device-bridge.mjs --pair ${externalBridgeConfig.pairCode} --hub ${hubOrigin}`
        : 'node jarvis-device-bridge.mjs';
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCommand(true);
      setTimeout(() => setCopiedCommand(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleCreatePairCode = async () => {
    setIsCreatingPair(true);
    setBridgeFeedback(null);
    if (externalBridgeConfig.pairId && externalBridgeSecrets.ownerSecret) {
      await unpairBridgeSession(
        externalBridgeConfig.pairId,
        externalBridgeSecrets.ownerSecret
      );
    }
    const res = await createBridgePairSession();
    setIsCreatingPair(false);
    if (!res.ok || !res.pairId || !res.pairCode || !res.ownerSecret) {
      setBridgeFeedback({
        ok: false,
        message: res.error || 'Could not generate pairing code.',
      });
      return;
    }

    onUpdateExternalBridgeSecrets({
      ...externalBridgeSecrets,
      ownerSecret: res.ownerSecret,
    });
    onUpdateExternalBridge({
      ...externalBridgeConfig,
      enabled: true,
      pairingMode: 'cloud_pair',
      pairId: res.pairId,
      pairCode: res.pairCode,
      connected: false,
      pairedDeviceName: undefined,
      pairedOs: undefined,
      lastStatus: `Pair Code ${res.pairCode} ready — waiting for device...`,
    });
  };

  const handleUnpairDevice = async () => {
    if (externalBridgeConfig.pairId && externalBridgeSecrets.ownerSecret) {
      await unpairBridgeSession(
        externalBridgeConfig.pairId,
        externalBridgeSecrets.ownerSecret
      );
    }
    onUpdateExternalBridgeSecrets({
      ...externalBridgeSecrets,
      ownerSecret: undefined,
    });
    onUpdateExternalBridge({
      ...externalBridgeConfig,
      connected: false,
      pairId: undefined,
      pairCode: undefined,
      pairedDeviceName: undefined,
      pairedOs: undefined,
      pairedAt: undefined,
      lastStatus: 'Device unpaired.',
    });
    setBridgeFeedback({ ok: true, message: 'Jarvis Device Bridge unpaired.' });
  };

  const handleClaimPairCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = joinPairCodeInput.replace(/\s+/g, '').trim();
    if (!cleanCode) return;
    setIsClaimingPair(true);
    setBridgeFeedback(null);
    const devOs =
      typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)
        ? 'android_browser'
        : typeof navigator !== 'undefined' && /iPhone|iPad/i.test(navigator.userAgent)
          ? 'ios_browser'
          : 'desktop_browser';
    const res = await claimBridgePairSession(
      cleanCode,
      joinDeviceNameInput.trim() || 'Jarvis Companion Device',
      devOs
    );
    setIsClaimingPair(false);
    if (!res.ok || !res.pairId || !res.agentToken) {
      setBridgeFeedback({
        ok: false,
        message: res.error || 'Invalid or expired pair code.',
      });
      return;
    }
    setReceiverSession({
      pairId: res.pairId,
      agentToken: res.agentToken,
      deviceName: res.deviceName || joinDeviceNameInput.trim() || 'Paired Device',
    });
    setJoinPairCodeInput('');
    setBridgeFeedback({
      ok: true,
      message: res.message || 'This device is now paired with Jarvis!',
    });
  };

  const handleRunBridgeTest = async () => {
    setIsTestingBridge(true);
    setBridgeFeedback(null);
    const res = await onTestExternalBridge();
    setBridgeFeedback(res);
    setIsTestingBridge(false);
  };

  const handleQuickLaunchTest = async () => {
    setIsTestingBridge(true);
    setBridgeFeedback(null);
    const res = await onQuickTestExternalAction({
      action: 'open_app',
      appName: 'calculator',
    });
    setBridgeFeedback(res);
    setIsTestingBridge(false);
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 bg-transparent">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Bridge Status Banner */}
        <section className="p-5 sm:p-6 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/25 hud-corners backdrop-blur-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-sky-600/10 border border-sky-500/30 flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              </div>
              <h2 className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                All Connected Apps ({enabledCount}/{apps.length})
              </h2>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-2xl leading-relaxed">
              Jarvis can directly message on WhatsApp or SMS, place calls, start Google Maps directions, play songs on YouTube or Spotify, open social/shopping apps, and sync Gmail, Calendar, Tasks, and Contacts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {enabledCount < apps.length && (
              <button
                type="button"
                onClick={onEnableAllApps}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium transition-colors whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Connect All</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAddForm ? 'Close Form' : 'Add Custom App'}</span>
            </button>

            {needsGoogleAuth ? (
              <button
                type="button"
                onClick={onConnectGoogle}
                disabled={isSyncingGoogle}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 text-xs font-medium transition-opacity whitespace-nowrap disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isSyncingGoogle ? 'Connecting...' : 'Sign in Google Apps'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenGoogleView}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-sky-500/30 bg-sky-600/10 text-sky-700 dark:text-sky-300 text-xs font-medium hover:bg-sky-600/15 transition-colors whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{googleUser?.email || 'Google Connected'}</span>
              </button>
            )}
          </div>
        </section>

        {/* Add Custom App Shortcut Form */}
        {showAddForm && (
          <form
            onSubmit={handleAddCustomSubmit}
            className="p-5 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Add Any Phone or Web App Shortcut
              </h3>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                e.g. Paytm, Swiggy, Snapchat, Notion
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="App name (e.g. Swiggy)"
                required
                className="px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
              />
              <input
                type="text"
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder="App link or URL (e.g. https://swiggy.com)"
                required
                className="px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
              />
              <input
                type="text"
                value={customSearchUrl}
                onChange={(e) => setCustomSearchUrl(e.target.value)}
                placeholder="Optional search URL with {q}"
                className="px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium"
              >
                Save & Connect App
              </button>
            </div>
          </form>
        )}

        {/* Jarvis Device Bridge & Device Pairing */}
        <section className="p-5 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Terminal className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Jarvis Device Bridge &amp; Pairing
                </h3>
                <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                  ·{' '}
                  {isHostPaired
                    ? externalBridgeConfig.pairedDeviceName
                      ? `Paired (${externalBridgeConfig.pairedDeviceName})`
                      : 'Online'
                    : externalBridgeConfig.enabled
                      ? 'Ready to Pair'
                      : 'Standby'}
                </span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed max-w-2xl">
                Pair your PC, Mac, Linux, Android (ADB), or another phone with Jarvis using a 6-digit Pair Code or QR Code so Jarvis can open apps, click, type, and control external devices from anywhere.
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={externalBridgeConfig.enabled}
              onClick={() =>
                onUpdateExternalBridge({
                  ...externalBridgeConfig,
                  enabled: !externalBridgeConfig.enabled,
                })
              }
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                externalBridgeConfig.enabled
                  ? 'bg-sky-600 text-white hover:bg-sky-700'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-200 dark:hover:bg-zinc-700'
              }`}
            >
              {externalBridgeConfig.enabled ? 'Bridge Active' : 'Enable Bridge'}
            </button>
          </div>

          {/* Mode Switcher: Pair Jarvis (Code / QR) vs Local / Tunnel URL */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-[#060B14] border border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() =>
                  onUpdateExternalBridge({
                    ...externalBridgeConfig,
                    pairingMode: 'cloud_pair',
                  })
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  pairingMode === 'cloud_pair'
                    ? 'bg-white dark:bg-sky-500/20 text-zinc-900 dark:text-sky-200 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>Pair Jarvis (Code / QR)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateExternalBridge({
                    ...externalBridgeConfig,
                    pairingMode: 'local',
                  })
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  pairingMode === 'local'
                    ? 'bg-white dark:bg-sky-500/20 text-zinc-900 dark:text-sky-200 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Local / Tunnel URL</span>
              </button>
            </div>
          </div>

          {pairingMode === 'cloud_pair' ? (
            <div className="space-y-4">
              {/* Host Pair Card */}
              <div className="p-4 rounded-xl border border-sky-500/25 bg-sky-500/5 dark:bg-[#060B14]/80 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                      <Radio className="w-3.5 h-3.5" />
                      <span>Pair a Device to This Jarvis</span>
                    </h4>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5">
                      Generate a 6-digit Pair Code &amp; QR to connect your PC/Laptop/Android ADB agent or another browser device.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isCreatingPair}
                      onClick={() => void handleCreatePairCode()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-medium transition-colors whitespace-nowrap"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>
                        {isCreatingPair
                          ? 'Generating...'
                          : externalBridgeConfig.pairCode
                            ? 'New Pair Code'
                            : 'Pair Device'}
                      </span>
                    </button>

                    {(externalBridgeConfig.pairId || externalBridgeConfig.connected) && (
                      <button
                        type="button"
                        onClick={() => void handleUnpairDevice()}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-300 text-xs font-medium transition-colors whitespace-nowrap"
                      >
                        <Unlink className="w-3.5 h-3.5" />
                        <span>Unpair</span>
                      </button>
                    )}
                  </div>
                </div>

                {isHostPaired && externalBridgeConfig.pairId ? (
                  <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-emerald-800 dark:text-emerald-300">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <div>
                        <span className="font-semibold">
                          Paired: {externalBridgeConfig.pairedDeviceName || 'Device'}
                        </span>{' '}
                        <span className="font-mono text-[11px] opacity-80">
                          ({externalBridgeConfig.pairedOs || externalBridgeConfig.targetOs})
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleRunBridgeTest()}
                        disabled={isTestingBridge}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-500/40 hover:bg-emerald-500/15 text-xs font-medium"
                      >
                        <Activity className="w-3 h-3" />
                        <span>{isTestingBridge ? 'Checking...' : 'Check Status'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleQuickLaunchTest()}
                        disabled={isTestingBridge}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
                      >
                        <Play className="w-3 h-3" />
                        <span>Test: Open Calculator</span>
                      </button>
                    </div>
                  </div>
                ) : externalBridgeConfig.pairCode ? (
                  <div className="flex flex-col sm:flex-row items-center gap-4 p-3 rounded-lg bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20">
                    {pairQrDataUrl && (
                      <img
                        src={pairQrDataUrl}
                        alt={`Pair QR code for ${externalBridgeConfig.pairCode}`}
                        className="w-28 h-28 rounded-lg border border-sky-500/30 shrink-0 bg-[#060B14]"
                      />
                    )}
                    <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <span className="font-mono text-2xl font-bold tracking-[0.22em] text-zinc-900 dark:text-sky-200 tabular-nums">
                          {externalBridgeConfig.pairCode}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard
                              ?.writeText(externalBridgeConfig.pairCode || '')
                              .then(() => {
                                setCopiedPairCode(true);
                                setTimeout(() => setCopiedPairCode(false), 1600);
                              })
                              .catch(() => {});
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 text-[11px] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          {copiedPairCode ? (
                            <>
                              <Check className="w-3 h-3 text-sky-500" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy Code</span>
                            </>
                          )}
                        </button>
                      </div>

                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Waiting for device... Scan QR on another phone, OR download &amp; run the pre-paired bridge script on your PC/Mac/Linux:
                      </p>

                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <button
                          type="button"
                          onClick={handleDownloadAgent}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-sky-600 hover:opacity-90 text-white text-xs font-medium"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download Paired Agent (.mjs)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyRunCmd()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          {copiedCommand ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-sky-500" />
                              <span>Copied Pair Command</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy Pair Command</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Companion Mode: Pair THIS device by entering a Pair Code */}
              <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#060B14]/60 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="font-display text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      Pair This Device with Another Jarvis (Enter Pair Code)
                    </h4>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Agar doosre phone/PC par Pair Code bana hai to yahan code daal kar is device ko Jarvis se pair karein.
                    </p>
                  </div>
                </div>

                {receiverSession ? (
                  <div className="p-3 rounded-lg border border-sky-500/30 bg-sky-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="space-y-0.5 text-sky-800 dark:text-sky-200">
                      <p className="font-semibold flex items-center gap-1.5">
                        <Radio className="w-3.5 h-3.5 animate-pulse" />
                        <span>Paired &amp; Listening as &quot;{receiverSession.deviceName}&quot;</span>
                      </p>
                      {receiverSession.lastCommand && (
                        <p className="text-[11px] opacity-85">
                          Last command: {receiverSession.lastCommand}
                        </p>
                      )}
                      {receiverSession.pendingActionUrl && (
                        <a
                          href={receiverSession.pendingActionUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-medium underline"
                        >
                          <span>Open received link</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setReceiverSession(null)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-500/30 text-red-600 dark:text-red-300 hover:bg-red-500/10 text-xs font-medium self-start sm:self-center"
                    >
                      <Unlink className="w-3.5 h-3.5" />
                      <span>Disconnect</span>
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => void handleClaimPairCode(e)}
                    className="flex flex-col sm:flex-row gap-2"
                  >
                    <input
                      type="text"
                      value={joinPairCodeInput}
                      onChange={(e) => setJoinPairCodeInput(e.target.value)}
                      placeholder="6-digit Pair Code (e.g. 482915)"
                      maxLength={12}
                      className="w-full sm:w-48 px-3 py-2 text-xs font-mono tracking-widest rounded-lg bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
                    />
                    <input
                      type="text"
                      value={joinDeviceNameInput}
                      onChange={(e) => setJoinDeviceNameInput(e.target.value)}
                      placeholder="Device name (e.g. My Phone)"
                      className="flex-1 px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
                    />
                    <button
                      type="submit"
                      disabled={isClaimingPair || !joinPairCodeInput.trim()}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white text-xs font-medium whitespace-nowrap"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>{isClaimingPair ? 'Pairing...' : 'Pair Jarvis'}</span>
                    </button>
                  </form>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                    Target Device / OS
                  </span>
                  <select
                    value={externalBridgeConfig.targetOs}
                    onChange={(e) =>
                      onUpdateExternalBridge({
                        ...externalBridgeConfig,
                        targetOs: e.target.value as ExternalBridgeOs,
                      })
                    }
                    className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
                  >
                    <option value="windows">Windows Desktop (PC)</option>
                    <option value="macos">macOS (Mac)</option>
                    <option value="linux">Linux (X11 / GTK)</option>
                    <option value="android_adb">Android Phone (via ADB)</option>
                    <option value="webhook">Remote HTTPS Tunnel / Webhook</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                    Bridge Endpoint URL
                  </span>
                  <input
                    type="text"
                    value={externalBridgeConfig.endpointUrl}
                    onChange={(e) =>
                      onUpdateExternalBridge({
                        ...externalBridgeConfig,
                        endpointUrl: e.target.value,
                        connected: false,
                      })
                    }
                    placeholder="http://127.0.0.1:4789"
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
                  />
                </label>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                      Bearer Token (Session Memory Only)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateExternalBridgeSecrets({
                          ...externalBridgeSecrets,
                          authToken: generateBridgeAuthToken(),
                        })
                      }
                      className="text-[11px] text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap"
                    >
                      Generate
                    </button>
                  </div>
                  <div className="relative">
                    <KeyRound className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="password"
                      value={externalBridgeSecrets.authToken}
                      onChange={(e) =>
                        onUpdateExternalBridgeSecrets({
                          ...externalBridgeSecrets,
                          authToken: e.target.value,
                        })
                      }
                      placeholder="Optional Bearer token..."
                      className="w-full pl-8 pr-3 py-2 text-xs font-mono rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadAgent}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-900 dark:bg-sky-600 hover:opacity-90 text-white text-xs font-medium transition-opacity whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Agent (.mjs)</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyRunCmd()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 transition-colors whitespace-nowrap shrink-0"
                >
                  {copiedCommand ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-sky-500" />
                      <span>Copied Command</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Run Command</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void handleRunBridgeTest()}
                  disabled={isTestingBridge}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-sky-500/35 bg-sky-600/10 hover:bg-sky-600/20 text-sky-700 dark:text-sky-300 text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>{isTestingBridge ? 'Testing...' : 'Test Bridge'}</span>
                </button>

                {externalBridgeConfig.enabled && externalBridgeConfig.connected && (
                  <button
                    type="button"
                    onClick={() => void handleQuickLaunchTest()}
                    disabled={isTestingBridge}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Test: Open Calculator</span>
                  </button>
                )}
              </div>

              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                {isLoopbackBridgeUrl(externalBridgeConfig.endpointUrl)
                  ? 'Setup: 1. Click Generate (optional) → 2. Download Agent → 3. Run "node jarvis-device-bridge.mjs" on your PC (Node 18+) → 4. Click Test Bridge.'
                  : 'Remote Mode: Start your local agent and expose it via HTTPS (e.g. cloudflared tunnel --url http://127.0.0.1:4789), then paste the https:// URL above.'}
                {externalBridgeConfig.targetOs === 'android_adb'
                  ? ' Ensure USB Debugging is enabled and "adb devices" lists your phone.'
                  : ''}
              </p>
            </>
          )}

          {(bridgeFeedback || externalBridgeConfig.lastStatus) && (
            <div
              className={`text-xs px-3 py-2 rounded-lg border ${
                bridgeFeedback
                  ? bridgeFeedback.ok
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
                  : externalBridgeConfig.connected
                    ? 'bg-sky-500/10 border-sky-500/25 text-sky-700 dark:text-sky-300'
                    : 'bg-zinc-100 dark:bg-zinc-800/70 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
              }`}
            >
              {bridgeFeedback?.message || externalBridgeConfig.lastStatus}
            </div>
          )}
        </section>

        {/* Quick Send / Share to Any Installed Phone App */}
        <section className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Share to Any Installed App on Your Phone
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Send any text, note, or message directly via Android’s native Share menu to any app installed on your device.
              </p>
            </div>
          </div>

          <form onSubmit={handleShareToAnyPhoneApp} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={shareDraft}
              onChange={(e) => setShareDraft(e.target.value)}
              placeholder="Type a message or paste a link to send to any installed app..."
              className="flex-1 px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
            />
            <button
              type="submit"
              disabled={!shareDraft.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium disabled:opacity-40 whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Pick Phone App</span>
            </button>
          </form>

          {shareFeedback && (
            <div className="text-xs text-sky-600 dark:text-sky-400">
              {shareFeedback}
            </div>
          )}
        </section>

        {/* Search & Category Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {CATEGORY_LABELS.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  selectedCategory === cat.id
                    ? 'bg-sky-600 text-white'
                    : 'bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-56 shrink-0">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter apps..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
            />
          </div>
        </div>

        {/* Connected Apps Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredApps.map((app) => {
            const Icon = getCategoryIcon(app.category);
            const launchUrl = buildAppLaunchUrl(app);
            const nativeUrl = buildNativeProtocolUrl(app);
            const direct = isDirectProtocolUrl(launchUrl);

            return (
              <div
                key={app.id}
                className={`p-4 rounded-xl border transition-colors flex flex-col justify-between gap-4 ${
                  app.enabled
                    ? 'bg-white dark:bg-[#09101B]/90 border-zinc-200 dark:border-sky-500/20'
                    : 'bg-zinc-100/70 dark:bg-[#0B1018]/60 border-zinc-200/70 dark:border-zinc-800/60 opacity-75'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
                          app.enabled
                            ? 'bg-sky-600/10 border-sky-500/30 text-sky-600 dark:text-sky-400'
                            : 'bg-zinc-200/60 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700 text-zinc-500'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {app.name}
                        </h3>
                        <span className="text-[11px] capitalize text-zinc-500 dark:text-zinc-400">
                          {app.category}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleApp(app.id)}
                      role="switch"
                      aria-checked={app.enabled}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors shrink-0 ${
                        app.enabled
                          ? 'bg-sky-600/15 text-sky-700 dark:text-sky-300 border border-sky-500/30'
                          : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-300 dark:border-zinc-700'
                      }`}
                    >
                      {app.enabled ? 'Connected' : 'Off'}
                    </button>
                  </div>

                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {app.description}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70">
                  <div className="flex items-center gap-3 min-w-0">
                    <a
                      href={launchUrl}
                      target={direct ? undefined : '_blank'}
                      rel={direct ? undefined : 'noopener noreferrer'}
                      onClick={(e) => {
                        if (!direct) return;
                        e.preventDefault();
                        triggerAppAnchor(launchUrl);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open {app.name}</span>
                    </a>

                    {nativeUrl && nativeUrl !== launchUrl && (
                      <a
                        href={nativeUrl}
                        onClick={(e) => {
                          e.preventDefault();
                          triggerAppAnchor(nativeUrl);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 hover:text-sky-600 dark:hover:text-sky-400 whitespace-nowrap"
                      >
                        <Smartphone className="w-3 h-3" />
                        <span>Native URI</span>
                      </a>
                    )}
                  </div>

                  {app.isCustom && (
                    <button
                      type="button"
                      onClick={() => onDeleteCustomApp(app.id)}
                      aria-label={`Remove ${app.name}`}
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-red-500 hover:bg-red-500/10 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
