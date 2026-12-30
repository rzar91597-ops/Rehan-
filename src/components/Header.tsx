import React, { useEffect, useRef, useState } from 'react';
import {
  BellOff,
  ChevronDown,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Menu,
  Mic,
  Plus,
  RefreshCw,
} from 'lucide-react';
import type { ViewMode } from '../types/assistant';
import { PWAInstallButton } from './PWAStatus';

interface HeaderProps {
  contextTitle: string;
  onNewChat: () => void;
  onOpenMobileSidebar: () => void;
  onDemandMode?: boolean;
  onToggleOnDemandMode?: () => void;
  isLockEnabled?: boolean;
  onLockNow?: () => void;
  gmailEmail?: string | null;
  gmailDisplayName?: string | null;
  gmailWorkspaceConnected?: boolean;
  gmailBusy?: boolean;
  onGmailLogin?: () => void;
  onGmailLogout?: () => void;
  onOpenGoogleView?: () => void;
  onSyncGmailAndCloud?: () => void;
}

interface BottomNavTabsProps {
  activeView: ViewMode;
  onChangeView: (view: ViewMode) => void;
  openTasksCount: number;
  memoryCount: number;
}

const JARVIS_LOGO_SRC =
  '/assets/aistudio/file_00000000360c9211a8480525559cfe49__1__decfccab.png';

function GoogleGIcon({ className = 'w-3.5 h-3.5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
    >
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
      />
      <path
        fill="#34A853"
        d="M3.5 7.4l3.2 2.3C7.6 7.9 9.6 6.5 12 6.5c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 8.3 2.4 5.1 4.5 3.5 7.4z"
      />
      <path
        fill="#FBBC05"
        d="M12 21.6c2.6 0 4.8-.9 6.4-2.3l-3-2.4c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.5c1.6 3.1 4.8 5.3 8.8 5.3z"
      />
      <path
        fill="#4285F4"
        d="M21.2 12.2c0-.6-.1-1.2-.2-1.7H12v3.9h5.5c-.3 1.2-1 2.2-2.1 2.9l3 2.4c1.8-1.6 2.8-4 2.8-7.5z"
      />
    </svg>
  );
}

export function Header({
  contextTitle,
  onNewChat,
  onOpenMobileSidebar,
  onDemandMode = true,
  onToggleOnDemandMode,
  isLockEnabled = false,
  onLockNow,
  gmailEmail,
  gmailDisplayName,
  gmailWorkspaceConnected = false,
  gmailBusy = false,
  onGmailLogin,
  onGmailLogout,
  onOpenGoogleView,
  onSyncGmailAndCloud,
}: HeaderProps) {
  const [gmailMenuOpen, setGmailMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!gmailMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setGmailMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGmailMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [gmailMenuOpen]);

  const shortGmailLabel = gmailEmail
    ? gmailDisplayName?.trim() || gmailEmail.split('@')[0]
    : '';

  return (
    <header className="h-12 px-4 sm:px-6 border-b border-zinc-200 dark:border-sky-500/20 bg-white/85 dark:bg-[#060B14]/90 backdrop-blur-md flex items-center justify-between gap-3 shrink-0 relative z-30">
      {/* Context title / Mobile menu */}
      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-2 rounded-lg text-zinc-600 dark:text-sky-300 hover:bg-zinc-100 dark:hover:bg-sky-500/10 transition-colors shrink-0"
        >
          <Menu className="w-4 h-4" />
        </button>
        <div className="w-7 h-7 rounded-lg overflow-hidden border border-sky-400/35 bg-[#020A14] shadow-[0_0_10px_rgba(34,211,238,0.18)] shrink-0">
          <img
            src={JARVIS_LOGO_SRC}
            alt="Jarvis logo"
            className="w-full h-full object-cover object-[50%_18%]"
          />
        </div>
        <h1 className="font-display font-semibold tracking-wide text-[14px] sm:text-[15px] text-zinc-900 dark:text-sky-100 truncate">
          {contextTitle}
        </h1>
      </div>

      {/* Primary Actions */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <PWAInstallButton compact />

        {onGmailLogin && (
          <div className="relative" ref={menuRef}>
            {gmailEmail ? (
              <>
                <button
                  type="button"
                  onClick={() => setGmailMenuOpen((prev) => !prev)}
                  title={`Gmail: ${gmailEmail}`}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/15 text-xs font-medium text-emerald-800 dark:text-emerald-200 transition-colors whitespace-nowrap shrink-0"
                >
                  <GoogleGIcon className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline max-w-[115px] truncate">
                    {shortGmailLabel}
                  </span>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <ChevronDown className="w-3 h-3 opacity-70 shrink-0" />
                </button>

                {gmailMenuOpen && (
                  <div className="absolute right-0 mt-1.5 w-64 rounded-xl border border-zinc-200 dark:border-sky-500/30 bg-white dark:bg-[#0B1220] shadow-xl p-2 z-50">
                    <div className="px-2.5 py-2 border-b border-zinc-100 dark:border-sky-500/20 mb-1.5">
                      <div className="flex items-center gap-2">
                        <GoogleGIcon className="w-4 h-4 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-zinc-900 dark:text-sky-100 truncate">
                            {gmailDisplayName || 'Gmail Connected'}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            {gmailEmail}
                          </div>
                        </div>
                      </div>
                      <div className="mt-1.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                        {gmailWorkspaceConnected
                          ? 'Gmail + Workspace + Cloud Sync active'
                          : 'Gmail Cloud Account active'}
                      </div>
                    </div>

                    {onOpenGoogleView && (
                      <button
                        type="button"
                        onClick={() => {
                          setGmailMenuOpen(false);
                          onOpenGoogleView();
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-zinc-700 dark:text-sky-100 hover:bg-zinc-100 dark:hover:bg-sky-500/15 transition-colors text-left"
                      >
                        <Mail className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                        <span>Open Gmail & Workspace</span>
                      </button>
                    )}

                    {onSyncGmailAndCloud && (
                      <button
                        type="button"
                        onClick={() => {
                          setGmailMenuOpen(false);
                          onSyncGmailAndCloud();
                        }}
                        disabled={gmailBusy}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-zinc-700 dark:text-sky-100 hover:bg-zinc-100 dark:hover:bg-sky-500/15 transition-colors text-left disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 text-emerald-500 shrink-0 ${
                            gmailBusy ? 'animate-spin' : ''
                          }`}
                        />
                        <span>Sync Gmail & Cloud</span>
                      </button>
                    )}

                    {onGmailLogout && (
                      <button
                        type="button"
                        onClick={() => {
                          setGmailMenuOpen(false);
                          onGmailLogout();
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 transition-colors text-left mt-0.5"
                      >
                        <LogOut className="w-3.5 h-3.5 shrink-0" />
                        <span>Sign out Gmail</span>
                      </button>
                    )}
                  </div>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={onGmailLogin}
                disabled={gmailBusy}
                title="Gmail se login karein"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-sky-400/40 bg-white hover:bg-zinc-50 dark:bg-[#0D1624] dark:hover:bg-sky-500/15 text-xs font-medium text-zinc-800 dark:text-sky-100 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 shadow-xs"
              >
                {gmailBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500 shrink-0" />
                ) : (
                  <GoogleGIcon className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>Gmail Login</span>
              </button>
            )}
          </div>
        )}

        {onToggleOnDemandMode && (
          <button
            type="button"
            onClick={onToggleOnDemandMode}
            title={
              onDemandMode
                ? 'On-Demand Mode ON: Jarvis apne aap disturb nahi karega. Tap karke Hands-Free ON karein.'
                : 'Hands-Free Mode ON: Tap karke Quiet / On-Demand Mode ON karein.'
            }
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-display font-medium tracking-wide transition-colors whitespace-nowrap shrink-0 ${
              onDemandMode
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                : 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20'
            }`}
          >
            {onDemandMode ? (
              <BellOff className="w-3.5 h-3.5" />
            ) : (
              <Mic className="w-3.5 h-3.5" />
            )}
            <span>{onDemandMode ? 'Quiet' : 'Hands-Free'}</span>
          </button>
        )}
        {isLockEnabled && onLockNow && (
          <button
            type="button"
            onClick={onLockNow}
            title="Lock Jarvis Now"
            aria-label="Lock Jarvis Now"
            className="flex items-center gap-1 px-2 py-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-200 transition-colors shrink-0"
          >
            <Lock className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={onNewChat}
          className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-sky-500/30 bg-white dark:bg-sky-500/10 hover:bg-zinc-50 dark:hover:bg-sky-500/20 text-xs font-display font-medium tracking-wide text-zinc-800 dark:text-sky-200 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">New Thread</span>
        </button>
      </div>
    </header>
  );
}

export function BottomNavTabs({
  activeView,
  onChangeView,
  openTasksCount,
  memoryCount,
}: BottomNavTabsProps) {
  return (
    <div className="px-2 sm:px-6 py-1.5 border-t border-zinc-200 dark:border-sky-500/20 bg-white/90 dark:bg-[#060B14]/95 backdrop-blur-md shrink-0 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
      <nav
        aria-label="Workspace views"
        className="flex items-center justify-start sm:justify-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-[#09101B] border border-zinc-200/70 dark:border-sky-500/20 min-w-0 w-full overflow-x-auto"
      >
        <button
          type="button"
          onClick={() => onChangeView('chat')}
          className={`px-2.5 sm:px-3 py-1 text-xs font-display font-medium tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeView === 'chat'
              ? 'bg-white dark:bg-sky-500/15 text-zinc-900 dark:text-sky-300 dark:border dark:border-sky-400/30 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
          }`}
        >
          Chat
        </button>
        <button
          type="button"
          onClick={() => onChangeView('voice')}
          className={`px-2.5 sm:px-3 py-1 text-xs font-display font-medium tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeView === 'voice'
              ? 'bg-white dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 dark:border dark:border-sky-400/30 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
          }`}
        >
          Voice
        </button>
        <button
          type="button"
          onClick={() => onChangeView('music')}
          className={`px-2.5 sm:px-3 py-1 text-xs font-display font-medium tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeView === 'music'
              ? 'bg-white dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 dark:border dark:border-sky-400/30 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
          }`}
        >
          Music
        </button>
        <button
          type="button"
          onClick={() => onChangeView('videos')}
          className={`px-2.5 sm:px-3 py-1 text-xs font-display font-medium tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeView === 'videos'
              ? 'bg-white dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 dark:border dark:border-sky-400/30 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
          }`}
        >
          Videos
        </button>
        <button
          type="button"
          onClick={() => onChangeView('vision')}
          className={`px-2.5 sm:px-3 py-1 text-xs font-display font-medium tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeView === 'vision'
              ? 'bg-white dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 dark:border dark:border-sky-400/30 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
          }`}
        >
          Vision
        </button>
        <button
          type="button"
          onClick={() => onChangeView('location')}
          className={`px-2.5 sm:px-3 py-1 text-xs font-display font-medium tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeView === 'location'
              ? 'bg-white dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 dark:border dark:border-sky-400/30 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
          }`}
        >
          Location
        </button>
        <button
          type="button"
          onClick={() => onChangeView('home')}
          className={`px-2.5 sm:px-3 py-1 text-xs font-display font-medium tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeView === 'home'
              ? 'bg-white dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 dark:border dark:border-sky-400/30 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
          }`}
        >
          Home
        </button>
        <button
          type="button"
          onClick={() => onChangeView('apps')}
          className={`px-2.5 sm:px-3 py-1 text-xs font-display font-medium tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeView === 'apps'
              ? 'bg-white dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 dark:border dark:border-sky-400/30 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
          }`}
        >
          Apps
        </button>
        <button
          type="button"
          onClick={() => onChangeView('calls')}
          className={`px-2.5 sm:px-3 py-1 text-xs font-display font-medium tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeView === 'calls'
              ? 'bg-white dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 dark:border dark:border-sky-400/30 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
          }`}
        >
          Calls
        </button>
        <button
          type="button"
          onClick={() => onChangeView('google')}
          className={`px-2.5 sm:px-3 py-1 text-xs font-display font-medium tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeView === 'google'
              ? 'bg-white dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 dark:border dark:border-sky-400/30 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
          }`}
        >
          Google
        </button>
        <button
          type="button"
          onClick={() => onChangeView('workspace')}
          className={`px-2.5 sm:px-3 py-1 text-xs font-display font-medium tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
            activeView === 'workspace'
              ? 'bg-white dark:bg-sky-500/15 text-zinc-900 dark:text-sky-300 dark:border dark:border-sky-400/30 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
          }`}
        >
          Tasks{openTasksCount > 0 ? ` · ${openTasksCount}` : ''}
        </button>
        <button
          type="button"
          onClick={() => onChangeView('memory')}
          className={`px-2.5 sm:px-3 py-1 text-xs font-display font-medium tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
            activeView === 'memory'
              ? 'bg-white dark:bg-sky-500/15 text-zinc-900 dark:text-sky-300 dark:border dark:border-sky-400/30 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
          }`}
        >
          Memory{memoryCount > 0 ? ` · ${memoryCount}` : ''}
        </button>
        <button
          type="button"
          onClick={() => onChangeView('hub')}
          className={`px-2.5 sm:px-3 py-1 text-xs font-display font-medium tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeView === 'hub'
              ? 'bg-white dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 dark:border dark:border-sky-400/30 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
          }`}
        >
          Hub
        </button>
        <button
          type="button"
          onClick={() => onChangeView('hisab')}
          className={`px-2.5 sm:px-3 py-1 text-xs font-display font-medium tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeView === 'hisab'
              ? 'bg-white dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 dark:border dark:border-sky-400/30 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
          }`}
        >
          Hisab
        </button>
        <button
          type="button"
          onClick={() => onChangeView('docs')}
          className={`px-2.5 sm:px-3 py-1 text-xs font-display font-medium tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeView === 'docs'
              ? 'bg-white dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 dark:border dark:border-sky-400/30 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
          }`}
        >
          Docs
        </button>
        <button
          type="button"
          onClick={() => onChangeView('life')}
          className={`px-2.5 sm:px-3 py-1 text-xs font-display font-medium tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeView === 'life'
              ? 'bg-white dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 dark:border dark:border-sky-400/30 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
          }`}
        >
          Life
        </button>
        <button
          type="button"
          onClick={() => onChangeView('contractor')}
          className={`px-2.5 sm:px-3 py-1 text-xs font-display font-medium tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeView === 'contractor'
              ? 'bg-white dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 dark:border dark:border-sky-400/30 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
          }`}
        >
          Sites
        </button>
        <button
          type="button"
          onClick={() => onChangeView('tools')}
          className={`px-2.5 sm:px-3 py-1 text-xs font-display font-medium tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeView === 'tools'
              ? 'bg-white dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 dark:border dark:border-sky-400/30 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
          }`}
        >
          Tools
        </button>
        <button
          type="button"
          onClick={() => onChangeView('permissions')}
          className={`px-2.5 sm:px-3 py-1 text-xs font-display font-medium tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeView === 'permissions'
              ? 'bg-white dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 dark:border dark:border-sky-400/30 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
          }`}
        >
          Security
        </button>
      </nav>
    </div>
  );
}
