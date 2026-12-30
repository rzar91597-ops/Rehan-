import React, { useEffect, useState } from 'react';
import {
  Activity,
  BrainCircuit,
  Car,
  CloudRain,
  Gamepad2,
  Gauge,
  Headphones,
  HeartHandshake,
  KeyRound,
  Lock,
  MoonStar,
  ShieldAlert,
  ShoppingCart,
  TrainFront,
  Wand2,
  Wrench,
} from 'lucide-react';
import type {
  CallLogItem,
  ContactItem,
  LocationSnapshot,
  OwnerVoicePrint,
  ToolsSubTab,
} from '../types/assistant';
import { SosPanel } from './tools/SosPanel';
import { PocketToolsPanel } from './tools/PocketToolsPanel';
import { ShopWarrantyPanel } from './tools/ShopWarrantyPanel';
import { MoodDiaryPanel } from './tools/MoodDiaryPanel';
import { FunZonePanel } from './tools/FunZonePanel';
import { NamazQiblaPanel } from './tools/NamazQiblaPanel';
import { TravelRatesPanel } from './tools/TravelRatesPanel';
import { HealthFitnessPanel } from './tools/HealthFitnessPanel';
import { WeatherPanel } from './tools/WeatherPanel';
import { VehicleLogPanel } from './tools/VehicleLogPanel';
import { DriveHudPanel } from './tools/DriveHudPanel';
import { SmartAiHubPanel } from './tools/SmartAiHubPanel';
import { DailyMemoryPanel } from './tools/DailyMemoryPanel';
import { SoundsAndReaderPanel } from './tools/SoundsAndReaderPanel';
import { AiCreatorStudioPanel } from './tools/AiCreatorStudioPanel';
import { PrivacyVaultPanel } from './tools/PrivacyVaultPanel';
import { OfflineReadyPill } from './PWAStatus';
import type { SecurityLockConfig } from '../lib/securityLock';

interface ToolsViewProps {
  currentLocation: LocationSnapshot | null;
  contacts?: ContactItem[];
  callLogs?: CallLogItem[];
  onRefreshLocation: () => void;
  userName?: string;
  onSpeak: (text: string) => void;
  onSendToChat: (prompt: string) => void;
  onAddAlarm?: (label: string, timeHHMM: string) => void;
  studioRequest?: {
    mode: 'photo' | 'video' | 'website' | 'app' | 'github';
    prompt: string;
    token: number;
  } | null;
  securityConfig?: SecurityLockConfig;
  activeMasterPin?: string;
  decoyMode?: boolean;
  ownerVoicePrint?: OwnerVoicePrint | null;
  onSaveOwnerVoicePrint?: (vp: OwnerVoicePrint) => void;
  onUpdateSecurityConfig?: (next: SecurityLockConfig) => void;
  onSetActiveMasterPin?: (pin: string) => void;
  onLockNow?: () => void;
}

const SUB_TABS: {
  id: ToolsSubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'studio', label: 'AI Studio (Free)', icon: Wand2 },
  { id: 'privacy', label: 'Privacy & Lock', icon: Lock },
  { id: 'pocket', label: 'Pocket Tools', icon: Wrench },
  { id: 'smart', label: 'Smart AI Hub', icon: BrainCircuit },
  { id: 'daily', label: 'Memory & Life', icon: KeyRound },
  { id: 'drive', label: 'Drive & HUD', icon: Gauge },
  { id: 'focus', label: 'Sounds & Wheel', icon: Headphones },
  { id: 'weather', label: 'Weather & Rain', icon: CloudRain },
  { id: 'vehicle', label: 'Vehicle Log', icon: Car },
  { id: 'namaz', label: 'Namaz & Qibla', icon: MoonStar },
  { id: 'travel', label: 'Train & Rates', icon: TrainFront },
  { id: 'health', label: 'Health & Steps', icon: Activity },
  { id: 'sos', label: 'SOS & Health ID', icon: ShieldAlert },
  { id: 'shop', label: 'Bazar & Warranty', icon: ShoppingCart },
  { id: 'mood', label: 'Mood Diary', icon: HeartHandshake },
  { id: 'fun', label: 'Fun Zone', icon: Gamepad2 },
];

export function ToolsView({
  currentLocation,
  contacts = [],
  callLogs = [],
  onRefreshLocation,
  userName,
  onSpeak,
  onSendToChat,
  onAddAlarm,
  studioRequest,
  securityConfig,
  activeMasterPin = '',
  decoyMode = false,
  ownerVoicePrint,
  onSaveOwnerVoicePrint,
  onUpdateSecurityConfig,
  onSetActiveMasterPin,
  onLockNow,
}: ToolsViewProps) {
  const [activeTab, setActiveTab] = useState<ToolsSubTab>(
    studioRequest ? 'studio' : 'studio'
  );

  useEffect(() => {
    if (studioRequest) {
      setActiveTab('studio');
    }
  }, [studioRequest]);

  return (
    <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 sm:py-5">
      <div className="max-w-5xl mx-auto space-y-4 pb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg text-zinc-900 dark:text-sky-100 tracking-wide">
              All-in-One Free Toolkit
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              100% free & offline-friendly — Namaz & Qibla, Train/PNR & Gold-Petrol Rates, Health & Steps, QR, PDF, EMI/GST, SOS Alert, Bazar, Warranty, Mood Graph & Games.
            </p>
          </div>
          <div className="shrink-0">
            <OfflineReadyPill />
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

        {activeTab === 'studio' && (
          <AiCreatorStudioPanel studioRequest={studioRequest} />
        )}
        {activeTab === 'privacy' &&
          securityConfig &&
          onUpdateSecurityConfig &&
          onSetActiveMasterPin &&
          onLockNow && (
            <PrivacyVaultPanel
              config={securityConfig}
              activeMasterPin={activeMasterPin}
              decoyMode={decoyMode}
              ownerVoicePrint={ownerVoicePrint}
              onSaveOwnerVoicePrint={onSaveOwnerVoicePrint}
              onUpdateConfig={onUpdateSecurityConfig}
              onSetActiveMasterPin={onSetActiveMasterPin}
              onLockNow={onLockNow}
            />
          )}
        {activeTab === 'smart' && <SmartAiHubPanel onSpeak={onSpeak} />}
        {activeTab === 'daily' && (
          <DailyMemoryPanel
            contacts={contacts}
            callLogs={callLogs}
            currentLocation={currentLocation}
            onSpeak={onSpeak}
          />
        )}
        {activeTab === 'drive' && <DriveHudPanel />}
        {activeTab === 'focus' && <SoundsAndReaderPanel />}
        {activeTab === 'weather' && (
          <WeatherPanel
            currentLocation={currentLocation}
            onRefreshLocation={onRefreshLocation}
          />
        )}
        {activeTab === 'vehicle' && <VehicleLogPanel />}
        {activeTab === 'namaz' && (
          <NamazQiblaPanel
            currentLocation={currentLocation}
            onRefreshLocation={onRefreshLocation}
            onAddAlarm={onAddAlarm}
            onSpeak={onSpeak}
          />
        )}
        {activeTab === 'travel' && <TravelRatesPanel />}
        {activeTab === 'health' && <HealthFitnessPanel onAddAlarm={onAddAlarm} />}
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
