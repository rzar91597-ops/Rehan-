import React, { useState } from 'react';
import {
  Plus,
  Search,
  Trash2,
  Sun,
  Moon,
  MessageSquare,
  X,
} from 'lucide-react';
import { PWAInstallButton } from './PWAStatus';
import { JarvisCore } from './JarvisCore';
import type { Conversation, UserProfile, ViewMode } from '../types/assistant';

interface SidebarProps {
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: string) => void;
  onClearAllConversations?: () => void;
  profile: UserProfile;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenProfile: () => void;
  activeView: ViewMode;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const JARVIS_EMBLEM = '/assets/aistudio/file_00000000360c9211a8480525559cfe49__1__decfccab.png';
const USER_AVATAR = '/src/assets/images/user_profile_avatar_1796135792556.jpg';

function formatRelativeTime(ts: number): string {
  const diffMs = Date.now() - ts;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function Sidebar({
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
  onClearAllConversations,
  profile,
  theme,
  onToggleTheme,
  onOpenProfile,
  activeView,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [avatarError, setAvatarError] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const filteredConversations = conversations.filter((conv) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      conv.title.toLowerCase().includes(q) ||
      conv.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  });

  const assistantName = profile.assistantName?.trim() || 'Jarvis';
  const userName = profile.userName?.trim() || profile.addressAs?.trim() || 'Sir';

  const sidebarContent = (
    <aside className="flex flex-col h-full w-64 bg-zinc-100/90 dark:bg-[#060C16]/95 border-r border-zinc-200 dark:border-sky-500/20 select-none backdrop-blur-md">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-4 h-14 border-b border-zinc-200/80 dark:border-sky-500/20 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {logoError ? (
            <JarvisCore size="xs" active label={assistantName} />
          ) : (
            <div className="w-8 h-8 rounded-lg overflow-hidden border border-sky-400/40 bg-[#020A14] shadow-[0_0_12px_rgba(34,211,238,0.22)] shrink-0">
              <img
                src={JARVIS_EMBLEM}
                alt={`${assistantName} logo`}
                onError={() => setLogoError(true)}
                className="w-full h-full object-cover object-[50%_18%]"
              />
            </div>
          )}
          <span className="font-display font-bold text-base tracking-wider text-zinc-900 dark:text-sky-100 truncate">
            {assistantName}
          </span>
        </div>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="lg:hidden p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* New Chat + Search */}
      <div className="p-3 space-y-2.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>New Chat</span>
        </button>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chats..."
            aria-label="Search conversations"
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
          />
        </div>
      </div>

      {/* Conversations List */}
      <div className="flex-1 overflow-y-auto px-2 py-1 space-y-0.5">
        <div className="px-2 py-1.5 flex items-center justify-between gap-2 text-[11px] font-medium text-zinc-500 dark:text-sky-400/70">
          <span>Recent Conversations</span>
          {onClearAllConversations && conversations.length > 0 && (
            confirmClearAll ? (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onClearAllConversations();
                    setConfirmClearAll(false);
                  }}
                  className="text-red-600 dark:text-red-400 hover:underline font-semibold whitespace-nowrap shrink-0"
                >
                  Confirm
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1 text-zinc-500 hover:text-red-600 dark:hover:text-red-400 transition-colors whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3 h-3" />
                <span>Clear All</span>
              </button>
            )
          )}
        </div>

        {filteredConversations.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
            {searchQuery.trim()
              ? 'No matching conversations found.'
              : 'Your conversations will appear here.'}
          </div>
        ) : (
          filteredConversations.map((conv) => {
            const isActive =
              activeView === 'chat' && conv.id === activeConversationId;
            return (
              <div
                key={conv.id}
                className={`group flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm transition-colors ${
                  isActive
                    ? 'bg-white dark:bg-sky-500/12 text-zinc-900 dark:text-sky-100 border border-zinc-200/80 dark:border-sky-400/35'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-sky-500/8 hover:text-zinc-900 dark:hover:text-sky-200 border border-transparent'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectConversation(conv.id);
                    onCloseMobile();
                  }}
                  className="flex-1 flex items-center gap-2 min-w-0 text-left focus-visible:outline-none"
                >
                  <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-60" />
                  <span className="truncate text-[13px] font-medium">
                    {conv.title}
                  </span>
                </button>
                <span className="text-[11px] text-zinc-400 tabular-nums shrink-0 lg:group-hover:hidden">
                  {formatRelativeTime(conv.updatedAt)}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteConversation(conv.id);
                  }}
                  aria-label={`Delete ${conv.title}`}
                  title={`Delete ${conv.title}`}
                  className="flex opacity-70 lg:opacity-0 lg:group-hover:opacity-100 focus-visible:opacity-100 p-1 rounded text-zinc-400 hover:text-red-600 dark:hover:text-red-400 transition-opacity shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* PWA Install Prompt */}
      <div className="px-3 pb-2 shrink-0">
        <PWAInstallButton />
      </div>

      {/* Bottom Profile & Theme Bar */}
      <div className="p-3 border-t border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            onOpenProfile();
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 min-w-0 flex-1 p-1.5 rounded-lg hover:bg-zinc-200/60 dark:hover:bg-zinc-800/60 transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        >
          <div className="w-8 h-8 rounded-full overflow-hidden border border-zinc-200 dark:border-zinc-700 bg-zinc-200 dark:bg-zinc-800 shrink-0 flex items-center justify-center">
            {!avatarError ? (
              <img
                src={USER_AVATAR}
                alt={userName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                {userName.charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
              {userName}
            </div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
              Persona & Memory
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0F14] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
        </button>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop Static Sidebar */}
      <div className="hidden lg:block h-full shrink-0">{sidebarContent}</div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
