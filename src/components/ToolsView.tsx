import React, { useState } from 'react';
import {
  Gamepad2,
  HeartHandshake,
  ShieldAlert,
  ShoppingCart,
  Wrench,
} from 'lucide-react';
import type { LocationSnapshot, ToolsSubTab } from '../types/assistant';
import { SosPanel } from './tools/SosPanel';
import { PocketToolsPanel } from './tools/PocketToolsPanel';
import { ShopWarrantyPanel } from './tools/ShopWarrantyPanel';
import { MoodDiaryPanel } from './tools/MoodDiaryPanel';
import { FunZonePanel } from './tools/FunZonePanel';

interface ToolsViewProps {
  currentLocation: LocationSnapshot | null;
  onRefreshLocation: () => void;
  userName?: string;
  onSpeak: (text: string) => void;
  onSendToChat: (prompt: string) => void;
}

const SUB_TABS: {
  id: ToolsSubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'pocket', label: 'Pocket Tools', icon: Wrench },
  { id: 'sos', label: 'SOS & Health ID', icon: ShieldAlert },
  { id: 'shop', label: 'Bazar & Warranty', icon: ShoppingCart },
  { id: 'mood', label: 'Mood Diary', icon: HeartHandshake },
  { id: 'fun', label: 'Fun Zone', icon: Gamepad2 },
];

export function ToolsView({
  currentLocation,
  onRefreshLocation,
  userName,
  onSpeak,
  onSendToChat,
}: ToolsViewProps) {
  const [activeTab, setActiveTab] = useState<ToolsSubTab>('pocket');

  return (
    <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 sm:py-5">
      <div className="max-w-5xl mx-auto space-y-4 pb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg text-zinc-900 dark:text-sky-100 tracking-wide">
              All-in-One Free Toolkit
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              100% free & offline-friendly — QR, PDF, EMI/GST, SOS Alert, Bazar List, Warranty Locker, Mood Graph & Games.
            </p>
          </div>
        </div>

        {/* Sub-tab bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {SUB_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const isSos = tab.id === 'sos';
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-display font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? isSos
                      ? 'border-rose-500/50 bg-rose-500/15 text-rose-700 dark:text-rose-200'
                      : 'border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-200'
                    : 'border-zinc-200 dark:border-sky-500/15 bg-white dark:bg-[#09101B] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {activeTab === 'sos' && (
          <SosPanel
            currentLocation={currentLocation}
            onRefreshLocation={onRefreshLocation}
            userName={userName}
          />
        )}
        {activeTab === 'pocket' && <PocketToolsPanel />}
        {activeTab === 'shop' && <ShopWarrantyPanel />}
        {activeTab === 'mood' && <MoodDiaryPanel onSendToChat={onSendToChat} />}
        {activeTab === 'fun' && <FunZonePanel onSpeak={onSpeak} />}
      </div>
    </div>
  );
}
