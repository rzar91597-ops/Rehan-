import React from 'react';
import { BellOff, Menu, Mic, Plus } from 'lucide-react';
import type { ViewMode } from '../types/assistant';
import { PWAInstallButton } from './PWAStatus';

interface HeaderProps {
  contextTitle: string;
  onNewChat: () => void;
  onOpenMobileSidebar: () => void;
  onDemandMode?: boolean;
  onToggleOnDemandMode?: () => void;
}

interface BottomNavTabsProps {
  activeView: ViewMode;
  onChangeView: (view: ViewMode) => void;
  openTasksCount: number;
  memoryCount: number;
}

const JARVIS_LOGO_SRC =
  '/assets/aistudio/file_00000000360c9211a8480525559cfe49__1__decfccab.png';

export function Header({
  contextTitle,
  onNewChat,
  onOpenMobileSidebar,
  onDemandMode = true,
  onToggleOnDemandMode,
}: HeaderProps) {
  return (
    <header className="h-12 px-4 sm:px-6 border-b border-zinc-200 dark:border-sky-500/20 bg-white/85 dark:bg-[#060B14]/90 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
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
