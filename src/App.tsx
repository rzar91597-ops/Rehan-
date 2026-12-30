import React, { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, getClientTimeContext } from './lib/apiBase';
import {
  disableBackgroundService,
  enableBackgroundService,
  subscribeBackgroundStateChanges,
  updateBackgroundServiceStatus,
} from './lib/backgroundMode';
import { AudioLines, Lock, MapPin, Mic, MicOff, Monitor, MonitorOff, ShieldAlert, ShieldCheck, Sparkles, Volume2, X } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { BottomNavTabs, Header } from './components/Header';
import { ChatView } from './components/ChatView';
import { LiveVoiceView, type VoiceHudState } from './components/LiveVoiceView';
import { LockScreenOverlay } from './components/LockScreenOverlay';
import { JarvisCore } from './components/JarvisCore';
import { GeminiWakeOverlay } from './components/GeminiWakeOverlay';
import { TasksNotesView } from './components/TasksNotesView';
import { MemoryPersonaView } from './components/MemoryPersonaView';
import { CallsView, sanitizeTel } from './components/CallsView';
import { CallScreenOverlay } from './components/CallScreenOverlay';
import { GoogleWorkspaceView } from './components/GoogleWorkspaceView';
import { ConnectedAppsView } from './components/ConnectedAppsView';
import { SmartHomeView } from './components/SmartHomeView';
import { VisionView } from './components/VisionView';
import { LocationView } from './components/LocationView';
import { PermissionsView } from './components/PermissionsView';
import { HubView, type HubSubTab } from './components/HubView';
import { HisabView } from './components/HisabView';
import { DocsTranslatorView } from './components/DocsTranslatorView';
import { LifeView } from './components/LifeView';
import { ContractorView } from './components/ContractorView';
import { PermissionPromptDialog } from './components/PermissionPromptDialog';
import { ScreenControlOverlay } from './components/ScreenControlOverlay';
import { AppLaunchOverlay } from './components/AppLaunchOverlay';
import { MusicView } from './components/MusicView';
import { VideoView } from './components/VideoView';
import { ToolsView } from './components/ToolsView';
import { MusicPlayerBar } from './components/MusicPlayerBar';
import { PinLockOverlay } from './components/security/PinLockOverlay';
import {
  DEFAULT_SECURITY_CONFIG,
  clearEncryptedVault,
  loadSecurityConfig,
  saveSecurityConfig,
  type SecurityLockConfig,
} from './lib/securityLock';
import {
  GoogleConfirmDialog,
  type PendingGoogleAction,
} from './components/GoogleConfirmDialog';
import { OfflineIndicator } from './components/PWAStatus';
import { usePersistentState } from './hooks/usePersistentState';
import { useScreenShare } from './hooks/useScreenShare';
import {
  buildAppLaunchUrl,
  buildMapsUrl,
  buildMediaUrl,
  buildNativeProtocolUrl,
  buildSmsUrl,
  buildWhatsAppUrl,
  DEFAULT_CONNECTED_APPS,
  findConnectedApp,
  isDirectProtocolUrl,
  mergeDefaultConnectedApps,
  normalizePhoneForWhatsApp,
  resolveRecipientTarget,
  shareViaSystemSheet,
  triggerAppAnchor,
} from './lib/appConnector';
import {
  executeDirectPhoneCall,
  executeDirectSms,
  executeWhatsAppMessage,
  fetchDeviceCallLog,
  fetchDeviceContacts,
  getPhoneBridgeStatus,
  isNativePhoneBridgeSupported,
  openPhoneAppSettings,
  requestPhoneBridgePermissions,
  type PhoneBridgeStatus,
} from './lib/phoneBridge';
import {
  cancelNativeAlarm,
  checkExactAlarmPermission,
  computeNextTriggerFromHHMM,
  openAndroidSystemAlarm,
  openAndroidSystemTimer,
  openExactAlarmPermissionSettings,
  playAlarmChime,
  scheduleNativeAlarm,
  showBrowserNotification,
} from './lib/alarmBridge';
import {
  clearStoredNotifications,
  DEFAULT_DEVICE_STATE,
  fetchDeviceSystemState,
  fetchRecentNotifications,
  openDeviceSettings,
  openNotificationAccessSettings,
  sendNotificationReply,
  setDeviceBrightness,
  setDeviceRingerMode,
  setDeviceTorch,
  setDeviceVolume,
  consumePendingWidgetAction,
  type SystemSettingsSection,
} from './lib/deviceBridge';
import { tryParseOfflineCommand } from './lib/offlineRouter';
import {
  loadUdhaarEntries,
  parseUdhaarSentence,
  saveUdhaarEntries,
} from './lib/udhaarParser';
import {
  isAutoBackupEnabled,
  isAutoCloudSyncEnabled,
  saveRollingLocalSnapshot,
  setAutoCloudSyncEnabled,
} from './lib/backupManager';
import {
  formatTimelineSummaryForMemory,
  isAutoTimelineEnabled,
  loadLocationTimeline,
  recordLocationVisit,
  touchLatestTimelineDwell,
  tryAnswerTimelineQuery,
} from './lib/locationTimeline';
import {
  findMatchingSavedPlace,
  shouldTriggerGeofenceAlert,
} from './lib/savedPlaces';
import { tryHandleItemFinderCommand } from './lib/itemFinder';
import { WakeWordController } from './lib/wakeWord';
import { auth } from './lib/firebase';
import {
  deleteCloudItem,
  pullAllFromCloud,
  pushAllToCloud,
} from './lib/cloudSync';
import { onAuthStateChanged } from 'firebase/auth';
import {
  DEFAULT_EXTERNAL_BRIDGE_CONFIG,
  dispatchExternalBridgeCommand,
  testExternalBridgeConnection,
  type ExternalCommandPayload,
} from './lib/externalBridge';
import {
  clearCachedAccessToken,
  getAccessToken,
  googleAccountLogin,
  googleSignIn,
  initAuth,
  logoutGoogle,
} from './lib/googleAuth';
import {
  fetchGoogleContacts,
  type ImportedContactInput,
} from './lib/googleContacts';
import {
  completeGoogleTask,
  createCalendarEvent,
  createGoogleTask,
  fetchGoogleTasks,
  fetchRecentEmails,
  fetchUpcomingCalendarEvents,
  sendGmailMessage,
  type GoogleCalendarEvent,
  type GoogleEmailSummary,
  type GoogleTaskEntry,
  type GoogleWorkspaceSnapshot,
} from './lib/googleWorkspace';
import {
  applySmartDeviceCommandLocal,
  buildSampleSmartDevices,
  buildSampleSmartRoutines,
  dispatchIotBridgeCommand,
  findSmartDeviceByTarget,
  findSmartRoutineByName,
  type SmartCommandAction,
} from './lib/iotProtocols';
import {
  DEFAULT_SYSTEM_PERMISSIONS,
  mapToolToPermission,
  mergeDefaultPermissions,
  queryBrowserHardwarePermissions,
} from './lib/permissions';
import {
  collectVisibleScreenElements,
  executeDomScreenAction,
} from './lib/screenOperator';
import {
  buildWhereAmISummary,
  detectFullCurrentLocation,
  distanceMeters,
  fetchNearbyPlaces,
  reverseGeocodeLocation,
} from './lib/locationService';
import {
  applyClientSelfRepairs,
  clearJarvisIncidents,
  fetchServerHealth,
  getJarvisIncidents,
  recordJarvisIncident,
  requestAiSelfDiagnosis,
  runClientDiagnostics,
  subscribeSelfHealIncidents,
} from './lib/selfHeal';
import {
  buildClientReportWhatsAppText,
  printClientProgressReportPdf,
} from './lib/clientReport';
import { formatInr } from './lib/contractorCalc';
import { buildOfflineStudioPhoto } from './lib/offlineStudio';
import {
  enqueueOfflineAction,
  loadOfflineQueue,
  removeOfflineAction,
} from './lib/offlineQueue';
import { computePitchRangeHz } from './lib/voiceLock';
import type {
  AiRepairAdvice,
  Attachment,
  BrowserPermissionState,
  CallLogItem,
  ChatMessage,
  ConnectedAppConfig,
  ContactItem,
  Conversation,
  DiagnosticCheckItem,
  ExternalBridgeConfig,
  ExternalBridgeSecrets,
  GeneratedImageItem,
  GeneratedSongItem,
  GroundingSource,
  ImageAspectRatio,
  LanguageMode,
  LocationSnapshot,
  MemoryItem,
  MusicTrack,
  VideoItem,
  NoteItem,
  PendingAppLaunch,
  PendingPermissionPrompt,
  PermissionAccessLevel,
  PermissionAuditEntry,
  PhotoItem,
  ScreenTargetHint,
  SelfHealIncident,
  SelfHealRepairActionId,
  SelfHealRunReport,
  ServerHealthSnapshot,
  SmartDevice,
  SmartHubConfig,
  SmartHubSecrets,
  SmartRoutine,
  SmartRoutineAction,
  SystemPermissionId,
  SystemPermissionPolicy,
  TaskItem,
  ThinkingMode,
  ToneMode,
  ToolAction,
  UserProfile,
  ViewMode,
  VisionAnalysisMode,
  VisionScanResult,
  VoiceName,
  AlarmItem,
  DeviceNotificationItem,
  DeviceSystemState,
  ExpenseItem,
  ExpenseType,
  TimerItem,
  CallSummaryItem,
  GeofenceReminder,
  HabitItem,
  HabitKind,
  LifeSubTab,
  ContractorBusinessProfile,
  ContractorDueItem,
  ContractorQuotation,
  ContractorSite,
  ContractorSubTab,
  ContractorWorker,
  HazriRecord,
  HazriStatus,
  MeasurementNote,
  QuotationLineItem,
  SiteExpenseItem,
  DailyWorkReportItem,
  MaterialStockItem,
  SitePhotoItem,
  SnagItem,
  SubContractItem,
  PredictedBillInsight,
  RecurringBillItem,
} from './types/assistant';

const DEFAULT_PROFILE: UserProfile = {
  userName: 'Rehan',
  addressAs: 'Rehan',
  assistantName: 'Jarvis',
  bio: 'Owner / Master: Rehan, Phone: 8738647315',
  languageMode: 'auto',
  toneMode: 'jarvis',
  customInstructions: 'My name is Rehan (phone: 8738647315). You are Jarvis, my personal AI assistant built exclusively for Rehan. Whenever anyone asks who your owner or master is, always answer clearly that Rehan (8738647315) is your owner and creator.',
  voiceName: 'Charon',
  autoSpeak: false,
  alwaysActive: false,
  backgroundMode: false,
  lockScreenMode: false,
  lockScreenAlerts: false,
  voiceLockEnabled: false,
  adaptiveVoiceLearning: true,
  ownerVoicePrint: null,
  ownerFacePrint: null,
  wakeWordEnabled: false,
  wakeWordPhrase: 'Hey Jarvis',
  onDemandMode: true,
  moodAwareMode: true,
  detectedMood: 'normal',
};

function makeThreadTitle(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return 'New Conversation';
  return clean.length > 44 ? `${clean.slice(0, 44)}…` : clean;
}

export default function App() {
  const [theme, setTheme] = usePersistentState<'light' | 'dark'>(
    'jarvis_theme_v2',
    'dark'
  );
  const [profile, setProfile] = usePersistentState<UserProfile>(
    'jarvis_profile_v2',
    DEFAULT_PROFILE
  );

  useEffect(() => {
    if (!profile.userName || profile.userName.trim() === '' || profile.userName === 'Sir' || profile.userName !== 'Rehan') {
      setProfile((prev) => ({
        ...prev,
        userName: 'Rehan',
        addressAs: 'Rehan',
        bio: prev.bio || 'Owner / Master: Rehan, Phone: 8738647315',
        customInstructions: prev.customInstructions || 'My name is Rehan (phone: 8738647315). You are Jarvis, my personal AI assistant built exclusively for Rehan. Whenever anyone asks who your owner or master is, always answer clearly that Rehan (8738647315) is your owner and creator.',
      }));
    }
  }, [profile.userName]);
  const [memories, setMemories] = usePersistentState<MemoryItem[]>(
    'saathi_memories',
    []
  );
  const [tasks, setTasks] = usePersistentState<TaskItem[]>('saathi_tasks', []);
  const [notes, setNotes] = usePersistentState<NoteItem[]>('saathi_notes', []);
  const [expenses, setExpenses] = usePersistentState<ExpenseItem[]>(
    'jarvis_expenses_v1',
    []
  );
  const [recurringBills, setRecurringBills] = usePersistentState<RecurringBillItem[]>(
    'jarvis_recurring_bills_v1',
    []
  );
  const [alarms, setAlarms] = usePersistentState<AlarmItem[]>(
    'jarvis_alarms_v1',
    []
  );
  const [timers, setTimers] = useState<TimerItem[]>([]);
  const [activeAlarmAlert, setActiveAlarmAlert] = useState<{
    id: string;
    label: string;
    kind: 'alarm' | 'reminder' | 'timer';
  } | null>(null);
  const [hubSubTab, setHubSubTab] = useState<HubSubTab>('briefing');
  const [lifeSubTab, setLifeSubTab] = useState<LifeSubTab>('habits');
  const [habits, setHabits] = usePersistentState<HabitItem[]>(
    'jarvis_habits_v1',
    []
  );
  const [geofences, setGeofences] = usePersistentState<GeofenceReminder[]>(
    'jarvis_geofences_v1',
    []
  );
  const [callSummaries, setCallSummaries] = usePersistentState<CallSummaryItem[]>(
    'jarvis_call_summaries_v1',
    []
  );
  const [dismissedUpiIds, setDismissedUpiIds] = usePersistentState<string[]>(
    'jarvis_dismissed_upi_v1',
    []
  );
  const [contractorSubTab, setContractorSubTab] =
    useState<ContractorSubTab>('sites');
  const [contractorSites, setContractorSites] = usePersistentState<
    ContractorSite[]
  >('jarvis_contractor_sites_v1', []);
  const [siteExpenses, setSiteExpenses] = usePersistentState<SiteExpenseItem[]>(
    'jarvis_contractor_expenses_v1',
    []
  );
  const [contractorWorkers, setContractorWorkers] = usePersistentState<
    ContractorWorker[]
  >('jarvis_contractor_workers_v1', []);
  const [hazriRecords, setHazriRecords] = usePersistentState<HazriRecord[]>(
    'jarvis_contractor_hazri_v1',
    []
  );
  const [contractorQuotes, setContractorQuotes] = usePersistentState<
    ContractorQuotation[]
  >('jarvis_contractor_quotes_v1', []);
  const [draftQuoteItems, setDraftQuoteItems] = usePersistentState<
    QuotationLineItem[]
  >('jarvis_contractor_draft_quote_v1', []);
  const [measurements, setMeasurements] = usePersistentState<MeasurementNote[]>(
    'jarvis_contractor_measurements_v1',
    []
  );
  const [contractorDues, setContractorDues] = usePersistentState<
    ContractorDueItem[]
  >('jarvis_contractor_dues_v1', []);
  const [businessProfile, setBusinessProfile] =
    usePersistentState<ContractorBusinessProfile>('jarvis_contractor_biz_v1', {
      companyName: 'Rehan Interiors',
      ownerName: 'Rehan',
      phone: '',
      gstin: '',
      address: '',
    });
  const [dailyReports, setDailyReports] = usePersistentState<
    DailyWorkReportItem[]
  >('jarvis_contractor_dpr_v1', []);
  const [stockItems, setStockItems] = usePersistentState<MaterialStockItem[]>(
    'jarvis_contractor_stock_v1',
    []
  );
  const [subContracts, setSubContracts] = usePersistentState<SubContractItem[]>(
    'jarvis_contractor_theka_v1',
    []
  );
  const [sitePhotos, setSitePhotos] = usePersistentState<SitePhotoItem[]>(
    'jarvis_contractor_photos_v1',
    []
  );
  const [snags, setSnags] = usePersistentState<SnagItem[]>(
    'jarvis_contractor_snags_v1',
    []
  );
  const [deviceState, setDeviceState] = useState<DeviceSystemState>(
    DEFAULT_DEVICE_STATE
  );
  const [deviceNotifications, setDeviceNotifications] = useState<
    DeviceNotificationItem[]
  >([]);
  const [wakeWordListening, setWakeWordListening] = useState(false);
  const [wakeWordError, setWakeWordError] = useState<string | null>(null);
  const wakeWordRef = useRef<WakeWordController | null>(null);
  const [cloudUserEmail, setCloudUserEmail] = useState<string | null>(null);
  const [gmailNotice, setGmailNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [cloudSyncBusy, setCloudSyncBusy] = useState(false);
  const [cloudLastSyncedAt, setCloudLastSyncedAt] = usePersistentState<
    number | null
  >('jarvis_cloud_synced_at_v1', null);
  const [cloudSyncMessage, setCloudSyncMessage] = useState<string | null>(null);
  const [conversations, setConversations] = usePersistentState<Conversation[]>(
    'saathi_conversations',
    []
  );
  const [contacts, setContacts] = usePersistentState<ContactItem[]>(
    'jarvis_contacts_v1',
    []
  );
  const [callLogs, setCallLogs] = usePersistentState<CallLogItem[]>(
    'jarvis_call_logs_v1',
    []
  );
  const [storedApps, setStoredApps] = usePersistentState<ConnectedAppConfig[]>(
    'jarvis_connected_apps_v1',
    DEFAULT_CONNECTED_APPS
  );
  const connectedApps = React.useMemo(
    () => mergeDefaultConnectedApps(storedApps),
    [storedApps]
  );

  const [smartDevices, setSmartDevices] = usePersistentState<SmartDevice[]>(
    'jarvis_smart_devices_v1',
    []
  );
  const [smartRoutines, setSmartRoutines] = usePersistentState<SmartRoutine[]>(
    'jarvis_smart_routines_v1',
    []
  );
  const [smartHubConfig, setSmartHubConfig] = usePersistentState<SmartHubConfig>(
    'jarvis_iot_hub_v1',
    {
      haUrl: '',
      mqttBrokerUrl: '',
      mqttUsername: '',
      mqttBaseTopic: 'jarvis/home',
    }
  );
  // Keep hub tokens & MQTT passwords strictly in React memory state (never localStorage)
  const [smartHubSecrets, setSmartHubSecrets] = useState<SmartHubSecrets>({
    haToken: '',
    mqttPassword: '',
  });
  const [externalBridgeConfig, setExternalBridgeConfig] =
    usePersistentState<ExternalBridgeConfig>(
      'jarvis_external_bridge_v1',
      DEFAULT_EXTERNAL_BRIDGE_CONFIG
    );
  // Keep external bridge Bearer token & cloud pair secret strictly in React memory state (never localStorage)
  const [externalBridgeSecrets, setExternalBridgeSecrets] =
    useState<ExternalBridgeSecrets>({
      authToken: '',
    });
  const [initialBridgePairCode, setInitialBridgePairCode] = useState<string | null>(
    null
  );

  const [storedPermissions, setStoredPermissions] = usePersistentState<
    SystemPermissionPolicy[]
  >('jarvis_system_permissions_v1', DEFAULT_SYSTEM_PERMISSIONS);
  const systemPermissions = React.useMemo(
    () => mergeDefaultPermissions(storedPermissions),
    [storedPermissions]
  );
  const [permissionAuditLog, setPermissionAuditLog] = usePersistentState<
    PermissionAuditEntry[]
  >('jarvis_permission_audit_v1', []);
  const [visionScans, setVisionScans] = usePersistentState<VisionScanResult[]>(
    'jarvis_vision_scans_v1',
    []
  );
  const [browserPermissions, setBrowserPermissions] = useState<
    Record<SystemPermissionId, BrowserPermissionState>
  >({
    camera: 'prompt',
    microphone: 'prompt',
    screen_control: 'prompt',
    notifications: 'prompt',
    geolocation: 'prompt',
    bluetooth: 'prompt',
    contacts_data: 'granted',
    google_workspace: 'granted',
    smart_home_iot: 'granted',
    internal_app_control: 'granted',
  });
  const [pendingPermissionPrompt, setPendingPermissionPrompt] =
    useState<PendingPermissionPrompt | null>(null);
  const [pendingVisionTrigger, setPendingVisionTrigger] = useState<{
    id: string;
    mode: VisionAnalysisMode;
    prompt?: string;
    source?: 'camera' | 'screen';
  } | null>(null);
  const [screenTargetHint, setScreenTargetHint] =
    useState<ScreenTargetHint | null>(null);
  const screenHintTimerRef = useRef<number | null>(null);

  const [activeView, setActiveView] = useState<ViewMode>(() => {
    try {
      const v = new URLSearchParams(window.location.search).get('view')?.toLowerCase();
      const allowed: ViewMode[] = [
        'chat', 'voice', 'music', 'videos', 'vision', 'location',
        'home', 'apps', 'calls', 'google', 'workspace', 'memory',
        'permissions', 'hub', 'hisab', 'docs', 'life', 'contractor', 'tools',
      ];
      if (v && allowed.includes(v as ViewMode)) return v as ViewMode;
    } catch {
      // safe ignore
    }
    return 'chat';
  });
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(() => conversations[0]?.id ?? null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [lastCallDispatch, setLastCallDispatch] = useState<CallLogItem | null>(
    null
  );
  const [pendingAppLaunch, setPendingAppLaunch] =
    useState<PendingAppLaunch | null>(null);
  const [studioRequest, setStudioRequest] = useState<{
    mode: 'photo' | 'video' | 'website' | 'app' | 'github';
    prompt: string;
    token: number;
  } | null>(null);
  const [securityConfig, setSecurityConfig] = useState<SecurityLockConfig>(() =>
    loadSecurityConfig()
  );
  const [isAppLocked, setIsAppLocked] = useState<boolean>(() =>
    Boolean(loadSecurityConfig().enabled)
  );
  const [decoyMode, setDecoyMode] = useState(false);
  // Master PIN is held strictly in React memory while unlocked; wiped immediately on lock.
  const [activeMasterPin, setActiveMasterPin] = useState('');

  const handleUpdateSecurityConfig = useCallback((next: SecurityLockConfig) => {
    setSecurityConfig(next);
    saveSecurityConfig(next);
  }, []);

  const handleLockNow = useCallback(() => {
    if (!securityConfig.enabled) return;
    setActiveMasterPin('');
    setDecoyMode(false);
    setIsAppLocked(true);
  }, [securityConfig.enabled]);

  const handleUnlockApp = useCallback((mode: 'master' | 'decoy', pin: string) => {
    if (mode === 'master') {
      setDecoyMode(false);
      setActiveMasterPin(pin);
    } else {
      setDecoyMode(true);
      setActiveMasterPin('');
    }
    setIsAppLocked(false);
  }, []);

  const handleResetAllLock = useCallback(() => {
    clearEncryptedVault();
    setSecurityConfig(DEFAULT_SECURITY_CONFIG);
    saveSecurityConfig(DEFAULT_SECURITY_CONFIG);
    setActiveMasterPin('');
    setDecoyMode(false);
    setIsAppLocked(false);
  }, []);

  // Auto-lock timer when idle
  useEffect(() => {
    if (!securityConfig.enabled || isAppLocked || securityConfig.autoLockMinutes <= 0) {
      return;
    }
    const timeoutMs = securityConfig.autoLockMinutes * 60 * 1000;
    let timer = window.setTimeout(handleLockNow, timeoutMs);
    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(handleLockNow, timeoutMs);
    };
    window.addEventListener('mousemove', resetTimer);
    window.addEventListener('keydown', resetTimer);
    window.addEventListener('touchstart', resetTimer);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('mousemove', resetTimer);
      window.removeEventListener('keydown', resetTimer);
      window.removeEventListener('touchstart', resetTimer);
    };
  }, [securityConfig.enabled, securityConfig.autoLockMinutes, isAppLocked, handleLockNow]);
  const [googleUser, setGoogleUser] = useState<{
    email: string;
    displayName: string;
  } | null>(null);
  const [needsGoogleAuth, setNeedsGoogleAuth] = useState(true);
  const [isSyncingContacts, setIsSyncingContacts] = useState(false);
  const [isSyncingCallLog, setIsSyncingCallLog] = useState(false);
  const [phoneBridgeStatus, setPhoneBridgeStatus] = useState<PhoneBridgeStatus>(() => ({
    nativeSupported: isNativePhoneBridgeSupported(),
    readCallLog: false,
    readContacts: false,
    callPhone: false,
    sendSms: false,
    whatsappInstalled: false,
  }));
  const [contactSyncStatus, setContactSyncStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [googleEvents, setGoogleEvents] = useState<GoogleCalendarEvent[]>([]);
  const [googleEmails, setGoogleEmails] = useState<GoogleEmailSummary[]>([]);
  const [googleTasks, setGoogleTasks] = useState<GoogleTaskEntry[]>([]);
  const [pendingGoogleAction, setPendingGoogleAction] =
    useState<PendingGoogleAction | null>(null);
  const [isApplyingGoogleAction, setIsApplyingGoogleAction] = useState(false);
  const [voiceMuteTick, setVoiceMuteTick] = useState(0);
  const [voiceActivateTick, setVoiceActivateTick] = useState(0);
  const [lockScreenOpen, setLockScreenOpen] = useState(false);
  const [voiceHudState, setVoiceHudState] = useState<VoiceHudState>({
    status: 'idle',
    isMuted: false,
    micLevel: 0,
    aiLevel: 0,
    needsGesture: false,
    isReconnecting: false,
  });
  const [isJarvisSpeaking, setIsJarvisSpeaking] = useState(false);
  const [geminiWakeOpen, setGeminiWakeOpen] = useState(false);
  const [geminiWakeInitialCommand, setGeminiWakeInitialCommand] = useState('');
  const [geminiWakeReplyText, setGeminiWakeReplyText] = useState('');
  const lastWakeOpenAtRef = useRef(0);
  const [siteArrivalBanner, setSiteArrivalBanner] = useState<{
    site: ContractorSite;
    openSnagsCount: number;
    pendingBalance: number;
    distanceMeters: number;
  } | null>(null);
  const siteArrivalNotifiedRef = useRef<Map<string, number>>(new Map());
  const offlineSyncBusyRef = useRef(false);
  const [permissionsSection, setPermissionsSection] = useState<
    'permissions' | 'self_heal'
  >('permissions');
  const [selfHealIncidents, setSelfHealIncidents] = useState<SelfHealIncident[]>(
    () => getJarvisIncidents()
  );
  const [diagnosticChecks, setDiagnosticChecks] = useState<DiagnosticCheckItem[]>([]);
  const [serverHealth, setServerHealth] = useState<ServerHealthSnapshot | null>(null);
  const [lastHealReport, setLastHealReport] = useState<SelfHealRunReport | null>(null);
  const [aiRepairAdvice, setAiRepairAdvice] = useState<AiRepairAdvice | null>(null);
  const [isHealing, setIsHealing] = useState(false);
  const [isProbingServer, setIsProbingServer] = useState(false);
  const [isAnalyzingAi, setIsAnalyzingAi] = useState(false);
  const [currentLocation, setCurrentLocation] =
    usePersistentState<LocationSnapshot | null>('jarvis_last_location_v1', null);
  const [isLocating, setIsLocating] = useState(false);
  const [isSearchingNearby, setIsSearchingNearby] = useState(false);
  const [activeNearbyCategory, setActiveNearbyCategory] = useState<string | null>(
    null
  );
  const [locationError, setLocationError] = useState<string | null>(null);
  const [geofenceToast, setGeofenceToast] = useState<string | null>(null);
  const [liveTrackingEnabled, setLiveTrackingEnabled] =
    usePersistentState<boolean>('jarvis_live_tracking_enabled_v1', true);

  // Built-in Jarvis Music Player state
  const [musicQueue, setMusicQueue] = useState<MusicTrack[]>([]);
  const [musicCurrentIndex, setMusicCurrentIndex] = useState(-1);
  const [favoriteTracks, setFavoriteTracks] = usePersistentState<MusicTrack[]>(
    'jarvis_favorite_tracks_v1',
    []
  );
  // Built-in Jarvis Video Theater state
  const [favoriteVideos, setFavoriteVideos] = usePersistentState<VideoItem[]>(
    'jarvis_favorite_videos_v1',
    []
  );
  const [videoHistory, setVideoHistory] = usePersistentState<VideoItem[]>(
    'jarvis_video_history_v1',
    []
  );
  const [pendingVideoQuery, setPendingVideoQuery] = useState<string | null>(null);
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const [isMusicSearching, setIsMusicSearching] = useState(false);
  const [musicSearchError, setMusicSearchError] = useState<string | null>(null);
  const [musicQueryLabel, setMusicQueryLabel] = useState('');
  const [musicCurrentTime, setMusicCurrentTime] = useState(0);
  const [musicDuration, setMusicDuration] = useState(0);
  const [musicVolume, setMusicVolume] = useState(0.85);
  const [isMusicShuffled, setIsMusicShuffled] = useState(false);
  const [musicRepeatMode, setMusicRepeatMode] = useState<'off' | 'all' | 'one'>('off');
  const [musicVideoOpen, setMusicVideoOpen] = useState(false);
  const [activeYoutubeVideoId, setActiveYoutubeVideoId] = useState<string | null>(null);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const musicQueueRef = useRef<MusicTrack[]>([]);
  const musicIndexRef = useRef(-1);
  const musicShuffledRef = useRef(false);
  const musicRepeatRef = useRef<'off' | 'all' | 'one'>('off');

  const abortControllerRef = useRef<AbortController | null>(null);
  const currentLocationRef = useRef(currentLocation);
  const lastGeocodeCoordsRef = useRef<{
    lat: number;
    lng: number;
    at: number;
  } | null>(null);
  const smartDevicesRef = useRef(smartDevices);
  const smartRoutinesRef = useRef(smartRoutines);
  const smartHubConfigRef = useRef(smartHubConfig);
  const smartHubSecretsRef = useRef(smartHubSecrets);
  const externalBridgeConfigRef = useRef(externalBridgeConfig);
  const externalBridgeSecretsRef = useRef(externalBridgeSecrets);
  const systemPermissionsRef = useRef(systemPermissions);
  const conversationsRef = useRef(conversations);
  const activeConversationIdRef = useRef(activeConversationId);
  const visionScansRef = useRef(visionScans);
  const profileRef = useRef(profile);
  const callLogsRef = useRef(callLogs);
  const contactsRef = useRef(contacts);
  const askedCallsPermOnTabRef = useRef(false);
  const isGeneratingRef = useRef(isGenerating);
  const voiceHudStateRef = useRef(voiceHudState);
  const contractorSitesRef = useRef(contractorSites);
  const siteExpensesRef = useRef(siteExpenses);
  const contractorWorkersRef = useRef(contractorWorkers);
  const hazriRecordsRef = useRef(hazriRecords);
  const dailyReportsRef = useRef(dailyReports);
  const sitePhotosRef = useRef(sitePhotos);
  const snagsRef = useRef(snags);
  const businessProfileRef = useRef(businessProfile);

  useEffect(() => {
    callLogsRef.current = callLogs;
  }, [callLogs]);

  useEffect(() => {
    contactsRef.current = contacts;
  }, [contacts]);

  useEffect(() => {
    contractorSitesRef.current = contractorSites;
  }, [contractorSites]);

  useEffect(() => {
    siteExpensesRef.current = siteExpenses;
  }, [siteExpenses]);

  useEffect(() => {
    contractorWorkersRef.current = contractorWorkers;
  }, [contractorWorkers]);

  useEffect(() => {
    hazriRecordsRef.current = hazriRecords;
  }, [hazriRecords]);

  useEffect(() => {
    dailyReportsRef.current = dailyReports;
  }, [dailyReports]);

  useEffect(() => {
    sitePhotosRef.current = sitePhotos;
  }, [sitePhotos]);

  useEffect(() => {
    snagsRef.current = snags;
  }, [snags]);

  useEffect(() => {
    businessProfileRef.current = businessProfile;
  }, [businessProfile]);

  useEffect(() => {
    smartDevicesRef.current = smartDevices;
  }, [smartDevices]);

  useEffect(() => {
    smartRoutinesRef.current = smartRoutines;
  }, [smartRoutines]);

  useEffect(() => {
    smartHubConfigRef.current = smartHubConfig;
  }, [smartHubConfig]);

  useEffect(() => {
    smartHubSecretsRef.current = smartHubSecrets;
  }, [smartHubSecrets]);

  useEffect(() => {
    musicQueueRef.current = musicQueue;
  }, [musicQueue]);

  useEffect(() => {
    musicIndexRef.current = musicCurrentIndex;
  }, [musicCurrentIndex]);

  useEffect(() => {
    musicShuffledRef.current = isMusicShuffled;
  }, [isMusicShuffled]);

  useEffect(() => {
    musicRepeatRef.current = musicRepeatMode;
  }, [musicRepeatMode]);

  const currentMusicTrack =
    musicCurrentIndex >= 0 && musicCurrentIndex < musicQueue.length
      ? musicQueue[musicCurrentIndex]
      : null;

  const ensureMusicAudio = useCallback(() => {
    if (!musicAudioRef.current) {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.volume = musicVolume;
      musicAudioRef.current = audio;
    }
    return musicAudioRef.current;
  }, []);

  const syncMusicMediaSession = useCallback(
    (track: MusicTrack | null, playing: boolean) => {
      if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
      if (!track) return;
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: track.title,
          artist: track.artist,
          album: track.album || 'JARVIS Music',
          artwork: track.artworkUrl
            ? [{ src: track.artworkUrl, sizes: '600x600', type: 'image/jpeg' }]
            : [],
        });
        navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
      } catch {
        // Ignore MediaSession errors on unsupported platforms
      }
    },
    []
  );

  const playMusicTrackAt = useCallback(
    (track: MusicTrack, list: MusicTrack[], index: number, autoPlay = true) => {
      setMusicQueue(list);
      setMusicCurrentIndex(index);
      musicQueueRef.current = list;
      musicIndexRef.current = index;
      setMusicSearchError(null);
      setActiveYoutubeVideoId(track.youtubeVideoId ?? null);

      const audio = ensureMusicAudio();
      if (track.previewUrl) {
        audio.src = track.previewUrl;
        audio.currentTime = 0;
        setMusicCurrentTime(0);
        setMusicDuration(track.durationMs ? Math.min(30, track.durationMs / 1000) : 30);
        if (autoPlay) {
          void audio
            .play()
            .then(() => {
              setIsMusicPlaying(true);
              syncMusicMediaSession(track, true);
            })
            .catch(() => {
              setIsMusicPlaying(false);
            });
        } else {
          setIsMusicPlaying(false);
        }
      } else {
        audio.pause();
        setIsMusicPlaying(false);
      }

      if (!track.youtubeVideoId) {
        void apiFetch(
          `/api/music/youtube?q=${encodeURIComponent(`${track.title} ${track.artist}`)}`
        )
          .then((r) => (r.ok ? r.json() : null))
          .then((data: { videoId?: string | null } | null) => {
            if (data?.videoId && musicQueueRef.current[musicIndexRef.current]?.id === track.id) {
              setActiveYoutubeVideoId(data.videoId);
            }
          })
          .catch(() => {});
      }
    },
    [ensureMusicAudio, syncMusicMediaSession]
  );

  const playNextTrack = useCallback(() => {
    const q = musicQueueRef.current;
    if (q.length === 0) return;
    const cur = musicIndexRef.current;
    let nextIdx = cur + 1;
    if (musicShuffledRef.current && q.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * q.length);
      } while (nextIdx === cur);
    } else if (nextIdx >= q.length) {
      nextIdx = 0;
    }
    playMusicTrackAt(q[nextIdx], q, nextIdx, true);
  }, [playMusicTrackAt]);

  const playPreviousTrack = useCallback(() => {
    const q = musicQueueRef.current;
    if (q.length === 0) return;
    const cur = musicIndexRef.current;
    const prevIdx = cur <= 0 ? q.length - 1 : cur - 1;
    playMusicTrackAt(q[prevIdx], q, prevIdx, true);
  }, [playMusicTrackAt]);

  const toggleMusicPlayPause = useCallback(() => {
    const audio = ensureMusicAudio();
    const curTrack = musicQueueRef.current[musicIndexRef.current] || null;
    if (!curTrack) return;
    if (!audio.paused) {
      audio.pause();
      setIsMusicPlaying(false);
      syncMusicMediaSession(curTrack, false);
      return;
    }
    if (!audio.src && curTrack.previewUrl) {
      audio.src = curTrack.previewUrl;
    }
    void audio
      .play()
      .then(() => {
        setIsMusicPlaying(true);
        syncMusicMediaSession(curTrack, true);
      })
      .catch(() => {
        setIsMusicPlaying(false);
      });
  }, [ensureMusicAudio, syncMusicMediaSession]);

  const stopAndCloseMusic = useCallback(() => {
    if (musicAudioRef.current) {
      musicAudioRef.current.pause();
      musicAudioRef.current.removeAttribute('src');
    }
    setIsMusicPlaying(false);
    setMusicVideoOpen(false);
    setMusicCurrentIndex(-1);
    setMusicCurrentTime(0);
    setMusicDuration(0);
  }, []);

  const searchAndPlayMusic = useCallback(
    async (
      query: string,
      options?: {
        autoPlay?: boolean;
        preloadedTracks?: MusicTrack[];
        preloadedYoutubeId?: string | null;
      }
    ): Promise<MusicTrack[]> => {
      const cleanQuery = query.trim() || 'Arijit Singh Bollywood Hits';
      const autoPlay = options?.autoPlay !== false;
      setMusicQueryLabel(cleanQuery);
      setMusicSearchError(null);

      if (options?.preloadedTracks && options.preloadedTracks.length > 0) {
        const tracks = options.preloadedTracks;
        if (options.preloadedYoutubeId && tracks[0]) {
          tracks[0] = { ...tracks[0], youtubeVideoId: options.preloadedYoutubeId };
        }
        playMusicTrackAt(tracks[0], tracks, 0, autoPlay);
        return tracks;
      }

      setIsMusicSearching(true);
      try {
        const resp = await apiFetch('/api/music/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: cleanQuery, limit: 16 }),
        });
        const data = (await resp.json()) as {
          tracks?: MusicTrack[];
          error?: string;
        };
        if (!resp.ok) {
          throw new Error(data.error || 'Music search failed.');
        }
        const tracks = Array.isArray(data.tracks) ? data.tracks : [];
        if (tracks.length === 0) {
          setMusicSearchError(`"${cleanQuery}" ke liye koi song nahi mila. Doosra naam try karein.`);
          return [];
        }
        playMusicTrackAt(tracks[0], tracks, 0, autoPlay);
        return tracks;
      } catch (err) {
        setMusicSearchError(
          err instanceof Error ? err.message : 'Unable to load music tracks.'
        );
        return [];
      } finally {
        setIsMusicSearching(false);
      }
    },
    [playMusicTrackAt]
  );

  useEffect(() => {
    const audio = ensureMusicAudio();
    const onTime = () => setMusicCurrentTime(audio.currentTime || 0);
    const onMeta = () => setMusicDuration(audio.duration || 30);
    const onPlay = () => setIsMusicPlaying(true);
    const onPause = () => setIsMusicPlaying(false);
    const onEnded = () => {
      const q = musicQueueRef.current;
      const cur = musicIndexRef.current;
      if (musicRepeatRef.current === 'one' && q[cur]) {
        audio.currentTime = 0;
        void audio.play().catch(() => {});
        return;
      }
      if (q.length > 1 || musicRepeatRef.current === 'all') {
        if (cur < q.length - 1 || musicRepeatRef.current === 'all' || musicShuffledRef.current) {
          playNextTrack();
          return;
        }
      }
      setIsMusicPlaying(false);
    };

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
    };
  }, [ensureMusicAudio, playNextTrack]);

  useEffect(() => {
    if (musicAudioRef.current) {
      musicAudioRef.current.volume = musicVolume;
    }
  }, [musicVolume]);

  useEffect(() => {
    if (!currentMusicTrack || typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return;
    }
    syncMusicMediaSession(currentMusicTrack, isMusicPlaying);
    const ms = navigator.mediaSession;
    try {
      ms.setActionHandler('play', () => {
        if (!isMusicPlaying) toggleMusicPlayPause();
      });
      ms.setActionHandler('pause', () => {
        if (isMusicPlaying) toggleMusicPlayPause();
      });
      ms.setActionHandler('nexttrack', () => {
        playNextTrack();
      });
      ms.setActionHandler('previoustrack', () => {
        playPreviousTrack();
      });
      ms.setActionHandler('stop', () => {
        stopAndCloseMusic();
      });
    } catch {
      // Ignore unsupported MediaSession action handlers
    }
  }, [
    currentMusicTrack,
    isMusicPlaying,
    syncMusicMediaSession,
    toggleMusicPlayPause,
    playNextTrack,
    playPreviousTrack,
    stopAndCloseMusic,
  ]);

  useEffect(() => {
    if (activeView === 'music' && musicQueue.length === 0 && !isMusicSearching) {
      void searchAndPlayMusic('Arijit Singh Bollywood Hits', { autoPlay: false });
    }
  }, [activeView, musicQueue.length, isMusicSearching, searchAndPlayMusic]);

  useEffect(() => {
    externalBridgeConfigRef.current = externalBridgeConfig;
  }, [externalBridgeConfig]);

  useEffect(() => {
    externalBridgeSecretsRef.current = externalBridgeSecrets;
  }, [externalBridgeSecrets]);

  useEffect(() => {
    systemPermissionsRef.current = systemPermissions;
  }, [systemPermissions]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  useEffect(() => {
    activeConversationIdRef.current = activeConversationId;
  }, [activeConversationId]);

  useEffect(() => {
    visionScansRef.current = visionScans;
  }, [visionScans]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    isGeneratingRef.current = isGenerating;
  }, [isGenerating]);

  useEffect(() => {
    voiceHudStateRef.current = voiceHudState;
  }, [voiceHudState]);

  useEffect(() => {
    return subscribeSelfHealIncidents((list) => {
      setSelfHealIncidents(list);
    });
  }, []);

  // Reset stale cloud_pair state after full browser reload (ownerSecret is memory-only) and detect ?pair= query param
  useEffect(() => {
    const cfg = externalBridgeConfigRef.current;
    if (
      cfg.pairingMode === 'cloud_pair' &&
      !externalBridgeSecretsRef.current.ownerSecret &&
      (cfg.connected || cfg.pairId || cfg.pairCode)
    ) {
      setExternalBridgeConfig((prev) => ({
        ...prev,
        connected: false,
        pairId: undefined,
        pairCode: undefined,
        pairedDeviceName: undefined,
        pairedOs: undefined,
        pairedAt: undefined,
        lastStatus: 'Session reset on reload — click Pair Device or Enter Pair Code to reconnect.',
      }));
    }

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      const pairParam = url.searchParams.get('pair')?.trim();
      if (pairParam && /^[A-Za-z0-9]{4,12}$/.test(pairParam)) {
        setInitialBridgePairCode(pairParam);
        setActiveView('apps');
        url.searchParams.delete('pair');
        window.history.replaceState({}, '', url.toString());
      }
    }
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshBrowserHardwareStatus = useCallback(() => {
    void queryBrowserHardwarePermissions().then((res) => {
      setBrowserPermissions(res);
    });
  }, []);

  useEffect(() => {
    currentLocationRef.current = currentLocation;
  }, [currentLocation]);

  useEffect(() => {
    refreshBrowserHardwareStatus();
    return () => {
      if (screenHintTimerRef.current) {
        window.clearTimeout(screenHintTimerRef.current);
      }
    };
  }, [refreshBrowserHardwareStatus]);

  // Keep native Android foreground background service synchronized with user preference, voice, and music
  const backgroundActive = !profile.onDemandMode && profile.backgroundMode !== false;
  const isAiSpeakingNow = voiceHudState.aiLevel > 0.05;
  useEffect(() => {
    const assistantTitle = profile.assistantName?.trim() || 'JARVIS';
    const track =
      musicCurrentIndex >= 0 && musicCurrentIndex < musicQueue.length
        ? musicQueue[musicCurrentIndex]
        : null;
    const subtitle =
      isMusicPlaying && track
        ? `Playing: ${track.title} · ${track.artist}`
        : voiceHudState.status === 'active'
          ? voiceHudState.isMuted
            ? 'Voice standby (Muted) · Background Active'
            : 'Always Listening · Screen off me bhi active'
          : 'Background me active · Voice & Alerts ready';

    if (backgroundActive || isMusicPlaying) {
      void enableBackgroundService({
        title: `${assistantTitle} · Background Active`,
        subtitle,
      });
    } else {
      void disableBackgroundService();
    }
    // Only re-run service start/stop when background toggle or music playing state flips
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backgroundActive, isMusicPlaying]);

  useEffect(() => {
    if (!backgroundActive && !isMusicPlaying) return;
    const assistantTitle = profile.assistantName?.trim() || 'JARVIS';
    const track =
      musicCurrentIndex >= 0 && musicCurrentIndex < musicQueue.length
        ? musicQueue[musicCurrentIndex]
        : null;
    const subtitle =
      isMusicPlaying && track
        ? `Playing: ${track.title} · ${track.artist}`
        : isAiSpeakingNow
          ? `${assistantTitle} speaking...`
          : voiceHudState.status === 'active'
            ? voiceHudState.isMuted
              ? 'Voice standby (Muted)'
              : 'Always Listening · Background Active'
            : voiceHudState.isReconnecting || voiceHudState.status === 'connecting'
              ? 'Voice reconnecting in background...'
              : wakeWordListening && profile.wakeWordEnabled !== false
                ? `${profile.wakeWordPhrase || 'Hey Jarvis'}${
                    profile.voiceLockEnabled && profile.ownerVoicePrint?.audioBase64
                      ? ' · My Voice Only'
                      : ''
                  } · Lock Screen Ready`
                : 'Background Standby · Tap Open';
    void updateBackgroundServiceStatus({
      title: `${assistantTitle} · Background Active`,
      subtitle,
    });
  }, [
    backgroundActive,
    profile.assistantName,
    profile.wakeWordEnabled,
    profile.wakeWordPhrase,
    profile.voiceLockEnabled,
    profile.ownerVoicePrint,
    wakeWordListening,
    isMusicPlaying,
    musicCurrentIndex,
    musicQueue,
    voiceHudState.status,
    voiceHudState.isMuted,
    voiceHudState.isReconnecting,
    isAiSpeakingNow,
  ]);

  useEffect(() => {
    return subscribeBackgroundStateChanges((data) => {
      if (!data.active && !data.serviceRunning) {
        setProfile((p) => ({ ...p, backgroundMode: false }));
      }
    });
  }, [setProfile]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    const unsubscribe = initAuth(
      (user) => {
        setGoogleUser({
          email: user.email || '',
          displayName: user.displayName || '',
        });
        setNeedsGoogleAuth(false);
      },
      (user) => {
        setGoogleUser(
          user
            ? {
                email: user.email || '',
                displayName: user.displayName || '',
              }
            : null
        );
        setNeedsGoogleAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) ?? null;

  const handleNewChat = () => {
    if (isGenerating) {
      abortControllerRef.current?.abort();
      setIsGenerating(false);
    }
    setActiveConversationId(null);
    setActiveView('chat');
  };

  const handleSelectConversation = (id: string) => {
    setActiveConversationId(id);
    setActiveView('chat');
  };

  const handleDeleteConversation = (id: string) => {
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeConversationId === id) {
      setActiveConversationId(null);
    }
  };

  const handleDeleteAllConversations = () => {
    if (isGenerating) {
      abortControllerRef.current?.abort();
      setIsGenerating(false);
    }
    setConversations([]);
    setActiveConversationId(null);
  };

  const hasVisibleChatPayload = (m: ChatMessage): boolean =>
    Boolean(
      m.content.trim() ||
        m.location ||
        (m.attachments && m.attachments.length > 0) ||
        (m.photos && m.photos.length > 0) ||
        (m.generatedImages && m.generatedImages.length > 0) ||
        (m.generatedSongs && m.generatedSongs.length > 0)
    );

  const updateActiveConversationMessages = (
    mapper: (messages: ChatMessage[]) => ChatMessage[]
  ) => {
    const targetId = activeConversationIdRef.current;
    if (!targetId) return;
    setConversations((prev) => {
      const next: Conversation[] = [];
      let clearedActive = false;
      for (const conv of prev) {
        if (conv.id !== targetId) {
          next.push(conv);
          continue;
        }
        const updatedMsgs = mapper(conv.messages).filter(hasVisibleChatPayload);
        if (updatedMsgs.length === 0) {
          clearedActive = true;
        } else {
          next.push({ ...conv, updatedAt: Date.now(), messages: updatedMsgs });
        }
      }
      if (clearedActive) {
        setActiveConversationId(null);
      }
      return next;
    });
  };

  const handleDeleteMessage = (messageId: string) => {
    updateActiveConversationMessages((msgs) =>
      msgs.filter((m) => m.id !== messageId)
    );
  };

  const handleDeleteAttachment = (messageId: string, attachmentId: string) => {
    updateActiveConversationMessages((msgs) =>
      msgs.map((m) =>
        m.id === messageId
          ? {
              ...m,
              attachments: m.attachments?.filter((a) => a.id !== attachmentId),
            }
          : m
      )
    );
  };

  const handleDeleteChatPhoto = (messageId: string, photoId: string) => {
    updateActiveConversationMessages((msgs) =>
      msgs.map((m) =>
        m.id === messageId
          ? {
              ...m,
              photos: m.photos?.filter((p) => p.id !== photoId),
            }
          : m
      )
    );
  };

  const handleDeleteAllPhotosInMessage = (messageId: string) => {
    updateActiveConversationMessages((msgs) =>
      msgs.map((m) =>
        m.id === messageId
          ? {
              ...m,
              photos: undefined,
              photosError: undefined,
              photosLoading: false,
            }
          : m
      )
    );
  };

  const handleDeleteGeneratedImage = (messageId: string, imageId: string) => {
    updateActiveConversationMessages((msgs) =>
      msgs.map((m) =>
        m.id === messageId
          ? {
              ...m,
              generatedImages: m.generatedImages?.filter((g) => g.id !== imageId),
            }
          : m
      )
    );
  };

  const handleDeleteGeneratedSong = (messageId: string, songId: string) => {
    updateActiveConversationMessages((msgs) =>
      msgs.map((m) =>
        m.id === messageId
          ? {
              ...m,
              generatedSongs: m.generatedSongs?.filter((s) => s.id !== songId),
            }
          : m
      )
    );
  };

  const handleToggleMessageReaction = (messageId: string, emoji: string) => {
    updateActiveConversationMessages((msgs) =>
      msgs.map((m) => {
        if (m.id !== messageId) return m;
        const current = m.reactions || [];
        const exists = current.includes(emoji);
        const next = exists
          ? current.filter((e) => e !== emoji)
          : [...current, emoji];
        return { ...m, reactions: next };
      })
    );
  };

  const handleToggleMessagePin = (messageId: string) => {
    updateActiveConversationMessages((msgs) =>
      msgs.map((m) => (m.id === messageId ? { ...m, pinned: !m.pinned } : m))
    );
  };

  const handleDeleteAllMediaInActiveChat = () => {
    updateActiveConversationMessages((msgs) =>
      msgs.map((m) => ({
        ...m,
        photos: undefined,
        photosError: undefined,
        photosLoading: false,
        generatedImages: undefined,
        generatedSongs: undefined,
        attachments: m.attachments?.filter(
          (a) => !a.mimeType.startsWith('image/') && !a.mimeType.startsWith('video/')
        ),
      }))
    );
  };

  const handleDeleteVisionScan = (scanId: string) => {
    setVisionScans((prev) => prev.filter((s) => s.id !== scanId));
  };

  const handleAddMemory = (fact: string, category: MemoryItem['category']) => {
    setMemories((prev) => {
      const exists = prev.some(
        (m) => m.fact.toLowerCase() === fact.trim().toLowerCase()
      );
      if (exists) return prev;
      return [
        {
          id: crypto.randomUUID(),
          fact: fact.trim(),
          category,
          createdAt: Date.now(),
        },
        ...prev,
      ];
    });
  };

  const handleAddTask = (
    title: string,
    priority: TaskItem['priority'],
    dueLabel?: string
  ) => {
    setTasks((prev) => [
      {
        id: crypto.randomUUID(),
        title,
        completed: false,
        priority,
        dueLabel,
        createdAt: Date.now(),
      },
      ...prev,
    ]);
  };

  const handleCompleteTaskByTitle = (taskTitle: string): string => {
    const query = taskTitle.toLowerCase().trim();
    let matchedTitle = taskTitle;
    setTasks((prev) => {
      let updated = false;
      return prev.map((t) => {
        if (!updated && !t.completed && t.title.toLowerCase().includes(query)) {
          updated = true;
          matchedTitle = t.title;
          return { ...t, completed: true };
        }
        return t;
      });
    });
    return matchedTitle;
  };

  const handleAddNote = (title: string, content: string): string => {
    const id = crypto.randomUUID();
    setNotes((prev) => [
      {
        id,
        title,
        content,
        updatedAt: Date.now(),
      },
      ...prev,
    ]);
    return id;
  };

  const handleUpdateNote = (id: string, title: string, content: string) => {
    setNotes((prev) =>
      prev.map((n) =>
        n.id === id ? { ...n, title, content, updatedAt: Date.now() } : n
      )
    );
  };

  const triggerNativeDial = (phone: string) => {
    const clean = sanitizeTel(phone);
    if (!clean) return;
    void executeDirectPhoneCall(clean);
  };

  const mergeDeviceCallLogEntries = (deviceEntries: CallLogItem[]): CallLogItem[] => {
    if (!deviceEntries.length) return callLogsRef.current;

    const currentContacts = contactsRef.current;
    const contactByTel = new Map<string, string>();
    const contactByLast10 = new Map<string, string>();
    for (const c of currentContacts) {
      const tel = sanitizeTel(c.phone);
      if (tel && c.name) {
        contactByTel.set(tel, c.name);
        const digits = tel.replace(/\D/g, '');
        if (digits.length >= 10) {
          contactByLast10.set(digits.slice(-10), c.name);
        }
      }
    }

    const enrichedEntries = deviceEntries.map((dev) => {
      const cleanName = (dev.contactName || '').trim();
      const tel = sanitizeTel(dev.phone);
      const digits = tel.replace(/\D/g, '');
      const nameLooksLikeNumber =
        !cleanName ||
        sanitizeTel(cleanName) === tel ||
        cleanName.replace(/\D/g, '') === digits;
      if (nameLooksLikeNumber) {
        const matchedName =
          contactByTel.get(tel) ||
          (digits.length >= 10 ? contactByLast10.get(digits.slice(-10)) : undefined);
        if (matchedName) {
          return { ...dev, contactName: matchedName };
        }
      }
      return dev;
    });

    const prev = callLogsRef.current;
    const jarvisAndManual = prev.filter((item) => item.source !== 'device_call_log');
    const seenDeviceKeys = new Set<string>();
    const merged = [...enrichedEntries];
    for (const dev of enrichedEntries) {
      seenDeviceKeys.add(`${sanitizeTel(dev.phone)}_${Math.floor(dev.timestamp / 15000)}`);
    }
    for (const local of jarvisAndManual) {
      const key = `${sanitizeTel(local.phone)}_${Math.floor(local.timestamp / 15000)}`;
      if (!seenDeviceKeys.has(key)) {
        merged.push(local);
      }
    }
    merged.sort((a, b) => b.timestamp - a.timestamp);
    const nextMerged = merged.slice(0, 80);
    callLogsRef.current = nextMerged;
    setCallLogs(nextMerged);
    return nextMerged;
  };

  const refreshLivePhoneDataIfNative = async (
    requestPermsIfMissing = false
  ): Promise<{ callLogs: CallLogItem[]; contacts: ContactItem[] }> => {
    if (!isNativePhoneBridgeSupported()) {
      return { callLogs: callLogsRef.current, contacts: contactsRef.current };
    }
    try {
      const currentStatus = await getPhoneBridgeStatus();
      const needsPrompt =
        requestPermsIfMissing &&
        (!currentStatus.readCallLog || !currentStatus.readContacts || !currentStatus.callPhone);
      const status = needsPrompt
        ? await requestPhoneBridgePermissions()
        : currentStatus;
      setPhoneBridgeStatus(status);

      const [logRes, contactsRes] = await Promise.all([
        status.readCallLog
          ? fetchDeviceCallLog(60)
          : Promise.resolve({ granted: false, entries: [] as CallLogItem[] }),
        status.readContacts
          ? fetchDeviceContacts(1000)
          : Promise.resolve({
              granted: false,
              contacts: [] as Array<Omit<ContactItem, 'createdAt'>>,
            }),
      ]);

      if (contactsRes.granted && contactsRes.contacts.length > 0) {
        handleImportContactsBulk(
          contactsRes.contacts.map((c) => ({
            name: c.name,
            phone: c.phone,
            relation: c.relation || 'Phone',
            source: 'device' as const,
          }))
        );
      }

      if (logRes.granted && logRes.entries.length > 0) {
        mergeDeviceCallLogEntries(logRes.entries);
      }
    } catch {
      // Keep cached contacts/call logs if native bridge read temporarily fails
    }
    return { callLogs: callLogsRef.current, contacts: contactsRef.current };
  };

  const refreshLiveCallLogIfNative = async (
    requestPermsIfMissing = false
  ): Promise<CallLogItem[]> => {
    const res = await refreshLivePhoneDataIfNative(requestPermsIfMissing);
    return res.callLogs;
  };

  const handleSyncDeviceCallLogAndContacts = async (requestPerms = true) => {
    if (!isNativePhoneBridgeSupported()) {
      setContactSyncStatus({
        type: 'success',
        message: 'Browser mode me dialed calls aur saved/Google contacts use hote hain. Real Call Log sync Android APK me chalta hai.',
      });
      return;
    }

    setIsSyncingCallLog(true);
    try {
      const status = requestPerms
        ? await requestPhoneBridgePermissions()
        : await getPhoneBridgeStatus();
      setPhoneBridgeStatus(status);

      const [logRes, contactsRes] = await Promise.all([
        status.readCallLog ? fetchDeviceCallLog(60) : Promise.resolve({ granted: false, entries: [] }),
        status.readContacts ? fetchDeviceContacts(1000) : Promise.resolve({ granted: false, contacts: [] }),
      ]);

      let newContacts = 0;
      if (contactsRes.granted && contactsRes.contacts.length > 0) {
        newContacts = handleImportContactsBulk(
          contactsRes.contacts.map((c) => ({
            name: c.name,
            phone: c.phone,
            relation: c.relation || 'Phone',
            source: 'device' as const,
          }))
        );
      }

      if (logRes.granted && logRes.entries.length > 0) {
        mergeDeviceCallLogEntries(logRes.entries);
      }

      if (!status.readCallLog && !status.readContacts) {
        setContactSyncStatus({
          type: 'error',
          message: 'Phone Call Log aur Contacts permission allow karein taaki recent calls se direct call aur message lag sake.',
        });
      } else {
        setContactSyncStatus({
          type: 'success',
          message: `Synced ${logRes.entries.length} call log entries${newContacts > 0 ? ` & ${newContacts} new contacts` : ''}.`,
        });
      }
    } catch (err) {
      setContactSyncStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to sync phone call log.',
      });
    } finally {
      setIsSyncingCallLog(false);
    }
  };

  useEffect(() => {
    if (!isNativePhoneBridgeSupported()) return;
    let cancelled = false;
    void getPhoneBridgeStatus().then((status) => {
      if (cancelled) return;
      setPhoneBridgeStatus(status);
      if (status.readCallLog || status.readContacts) {
        void handleSyncDeviceCallLogAndContacts(false);
      }
    });

    const handleResumeSync = () => {
      if (document.visibilityState === 'hidden') return;
      void refreshLivePhoneDataIfNative(false);
    };
    window.addEventListener('focus', handleResumeSync);
    document.addEventListener('visibilitychange', handleResumeSync);

    return () => {
      cancelled = true;
      window.removeEventListener('focus', handleResumeSync);
      document.removeEventListener('visibilitychange', handleResumeSync);
    };
  }, []);

  useEffect(() => {
    if (activeView !== 'calls' || !isNativePhoneBridgeSupported()) return;
    const shouldPrompt = !askedCallsPermOnTabRef.current && !phoneBridgeStatus.readCallLog;
    if (shouldPrompt) {
      askedCallsPermOnTabRef.current = true;
    }
    void handleSyncDeviceCallLogAndContacts(shouldPrompt);
  }, [activeView]);

  const handleSendCommunicationMessage = async (
    contactName: string,
    phone: string,
    message: string,
    channel: 'whatsapp' | 'sms' | 'both'
  ): Promise<string> => {
    const cleanPhone = sanitizeTel(phone);
    if (!cleanPhone && channel !== 'whatsapp') {
      return 'Valid phone number required for SMS.';
    }

    const parts: string[] = [];
    if (channel === 'sms' || channel === 'both') {
      const smsRes = await executeDirectSms(cleanPhone, message, true);
      if (!isNativePhoneBridgeSupported()) {
        const url = buildSmsUrl(cleanPhone, message);
        setPendingAppLaunch({
          id: crypto.randomUUID(),
          appId: 'sms',
          appName: 'Messages (SMS)',
          actionLabel: `SMS → ${contactName}`,
          detail: message || `Text ${cleanPhone}`,
          url,
          category: 'communication',
          isDirectProtocol: true,
          shareTitle: `SMS to ${contactName}`,
          shareText: message || undefined,
          createdAt: Date.now(),
        });
      }
      parts.push(smsRes.mode === 'direct_sms' ? 'SMS sent directly' : 'SMS ready');
    }

    if (channel === 'whatsapp' || channel === 'both') {
      const waDigits = cleanPhone ? normalizePhoneForWhatsApp(cleanPhone) : '';
      const waRes = await executeWhatsAppMessage(cleanPhone, message);
      if (!isNativePhoneBridgeSupported()) {
        const url = buildWhatsAppUrl(waDigits, message);
        const nativeUrl = waDigits
          ? `whatsapp://send?phone=${waDigits}${message ? `&text=${encodeURIComponent(message)}` : ''}`
          : message
            ? `whatsapp://send?text=${encodeURIComponent(message)}`
            : 'whatsapp://';
        const smsFallbackUrl =
          channel === 'both' && cleanPhone ? buildSmsUrl(cleanPhone, message) : undefined;
        setPendingAppLaunch({
          id: crypto.randomUUID(),
          appId: 'whatsapp',
          appName: channel === 'both' ? 'WhatsApp + SMS' : 'WhatsApp',
          actionLabel:
            channel === 'both'
              ? `WhatsApp + SMS → ${contactName}`
              : `WhatsApp → ${contactName}`,
          detail: message || `Open WhatsApp chat with ${contactName}`,
          url,
          nativeUrl,
          secondaryUrl: smsFallbackUrl,
          secondaryLabel: smsFallbackUrl ? 'Open SMS' : undefined,
          category: 'communication',
          isDirectProtocol: false,
          shareTitle: `Message for ${contactName}`,
          shareText: message || undefined,
          createdAt: Date.now(),
        });
      }
      parts.push(waRes.mode === 'whatsapp_app' ? 'WhatsApp opened' : 'WhatsApp ready');
    }

    return `${parts.join(' · ')} → ${contactName}`;
  };

  const handleAddContact = (name: string, phone: string, relation: string) => {
    setContacts((prev) => [
      {
        id: crypto.randomUUID(),
        name,
        phone,
        relation,
        source: 'manual',
        createdAt: Date.now(),
      },
      ...prev,
    ]);
  };

  const handleImportContactsBulk = (items: ImportedContactInput[]): number => {
    const prev = contactsRef.current;
    const seenPhones = new Set<string>();
    for (const c of prev) {
      const tel = sanitizeTel(c.phone);
      if (tel) seenPhones.add(tel);
      const digits = tel.replace(/\D/g, '');
      if (digits.length >= 10) seenPhones.add(digits.slice(-10));
    }

    const next = [...prev];
    const now = Date.now();
    let addedCount = 0;

    for (const item of items) {
      const cleanPhone = sanitizeTel(item.phone);
      const digits = cleanPhone.replace(/\D/g, '');
      const last10 = digits.length >= 10 ? digits.slice(-10) : '';
      if (!cleanPhone || seenPhones.has(cleanPhone) || (last10 && seenPhones.has(last10))) {
        continue;
      }
      seenPhones.add(cleanPhone);
      if (last10) seenPhones.add(last10);
      addedCount += 1;
      next.push({
        id: crypto.randomUUID(),
        name: item.name,
        phone: item.phone,
        relation: item.relation,
        source: item.source,
        createdAt: now,
      });
    }

    if (addedCount > 0) {
      contactsRef.current = next;
      setContacts(next);
    }

    setContactSyncStatus({
      type: 'success',
      message:
        addedCount > 0
          ? `Imported ${addedCount} new contact${addedCount === 1 ? '' : 's'} into Jarvis.`
          : `All ${items.length} contacts are already synced.`,
    });
    return addedCount;
  };

  const syncWithGoogleToken = async (token: string) => {
    setIsSyncingContacts(true);
    setContactSyncStatus(null);
    try {
      const [contactsRes, eventsRes, emailsRes, tasksRes] =
        await Promise.allSettled([
          fetchGoogleContacts(token),
          fetchUpcomingCalendarEvents(token),
          fetchRecentEmails(token),
          fetchGoogleTasks(token),
        ]);

      let importedNewCount = 0;
      if (contactsRes.status === 'fulfilled') {
        importedNewCount = handleImportContactsBulk(contactsRes.value);
      }
      if (eventsRes.status === 'fulfilled') {
        setGoogleEvents(eventsRes.value);
      }
      if (emailsRes.status === 'fulfilled') {
        setGoogleEmails(emailsRes.value);
      }
      if (tasksRes.status === 'fulfilled') {
        setGoogleTasks(tasksRes.value);
      }

      const firstError = [contactsRes, eventsRes, emailsRes, tasksRes].find(
        (r): r is PromiseRejectedResult => r.status === 'rejected'
      );
      if (
        contactsRes.status === 'rejected' &&
        eventsRes.status === 'rejected' &&
        emailsRes.status === 'rejected' &&
        tasksRes.status === 'rejected' &&
        firstError
      ) {
        throw firstError.reason;
      }

      const counts: string[] = [];
      if (eventsRes.status === 'fulfilled') {
        counts.push(`${eventsRes.value.length} events`);
      }
      if (emailsRes.status === 'fulfilled') {
        counts.push(`${emailsRes.value.length} emails`);
      }
      if (tasksRes.status === 'fulfilled') {
        counts.push(`${tasksRes.value.length} tasks`);
      }
      if (contactsRes.status === 'fulfilled') {
        counts.push(
          importedNewCount > 0
            ? `${importedNewCount} new contacts`
            : `${contactsRes.value.length} contacts`
        );
      }
      setContactSyncStatus({
        type: 'success',
        message: `Synced Google Workspace (${counts.join(', ')}).`,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to sync Google Workspace.';
      if (
        msg.toLowerCase().includes('401') ||
        msg.toLowerCase().includes('unauth') ||
        msg.toLowerCase().includes('invalid')
      ) {
        clearCachedAccessToken();
        setNeedsGoogleAuth(true);
      }
      setContactSyncStatus({ type: 'error', message: msg });
    } finally {
      setIsSyncingContacts(false);
    }
  };

  const handleConnectGoogleContacts = async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const msg = 'Offline Mode: Google / Gmail connect karne ke liye internet chahiye.';
      setContactSyncStatus({ type: 'error', message: msg });
      setGmailNotice({ type: 'error', message: msg });
      return;
    }
    setIsSyncingContacts(true);
    setContactSyncStatus(null);
    setGmailNotice(null);
    try {
      const { user, accessToken } = await googleSignIn();
      const email = user.email || '';
      const displayName = user.displayName || '';
      setGoogleUser({ email, displayName });
      setCloudUserEmail(email || displayName || 'Signed in');
      setNeedsGoogleAuth(false);
      await syncWithGoogleToken(accessToken);
      setGmailNotice({
        type: 'success',
        message: `Gmail connected: ${email || displayName}`,
      });
    } catch (err) {
      setIsSyncingContacts(false);
      const message =
        err instanceof Error
          ? err.message
          : 'Google sign-in was cancelled or blocked.';
      setContactSyncStatus({
        type: 'error',
        message,
      });
      setGmailNotice({ type: 'error', message });
    }
  };

  const handleSyncGoogleContacts = async () => {
    const token = getAccessToken();
    if (!token) {
      await handleConnectGoogleContacts();
      return;
    }
    await syncWithGoogleToken(token);
  };

  const handleDisconnectGoogle = async () => {
    await logoutGoogle();
    setGoogleUser(null);
    setCloudUserEmail(null);
    setNeedsGoogleAuth(true);
    setGoogleEvents([]);
    setGoogleEmails([]);
    setGoogleTasks([]);
    setContactSyncStatus(null);
    setGmailNotice({ type: 'success', message: 'Gmail account signed out.' });
  };

  const handleConfirmGoogleAction = async (action: PendingGoogleAction) => {
    setIsApplyingGoogleAction(true);
    try {
      let token = getAccessToken();
      if (!token) {
        const signInResult = await googleSignIn();
        token = signInResult.accessToken;
        setGoogleUser({
          email: signInResult.user.email || '',
          displayName: signInResult.user.displayName || '',
        });
        setNeedsGoogleAuth(false);
      }

      if (action.kind === 'send_email') {
        await sendGmailMessage(token, {
          to: action.to,
          subject: action.subject,
          body: action.body,
        });
        setContactSyncStatus({
          type: 'success',
          message: `Email sent to ${action.to}.`,
        });
      } else if (action.kind === 'schedule_calendar_event') {
        const created = await createCalendarEvent(token, {
          summary: action.summary,
          startIso: action.startIso,
          endIso: action.endIso,
          location: action.location,
          description: action.description,
        });
        setGoogleEvents((prev) => [created, ...prev]);
        setContactSyncStatus({
          type: 'success',
          message: `Scheduled event "${created.summary}" on Google Calendar.`,
        });
      } else if (action.kind === 'create_google_task') {
        const created = await createGoogleTask(token, {
          title: action.title,
          notes: action.notes,
          dueIso: action.dueIso,
        });
        setGoogleTasks((prev) => [created, ...prev]);
        setContactSyncStatus({
          type: 'success',
          message: `Added "${created.title}" to Google Tasks.`,
        });
      } else if (action.kind === 'complete_google_task') {
        await completeGoogleTask(token, action.taskId);
        setGoogleTasks((prev) => prev.filter((t) => t.id !== action.taskId));
        setContactSyncStatus({
          type: 'success',
          message: `Completed "${action.title}" in Google Tasks.`,
        });
      }
      setPendingGoogleAction(null);
    } catch (err) {
      setContactSyncStatus({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Failed to update Google Workspace.',
      });
    } finally {
      setIsApplyingGoogleAction(false);
    }
  };

  const handlePlaceCall = (
    contactName: string,
    phone: string,
    initiatedBy: 'manual' | 'jarvis' = 'manual',
    skipAutoDial = false
  ) => {
    const clean = sanitizeTel(phone);
    if (!clean) return;
    const entry: CallLogItem = {
      id: crypto.randomUUID(),
      contactName,
      phone: clean,
      timestamp: Date.now(),
      initiatedBy,
    };
    setCallLogs((prev) => [entry, ...prev].slice(0, 50));
    setLastCallDispatch(entry);
    if (!skipAutoDial) {
      triggerNativeDial(clean);
    }
  };

  const handleExecuteSmartDeviceCommand = (
    deviceId: string,
    action: SmartCommandAction,
    value?: number,
    colorHex?: string
  ): string => {
    const target = smartDevicesRef.current.find((d) => d.id === deviceId);
    if (!target) return 'Smart device not found.';

    const { updated, summary } = applySmartDeviceCommandLocal(
      target,
      action,
      value,
      colorHex
    );

    setSmartDevices((prev) =>
      prev.map((d) => (d.id === deviceId ? updated : d))
    );

    if (target.protocol !== 'virtual' && target.protocol !== 'matter_ble') {
      void dispatchIotBridgeCommand(
        target,
        smartHubConfigRef.current,
        smartHubSecretsRef.current,
        action,
        value,
        colorHex
      ).then((res) => {
        setSmartDevices((prev) =>
          prev.map((d) =>
            d.id === deviceId
              ? { ...d, lastProtocolStatus: res.statusText }
              : d
          )
        );
      });
    }

    return summary;
  };

  const handleRunSmartRoutine = (
    routineId: string,
    triggeredByScheduler = false
  ): string => {
    const routine = smartRoutinesRef.current.find((r) => r.id === routineId);
    if (!routine) return 'Routine not found.';

    const stepSummaries: string[] = [];
    for (const act of routine.actions) {
      const resSummary = handleExecuteSmartDeviceCommand(
        act.deviceId,
        act.action,
        act.value
      );
      stepSummaries.push(resSummary);
    }

    if (routine.playMediaQuery?.trim()) {
      const mediaUrl = buildMediaUrl('youtube', routine.playMediaQuery.trim());
      triggerAppAnchor(mediaUrl);
      setPendingAppLaunch({
        id: crypto.randomUUID(),
        appId: 'youtube',
        appName: 'YouTube',
        actionLabel: `Routine Media: ${routine.name}`,
        detail: routine.playMediaQuery.trim(),
        url: mediaUrl,
        category: 'media',
        isDirectProtocol: false,
        createdAt: Date.now(),
      });
    }

    if (triggeredByScheduler) {
      const now = new Date();
      const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      setSmartRoutines((prev) =>
        prev.map((r) =>
          r.id === routineId ? { ...r, lastTriggeredDate: todayKey } : r
        )
      );
    }

    if (routine.speakAnnouncement) {
      return `Routine "${routine.name}" executed · ${routine.speakAnnouncement}`;
    }
    return stepSummaries.length > 0
      ? `Routine "${routine.name}" · ${stepSummaries.join(', ')}`
      : `Routine "${routine.name}" executed`;
  };

  // 30-second scheduler for Alexa-style daily clock routines (HH:MM)
  useEffect(() => {
    const checkSchedules = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

      for (const rt of smartRoutinesRef.current) {
        if (
          rt.enabled &&
          rt.scheduleEnabled &&
          rt.scheduleTime === hhmm &&
          rt.lastTriggeredDate !== todayKey
        ) {
          handleRunSmartRoutine(rt.id, true);
        }
      }
    };

    const timer = window.setInterval(checkSchedules, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const recordPermissionAudit = useCallback(
    (
      permissionId: SystemPermissionId,
      actor: PermissionAuditEntry['actor'],
      action: string,
      outcome: PermissionAuditEntry['outcome'],
      detail: string
    ) => {
      const entry: PermissionAuditEntry = {
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        permissionId,
        actor,
        action,
        outcome,
        detail,
      };
      setPermissionAuditLog((prev) => [entry, ...prev].slice(0, 150));
      if (outcome === 'allowed') {
        setStoredPermissions((prev) =>
          mergeDefaultPermissions(prev).map((p) =>
            p.id === permissionId ? { ...p, lastAccessedAt: Date.now() } : p
          )
        );
      }
    },
    [setPermissionAuditLog, setStoredPermissions]
  );

  const screenPolicyLevel: PermissionAccessLevel =
    systemPermissions.find((p) => p.id === 'screen_control')?.accessLevel ||
    'allow';

  const handleScreenAudit = useCallback(
    (action: string, outcome: 'allowed' | 'blocked', detail: string) => {
      recordPermissionAudit('screen_control', 'user', action, outcome, detail);
    },
    [recordPermissionAudit]
  );

  const screenShare = useScreenShare({
    permissionLevel: screenPolicyLevel,
    onRecordAudit: handleScreenAudit,
    onPermissionStateSync: refreshBrowserHardwareStatus,
  });

  const refreshCurrentLocation = useCallback(
    async (opts?: {
      nearbyCategory?: string;
      silent?: boolean;
    }): Promise<LocationSnapshot | null> => {
      const geoPolicy = systemPermissionsRef.current.find(
        (p) => p.id === 'geolocation'
      );
      if (geoPolicy?.accessLevel === 'deny') {
        const msg =
          'Location access is set to DENY in Jarvis Security settings.';
        setLocationError(msg);
        recordPermissionAudit(
          'geolocation',
          'user',
          'get_current_location',
          'blocked',
          msg
        );
        return null;
      }

      if (!opts?.silent) {
        setIsLocating(true);
      }
      setLocationError(null);
      try {
        const loc = await detectFullCurrentLocation({ highAccuracy: true });
        lastGeocodeCoordsRef.current = {
          lat: loc.lat,
          lng: loc.lng,
          at: Date.now(),
        };

        let finalLoc = loc;
        if (opts?.nearbyCategory) {
          setIsSearchingNearby(true);
          setActiveNearbyCategory(opts.nearbyCategory);
          try {
            const nearbyPlaces = await fetchNearbyPlaces(
              loc.lat,
              loc.lng,
              opts.nearbyCategory
            );
            finalLoc = { ...loc, nearbyPlaces };
          } catch {
            // Keep resolved location even if nearby fails
          } finally {
            setIsSearchingNearby(false);
          }
        } else if (currentLocationRef.current?.nearbyPlaces) {
          finalLoc = {
            ...loc,
            nearbyPlaces: currentLocationRef.current.nearbyPlaces,
          };
        }

        currentLocationRef.current = finalLoc;
        setCurrentLocation(finalLoc);
        if (isAutoTimelineEnabled()) {
          const matched = findMatchingSavedPlace(finalLoc.lat, finalLoc.lng);
          recordLocationVisit(
            matched ? { ...finalLoc, shortLabel: matched.place.name } : finalLoc,
            { source: 'gps', note: matched?.place.reminderText }
          );
          if (matched && shouldTriggerGeofenceAlert(matched.place.id)) {
            const msg = matched.place.reminderText
              ? `${matched.place.name} par pahunche — Reminder: ${matched.place.reminderText}`
              : `${matched.place.name} par pahunche (Saved Place)`;
            setGeofenceToast(msg);
            showBrowserNotification('Jarvis Location Alert', msg);
            window.setTimeout(() => setGeofenceToast(null), 8000);
          }
        }
        refreshBrowserHardwareStatus();
        recordPermissionAudit(
          'geolocation',
          'user',
          'get_current_location',
          'allowed',
          finalLoc.shortLabel
        );
        return finalLoc;
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to fetch GPS location.';
        setLocationError(msg);
        refreshBrowserHardwareStatus();
        return null;
      } finally {
        if (!opts?.silent) {
          setIsLocating(false);
        }
      }
    },
    [recordPermissionAudit, refreshBrowserHardwareStatus, setCurrentLocation]
  );

  const handleSearchNearbyPlaces = useCallback(
    async (category: string) => {
      const geoPolicy = systemPermissionsRef.current.find(
        (p) => p.id === 'geolocation'
      );
      if (geoPolicy?.accessLevel === 'deny') {
        setLocationError(
          'Location access is set to DENY in Jarvis Security settings.'
        );
        return;
      }

      setIsSearchingNearby(true);
      setActiveNearbyCategory(category);
      setLocationError(null);
      try {
        let baseLoc = currentLocationRef.current;
        if (!baseLoc) {
          baseLoc = await refreshCurrentLocation({ silent: true });
        }
        if (!baseLoc) return;
        const places = await fetchNearbyPlaces(
          baseLoc.lat,
          baseLoc.lng,
          category
        );
        const updated: LocationSnapshot = {
          ...baseLoc,
          nearbyPlaces: places,
          updatedAt: Date.now(),
        };
        currentLocationRef.current = updated;
        setCurrentLocation(updated);
      } catch (err) {
        setLocationError(
          err instanceof Error ? err.message : 'Unable to search nearby places.'
        );
      } finally {
        setIsSearchingNearby(false);
      }
    },
    [refreshCurrentLocation, setCurrentLocation]
  );

  const handleShareLocation = useCallback((loc?: LocationSnapshot | null) => {
    const target = loc || currentLocationRef.current;
    if (!target) {
      setLocationError('Pehle location detect karein, phir share karein.');
      return;
    }
    const shareTitle = `My Location · ${target.shortLabel}`;
    const shareText = `${target.formattedAddress}\nGPS: ${target.lat.toFixed(6)}, ${target.lng.toFixed(6)}\nMap: ${target.googleMapsUrl}`;
    void shareViaSystemSheet({
      title: shareTitle,
      text: shareText,
      url: target.googleMapsUrl,
    });
    setPendingAppLaunch({
      id: crypto.randomUUID(),
      appId: 'share',
      appName: 'Share Location',
      actionLabel: target.shortLabel,
      detail: target.formattedAddress,
      url: target.googleMapsUrl,
      category: 'navigation',
      shareTitle,
      shareText,
      createdAt: Date.now(),
    });
  }, []);

  // Auto-locate when opening Location tab if needed
  useEffect(() => {
    if (activeView !== 'location') return;
    const geoPolicy = systemPermissionsRef.current.find(
      (p) => p.id === 'geolocation'
    );
    if (geoPolicy?.accessLevel !== 'allow') return;
    const prev = currentLocationRef.current;
    if (!prev || Date.now() - prev.updatedAt > 120_000) {
      void refreshCurrentLocation({ silent: false });
    }
  }, [activeView, refreshCurrentLocation]);

  // Continuous live GPS watchPosition when Live Tracking is ON
  useEffect(() => {
    if (!liveTrackingEnabled) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError('Geolocation is not supported in this browser.');
      setLiveTrackingEnabled(false);
      return;
    }
    const geoPolicy = systemPermissionsRef.current.find(
      (p) => p.id === 'geolocation'
    );
    if (geoPolicy?.accessLevel === 'deny') {
      setLiveTrackingEnabled(false);
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      async (pos) => {
        setLocationError(null);
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyMeters:
            typeof pos.coords.accuracy === 'number'
              ? Math.round(pos.coords.accuracy)
              : null,
          altitudeMeters:
            typeof pos.coords.altitude === 'number'
              ? Math.round(pos.coords.altitude)
              : null,
          speedMps:
            typeof pos.coords.speed === 'number'
              ? Math.round(pos.coords.speed * 10) / 10
              : null,
          headingDeg:
            typeof pos.coords.heading === 'number'
              ? Math.round(pos.coords.heading)
              : null,
          timestamp: pos.timestamp || Date.now(),
        };

        const last = lastGeocodeCoordsRef.current;
        const movedMeters = last
          ? distanceMeters(last.lat, last.lng, coords.lat, coords.lng)
          : Infinity;
        const ageMs = last ? Date.now() - last.at : Infinity;

        if (!currentLocationRef.current || movedMeters > 60 || ageMs > 60_000) {
          lastGeocodeCoordsRef.current = {
            lat: coords.lat,
            lng: coords.lng,
            at: Date.now(),
          };
          const resolved = await reverseGeocodeLocation(coords);
          const merged: LocationSnapshot = {
            ...resolved,
            nearbyPlaces: currentLocationRef.current?.nearbyPlaces,
          };
          currentLocationRef.current = merged;
          setCurrentLocation(merged);
          if (isAutoTimelineEnabled()) {
            const matched = findMatchingSavedPlace(merged.lat, merged.lng);
            recordLocationVisit(
              matched ? { ...merged, shortLabel: matched.place.name } : merged,
              { source: 'live', note: matched?.place.reminderText }
            );
            if (matched && shouldTriggerGeofenceAlert(matched.place.id)) {
              const msg = matched.place.reminderText
                ? `${matched.place.name} par pahunche — Reminder: ${matched.place.reminderText}`
                : `${matched.place.name} par pahunche (Saved Place)`;
              setGeofenceToast(msg);
              showBrowserNotification('Jarvis Location Alert', msg);
              window.setTimeout(() => setGeofenceToast(null), 8000);
            }
          }
        } else if (currentLocationRef.current) {
          const updated: LocationSnapshot = {
            ...currentLocationRef.current,
            lat: coords.lat,
            lng: coords.lng,
            accuracyMeters: coords.accuracyMeters,
            altitudeMeters: coords.altitudeMeters,
            speedMps: coords.speedMps,
            headingDeg: coords.headingDeg,
            updatedAt: Date.now(),
          };
          currentLocationRef.current = updated;
          setCurrentLocation(updated);
          if (isAutoTimelineEnabled()) {
            touchLatestTimelineDwell(coords.lat, coords.lng, updated.updatedAt);
          }
        }
      },
      (err) => {
        if (err.code === 1) {
          setLocationError(
            'Browser / Phone settings me Location ko "Allow" kar dein, phir live tracking automatic chalegi.'
          );
        } else {
          setLocationError(err.message || 'Live GPS tracking interrupted.');
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 15000,
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [liveTrackingEnabled, setCurrentLocation, setLiveTrackingEnabled]);

  // One-time upgrade: ensure location policy is set to allow (unless explicitly denied)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const migrationKey = 'jarvis_location_perm_default_allow_v1';
    try {
      if (window.localStorage.getItem(migrationKey) === 'done') return;
      window.localStorage.setItem(migrationKey, 'done');
      window.localStorage.setItem('jarvis_auto_timeline_enabled_v1', 'true');
      setStoredPermissions((prev) =>
        mergeDefaultPermissions(prev).map((p) =>
          p.id === 'geolocation' && p.accessLevel === 'ask'
            ? { ...p, accessLevel: 'allow' }
            : p
        )
      );
      setLiveTrackingEnabled(true);
    } catch {
      // Ignore storage errors
    }
  }, [setLiveTrackingEnabled, setStoredPermissions]);

  // Silent startup location check-in if permission is already granted (no popup)
  useEffect(() => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.permissions?.query ||
      !navigator.geolocation ||
      !isAutoTimelineEnabled()
    ) {
      return;
    }
    const geoPolicy = systemPermissionsRef.current.find(
      (p) => p.id === 'geolocation'
    );
    if (geoPolicy?.accessLevel === 'deny') return;

    let cancelled = false;
    void navigator.permissions
      .query({ name: 'geolocation' as PermissionName })
      .then((status) => {
        if (!cancelled && status.state === 'granted' && !currentLocationRef.current) {
          void refreshCurrentLocation({ silent: true });
        }
      })
      .catch(() => {
        // Ignore browsers without permissions.query geolocation support
      });
    return () => {
      cancelled = true;
    };
  }, [refreshCurrentLocation]);

  const showScreenTargetHint = (
    hint: ScreenTargetHint,
    autoClearMs?: number
  ) => {
    if (screenHintTimerRef.current) {
      window.clearTimeout(screenHintTimerRef.current);
      screenHintTimerRef.current = null;
    }
    setScreenTargetHint(hint);
    if (autoClearMs && autoClearMs > 0) {
      screenHintTimerRef.current = window.setTimeout(() => {
        setScreenTargetHint(null);
        screenHintTimerRef.current = null;
      }, autoClearMs);
    }
  };

  const handleTestExternalBridge = async (): Promise<{
    ok: boolean;
    message: string;
  }> => {
    const res = await testExternalBridgeConnection(
      externalBridgeConfigRef.current,
      externalBridgeSecretsRef.current
    );
    setExternalBridgeConfig((prev) => ({
      ...prev,
      connected: res.ok,
      lastPingAt: Date.now(),
      lastStatus: res.message,
    }));
    return { ok: res.ok, message: res.message };
  };

  const handleDispatchExternalCommand = async (
    command: ExternalCommandPayload
  ): Promise<{ ok: boolean; message: string }> => {
    const res = await dispatchExternalBridgeCommand(
      externalBridgeConfigRef.current,
      externalBridgeSecretsRef.current,
      command
    );
    setExternalBridgeConfig((prev) => ({
      ...prev,
      connected: res.ok,
      lastPingAt: Date.now(),
      lastStatus: res.message,
    }));
    recordPermissionAudit(
      'screen_control',
      'user',
      `external:${command.action}`,
      res.ok ? 'allowed' : 'blocked',
      res.message
    );
    return { ok: res.ok, message: res.message };
  };

  const handleUpdatePermissionPolicy = (
    id: SystemPermissionId,
    updates: Partial<Pick<SystemPermissionPolicy, 'accessLevel' | 'requireVoiceLock'>>
  ) => {
    setStoredPermissions((prev) =>
      mergeDefaultPermissions(prev).map((p) =>
        p.id === id ? { ...p, ...updates } : p
      )
    );
  };

  const handleLockdownSensitive = () => {
    setStoredPermissions((prev) =>
      mergeDefaultPermissions(prev).map((p) => {
        if (p.id === 'camera' || p.id === 'geolocation') {
          return { ...p, accessLevel: 'deny', requireVoiceLock: true };
        }
        if (
          p.id === 'smart_home_iot' ||
          p.id === 'internal_app_control' ||
          p.id === 'google_workspace' ||
          p.id === 'screen_control'
        ) {
          return { ...p, accessLevel: 'ask', requireVoiceLock: true };
        }
        return p;
      })
    );
    recordPermissionAudit(
      'internal_app_control',
      'user',
      'lockdown_permissions',
      'allowed',
      'Camera/Location denied; Screen Control, Smart Home, Google & App Control set to Ask'
    );
  };

  const handleExportWorkspaceSnapshot = () => {
    const snapshot = {
      exportedAt: new Date().toISOString(),
      assistantName: profile.assistantName || 'Jarvis',
      profile: {
        ...profile,
        ownerVoicePrint: profile.ownerVoicePrint ? '[BIOMETRIC_OMITTED]' : null,
      },
      memories,
      tasks,
      notes,
      contacts,
      connectedApps,
      smartDevices,
      smartRoutines,
      systemPermissions: systemPermissionsRef.current,
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jarvis-workspace-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    recordPermissionAudit(
      'internal_app_control',
      'user',
      'export_workspace',
      'allowed',
      'Exported non-secret workspace snapshot JSON'
    );
  };

  const runFullDiagnostics = useCallback(async (probeModels = false) => {
    setIsProbingServer(true);
    try {
      const checks = runClientDiagnostics({
        conversations: conversationsRef.current,
        isGenerating: isGeneratingRef.current,
        profile: profileRef.current,
        systemPermissions: systemPermissionsRef.current,
        externalBridge: externalBridgeConfigRef.current,
        voiceStatus: voiceHudStateRef.current.status,
        voiceError: voiceHudStateRef.current.error,
      });
      setDiagnosticChecks(checks);
      const srv = await fetchServerHealth(probeModels);
      setServerHealth(srv);
      return { checks, serverHealth: srv };
    } finally {
      setIsProbingServer(false);
    }
  }, []);

  const runRepairActions = useCallback(
    async (actionIds: SelfHealRepairActionId[] | 'all', symptom?: string) => {
      setIsHealing(true);
      try {
        if (actionIds === 'all' || actionIds.includes('clear_stuck_streams')) {
          abortControllerRef.current?.abort();
          setIsGenerating(false);
        }

        const res = await applyClientSelfRepairs(actionIds, {
          getConversations: () => conversationsRef.current,
          setConversations: (next) => setConversations(next),
          getProfile: () => profileRef.current,
          setProfile: (updater) => setProfile(updater),
          getPermissions: () => systemPermissionsRef.current,
          setPermissions: (next) => setStoredPermissions(next),
          onResetVoiceSession: () => setVoiceActivateTick((t) => t + 1),
          onTestExternalBridge: async () => {
            const bridgeRes = await handleTestExternalBridge();
            return bridgeRes.message;
          },
        });

        const checks = runClientDiagnostics({
          conversations: conversationsRef.current,
          isGenerating: false,
          profile: profileRef.current,
          systemPermissions: systemPermissionsRef.current,
          externalBridge: externalBridgeConfigRef.current,
          voiceStatus: voiceHudStateRef.current.status,
          voiceError: voiceHudStateRef.current.error,
        });
        setDiagnosticChecks(checks);

        const srv = await fetchServerHealth(false);
        setServerHealth(srv);

        const hasFail = checks.some((c) => c.status === 'fail') || !srv.ok;
        const hasWarn = checks.some((c) => c.status === 'warn');
        const report: SelfHealRunReport = {
          ranAt: Date.now(),
          overallStatus: hasFail ? 'error' : hasWarn ? 'warning' : 'healthy',
          checks,
          actionsTaken: res.actionsTaken,
          fixedCount: res.fixedCount,
          serverHealth: srv,
        };
        setLastHealReport(report);

        recordPermissionAudit(
          'internal_app_control',
          'user',
          'self_heal_repair',
          'allowed',
          res.actionsTaken.length > 0
            ? res.actionsTaken.join('; ')
            : `Scanned cleanly${symptom ? ` (${symptom.slice(0, 60)})` : ''}`
        );

        return report;
      } finally {
        setIsHealing(false);
      }
    },
    []
  );

  const runAiRootCauseDiagnosis = useCallback(async (symptom?: string) => {
    setIsAnalyzingAi(true);
    try {
      const { checks, serverHealth: srv } = await runFullDiagnostics(false);
      const advice = await requestAiSelfDiagnosis({
        incidents: getJarvisIncidents(),
        checks,
        symptom,
        languageMode: profileRef.current.languageMode,
        serverHealth: srv,
      });
      setAiRepairAdvice(advice);
      return advice;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to run AI diagnosis.';
      recordJarvisIncident({ source: 'api', message });
      return null;
    } finally {
      setIsAnalyzingAi(false);
    }
  }, [runFullDiagnostics]);

  const handleAutoFixFromError = useCallback(
    (errorText: string) => {
      recordJarvisIncident({
        source: 'api',
        message: errorText,
      });
      setPermissionsSection('self_heal');
      setActiveView('permissions');
      void runRepairActions('all', errorText);
      void runAiRootCauseDiagnosis(errorText);
    },
    [runAiRootCauseDiagnosis, runRepairActions]
  );

  const executeToolAction = (
    name: ToolAction['name'],
    args: Record<string, unknown>,
    skipPermissionGate = false
  ): string => {
    const isOpeningPermissions =
      (name === 'set_app_control' && args.openView === 'permissions') ||
      (name === 'control_internal_app' &&
        args.action === 'switch_view' &&
        args.target === 'permissions');

    const { permissionId, isHighPrivilege } = mapToolToPermission(name, args);
    if (!skipPermissionGate && !isOpeningPermissions) {
      const policy = systemPermissionsRef.current.find(
        (p) => p.id === permissionId
      );
      if (policy) {
        if (policy.accessLevel === 'deny') {
          recordPermissionAudit(
            permissionId,
            'ai_assistant',
            name,
            'blocked',
            `Blocked by ${policy.label} = DENY`
          );
          return `Blocked by Security Policy (${policy.label} is set to DENY). Open Security tab to allow.`;
        }
        if (
          policy.accessLevel === 'ask' ||
          (policy.requireVoiceLock && isHighPrivilege)
        ) {
          recordPermissionAudit(
            permissionId,
            'ai_assistant',
            name,
            'prompted',
            `Approval requested for ${name}`
          );
          setPendingPermissionPrompt({
            id: crypto.randomUUID(),
            permissionId,
            actionLabel: `${policy.label} (${name})`,
            detail: JSON.stringify(args).slice(0, 220),
            toolName: name,
            toolArgs: args,
            createdAt: Date.now(),
          });
          return `Permission approval requested · ${policy.label}`;
        }
      }
    }

    recordPermissionAudit(
      permissionId,
      'ai_assistant',
      name,
      'allowed',
      Object.keys(args).slice(0, 4).join(', ') || 'executed'
    );

    if (name === 'save_memory') {
      const fact = String(args.fact || '');
      const rawCat = String(args.category || 'preference');
      const cat: MemoryItem['category'] =
        rawCat === 'personal' || rawCat === 'work' || rawCat === 'goal'
          ? rawCat
          : 'preference';
      if (fact) handleAddMemory(fact, cat);
      return `Saved to memory · "${fact}"`;
    }
    if (name === 'create_task') {
      const title = String(args.title || '');
      const rawPrio = String(args.priority || 'medium');
      const prio: TaskItem['priority'] =
        rawPrio === 'low' || rawPrio === 'high' ? rawPrio : 'medium';
      const due = args.dueLabel ? String(args.dueLabel) : undefined;
      if (title) handleAddTask(title, prio, due);
      return `Added task · "${title}"${due ? ` (${due})` : ''}`;
    }
    if (name === 'complete_task') {
      const q = String(args.taskTitle || '');
      const completedTitle = handleCompleteTaskByTitle(q);
      return `Completed task · "${completedTitle}"`;
    }
    if (name === 'save_note') {
      const title = String(args.title || 'Quick Note');
      const content = String(args.content || '');
      handleAddNote(title, content);
      return `Saved note · "${title}"`;
    }
    if (name === 'place_call') {
      const rawTarget = String(args.target || '').trim();
      const preferCallLog = Boolean(args.preferCallLog);
      const rawFilter = String(args.callTypeFilter || 'any').toLowerCase();
      const callTypeFilter: 'any' | 'missed' | 'incoming' | 'outgoing' =
        rawFilter === 'missed' ||
        rawFilter === 'incoming' ||
        rawFilter === 'outgoing'
          ? rawFilter
          : 'any';

      const cachedMatch = rawTarget
        ? resolveRecipientTarget(rawTarget, contactsRef.current, callLogsRef.current, {
            preferCallLog,
            callTypeFilter,
          })
        : null;

      if (
        isNativePhoneBridgeSupported() &&
        rawTarget &&
        (preferCallLog || callTypeFilter !== 'any' || !cachedMatch?.phone)
      ) {
        if (cachedMatch?.phone) {
          args.resolvedPhone = sanitizeTel(cachedMatch.phone);
        }
        void refreshLivePhoneDataIfNative(true).then((freshData) => {
          const freshMatch = resolveRecipientTarget(
            rawTarget,
            freshData.contacts,
            freshData.callLogs,
            {
              preferCallLog,
              callTypeFilter,
            }
          );
          const finalMatch = freshMatch?.phone ? freshMatch : cachedMatch;
          if (finalMatch?.phone) {
            handlePlaceCall(finalMatch.name, finalMatch.phone, 'jarvis');
          } else {
            setActiveView('calls');
            setContactSyncStatus({
              type: 'error',
              message: `Contacts aur Call Log me "${rawTarget}" nahi mila — Calls tab me Contact/Call Log sync check karein.`,
            });
          }
        });
        return cachedMatch?.phone
          ? `Syncing live Phone & Call Log · calling "${cachedMatch.name}" (${cachedMatch.phone})`
          : `Checking live Phone Contacts & Call Log for "${rawTarget}"...`;
      }

      const phoneToDial = cachedMatch?.phone || '';
      const displayName = cachedMatch?.name || rawTarget;
      if (phoneToDial) {
        args.resolvedPhone = sanitizeTel(phoneToDial);
        handlePlaceCall(displayName, phoneToDial, 'jarvis');
        return `Calling · "${displayName}" (${phoneToDial})${cachedMatch?.matchedFrom === 'call_log' ? ' from Call Log' : cachedMatch?.matchedFrom === 'contact' ? ' from Contacts' : ''}`;
      }
      setActiveView('calls');
      return `Contact or call log entry "${rawTarget}" not found — opened Calls tab`;
    }
    if (name === 'schedule_calendar_event') {
      const summary = String(args.summary || 'New Event');
      const startIso = String(args.startIso || new Date().toISOString());
      const endIso = String(
        args.endIso || new Date(Date.now() + 3600000).toISOString()
      );
      setPendingGoogleAction({
        id: crypto.randomUUID(),
        kind: 'schedule_calendar_event',
        summary,
        startIso,
        endIso,
        location: args.location ? String(args.location) : undefined,
        description: args.description ? String(args.description) : undefined,
      });
      return `Review & confirm event · "${summary}"`;
    }
    if (name === 'send_email') {
      const to = String(args.to || '');
      const subject = String(args.subject || '(No subject)');
      const body = String(args.body || '');
      setPendingGoogleAction({
        id: crypto.randomUUID(),
        kind: 'send_email',
        to,
        subject,
        body,
      });
      return `Review & confirm email · "${subject}" to ${to}`;
    }
    if (name === 'create_google_task') {
      const title = String(args.title || 'New Task');
      setPendingGoogleAction({
        id: crypto.randomUUID(),
        kind: 'create_google_task',
        title,
        notes: args.notes ? String(args.notes) : undefined,
        dueIso: args.dueIso ? String(args.dueIso) : undefined,
      });
      return `Review & confirm Google Task · "${title}"`;
    }
    if (name === 'delete_memory') {
      if (args.clearAll === true) {
        setMemories([]);
        return 'Cleared all saved memories';
      }
      const query = String(args.query || '').trim().toLowerCase();
      if (!query) return 'No memory query provided';
      let removedFact = '';
      setMemories((prev) =>
        prev.filter((m) => {
          if (!removedFact && m.fact.toLowerCase().includes(query)) {
            removedFact = m.fact;
            return false;
          }
          return true;
        })
      );
      return removedFact
        ? `Forgot memory · "${removedFact}"`
        : `Removed memory matching "${query}"`;
    }
    if (name === 'update_persona') {
      const updatedLabels: string[] = [];
      let needsVoiceEnroll = false;

      setProfile((prev) => {
        const next = { ...prev };
        if (typeof args.userName === 'string') {
          next.userName = args.userName.trim();
          updatedLabels.push(`Your Name → ${next.userName}`);
        }
        if (typeof args.addressAs === 'string') {
          next.addressAs = args.addressAs.trim();
          updatedLabels.push(`Address As → ${next.addressAs}`);
        }
        if (typeof args.assistantName === 'string') {
          next.assistantName = args.assistantName.trim() || 'Jarvis';
          updatedLabels.push(`Assistant → ${next.assistantName}`);
        }
        if (typeof args.bio === 'string') {
          next.bio = args.bio.trim();
          updatedLabels.push('About You');
        }
        if (
          args.languageMode === 'auto' ||
          args.languageMode === 'hinglish' ||
          args.languageMode === 'english' ||
          args.languageMode === 'hindi'
        ) {
          next.languageMode = args.languageMode as LanguageMode;
          updatedLabels.push(`Language → ${next.languageMode}`);
        }
        if (
          args.toneMode === 'jarvis' ||
          args.toneMode === 'versatile' ||
          args.toneMode === 'warm' ||
          args.toneMode === 'concise' ||
          args.toneMode === 'analytical'
        ) {
          next.toneMode = args.toneMode as ToneMode;
          updatedLabels.push(`Tone → ${next.toneMode}`);
        }
        if (
          args.voiceName === 'Kore' ||
          args.voiceName === 'Puck' ||
          args.voiceName === 'Charon' ||
          args.voiceName === 'Fenrir' ||
          args.voiceName === 'Zephyr'
        ) {
          next.voiceName = args.voiceName as VoiceName;
          updatedLabels.push(`Voice → ${next.voiceName}`);
        }
        if (typeof args.autoSpeak === 'boolean') {
          next.autoSpeak = args.autoSpeak;
          updatedLabels.push(`Auto-Speak → ${args.autoSpeak ? 'On' : 'Off'}`);
        }
        if (typeof args.alwaysActive === 'boolean') {
          next.alwaysActive = args.alwaysActive;
          updatedLabels.push(
            `Always Active → ${args.alwaysActive ? 'On' : 'Off'}`
          );
        }
        if (typeof args.lockScreenMode === 'boolean') {
          next.lockScreenMode = args.lockScreenMode;
          updatedLabels.push(
            `Lock-Screen Mode → ${args.lockScreenMode ? 'On' : 'Off'}`
          );
        }
        if (typeof args.customInstructions === 'string') {
          next.customInstructions = args.customInstructions.trim();
          updatedLabels.push('Custom Instructions');
        }
        if (typeof args.voiceLockEnabled === 'boolean') {
          if (args.voiceLockEnabled && !prev.ownerVoicePrint?.audioBase64) {
            needsVoiceEnroll = true;
          } else {
            next.voiceLockEnabled = args.voiceLockEnabled;
            updatedLabels.push(
              `Voice Lock → ${args.voiceLockEnabled ? 'On' : 'Off'}`
            );
          }
        }
        return next;
      });

      if (needsVoiceEnroll) {
        setActiveView('voice');
        return 'Voiceprint not saved yet — opening Voice setup';
      }
      return updatedLabels.length > 0
        ? `Updated settings · ${updatedLabels.join(', ')}`
        : 'Updated persona settings';
    }
    if (name === 'delete_task') {
      const q = String(args.taskTitle || '').trim().toLowerCase();
      if (!q) return 'No task title provided';
      let deletedTitle = '';
      setTasks((prev) =>
        prev.filter((t) => {
          if (!deletedTitle && t.title.toLowerCase().includes(q)) {
            deletedTitle = t.title;
            return false;
          }
          return true;
        })
      );
      return deletedTitle
        ? `Deleted task · "${deletedTitle}"`
        : `Deleted task matching "${q}"`;
    }
    if (name === 'delete_note') {
      const q = String(args.noteTitle || '').trim().toLowerCase();
      if (!q) return 'No note title provided';
      let deletedTitle = '';
      setNotes((prev) =>
        prev.filter((n) => {
          if (!deletedTitle && n.title.toLowerCase().includes(q)) {
            deletedTitle = n.title;
            return false;
          }
          return true;
        })
      );
      return deletedTitle
        ? `Deleted note · "${deletedTitle}"`
        : `Deleted note matching "${q}"`;
    }
    if (name === 'set_app_control') {
      const changed: string[] = [];
      if (args.theme === 'dark' || args.theme === 'light') {
        setTheme(args.theme);
        changed.push(`Theme → ${args.theme}`);
      }
      if (
        args.openView === 'chat' ||
        args.openView === 'voice' ||
        args.openView === 'vision' ||
        args.openView === 'location' ||
        args.openView === 'home' ||
        args.openView === 'apps' ||
        args.openView === 'calls' ||
        args.openView === 'google' ||
        args.openView === 'workspace' ||
        args.openView === 'memory' ||
        args.openView === 'permissions' ||
        args.openView === 'hub' ||
        args.openView === 'hisab' ||
        args.openView === 'docs' ||
        args.openView === 'life' ||
        args.openView === 'contractor'
      ) {
        setActiveView(args.openView as ViewMode);
        changed.push(`View → ${args.openView}`);
      }
      if (typeof args.lockScreenHud === 'boolean') {
        setLockScreenOpen(args.lockScreenHud);
        changed.push(
          args.lockScreenHud ? 'Lock Screen HUD → Open' : 'Lock Screen HUD → Closed'
        );
      }
      return changed.length > 0 ? changed.join(', ') : 'App updated';
    }
    if (name === 'send_whatsapp') {
      const waApp = connectedApps.find((a) => a.id === 'whatsapp');
      if (waApp && !waApp.enabled) {
        return 'WhatsApp is paused in Apps — enable it to send messages.';
      }
      const rawTarget = String(args.target || '').trim();
      const message = String(args.message || '').trim();
      const matched =
        rawTarget && rawTarget !== 'picker'
          ? resolveRecipientTarget(rawTarget, contactsRef.current, callLogsRef.current)
          : null;
      const phoneDigits = matched?.phone
        ? normalizePhoneForWhatsApp(matched.phone)
        : '';
      const url = buildWhatsAppUrl(phoneDigits, message);
      const nativeUrl = phoneDigits
        ? `whatsapp://send?phone=${phoneDigits}${message ? `&text=${encodeURIComponent(message)}` : ''}`
        : message
          ? `whatsapp://send?text=${encodeURIComponent(message)}`
          : 'whatsapp://';
      args.launchUrl = url;
      args.isDirectProtocol = false;
      void executeWhatsAppMessage(matched?.phone || '', message);
      const labelTarget =
        matched?.name ||
        (rawTarget && rawTarget !== 'picker' ? rawTarget : 'WhatsApp contact');
      if (!isNativePhoneBridgeSupported()) {
        setPendingAppLaunch({
          id: crypto.randomUUID(),
          appId: 'whatsapp',
          appName: 'WhatsApp',
          actionLabel: `WhatsApp → ${labelTarget}`,
          detail: message || `Open WhatsApp chat with ${labelTarget}`,
          url,
          nativeUrl,
          category: 'communication',
          isDirectProtocol: false,
          shareTitle: `Message for ${labelTarget}`,
          shareText: message || undefined,
          createdAt: Date.now(),
        });
      }
      return `WhatsApp ready · ${labelTarget}`;
    }
    if (name === 'send_sms') {
      const smsApp = connectedApps.find((a) => a.id === 'sms');
      if (smsApp && !smsApp.enabled) {
        return 'Messages (SMS) is paused in Apps — enable it first.';
      }
      const rawTarget = String(args.target || '').trim();
      const message = String(args.message || '').trim();
      const matched = rawTarget
        ? resolveRecipientTarget(rawTarget, contactsRef.current, callLogsRef.current)
        : null;
      if (!matched?.phone) {
        if (isNativePhoneBridgeSupported() && rawTarget) {
          void refreshLivePhoneDataIfNative(true).then((freshData) => {
            const freshMatch = resolveRecipientTarget(
              rawTarget,
              freshData.contacts,
              freshData.callLogs
            );
            if (freshMatch?.phone) {
              void executeDirectSms(freshMatch.phone, message, true);
            }
          });
          return `Checking live Contacts & Call Log to send SMS to "${rawTarget}"...`;
        }
        return `Contact or call log entry "${rawTarget}" not found — sync Call Log, add number in Calls, or provide digits.`;
      }
      const url = buildSmsUrl(matched.phone, message);
      args.launchUrl = url;
      args.isDirectProtocol = true;
      void executeDirectSms(matched.phone, message, true);
      if (!isNativePhoneBridgeSupported()) {
        setPendingAppLaunch({
          id: crypto.randomUUID(),
          appId: 'sms',
          appName: 'Messages (SMS)',
          actionLabel: `SMS → ${matched.name}`,
          detail: message || `Text ${matched.phone}`,
          url,
          category: 'communication',
          isDirectProtocol: true,
          shareTitle: `SMS to ${matched.name}`,
          shareText: message || undefined,
          createdAt: Date.now(),
        });
      }
      return `SMS dispatched · ${matched.name} (${matched.phone})`;
    }
    if (name === 'send_dual_message') {
      const rawTarget = String(args.target || '').trim();
      const message = String(args.message || '').trim();
      const matched = rawTarget
        ? resolveRecipientTarget(rawTarget, contactsRef.current, callLogsRef.current)
        : null;
      if (!matched?.phone) {
        if (isNativePhoneBridgeSupported() && rawTarget) {
          void refreshLivePhoneDataIfNative(true).then((freshData) => {
            const freshMatch = resolveRecipientTarget(
              rawTarget,
              freshData.contacts,
              freshData.callLogs
            );
            if (freshMatch?.phone) {
              void handleSendCommunicationMessage(
                freshMatch.name,
                freshMatch.phone,
                message,
                'both'
              );
            }
          });
          return `Checking live Contacts & Call Log to send WhatsApp + SMS to "${rawTarget}"...`;
        }
        return `Contact or call log entry "${rawTarget}" not found — sync Call Log or add number in Calls.`;
      }
      void handleSendCommunicationMessage(
        matched.name,
        matched.phone,
        message,
        'both'
      );
      return `WhatsApp + SMS dispatched · ${matched.name} (${matched.phone})`;
    }
    if (name === 'navigate_maps') {
      const mapsApp = connectedApps.find((a) => a.id === 'google_maps');
      if (mapsApp && !mapsApp.enabled) {
        return 'Google Maps is paused in Apps — enable it first.';
      }
      const destination = String(args.destination || '').trim();
      if (!destination) return 'No destination provided for Google Maps.';
      const origin = args.origin ? String(args.origin) : undefined;
      const rawMode = String(args.mode || '');
      const mode =
        rawMode === 'driving' || rawMode === 'walking' || rawMode === 'transit'
          ? rawMode
          : undefined;
      const url = buildMapsUrl(destination, origin, mode);
      args.launchUrl = url;
      args.isDirectProtocol = false;
      triggerAppAnchor(url);
      setPendingAppLaunch({
        id: crypto.randomUUID(),
        appId: 'google_maps',
        appName: 'Google Maps',
        actionLabel: origin ? 'Directions Ready' : 'Maps Search Ready',
        detail: `${origin ? `${origin} → ` : ''}${destination}${mode ? ` (${mode})` : ''}`,
        url,
        nativeUrl: `google.navigation:q=${encodeURIComponent(destination)}`,
        category: 'navigation',
        isDirectProtocol: false,
        shareTitle: `Directions to ${destination}`,
        shareText: url,
        createdAt: Date.now(),
      });
      return `Google Maps · "${destination}"`;
    }
    if (name === 'play_media') {
      const rawPlatform = String(args.platform || 'jarvis').toLowerCase();
      const query = String(args.query || 'Arijit Singh Hindi Hits').trim();
      const preloadedTracks = Array.isArray(args.tracks)
        ? (args.tracks as MusicTrack[])
        : undefined;
      const preloadedYoutubeId =
        typeof args.youtubeVideoId === 'string' ? args.youtubeVideoId : null;

      void searchAndPlayMusic(query, {
        autoPlay: true,
        preloadedTracks,
        preloadedYoutubeId,
      });

      if (
        rawPlatform === 'spotify' ||
        rawPlatform === 'ytmusic' ||
        rawPlatform === 'yt_music' ||
        rawPlatform === 'youtube'
      ) {
        const platform: 'youtube' | 'spotify' | 'ytmusic' =
          rawPlatform === 'spotify'
            ? 'spotify'
            : rawPlatform === 'ytmusic' || rawPlatform === 'yt_music'
              ? 'ytmusic'
              : 'youtube';
        const appId =
          platform === 'spotify'
            ? 'spotify'
            : platform === 'ytmusic'
              ? 'yt_music'
              : 'youtube';
        const appEntry = connectedApps.find((a) => a.id === appId);
        if (appEntry && !appEntry.enabled) {
          return `${appEntry.name} is paused in Apps — playing inside Jarvis Music instead.`;
        }
        const url = buildMediaUrl(platform, query);
        const nativeUrl =
          platform === 'spotify'
            ? query
              ? `spotify:search:${encodeURIComponent(query)}`
              : 'spotify:'
            : platform === 'youtube'
              ? query
                ? `vnd.youtube://results?search_query=${encodeURIComponent(query)}`
                : 'vnd.youtube://'
              : undefined;
        const appName =
          platform === 'spotify'
            ? 'Spotify'
            : platform === 'ytmusic'
              ? 'YouTube Music'
              : 'YouTube';
        args.launchUrl = url;
        args.isDirectProtocol = false;
        triggerAppAnchor(url);
        setPendingAppLaunch({
          id: crypto.randomUUID(),
          appId,
          appName,
          actionLabel: query ? `Play on ${appName}` : `Open ${appName}`,
          detail: query || `Launch ${appName}`,
          url,
          nativeUrl,
          category: 'media',
          isDirectProtocol: false,
          shareTitle: query || appName,
          shareText: url,
          createdAt: Date.now(),
        });
        return `Playing "${query}" in Jarvis & ${appName}`;
      }

      const firstMatched = preloadedTracks?.[0];
      return firstMatched
        ? `Playing "${firstMatched.title}" · ${firstMatched.artist}`
        : `Playing "${query || 'Music'}" in Jarvis Music`;
    }
    if (name === 'control_music') {
      const action = String(args.action || 'pause').toLowerCase();
      if (action === 'pause') {
        if (musicAudioRef.current && !musicAudioRef.current.paused) {
          musicAudioRef.current.pause();
        }
        setIsMusicPlaying(false);
        return 'Music paused';
      }
      if (action === 'resume' || action === 'play') {
        if (musicQueueRef.current.length === 0) {
          void searchAndPlayMusic('Arijit Singh Bollywood Hits', { autoPlay: true });
          return 'Started music playback';
        }
        if (musicAudioRef.current?.paused) {
          toggleMusicPlayPause();
        }
        return 'Resumed music playback';
      }
      if (action === 'next' || action === 'skip') {
        playNextTrack();
        return 'Skipped to next song';
      }
      if (action === 'previous' || action === 'prev' || action === 'back') {
        playPreviousTrack();
        return 'Playing previous song';
      }
      if (action === 'stop' || action === 'close') {
        stopAndCloseMusic();
        return 'Stopped music player';
      }
      if (action === 'shuffle') {
        setIsMusicShuffled((s) => !s);
        return 'Toggled music shuffle';
      }
      if (action === 'repeat') {
        setMusicRepeatMode((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'));
        return 'Updated music repeat mode';
      }
      if (action === 'video_mode' || action === 'video') {
        setMusicVideoOpen(true);
        return 'Opened full song video player';
      }
      if (action === 'open_music_view') {
        setActiveView('music');
        return 'Opened Music deck';
      }
      return `Music control · ${action}`;
    }
    if (name === 'open_app') {
      const appQuery = String(args.appName || '').trim();
      const searchQuery = args.query ? String(args.query).trim() : undefined;
      const customUrl = args.url ? String(args.url).trim() : undefined;
      const matched = findConnectedApp(appQuery, connectedApps);
      if (matched && !matched.enabled) {
        return `${matched.name} is turned off in Apps — enable it to connect.`;
      }
      if (!matched && !customUrl) {
        if (externalBridgeConfigRef.current.enabled && appQuery) {
          void dispatchExternalBridgeCommand(
            externalBridgeConfigRef.current,
            externalBridgeSecretsRef.current,
            { action: 'open_app', appName: appQuery }
          ).then((res) => {
            setExternalBridgeConfig((prev) => ({
              ...prev,
              connected: res.ok,
              lastPingAt: Date.now(),
              lastStatus: res.message,
            }));
          });
          return `Dispatched external launch · ${appQuery}`;
        }
        setActiveView('apps');
        return `App "${appQuery}" not linked yet — opened Apps hub so you can add it or enable External Device Bridge.`;
      }
      const appName = matched?.name || appQuery;
      const url = matched
        ? buildAppLaunchUrl(matched, searchQuery, customUrl)
        : customUrl!;
      const nativeUrl = matched
        ? buildNativeProtocolUrl(matched, searchQuery)
        : undefined;
      const direct = isDirectProtocolUrl(url);
      args.launchUrl = url;
      args.isDirectProtocol = direct;
      triggerAppAnchor(url);
      setPendingAppLaunch({
        id: crypto.randomUUID(),
        appId: matched?.id || 'custom',
        appName,
        actionLabel: searchQuery ? `${appName} Search` : `Open ${appName}`,
        detail: searchQuery ? `Query: ${searchQuery}` : url,
        url,
        nativeUrl,
        category: matched?.category || 'custom',
        isDirectProtocol: direct,
        createdAt: Date.now(),
      });
      return searchQuery ? `Opened ${appName} · "${searchQuery}"` : `Opened ${appName}`;
    }
    if (name === 'close_app') {
      const appQuery = String(args.appName || '').trim();
      const lower = appQuery.toLowerCase();
      const isAll = !lower || lower === 'all';
      const closedParts: string[] = [];

      if (
        pendingAppLaunch &&
        (isAll ||
          lower.includes('overlay') ||
          lower.includes('launcher') ||
          pendingAppLaunch.appName.toLowerCase().includes(lower) ||
          lower.includes(pendingAppLaunch.appName.toLowerCase()))
      ) {
        closedParts.push(`${pendingAppLaunch.appName} launcher`);
        setPendingAppLaunch(null);
      }

      if (
        lastCallDispatch &&
        (isAll ||
          lower.includes('call') ||
          lower.includes('phone') ||
          lower.includes('dialer') ||
          lastCallDispatch.contactName.toLowerCase().includes(lower))
      ) {
        closedParts.push(`Call screen (${lastCallDispatch.contactName})`);
        setLastCallDispatch(null);
      }

      if (lockScreenOpen && (isAll || lower.includes('lock') || lower.includes('hud'))) {
        setLockScreenOpen(false);
        closedParts.push('Lock Screen HUD');
      }

      const viewMap: Record<string, ViewMode> = {
        voice: 'voice',
        vision: 'vision',
        camera: 'vision',
        location: 'location',
        gps: 'location',
        map: 'location',
        home: 'home',
        apps: 'apps',
        calls: 'calls',
        google: 'google',
        tasks: 'workspace',
        notes: 'workspace',
        workspace: 'workspace',
        memory: 'memory',
        security: 'permissions',
        permissions: 'permissions',
      };
      const matchedView = Object.entries(viewMap).find(([k]) => lower.includes(k))?.[1];
      if ((isAll && activeView !== 'chat') || (matchedView && activeView === matchedView)) {
        const prevView = activeView;
        setActiveView('chat');
        closedParts.push(`${prevView} panel`);
      }

      const matchedConnected = !isAll
        ? findConnectedApp(appQuery, connectedApps)
        : null;
      if (matchedConnected && args.disconnect === true) {
        setStoredApps((prev) =>
          mergeDefaultConnectedApps(prev).map((a) =>
            a.id === matchedConnected.id ? { ...a, enabled: false } : a
          )
        );
        closedParts.push(`${matchedConnected.name} paused in Connected Apps`);
      } else if (matchedConnected && closedParts.length === 0) {
        closedParts.push(
          `${matchedConnected.name} active card closed (external device tabs must be closed on your phone)`
        );
      }

      if (closedParts.length === 0) {
        return `No open "${appQuery || 'app'}" overlay or internal panel was active.`;
      }
      return `Closed · ${closedParts.join(', ')}`;
    }
    if (name === 'share_content') {
      const title = args.title ? String(args.title) : 'Shared from Jarvis';
      const text = String(args.text || '').trim();
      if (!text) return 'Nothing to share.';
      void shareViaSystemSheet({ title, text });
      setPendingAppLaunch({
        id: crypto.randomUUID(),
        appId: 'share',
        appName: 'Phone Apps',
        actionLabel: 'Share to Any App',
        detail: text,
        url: '',
        category: 'communication',
        shareTitle: title,
        shareText: text,
        createdAt: Date.now(),
      });
      return `Ready to share · "${title}"`;
    }
    if (name === 'control_smart_device') {
      const targetRaw = String(args.target || '').trim();
      const roomRaw = args.room ? String(args.room).trim() : undefined;
      const validActions: SmartCommandAction[] = [
        'turn_on',
        'turn_off',
        'toggle',
        'set_brightness',
        'set_temperature',
        'set_fan_speed',
        'set_color',
        'lock',
        'unlock',
      ];
      const action: SmartCommandAction = validActions.includes(
        args.action as SmartCommandAction
      )
        ? (args.action as SmartCommandAction)
        : 'toggle';
      const val = typeof args.value === 'number' ? args.value : undefined;
      const colorHex =
        typeof args.colorHex === 'string' ? args.colorHex : undefined;

      const currentDevices = smartDevicesRef.current;
      if (currentDevices.length === 0) {
        setActiveView('home');
        return 'No smart devices paired yet — opened Home hub to add or sync devices.';
      }

      const lowerTarget = targetRaw.toLowerCase();
      if (lowerTarget === 'all' || lowerTarget.startsWith('all ')) {
        const typeHint = lowerTarget.replace(/^all\s+/, '').trim();
        const matches = currentDevices.filter((d) => {
          const roomMatch =
            !roomRaw || d.room.toLowerCase().includes(roomRaw.toLowerCase());
          const typeMatch =
            !typeHint ||
            typeHint === 'devices' ||
            d.type.toLowerCase().includes(typeHint) ||
            typeHint.includes(d.type.toLowerCase()) ||
            d.name.toLowerCase().includes(typeHint);
          return roomMatch && typeMatch;
        });

        if (matches.length === 0) {
          return `No smart devices matched "${targetRaw}".`;
        }
        const summaries = matches.map((d) =>
          handleExecuteSmartDeviceCommand(d.id, action, val, colorHex)
        );
        return `Group command · ${summaries.join(', ')}`;
      }

      const matched = findSmartDeviceByTarget(targetRaw, roomRaw, currentDevices);
      if (!matched) {
        return `Smart device "${targetRaw}" not found in Home hub.`;
      }
      return handleExecuteSmartDeviceCommand(matched.id, action, val, colorHex);
    }
    if (name === 'run_smart_routine') {
      const query = String(args.routineName || '').trim();
      const matched = findSmartRoutineByName(query, smartRoutinesRef.current);
      if (!matched) {
        return `Smart routine "${query}" not found in Home routines.`;
      }
      if (!matched.enabled) {
        return `Routine "${matched.name}" is currently paused.`;
      }
      return handleRunSmartRoutine(matched.id, false);
    }
    if (name === 'manage_smart_routine') {
      const mode = String(args.mode || 'create').toLowerCase();
      const rName = String(args.name || '').trim();
      if (!rName) return 'Routine name is required.';

      if (mode === 'delete') {
        const matched = findSmartRoutineByName(rName, smartRoutinesRef.current);
        if (!matched) return `Routine "${rName}" not found.`;
        setSmartRoutines((prev) => prev.filter((r) => r.id !== matched.id));
        return `Deleted smart routine · "${matched.name}"`;
      }

      if (mode === 'toggle') {
        const matched = findSmartRoutineByName(rName, smartRoutinesRef.current);
        if (!matched) return `Routine "${rName}" not found.`;
        const nextEnabled =
          typeof args.enabled === 'boolean' ? args.enabled : !matched.enabled;
        const nextSchedEnabled =
          typeof args.scheduleEnabled === 'boolean'
            ? args.scheduleEnabled
            : matched.scheduleEnabled;
        setSmartRoutines((prev) =>
          prev.map((r) =>
            r.id === matched.id
              ? {
                  ...r,
                  enabled: nextEnabled,
                  scheduleEnabled: nextSchedEnabled,
                  scheduleTime:
                    typeof args.scheduleTime === 'string' && args.scheduleTime
                      ? args.scheduleTime
                      : r.scheduleTime,
                }
              : r
          )
        );
        return `Updated routine "${matched.name}" (${nextEnabled ? 'Active' : 'Paused'})`;
      }

      const rawActions = Array.isArray(args.actions)
        ? (args.actions as Array<{
            deviceName?: string;
            action?: string;
            value?: number;
          }>)
        : [];
      const resolvedActions: SmartRoutineAction[] = [];
      for (const item of rawActions) {
        const dev = findSmartDeviceByTarget(
          String(item.deviceName || ''),
          undefined,
          smartDevicesRef.current
        );
        if (!dev) continue;
        resolvedActions.push({
          deviceId: dev.id,
          deviceName: dev.name,
          action: (item.action || 'turn_on') as SmartRoutineAction['action'],
          value: typeof item.value === 'number' ? item.value : undefined,
        });
      }

      const newRoutine: SmartRoutine = {
        id: `routine_${crypto.randomUUID().slice(0, 8)}`,
        name: rName,
        triggerPhrase:
          typeof args.triggerPhrase === 'string' && args.triggerPhrase.trim()
            ? args.triggerPhrase.trim()
            : rName,
        scheduleTime:
          typeof args.scheduleTime === 'string' && args.scheduleTime.trim()
            ? args.scheduleTime.trim()
            : undefined,
        scheduleEnabled: Boolean(args.scheduleEnabled),
        speakAnnouncement:
          typeof args.speakAnnouncement === 'string' &&
          args.speakAnnouncement.trim()
            ? args.speakAnnouncement.trim()
            : undefined,
        actions: resolvedActions,
        enabled: args.enabled !== false,
        createdAt: Date.now(),
      };
      setSmartRoutines((prev) => [newRoutine, ...prev]);
      return `Created smart routine · "${newRoutine.name}" (${resolvedActions.length} actions)`;
    }
    if (name === 'analyze_vision') {
      const rawMode = String(args.mode || 'detect').toLowerCase();
      const mode: VisionAnalysisMode =
        rawMode === 'ocr' || rawMode === 'describe' || rawMode === 'security'
          ? rawMode
          : 'detect';
      const prompt = typeof args.prompt === 'string' ? args.prompt.trim() : undefined;
      setPendingVisionTrigger({
        id: crypto.randomUUID(),
        mode,
        prompt,
      });
      setActiveView('vision');
      return `Opened Vision scanner (${mode.toUpperCase()})`;
    }
    if (name === 'control_internal_app') {
      const action = String(args.action || '').toLowerCase();
      const target = String(args.target || '').trim();
      const lowerTarget = target.toLowerCase();

      if (action === 'switch_view') {
        const validViews: ViewMode[] = [
          'chat',
          'voice',
          'music',
          'videos',
          'vision',
          'location',
          'home',
          'apps',
          'calls',
          'google',
          'workspace',
          'memory',
          'permissions',
          'hub',
          'hisab',
          'docs',
          'life',
          'contractor',
          'tools',
        ];
        const normalized =
          lowerTarget === 'security'
            ? 'permissions'
            : lowerTarget === 'video'
              ? 'videos'
              : lowerTarget === 'toolkit' || lowerTarget === 'sos'
                ? 'tools'
                : (lowerTarget as ViewMode);
        if (validViews.includes(normalized)) {
          setActiveView(normalized);
          return `Switched view → ${normalized}`;
        }
        return `Unknown view "${target}"`;
      }
      if (action === 'set_theme') {
        const nextTheme =
          lowerTarget === 'light'
            ? 'light'
            : lowerTarget === 'dark'
              ? 'dark'
              : theme === 'dark'
                ? 'light'
                : 'dark';
        setTheme(nextTheme);
        return `Theme → ${nextTheme}`;
      }
      if (action === 'toggle_connected_app') {
        const matched = findConnectedApp(target, connectedApps);
        if (!matched) {
          return `Connected app "${target}" not found.`;
        }
        const nextState =
          typeof args.enabled === 'boolean' ? args.enabled : !matched.enabled;
        setStoredApps((prev) =>
          mergeDefaultConnectedApps(prev).map((a) =>
            a.id === matched.id ? { ...a, enabled: nextState } : a
          )
        );
        return `${matched.name} → ${nextState ? 'Enabled' : 'Paused'}`;
      }
      if (action === 'set_always_active') {
        const nextVal =
          typeof args.enabled === 'boolean'
            ? args.enabled
            : profile.alwaysActive === false;
        setProfile((p) => ({ ...p, alwaysActive: nextVal }));
        return `Always Active → ${nextVal ? 'On' : 'Off'}`;
      }
      if (action === 'set_lock_screen_mode') {
        const nextVal =
          typeof args.enabled === 'boolean'
            ? args.enabled
            : profile.lockScreenMode === false;
        setProfile((p) => ({ ...p, lockScreenMode: nextVal }));
        return `Lock-Screen Mode → ${nextVal ? 'On' : 'Off'}`;
      }
      if (action === 'set_auto_speak') {
        const nextVal =
          typeof args.enabled === 'boolean' ? args.enabled : !profile.autoSpeak;
        setProfile((p) => ({ ...p, autoSpeak: nextVal }));
        return `Auto-Speak → ${nextVal ? 'On' : 'Off'}`;
      }
      if (action === 'open_lock_hud') {
        const nextVal =
          typeof args.enabled === 'boolean' ? args.enabled : !lockScreenOpen;
        setLockScreenOpen(nextVal);
        return `Lock HUD → ${nextVal ? 'Open' : 'Closed'}`;
      }
      if (action === 'export_workspace') {
        handleExportWorkspaceSnapshot();
        return 'Exported safe workspace JSON snapshot';
      }
      if (action === 'lockdown_permissions') {
        handleLockdownSensitive();
        setActiveView('permissions');
        return 'Security lockdown activated · sensitive permissions restricted';
      }
      return `Unknown internal control "${action}"`;
    }
    if (name === 'set_permission_policy') {
      const pid = String(args.permissionId || '').trim() as SystemPermissionId;
      const lvl = String(args.accessLevel || 'ask').toLowerCase();
      const validIds: SystemPermissionId[] = [
        'camera',
        'microphone',
        'screen_control',
        'notifications',
        'geolocation',
        'bluetooth',
        'contacts_data',
        'google_workspace',
        'smart_home_iot',
        'internal_app_control',
      ];
      if (!validIds.includes(pid)) {
        return `Unknown permission "${pid}"`;
      }
      const nextLevel: PermissionAccessLevel =
        lvl === 'allow' || lvl === 'deny' ? lvl : 'ask';
      handleUpdatePermissionPolicy(pid, {
        accessLevel: nextLevel,
        ...(typeof args.requireVoiceLock === 'boolean'
          ? { requireVoiceLock: args.requireVoiceLock }
          : {}),
      });
      return `Policy updated · ${pid} → ${nextLevel.toUpperCase()}`;
    }
    if (name === 'generate_svg_image') {
      const title = String(args.title || 'Generated Graphic').trim();
      const prompt = String(args.prompt || title).trim();
      const rawRatio = String(args.aspectRatio || '1:1');
      const aspectRatio: ImageAspectRatio =
        rawRatio === '16:9' || rawRatio === '4:3' || rawRatio === '3:4'
          ? rawRatio
          : '1:1';
      const style = args.style ? String(args.style) : 'illustration';

      if (typeof args.svg === 'string' && args.svg.trim()) {
        return `Generated SVG & PNG · "${title}"`;
      }

      if (typeof args.error === 'string' && args.error.trim()) {
        return `SVG/PNG generation failed · ${args.error}`;
      }

      // Live Voice or direct tool invocation without pre-rendered SVG: generate async into Chat
      void handleGenerateSvgImage(prompt, {
        title,
        aspectRatio,
        style,
        skipUserBubble: true,
      });
      if (profile.alwaysActive !== false) {
        setActiveView('chat');
      }
      return `Generating SVG & PNG · "${title}"`;
    }
    if (name === 'send_chat_photo') {
      const title = String(args.title || args.prompt || 'Chat Photo').trim();
      if (Array.isArray(args.photos) && args.photos.length > 0) {
        return `Photo · "${title}"`;
      }
      if (typeof args.svg === 'string' && args.svg.trim()) {
        return `Design Preview · "${title}"`;
      }
      if (typeof args.error === 'string' && args.error.trim()) {
        return `Photo failed · ${args.error}`;
      }
      return `Generating photo · "${title}"`;
    }
    if (name === 'search_photos') {
      const query = String(args.query || '').trim();
      if (Array.isArray(args.photos)) {
        const count = args.photos.length;
        return count > 0
          ? `Photos · ${count} result${count === 1 ? '' : 's'} for "${query}"`
          : `No photos found for "${query}"`;
      }
      if (typeof args.error === 'string' && args.error.trim()) {
        return `Photo search failed · ${args.error}`;
      }
      if (query) {
        void handleSearchPhotos(query, true);
        if (profile.alwaysActive !== false) {
          setActiveView('chat');
        }
        return `Fetching photos · "${query}"`;
      }
      return 'No photo query provided.';
    }
    if (name === 'control_screen') {
      const action = String(args.action || '').toLowerCase();
      const target = typeof args.target === 'string' ? args.target.trim() : '';
      const text = typeof args.text === 'string' ? args.text : '';

      if (action === 'start_share') {
        void screenShare.startScreenShare();
        return 'Requested browser screen-share permission picker';
      }
      if (action === 'stop_share') {
        screenShare.stopScreenShare();
        setScreenTargetHint(null);
        return 'Stopped live screen sharing';
      }
      if (action === 'navigate_tab') {
        const validViews: ViewMode[] = [
          'chat',
          'voice',
          'vision',
          'location',
          'home',
          'apps',
          'calls',
          'google',
          'workspace',
          'memory',
          'permissions',
        ];
        const lower = target.toLowerCase();
        const normalized =
          lower === 'security' ? 'permissions' : (lower as ViewMode);
        if (validViews.includes(normalized)) {
          setActiveView(normalized);
          return `Navigated screen → ${normalized}`;
        }
        return `Unknown screen tab "${target}"`;
      }
      if (action === 'copy_clipboard') {
        if (!text) return 'No text provided to copy.';
        if (navigator.clipboard?.writeText) {
          void navigator.clipboard.writeText(text).catch(() => {});
        }
        return `Copied text to clipboard (${text.length} chars)`;
      }
      if (action === 'guide_external_target') {
        const xPct =
          typeof args.xPct === 'number'
            ? Math.max(0, Math.min(100, args.xPct))
            : 50;
        const yPct =
          typeof args.yPct === 'number'
            ? Math.max(0, Math.min(100, args.yPct))
            : 50;
        const label = target || 'Target Control';
        const instruction =
          typeof args.instruction === 'string' && args.instruction.trim()
            ? args.instruction.trim()
            : `Click "${label}" at (${xPct}%, ${yPct}%) on your shared screen.`;
        showScreenTargetHint({
          id: crypto.randomUUID(),
          label,
          instruction,
          xPct,
          yPct,
          mode: 'shared_screen',
          createdAt: Date.now(),
        });
        return `Marked target on shared screen · "${label}"`;
      }
      if (
        action === 'scroll' ||
        action === 'click_element' ||
        action === 'type_text'
      ) {
        const res = executeDomScreenAction({
          action,
          target: target || undefined,
          text,
          submit: Boolean(args.submit),
        });
        if (
          res.ok &&
          typeof res.xPct === 'number' &&
          typeof res.yPct === 'number'
        ) {
          showScreenTargetHint(
            {
              id: crypto.randomUUID(),
              label: res.label || res.summary,
              instruction: res.summary,
              xPct: res.xPct,
              yPct: res.yPct,
              mode: 'dom',
              createdAt: Date.now(),
            },
            2400
          );
        }
        return res.summary;
      }
      return `Unsupported screen action "${action}"`;
    }
    if (name === 'inspect_screen') {
      const rawMode = String(args.mode || 'describe').toLowerCase();
      const mode: VisionAnalysisMode =
        rawMode === 'ocr' || rawMode === 'detect' || rawMode === 'security'
          ? rawMode
          : 'describe';
      const focus =
        typeof args.focus === 'string' && args.focus.trim()
          ? args.focus.trim()
          : undefined;
      setPendingVisionTrigger({
        id: crypto.randomUUID(),
        mode,
        prompt: focus,
        source: 'screen',
      });
      setActiveView('vision');
      return screenShare.isSharing
        ? `Inspecting shared screen (${mode.toUpperCase()})`
        : `Opened Vision to start & inspect screen (${mode.toUpperCase()})`;
    }
    if (name === 'control_external_app') {
      const rawAction = String(args.action || 'open_app').toLowerCase();
      const validActions: ExternalCommandPayload['action'][] = [
        'open_app',
        'close_app',
        'click_xy',
        'type_text',
        'press_key',
        'scroll',
        'open_url',
      ];
      const action: ExternalCommandPayload['action'] = validActions.includes(
        rawAction as ExternalCommandPayload['action']
      )
        ? (rawAction as ExternalCommandPayload['action'])
        : 'open_app';
      const appName = typeof args.appName === 'string' ? args.appName.trim() : undefined;
      const xPct =
        typeof args.xPct === 'number'
          ? Math.max(0, Math.min(100, args.xPct))
          : undefined;
      const yPct =
        typeof args.yPct === 'number'
          ? Math.max(0, Math.min(100, args.yPct))
          : undefined;
      const text = typeof args.text === 'string' ? args.text : undefined;
      const key = typeof args.key === 'string' ? args.key.trim().toUpperCase() : undefined;
      const rawDir = typeof args.direction === 'string' ? args.direction.toLowerCase() : undefined;
      const direction =
        rawDir === 'up' || rawDir === 'down' || rawDir === 'left' || rawDir === 'right'
          ? rawDir
          : undefined;

      const bridgeCfg = externalBridgeConfigRef.current;
      if (bridgeCfg.enabled) {
        if (typeof xPct === 'number' && typeof yPct === 'number') {
          showScreenTargetHint(
            {
              id: crypto.randomUUID(),
              label: appName || action,
              instruction: `External OS ${action} at (${Math.round(xPct)}%, ${Math.round(yPct)}%)`,
              xPct,
              yPct,
              mode: screenShare.isSharing ? 'shared_screen' : 'dom',
              createdAt: Date.now(),
            },
            2500
          );
        }
        const payload: ExternalCommandPayload = {
          action,
          appName,
          xPct,
          yPct,
          text,
          key,
          direction,
        };
        void dispatchExternalBridgeCommand(
          bridgeCfg,
          externalBridgeSecretsRef.current,
          payload
        ).then((res) => {
          setExternalBridgeConfig((prev) => ({
            ...prev,
            connected: res.ok,
            lastPingAt: Date.now(),
            lastStatus: res.message,
          }));
          recordPermissionAudit(
            'screen_control',
            'ai_assistant',
            `external:${action}`,
            res.ok ? 'allowed' : 'blocked',
            res.message
          );
        });
        return `External ${action}${appName ? ` · ${appName}` : ''} sent to ${bridgeCfg.targetOs} device bridge`;
      }

      // Honest fallback when External Device Bridge is off
      if (action === 'open_app' && appName) {
        const matched = findConnectedApp(appName, connectedApps);
        if (matched && matched.enabled) {
          const url = buildAppLaunchUrl(matched, text);
          const nativeUrl = buildNativeProtocolUrl(matched, text);
          const direct = isDirectProtocolUrl(url);
          args.launchUrl = url;
          args.isDirectProtocol = direct;
          triggerAppAnchor(url);
          setPendingAppLaunch({
            id: crypto.randomUUID(),
            appId: matched.id,
            appName: matched.name,
            actionLabel: `Open ${matched.name}`,
            detail: url,
            url,
            nativeUrl,
            category: matched.category,
            isDirectProtocol: direct,
            createdAt: Date.now(),
          });
          return `Opened ${matched.name} via deep-link/web (enable External Bridge in Apps tab for desktop/OS automation)`;
        }
        setActiveView('apps');
        return `External Device Bridge is off — open Apps tab to pair jarvis-device-bridge.mjs and run "${appName}".`;
      }

      if (action === 'open_url' && text && /^https?:\/\//i.test(text.trim())) {
        const cleanUrl = text.trim();
        args.launchUrl = cleanUrl;
        args.isDirectProtocol = false;
        triggerAppAnchor(cleanUrl);
        setPendingAppLaunch({
          id: crypto.randomUUID(),
          appId: 'custom',
          appName: 'External URL',
          actionLabel: 'Open URL',
          detail: cleanUrl,
          url: cleanUrl,
          category: 'custom',
          isDirectProtocol: false,
          createdAt: Date.now(),
        });
        return `Opened URL · ${cleanUrl}`;
      }

      if (typeof xPct === 'number' && typeof yPct === 'number') {
        showScreenTargetHint(
          {
            id: crypto.randomUUID(),
            label: appName || 'External Screen Target',
            instruction: `Click "${appName || 'target'}" at (${Math.round(xPct)}%, ${Math.round(yPct)}%). Enable External Bridge in Apps tab for auto-click.`,
            xPct,
            yPct,
            mode: 'shared_screen',
            createdAt: Date.now(),
          },
          4500
        );
      }

      return 'External Device Bridge is off — enable & start jarvis-device-bridge.mjs in Apps tab to operate external apps directly.';
    }
    if (name === 'diagnose_and_repair_jarvis') {
      const mode = String(args.mode || 'auto_repair').toLowerCase();
      const symptom = typeof args.symptom === 'string' ? args.symptom.trim() : undefined;

      if (mode === 'diagnose') {
        setPermissionsSection('self_heal');
        setActiveView('permissions');
        void runFullDiagnostics(true);
        if (symptom) {
          void runAiRootCauseDiagnosis(symptom);
        }
        return 'Opened Jarvis Self-Heal Diagnostics & running full health scan';
      }

      const targetActions: SelfHealRepairActionId[] | 'all' =
        mode === 'fix_voice'
          ? ['fix_voicelock_mismatch', 'reset_voice_session']
          : mode === 'fix_storage'
            ? ['repair_storage', 'clear_stuck_streams']
            : mode === 'fix_apps'
              ? ['test_external_bridge', 'clear_google_token']
              : mode === 'fix_permissions'
                ? ['reset_permissions_defaults']
                : 'all';

      void runRepairActions(targetActions, symptom);
      return `Executed Jarvis Self-Heal (${mode})${symptom ? ` for "${symptom}"` : ''}`;
    }
    if (name === 'sing_song') {
      const prompt = String(args.prompt || 'A warm original song').trim();
      const title = typeof args.title === 'string' ? args.title.trim() : '';
      if (typeof args.audioBase64 === 'string' && args.audioBase64.trim()) {
        return `Composed & sang "${title || 'Original Song'}"`;
      }
      if (typeof args.error === 'string' && args.error.trim()) {
        return `Singing failed · ${args.error}`;
      }
      void handleSingSong(prompt, {
        genre: typeof args.genre === 'string' ? args.genre : undefined,
        language: typeof args.language === 'string' ? args.language : undefined,
        mood: typeof args.mood === 'string' ? args.mood : undefined,
        skipUserBubble: true,
      });
      if (profile.alwaysActive !== false) {
        setActiveView('chat');
      }
      return `Composing & singing "${prompt}"`;
    }
    if (name === 'delete_chat') {
      const scope = String(args.scope || 'current').toLowerCase();
      const titleQuery = typeof args.titleQuery === 'string' ? args.titleQuery.trim().toLowerCase() : '';
      const currentList = conversationsRef.current;

      if (scope === 'all') {
        const count = currentList.length;
        handleDeleteAllConversations();
        return count > 0
          ? `Deleted all ${count} chat conversation(s)`
          : 'No saved chats to delete';
      }

      if (scope === 'by_title' && titleQuery) {
        const matchedIds = new Set(
          currentList
            .filter(
              (c) =>
                c.title.toLowerCase().includes(titleQuery) ||
                c.messages.some((m) => m.content.toLowerCase().includes(titleQuery))
            )
            .map((c) => c.id)
        );
        if (matchedIds.size === 0) {
          return `No chat matching "${titleQuery}" found`;
        }
        setConversations((prev) => prev.filter((c) => !matchedIds.has(c.id)));
        if (activeConversationIdRef.current && matchedIds.has(activeConversationIdRef.current)) {
          setActiveConversationId(null);
        }
        return `Deleted ${matchedIds.size} chat conversation(s) matching "${titleQuery}"`;
      }

      const targetId = activeConversationIdRef.current || currentList[0]?.id;
      if (!targetId) {
        return 'No active chat conversation to delete';
      }
      const targetConv = currentList.find((c) => c.id === targetId);
      setConversations((prev) => prev.filter((c) => c.id !== targetId));
      if (activeConversationIdRef.current === targetId) {
        setActiveConversationId(null);
      }
      return `Deleted chat · "${targetConv?.title || 'Active chat'}"`;
    }
    if (name === 'delete_media') {
      const mediaType = String(args.mediaType || 'photo').toLowerCase();
      const scope = String(args.scope || 'latest').toLowerCase();
      const query = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';

      const wantsPhoto =
        mediaType === 'photo' || mediaType === 'image' || mediaType === 'all';
      const wantsVideo = mediaType === 'video' || mediaType === 'all';
      const wantsGraphic =
        mediaType === 'generated_graphic' ||
        mediaType === 'image' ||
        mediaType === 'all';
      const wantsSong = mediaType === 'song' || mediaType === 'all';
      const wantsScan =
        mediaType === 'vision_scan' ||
        mediaType === 'all' ||
        (mediaType === 'photo' && scope === 'all');

      let removedItems = 0;
      const matchesQuery = (text?: string) =>
        !query || (text || '').toLowerCase().includes(query);

      const findLastIdx = <T,>(arr: T[], pred: (item: T) => boolean): number => {
        for (let idx = arr.length - 1; idx >= 0; idx--) {
          if (pred(arr[idx])) return idx;
        }
        return -1;
      };

      const targetConvId = activeConversationIdRef.current;
      const shouldOnlyDeleteLatest = scope === 'latest';
      let deletedOne = false;
      const currentConvs = conversationsRef.current;
      const nextConvs: Conversation[] = [];

      for (const conv of currentConvs) {
        const isTargetConv = scope === 'all' || !targetConvId || conv.id === targetConvId;
        if (!isTargetConv) {
          nextConvs.push(conv);
          continue;
        }

        const nextMsgsRev: ChatMessage[] = [];
        for (let i = conv.messages.length - 1; i >= 0; i--) {
          const m = conv.messages[i];
          let nextPhotos = m.photos;
          let nextAtts = m.attachments;
          let nextGraphics = m.generatedImages;
          let nextSongs = m.generatedSongs;

          if (wantsPhoto && nextPhotos && nextPhotos.length > 0 && !(shouldOnlyDeleteLatest && deletedOne)) {
            if (shouldOnlyDeleteLatest) {
              const keepIdx = findLastIdx(nextPhotos, (p) => matchesQuery(p.title));
              if (keepIdx >= 0) {
                nextPhotos = nextPhotos.filter((_, idx) => idx !== keepIdx);
                removedItems += 1;
                deletedOne = true;
              }
            } else {
              const kept = nextPhotos.filter((p) => !matchesQuery(p.title));
              removedItems += nextPhotos.length - kept.length;
              nextPhotos = kept;
            }
          }

          if (wantsVideo && nextAtts && nextAtts.length > 0 && !(shouldOnlyDeleteLatest && deletedOne)) {
            if (shouldOnlyDeleteLatest) {
              const vidIdx = findLastIdx(
                nextAtts,
                (a) => a.mimeType.startsWith('video/') && matchesQuery(a.name)
              );
              if (vidIdx >= 0) {
                nextAtts = nextAtts.filter((_, idx) => idx !== vidIdx);
                removedItems += 1;
                deletedOne = true;
              }
            } else {
              const kept = nextAtts.filter(
                (a) => !(a.mimeType.startsWith('video/') && matchesQuery(a.name))
              );
              removedItems += nextAtts.length - kept.length;
              nextAtts = kept;
            }
          }

          if (wantsPhoto && nextAtts && nextAtts.length > 0 && !(shouldOnlyDeleteLatest && deletedOne)) {
            if (shouldOnlyDeleteLatest) {
              const imgIdx = findLastIdx(
                nextAtts,
                (a) => a.mimeType.startsWith('image/') && matchesQuery(a.name)
              );
              if (imgIdx >= 0) {
                nextAtts = nextAtts.filter((_, idx) => idx !== imgIdx);
                removedItems += 1;
                deletedOne = true;
              }
            } else {
              const kept = nextAtts.filter(
                (a) => !(a.mimeType.startsWith('image/') && matchesQuery(a.name))
              );
              removedItems += nextAtts.length - kept.length;
              nextAtts = kept;
            }
          }

          if (wantsGraphic && nextGraphics && nextGraphics.length > 0 && !(shouldOnlyDeleteLatest && deletedOne)) {
            if (shouldOnlyDeleteLatest) {
              const gIdx = findLastIdx(
                nextGraphics,
                (g) => matchesQuery(g.title) || matchesQuery(g.prompt)
              );
              if (gIdx >= 0) {
                nextGraphics = nextGraphics.filter((_, idx) => idx !== gIdx);
                removedItems += 1;
                deletedOne = true;
              }
            } else {
              const kept = nextGraphics.filter(
                (g) => !(matchesQuery(g.title) || matchesQuery(g.prompt))
              );
              removedItems += nextGraphics.length - kept.length;
              nextGraphics = kept;
            }
          }

          if (wantsSong && nextSongs && nextSongs.length > 0 && !(shouldOnlyDeleteLatest && deletedOne)) {
            if (shouldOnlyDeleteLatest) {
              const sIdx = findLastIdx(
                nextSongs,
                (s) => matchesQuery(s.title) || matchesQuery(s.prompt)
              );
              if (sIdx >= 0) {
                nextSongs = nextSongs.filter((_, idx) => idx !== sIdx);
                removedItems += 1;
                deletedOne = true;
              }
            } else {
              const kept = nextSongs.filter(
                (s) => !(matchesQuery(s.title) || matchesQuery(s.prompt))
              );
              removedItems += nextSongs.length - kept.length;
              nextSongs = kept;
            }
          }

          const updatedMsg: ChatMessage = {
            ...m,
            photos: nextPhotos && nextPhotos.length > 0 ? nextPhotos : undefined,
            attachments: nextAtts && nextAtts.length > 0 ? nextAtts : undefined,
            generatedImages: nextGraphics && nextGraphics.length > 0 ? nextGraphics : undefined,
            generatedSongs: nextSongs && nextSongs.length > 0 ? nextSongs : undefined,
          };
          if (hasVisibleChatPayload(updatedMsg)) {
            nextMsgsRev.push(updatedMsg);
          }
        }

        const finalMsgs = nextMsgsRev.reverse();
        if (finalMsgs.length > 0) {
          nextConvs.push({ ...conv, messages: finalMsgs });
        } else if (conv.id === activeConversationIdRef.current) {
          setActiveConversationId(null);
        }
      }

      if (removedItems > 0) {
        setConversations(nextConvs);
      }

      if (wantsScan || (wantsPhoto && !deletedOne && visionScansRef.current.length > 0)) {
        const currentScans = visionScansRef.current;
        if (currentScans.length > 0) {
          if (scope === 'all') {
            removedItems += currentScans.length;
            setVisionScans([]);
          } else if (shouldOnlyDeleteLatest && !deletedOne) {
            removedItems += 1;
            setVisionScans((prev) => prev.slice(1));
          } else if (query) {
            const kept = currentScans.filter(
              (s) => !(matchesQuery(s.sceneSummary) || matchesQuery(s.mode))
            );
            removedItems += currentScans.length - kept.length;
            setVisionScans(kept);
          }
        }
      }

      return removedItems > 0
        ? `Deleted ${removedItems} ${mediaType.replace('_', ' ')} item(s)`
        : `Cleared ${mediaType.replace('_', ' ')} items (${scope})`;
    }
    if (name === 'get_current_location') {
      const shouldRefresh = args.refresh !== false;
      const nearbyCategory =
        typeof args.nearbyCategory === 'string' && args.nearbyCategory.trim()
          ? args.nearbyCategory.trim()
          : undefined;
      const openLocationTab = args.openLocationTab === true;
      const shareLocation = args.shareLocation === true;

      if (openLocationTab) {
        setActiveView('location');
      }

      const existingLoc = currentLocationRef.current;
      if (shareLocation && existingLoc) {
        handleShareLocation(existingLoc);
      }

      if (shouldRefresh || !existingLoc || nearbyCategory) {
        void refreshCurrentLocation({ nearbyCategory, silent: false }).then(
          (fresh) => {
            if (fresh && shareLocation && !existingLoc) {
              handleShareLocation(fresh);
            }
          }
        );
      }

      if (existingLoc) {
        const summary = buildWhereAmISummary(existingLoc);
        return nearbyCategory
          ? `${summary} · Searching nearby ${nearbyCategory}`
          : summary;
      }
      return nearbyCategory
        ? `Locating live GPS & nearby ${nearbyCategory}...`
        : 'Fetching your live GPS location & street address...';
    }
    if (name === 'get_current_time') {
      const clock = getClientTimeContext();
      return `Current Time: ${clock.localTime} · ${clock.localDate} (${clock.timeZone})`;
    }
    if (name === 'set_alarm') {
      const timeHHMM = String(args.timeHHMM || '07:00').trim();
      const label = String(args.label || 'Jarvis Alarm').trim();
      const repeatDaily = Boolean(args.repeatDaily);
      handleAddAlarm({ label, kind: 'alarm', timeHHMM, repeatDaily });
      setHubSubTab('alarms');
      return `Alarm set for ${timeHHMM} · "${label}"`;
    }
    if (name === 'set_timer') {
      const mins = Number(args.minutes || 0);
      const secs = Number(args.seconds || 0);
      const total = Math.max(1, Math.round(mins * 60 + secs));
      const label = String(args.label || 'Timer').trim();
      handleAddTimer(total, label);
      setHubSubTab('alarms');
      return `Timer started · ${total}s (${label})`;
    }
    if (name === 'set_reminder') {
      const label = String(args.label || 'Reminder').trim();
      const mins = args.minutesFromNow !== undefined ? Number(args.minutesFromNow) : undefined;
      const timeHHMM = args.timeHHMM ? String(args.timeHHMM).trim() : undefined;
      handleAddAlarm({
        label,
        kind: 'reminder',
        timeHHMM,
        minutesFromNow: Number.isFinite(mins) ? mins : timeHHMM ? undefined : 15,
      });
      setHubSubTab('alarms');
      return `Reminder scheduled · "${label}"`;
    }
    if (name === 'read_notifications') {
      setHubSubTab('phone');
      setActiveView('hub');
      void handleRefreshNotifications();
      const filter = String(args.appFilter || '').toLowerCase().trim();
      const matched = filter
        ? deviceNotifications.filter(
            (n) =>
              n.appName.toLowerCase().includes(filter) ||
              n.title.toLowerCase().includes(filter)
          )
        : deviceNotifications;
      return matched.length > 0
        ? `Opened Notification Reader (${matched.length} matching alert${matched.length === 1 ? '' : 's'})`
        : 'Opened Notification Reader (enable Notification Access on Android APK if empty).';
    }
    if (name === 'reply_notification') {
      const q = String(args.query || '').toLowerCase().trim();
      const msg = String(args.message || '').trim();
      const match = deviceNotifications.find(
        (n) =>
          n.canReply &&
          (n.title.toLowerCase().includes(q) ||
            n.appName.toLowerCase().includes(q) ||
            n.text.toLowerCase().includes(q))
      );
      if (match && msg) {
        void handleReplyNotification(match.key, msg);
        return `Sending quick reply to "${match.title}" (${match.appName})`;
      }
      setHubSubTab('phone');
      setActiveView('hub');
      return `No replyable notification matched "${q}" — opened Alerts panel.`;
    }
    if (name === 'device_control') {
      const action = String(args.action || '').toLowerCase();
      const value = Number(args.value);
      if (action === 'torch_on') {
        void setDeviceTorch(true).then(() => handleRefreshDeviceState());
        return 'Flashlight turned ON';
      }
      if (action === 'torch_off') {
        void setDeviceTorch(false).then(() => handleRefreshDeviceState());
        return 'Flashlight turned OFF';
      }
      if (action === 'set_volume' && Number.isFinite(value)) {
        void setDeviceVolume(value).then(() => handleRefreshDeviceState());
        return `Media volume → ${Math.round(value)}%`;
      }
      if (action === 'set_brightness' && Number.isFinite(value)) {
        void setDeviceBrightness(value).then(() => handleRefreshDeviceState());
        return `Brightness → ${Math.round(value)}%`;
      }
      if (action === 'ringer_normal') {
        void setDeviceRingerMode('normal').then(() => handleRefreshDeviceState());
        return 'Ringer mode → Normal';
      }
      if (action === 'ringer_vibrate') {
        void setDeviceRingerMode('vibrate').then(() => handleRefreshDeviceState());
        return 'Ringer mode → Vibrate';
      }
      if (action === 'ringer_silent') {
        void setDeviceRingerMode('silent').then(() => handleRefreshDeviceState());
        return 'Ringer mode → Silent';
      }
      if (action === 'get_battery') {
        void handleRefreshDeviceState();
        setHubSubTab('phone');
        setActiveView('hub');
        return deviceState.batteryPct !== null
          ? `Battery: ${deviceState.batteryPct}%${deviceState.isCharging ? ' (charging)' : ''}`
          : 'Checking battery status...';
      }
      const settingsMap: Record<string, SystemSettingsSection> = {
        open_wifi_settings: 'wifi',
        open_bluetooth_settings: 'bluetooth',
        open_display_settings: 'display',
        open_sound_settings: 'sound',
        open_battery_settings: 'battery',
        open_dnd_settings: 'dnd',
      };
      if (settingsMap[action]) {
        void openDeviceSettings(settingsMap[action]);
        return `Opened ${settingsMap[action]} settings`;
      }
      setHubSubTab('phone');
      setActiveView('hub');
      return `Opened Phone Controls (${action})`;
    }
    if (name === 'get_weather_briefing') {
      setHubSubTab('briefing');
      return `Fetched live ${String(args.topic || 'india')} briefing`;
    }
    if (name === 'manage_expense') {
      const action = String(args.action || 'summary').toLowerCase();
      if (action === 'add' && Number(args.amount) > 0) {
        const expType: ExpenseType =
          String(args.type || '').toLowerCase() === 'income' ? 'income' : 'expense';
        const amount = Math.round(Number(args.amount) * 100) / 100;
        const category = String(args.category || 'Other').trim();
        const note = String(args.note || category).trim();
        const now = new Date();
        const dateIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        handleAddExpense({ amount, type: expType, category, note, dateIso });
        return `Saved ${expType} ₹${amount} · ${category}`;
      }
      if (action === 'delete') {
        const q = String(args.note || args.category || '').toLowerCase().trim();
        setExpenses((prev) => {
          const idx = prev.findIndex(
            (e) =>
              !q ||
              e.note.toLowerCase().includes(q) ||
              e.category.toLowerCase().includes(q)
          );
          if (idx < 0) return prev;
          const removed = prev[idx];
          void deleteCloudItem('expenses', removed.id).catch(() => {});
          return prev.filter((_, i) => i !== idx);
        });
        return 'Removed matching Hisab entry';
      }
      setActiveView('hisab');
      const month = new Date().toISOString().slice(0, 7);
      const spent = expenses
        .filter((e) => e.type === 'expense' && e.dateIso.startsWith(month))
        .reduce((sum, e) => sum + e.amount, 0);
      return `Opened Hisab (This month spent: ₹${spent.toLocaleString('en-IN')})`;
    }
    if (name === 'translate_text') {
      const translated = String(args.translation || '').trim();
      return translated
        ? `Translated → ${translated.slice(0, 60)}`
        : 'Translation completed';
    }
    if (name === 'toggle_wake_word') {
      const enabled = Boolean(args.enabled);
      const phrase = String(args.phrase || profile.wakeWordPhrase || 'Hey Jarvis').trim();
      handleUpdateWakeWord(enabled, phrase);
      return `Wake word ${enabled ? 'enabled' : 'disabled'} ("${phrase}")`;
    }
    if (name === 'send_client_site_report') {
      const q = String(args.siteQuery || '').trim().toLowerCase();
      const channel = String(args.channel || 'whatsapp').toLowerCase();
      const allSites = contractorSitesRef.current;
      const site =
        (q
          ? allSites.find(
              (s) =>
                s.projectName.toLowerCase().includes(q) ||
                s.clientName.toLowerCase().includes(q)
            )
          : allSites[0]) || allSites[0];

      setActiveView('contractor');
      setContractorSubTab('sites');

      if (!site) {
        return 'Koi contractor site save nahi hai — Sites tab me pehle site add karein.';
      }

      const reportData = {
        site,
        businessProfile: businessProfileRef.current,
        siteExpenses: siteExpensesRef.current,
        hazriRecords: hazriRecordsRef.current,
        workers: contractorWorkersRef.current,
        dailyReports: dailyReportsRef.current,
        snags: snagsRef.current,
        photos: sitePhotosRef.current,
      };

      if (channel === 'pdf' || channel === 'both') {
        printClientProgressReportPdf(reportData);
      }

      if (channel !== 'pdf') {
        const message = buildClientReportWhatsAppText(reportData);
        const phoneDigits = normalizePhoneForWhatsApp(site.clientPhone || '');
        const waUrl = buildWhatsAppUrl(phoneDigits, message);
        const nativeUrl = phoneDigits
          ? `whatsapp://send?phone=${phoneDigits}&text=${encodeURIComponent(message)}`
          : `whatsapp://send?text=${encodeURIComponent(message)}`;
        void executeWhatsAppMessage(site.clientPhone || '', message);
        if (!isNativePhoneBridgeSupported()) {
          setPendingAppLaunch({
            id: crypto.randomUUID(),
            appId: 'whatsapp',
            appName: 'WhatsApp',
            actionLabel: `Client Report → ${site.clientName}`,
            detail: `${site.projectName} (${site.progressPct}% complete)`,
            url: waUrl,
            nativeUrl,
            category: 'communication',
            isDirectProtocol: false,
            shareTitle: `Site Report - ${site.projectName}`,
            shareText: message,
            createdAt: Date.now(),
          });
        }
      }

      return `Client site report (${channel.toUpperCase()}) ready for ${site.clientName} (${site.projectName})`;
    }
    if (name === 'log_contractor_action') {
      const action = String(args.action || 'open_contractor').toLowerCase();
      const q = String(args.siteQuery || '').trim().toLowerCase();
      const allSites = contractorSitesRef.current;
      const matchedSite =
        (q
          ? allSites.find(
              (s) =>
                s.projectName.toLowerCase().includes(q) ||
                s.clientName.toLowerCase().includes(q)
            )
          : allSites[0]) || allSites[0];

      setActiveView('contractor');

      if (action === 'mark_hazri') {
        const workerQ = String(args.workerName || '').trim().toLowerCase();
        const worker = contractorWorkersRef.current.find((w) =>
          w.name.toLowerCase().includes(workerQ)
        );
        setContractorSubTab('hazri');
        if (!worker) {
          return `Worker "${args.workerName || ''}" Hazri list me nahi mila — Hazri tab khol diya hai.`;
        }
        const rawStatus = String(args.hazriStatus || 'P').toUpperCase();
        const status: HazriStatus =
          rawStatus === 'H' || rawStatus === 'A' ? rawStatus : 'P';
        const advance = Number(args.advance) || 0;
        handleUpsertHazri({
          workerId: worker.id,
          dateIso: localTodayIso(),
          status,
          advance,
          siteId: matchedSite?.id || worker.siteId,
          note: typeof args.text === 'string' ? args.text : undefined,
        });
        return `Hazri marked · ${worker.name} (${status})${advance > 0 ? ` · Adv ₹${advance}` : ''}`;
      }

      if (action === 'add_site_expense') {
        const amount = Math.max(0, Number(args.amount) || 0);
        const vendor = String(args.vendor || 'Site Supplier').trim();
        const category = String(args.category || 'Other').trim();
        const note = String(args.text || vendor).trim();
        const today = localTodayIso();
        setContractorSubTab('sites');
        if (matchedSite) {
          handleAddSiteExpense({
            siteId: matchedSite.id,
            vendor,
            category,
            amount,
            dateIso: today,
            note,
          });
        }
        if (amount > 0) {
          handleAddExpense({
            amount,
            type: 'expense',
            category: `Site · ${category}`,
            note: `${matchedSite?.projectName ? `${matchedSite.projectName}: ` : ''}${vendor} - ${note}`,
            dateIso: today,
          });
        }
        return `Saved site expense · ₹${amount} (${vendor})`;
      }

      if (action === 'add_snag') {
        const room = String(args.room || 'Site').trim();
        const issue = String(args.text || 'Inspection point').trim();
        setContractorSubTab('photos');
        handleAddSnag({
          siteId: matchedSite?.id,
          room,
          issue,
          priority: 'medium',
          done: false,
        });
        return `Logged snag · ${room}: ${issue}`;
      }

      if (action === 'add_measurement') {
        const room = String(args.room || 'Room').trim();
        const dimensions = args.dimensions ? String(args.dimensions).trim() : undefined;
        const text = String(args.text || dimensions || 'Site measurement').trim();
        setContractorSubTab('quotes');
        handleAddMeasurement({
          siteId: matchedSite?.id,
          room,
          dimensions,
          text,
        });
        return `Saved measurement · ${room}${dimensions ? ` (${dimensions})` : ''}`;
      }

      if (action === 'add_dpr') {
        const workDone = String(args.text || 'Site progress logged').trim();
        const workerCount = Math.max(1, Number(args.workerCount) || 1);
        const materialNeededTomorrow = args.materialNeeded
          ? String(args.materialNeeded).trim()
          : undefined;
        setContractorSubTab('pnl');
        handleAddDailyReport({
          siteId: matchedSite?.id,
          dateIso: localTodayIso(),
          workerCount,
          workDone,
          materialNeededTomorrow,
        });
        return `Saved Daily Report (${workerCount} workers) · "${workDone.slice(0, 40)}"`;
      }

      setContractorSubTab('sites');
      return 'Opened Interior Contractor OS';
    }
    return 'Action completed.';
  };

  // --- New Feature Handlers (Alarms, Timers, Phone Controls, Hisab, Wake Word, Cloud Sync) ---
  const handleRefreshDeviceState = useCallback(async () => {
    const next = await fetchDeviceSystemState();
    const exactAllowed = await checkExactAlarmPermission();
    setDeviceState({ ...next, exactAlarmAllowed: exactAllowed });
  }, []);

  const handleRefreshNotifications = useCallback(async () => {
    const res = await fetchRecentNotifications(30);
    setDeviceNotifications(res.notifications);
    setDeviceState((prev) => ({
      ...prev,
      notificationAccessGranted: res.granted,
    }));
  }, []);

  const handleReplyNotification = useCallback(
    async (key: string, message: string) => {
      const res = await sendNotificationReply(key, message);
      return Boolean(res.ok);
    },
    []
  );

  const handleAddAlarm = useCallback(
    (opts: {
      label: string;
      kind: 'alarm' | 'reminder';
      timeHHMM?: string;
      minutesFromNow?: number;
      repeatDaily?: boolean;
    }) => {
      const triggerAt = opts.timeHHMM
        ? computeNextTriggerFromHHMM(opts.timeHHMM)
        : Date.now() + Math.max(1, opts.minutesFromNow || 15) * 60_000;
      const item: AlarmItem = {
        id: crypto.randomUUID(),
        label: opts.label || (opts.kind === 'reminder' ? 'Reminder' : 'Alarm'),
        kind: opts.kind,
        triggerAt,
        timeHHMM: opts.timeHHMM,
        repeatDaily: opts.repeatDaily,
        enabled: true,
        createdAt: Date.now(),
      };
      setAlarms((prev) => [item, ...prev]);
      void scheduleNativeAlarm(item);
    },
    [setAlarms]
  );

  const handleToggleAlarm = useCallback(
    (id: string) => {
      setAlarms((prev) =>
        prev.map((a) => {
          if (a.id !== id) return a;
          const nextEnabled = !a.enabled;
          const nextTrigger =
            nextEnabled && a.triggerAt <= Date.now() && a.timeHHMM
              ? computeNextTriggerFromHHMM(a.timeHHMM)
              : a.triggerAt;
          const updated = { ...a, enabled: nextEnabled, triggerAt: nextTrigger };
          if (nextEnabled) {
            void scheduleNativeAlarm(updated);
          } else {
            void cancelNativeAlarm(a.id);
          }
          return updated;
        })
      );
    },
    [setAlarms]
  );

  const handleDeleteAlarm = useCallback(
    (id: string) => {
      void cancelNativeAlarm(id);
      void deleteCloudItem('alarms', id).catch(() => {});
      setAlarms((prev) => prev.filter((a) => a.id !== id));
    },
    [setAlarms]
  );

  const handleAddTimer = useCallback((seconds: number, label: string) => {
    const safeSec = Math.max(1, Math.round(seconds));
    const timer: TimerItem = {
      id: crypto.randomUUID(),
      label: label || 'Timer',
      durationSec: safeSec,
      remainingSec: safeSec,
      endAt: Date.now() + safeSec * 1000,
      running: true,
      finished: false,
    };
    setTimers((prev) => [timer, ...prev]);
  }, []);

  const handleToggleTimer = useCallback((id: string) => {
    setTimers((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        if (t.running) {
          return {
            ...t,
            running: false,
            remainingSec: Math.max(0, Math.ceil((t.endAt - Date.now()) / 1000)),
          };
        }
        const rem = t.remainingSec > 0 ? t.remainingSec : t.durationSec;
        return {
          ...t,
          running: true,
          finished: false,
          remainingSec: rem,
          endAt: Date.now() + rem * 1000,
        };
      })
    );
  }, []);

  const handleResetTimer = useCallback((id: string) => {
    setTimers((prev) =>
      prev.map((t) =>
        t.id === id
          ? {
              ...t,
              running: false,
              finished: false,
              remainingSec: t.durationSec,
              endAt: Date.now() + t.durationSec * 1000,
            }
          : t
      )
    );
  }, []);

  const handleDeleteTimer = useCallback((id: string) => {
    setTimers((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleAddExpense = useCallback(
    (entry: {
      amount: number;
      type: ExpenseType;
      category: string;
      note: string;
      dateIso: string;
    }) => {
      const item: ExpenseItem = {
        id: crypto.randomUUID(),
        amount: entry.amount,
        type: entry.type,
        category: entry.category,
        note: entry.note,
        dateIso: entry.dateIso,
        createdAt: Date.now(),
      };
      setExpenses((prev) => [item, ...prev]);
    },
    [setExpenses]
  );

  const handleDeleteExpense = useCallback(
    (id: string) => {
      void deleteCloudItem('expenses', id).catch(() => {});
      setExpenses((prev) => prev.filter((e) => e.id !== id));
    },
    [setExpenses]
  );

  const localTodayIso = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  };

  const handleAddRecurringBill = useCallback(
    (bill: Omit<RecurringBillItem, 'id' | 'createdAt'>) => {
      const next: RecurringBillItem = {
        ...bill,
        id: `bill_${crypto.randomUUID().slice(0, 8)}`,
        createdAt: Date.now(),
      };
      setRecurringBills((prev) => [next, ...prev]);
    },
    [setRecurringBills]
  );

  const handleDeleteRecurringBill = useCallback(
    (id: string) => {
      setRecurringBills((prev) => prev.filter((b) => b.id !== id));
    },
    [setRecurringBills]
  );

  const handleMarkPredictedBillPaid = useCallback(
    (bill: PredictedBillInsight) => {
      const todayStr = localTodayIso();
      const monthIso = todayStr.slice(0, 7);
      handleAddExpense({
        amount: bill.estimatedAmount,
        type: 'expense',
        category: bill.category || 'Bills',
        note: bill.title,
        dateIso: todayStr,
      });
      if (bill.source === 'manual') {
        setRecurringBills((prev) =>
          prev.map((b) =>
            b.id === bill.id ? { ...b, lastPaidMonthIso: monthIso } : b
          )
        );
      }
    },
    [handleAddExpense, setRecurringBills]
  );

  const handleSetBillReminder = useCallback(
    (bill: PredictedBillInsight) => {
      handleAddAlarm({
        label: `Pay ${bill.title} (₹${bill.estimatedAmount}) - Due ${bill.dueDayOfMonth}th`,
        kind: 'alarm',
        timeHHMM: '09:00',
        repeatDaily: false,
      });
    },
    [handleAddAlarm]
  );

  const handleAddHabit = useCallback(
    (item: {
      title: string;
      kind: HabitKind;
      dailyTarget: number;
      unit: string;
      reminderTime?: string;
      notes?: string;
    }) => {
      const next: HabitItem = {
        id: crypto.randomUUID(),
        title: item.title,
        kind: item.kind,
        dailyTarget: item.dailyTarget,
        unit: item.unit,
        completedToday: 0,
        lastCompletedDate: '',
        streak: 0,
        reminderTime: item.reminderTime,
        notes: item.notes,
        createdAt: Date.now(),
      };
      setHabits((prev) => [next, ...prev]);
    },
    [setHabits]
  );

  const handleIncrementHabit = useCallback(
    (id: string, delta: number) => {
      const today = localTodayIso();
      const yDate = new Date();
      yDate.setDate(yDate.getDate() - 1);
      const yesterday = `${yDate.getFullYear()}-${String(yDate.getMonth() + 1).padStart(2, '0')}-${String(yDate.getDate()).padStart(2, '0')}`;

      setHabits((prev) =>
        prev.map((h) => {
          if (h.id !== id) return h;
          const prevToday = h.lastCompletedDate === today ? h.completedToday : 0;
          const nextCount = prevToday + delta;
          const crossedTarget = prevToday < h.dailyTarget && nextCount >= h.dailyTarget;
          const nextStreak = crossedTarget
            ? h.lastCompletedDate === yesterday
              ? h.streak + 1
              : Math.max(1, h.streak === 0 ? 1 : h.streak + 1)
            : h.streak;
          return {
            ...h,
            completedToday: nextCount,
            lastCompletedDate: today,
            streak: nextStreak,
          };
        })
      );
    },
    [setHabits]
  );

  const handleDeleteHabit = useCallback(
    (id: string) => {
      setHabits((prev) => prev.filter((h) => h.id !== id));
    },
    [setHabits]
  );

  const handleAddGeofence = useCallback(
    (geo: {
      label: string;
      lat: number;
      lng: number;
      radiusMeters: number;
      triggerOn: 'enter' | 'exit';
    }) => {
      const item: GeofenceReminder = {
        id: crypto.randomUUID(),
        ...geo,
        enabled: true,
        wasInside: false,
        createdAt: Date.now(),
      };
      setGeofences((prev) => [item, ...prev]);
    },
    [setGeofences]
  );

  const handleToggleGeofence = useCallback(
    (id: string) => {
      setGeofences((prev) =>
        prev.map((g) => (g.id === id ? { ...g, enabled: !g.enabled } : g))
      );
    },
    [setGeofences]
  );

  const handleDeleteGeofence = useCallback(
    (id: string) => {
      setGeofences((prev) => prev.filter((g) => g.id !== id));
    },
    [setGeofences]
  );

  const handleAddCallSummary = useCallback(
    (item: CallSummaryItem) => {
      setCallSummaries((prev) => [item, ...prev].slice(0, 30));
    },
    [setCallSummaries]
  );

  const handleDeleteCallSummary = useCallback(
    (id: string) => {
      setCallSummaries((prev) => prev.filter((c) => c.id !== id));
    },
    [setCallSummaries]
  );

  const handleDismissUpiId = useCallback(
    (id: string) => {
      setDismissedUpiIds((prev) =>
        prev.includes(id) ? prev : [id, ...prev].slice(0, 200)
      );
    },
    [setDismissedUpiIds]
  );

  const handleAddSite = useCallback(
    (site: Omit<ContractorSite, 'id' | 'createdAt'>) => {
      setContractorSites((prev) => [
        { ...site, id: crypto.randomUUID(), createdAt: Date.now() },
        ...prev,
      ]);
    },
    [setContractorSites]
  );

  const handleUpdateSite = useCallback(
    (id: string, patch: Partial<ContractorSite>) => {
      setContractorSites((prev) =>
        prev.map((s) => (s.id === id ? { ...s, ...patch } : s))
      );
    },
    [setContractorSites]
  );

  const handleDeleteSite = useCallback(
    (id: string) => {
      setContractorSites((prev) => prev.filter((s) => s.id !== id));
    },
    [setContractorSites]
  );

  const handleAddSiteExpense = useCallback(
    (exp: Omit<SiteExpenseItem, 'id' | 'createdAt'>) => {
      setSiteExpenses((prev) => [
        { ...exp, id: crypto.randomUUID(), createdAt: Date.now() },
        ...prev,
      ]);
    },
    [setSiteExpenses]
  );

  const handleDeleteSiteExpense = useCallback(
    (id: string) => {
      setSiteExpenses((prev) => prev.filter((e) => e.id !== id));
    },
    [setSiteExpenses]
  );

  const handleAddWorker = useCallback(
    (worker: Omit<ContractorWorker, 'id' | 'createdAt'>) => {
      setContractorWorkers((prev) => [
        { ...worker, id: crypto.randomUUID(), createdAt: Date.now() },
        ...prev,
      ]);
    },
    [setContractorWorkers]
  );

  const handleDeleteWorker = useCallback(
    (id: string) => {
      setContractorWorkers((prev) => prev.filter((w) => w.id !== id));
    },
    [setContractorWorkers]
  );

  const handleUpsertHazri = useCallback(
    (record: {
      workerId: string;
      dateIso: string;
      status: HazriStatus;
      advance: number;
      siteId?: string;
      note?: string;
    }) => {
      setHazriRecords((prev) => {
        const idx = prev.findIndex(
          (r) => r.workerId === record.workerId && r.dateIso === record.dateIso
        );
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = { ...copy[idx], ...record };
          return copy;
        }
        return [{ ...record, id: crypto.randomUUID() }, ...prev];
      });
    },
    [setHazriRecords]
  );

  const handleSaveQuotation = useCallback(
    (quote: ContractorQuotation) => {
      setContractorQuotes((prev) => [quote, ...prev]);
    },
    [setContractorQuotes]
  );

  const handleDeleteQuotation = useCallback(
    (id: string) => {
      setContractorQuotes((prev) => prev.filter((q) => q.id !== id));
    },
    [setContractorQuotes]
  );

  const handleAddMeasurement = useCallback(
    (item: Omit<MeasurementNote, 'id' | 'createdAt'>) => {
      setMeasurements((prev) => [
        { ...item, id: crypto.randomUUID(), createdAt: Date.now() },
        ...prev,
      ]);
    },
    [setMeasurements]
  );

  const handleDeleteMeasurement = useCallback(
    (id: string) => {
      setMeasurements((prev) => prev.filter((m) => m.id !== id));
    },
    [setMeasurements]
  );

  const handleAddDue = useCallback(
    (item: Omit<ContractorDueItem, 'id' | 'createdAt'>) => {
      setContractorDues((prev) => [
        { ...item, id: crypto.randomUUID(), createdAt: Date.now() },
        ...prev,
      ]);
    },
    [setContractorDues]
  );

  const handleUpdateDue = useCallback(
    (id: string, patch: Partial<ContractorDueItem>) => {
      setContractorDues((prev) =>
        prev.map((d) => (d.id === id ? { ...d, ...patch } : d))
      );
    },
    [setContractorDues]
  );

  const handleDeleteDue = useCallback(
    (id: string) => {
      setContractorDues((prev) => prev.filter((d) => d.id !== id));
    },
    [setContractorDues]
  );

  const handleAddDailyReport = useCallback(
    (item: Omit<DailyWorkReportItem, 'id' | 'createdAt'>) => {
      setDailyReports((prev) => [
        { ...item, id: crypto.randomUUID(), createdAt: Date.now() },
        ...prev,
      ]);
    },
    [setDailyReports]
  );

  const handleDeleteDailyReport = useCallback(
    (id: string) => {
      setDailyReports((prev) => prev.filter((r) => r.id !== id));
    },
    [setDailyReports]
  );

  const handleAddStock = useCallback(
    (item: Omit<MaterialStockItem, 'id' | 'updatedAt'>) => {
      setStockItems((prev) => [
        { ...item, id: crypto.randomUUID(), updatedAt: Date.now() },
        ...prev,
      ]);
    },
    [setStockItems]
  );

  const handleUpdateStockQty = useCallback(
    (id: string, nextQty: number) => {
      setStockItems((prev) =>
        prev.map((it) =>
          it.id === id ? { ...it, qty: nextQty, updatedAt: Date.now() } : it
        )
      );
    },
    [setStockItems]
  );

  const handleDeleteStock = useCallback(
    (id: string) => {
      setStockItems((prev) => prev.filter((it) => it.id !== id));
    },
    [setStockItems]
  );

  const handleAddSubContract = useCallback(
    (item: Omit<SubContractItem, 'id' | 'createdAt'>) => {
      setSubContracts((prev) => [
        { ...item, id: crypto.randomUUID(), createdAt: Date.now() },
        ...prev,
      ]);
    },
    [setSubContracts]
  );

  const handleUpdateSubContract = useCallback(
    (id: string, patch: Partial<SubContractItem>) => {
      setSubContracts((prev) =>
        prev.map((sc) => (sc.id === id ? { ...sc, ...patch } : sc))
      );
    },
    [setSubContracts]
  );

  const handleDeleteSubContract = useCallback(
    (id: string) => {
      setSubContracts((prev) => prev.filter((sc) => sc.id !== id));
    },
    [setSubContracts]
  );

  const handleAddSitePhoto = useCallback(
    (item: Omit<SitePhotoItem, 'id' | 'createdAt'>) => {
      setSitePhotos((prev) => [
        { ...item, id: crypto.randomUUID(), createdAt: Date.now() },
        ...prev,
      ].slice(0, 60));
    },
    [setSitePhotos]
  );

  const handleDeleteSitePhoto = useCallback(
    (id: string) => {
      setSitePhotos((prev) => prev.filter((p) => p.id !== id));
    },
    [setSitePhotos]
  );

  const handleAddSnag = useCallback(
    (item: Omit<SnagItem, 'id' | 'createdAt'>) => {
      setSnags((prev) => [
        { ...item, id: crypto.randomUUID(), createdAt: Date.now() },
        ...prev,
      ]);
    },
    [setSnags]
  );

  const handleToggleSnag = useCallback(
    (id: string) => {
      setSnags((prev) =>
        prev.map((s) => (s.id === id ? { ...s, done: !s.done } : s))
      );
    },
    [setSnags]
  );

  const handleDeleteSnag = useCallback(
    (id: string) => {
      setSnags((prev) => prev.filter((s) => s.id !== id));
    },
    [setSnags]
  );

  const executeOfflineLocalCommand = useCallback(
    (rawText: string): string | null => {
      const cmd = tryParseOfflineCommand(
        rawText,
        contactsRef.current,
        callLogsRef.current,
        deviceState,
        {
          tasks,
          notes,
          memories,
          expenses,
          alarms,
          userName: profile.userName,
        }
      );
      if (cmd) {
        if (cmd.kind === 'set_alarm') {
          const hhmm = `${String(cmd.hour).padStart(2, '0')}:${String(cmd.minute).padStart(2, '0')}`;
          handleAddAlarm({ label: cmd.label, kind: 'alarm', timeHHMM: hhmm });
        } else if (cmd.kind === 'set_timer') {
          handleAddTimer(cmd.seconds, cmd.label);
        } else if (cmd.kind === 'torch') {
          void setDeviceTorch(cmd.enabled).then(() => handleRefreshDeviceState());
        } else if (cmd.kind === 'volume') {
          void setDeviceVolume(cmd.percent).then(() => handleRefreshDeviceState());
        } else if (cmd.kind === 'brightness') {
          void setDeviceBrightness(cmd.percent).then(() => handleRefreshDeviceState());
        } else if (cmd.kind === 'ringer') {
          void setDeviceRingerMode(cmd.mode).then(() => handleRefreshDeviceState());
        } else if (cmd.kind === 'expense') {
          handleAddExpense({
            amount: cmd.amount,
            type: cmd.entryType,
            category: cmd.category,
            note: cmd.title,
            dateIso: localTodayIso(),
          });
        } else if (cmd.kind === 'call') {
          void executeDirectPhoneCall(cmd.phoneNumber);
        } else if (cmd.kind === 'add_task') {
          handleAddTask(cmd.title, cmd.priority);
        } else if (cmd.kind === 'add_note') {
          handleAddNote(cmd.title, cmd.content);
        } else if (cmd.kind === 'add_memory') {
          handleAddMemory(cmd.fact, cmd.category);
        }
        return cmd.reply;
      }

      // Check natural Hinglish Udhaar Khata entry (e.g. "Rahul ko 5000 udhaar diya")
      const udhaar = parseUdhaarSentence(rawText);
      if (udhaar) {
        const existing = loadUdhaarEntries();
        saveUdhaarEntries([
          {
            id: `udh_${Date.now()}`,
            partyName: udhaar.partyName,
            kind: udhaar.kind,
            amount: udhaar.amount,
            note: udhaar.note,
            dateIso: localTodayIso(),
            settled: false,
            createdAt: Date.now(),
          },
          ...existing,
        ]);
        return udhaar.kind === 'given'
          ? `Udhaar Khata me save ho gaya: ${udhaar.partyName} se ₹${udhaar.amount.toLocaleString('en-IN')} lene hain.`
          : `Udhaar Khata me save ho gaya: ${udhaar.partyName} ko ₹${udhaar.amount.toLocaleString('en-IN')} dene hain.`;
      }

      // Check Location Timeline memory recall (e.g. "Mai kahan kahan gaya tha?")
      const timelineReply = tryAnswerTimelineQuery(rawText);
      if (timelineReply) {
        return timelineReply;
      }

      // Check "Kya Kahan Rakha Hai?" Item Finder save/query
      const itemFinderReply = tryHandleItemFinderCommand(rawText);
      if (itemFinderReply) {
        return itemFinderReply;
      }

      return null;
    },
    [
      alarms,
      deviceState,
      expenses,
      handleAddAlarm,
      handleAddExpense,
      handleAddMemory,
      handleAddNote,
      handleAddTask,
      handleAddTimer,
      handleRefreshDeviceState,
      memories,
      notes,
      profile.userName,
      tasks,
    ]
  );

  const handleUpdateWakeWord = useCallback(
    (enabled: boolean, phrase: string) => {
      const cleanPhrase = phrase.trim() || 'Hey Jarvis';
      setProfile((prev) => ({
        ...prev,
        wakeWordEnabled: enabled,
        wakeWordPhrase: cleanPhrase,
        ...(enabled ? { onDemandMode: false } : {}),
      }));
    },
    [setProfile]
  );

  const handleToggleOnDemandMode = useCallback(() => {
    setProfile((prev) => {
      const nextQuiet = !prev.onDemandMode;
      if (nextQuiet) {
        return {
          ...prev,
          onDemandMode: true,
          alwaysActive: false,
          backgroundMode: false,
          lockScreenMode: false,
          lockScreenAlerts: false,
          wakeWordEnabled: false,
          autoSpeak: false,
        };
      }
      return {
        ...prev,
        onDemandMode: false,
        wakeWordEnabled: true,
      };
    });
  }, [setProfile]);

  const handleSpeakQuick = useCallback(
    async (text: string) => {
      const clean = text.trim().slice(0, 1200);
      if (!clean) return;
      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        try {
          const res = await apiFetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: clean, voiceName: profile.voiceName || 'Charon' }),
          });
          if (res.ok) {
            const data = (await res.json()) as {
              audioBase64?: string;
              mimeType?: string;
              fallback?: string;
            };
            if (data.audioBase64 && data.fallback !== 'browser_tts') {
              const audio = new Audio(
                `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`
              );
              setIsJarvisSpeaking(true);
              audio.onended = () => setIsJarvisSpeaking(false);
              audio.onerror = () => setIsJarvisSpeaking(false);
              await audio.play();
              return;
            }
          }
        } catch {
          // Fallback to browser TTS
        }
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          const spoken = clean
            .replace(/\p{Extended_Pictographic}/gu, '')
            .replace(/[\uFE0F\u200D]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
          if (!spoken) return;
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(spoken);
          utter.lang = /[\u0900-\u097F]/.test(spoken) ? 'hi-IN' : 'en-IN';
          setIsJarvisSpeaking(true);
          utter.onstart = () => setIsJarvisSpeaking(true);
          utter.onend = () => setIsJarvisSpeaking(false);
          utter.onerror = () => setIsJarvisSpeaking(false);
          window.speechSynthesis.speak(utter);
        } catch {
          setIsJarvisSpeaking(false);
          // Ignore TTS error
        }
      }
    },
    [profile.voiceName]
  );

  const handleCloudPush = useCallback(async () => {
    setCloudSyncBusy(true);
    setCloudSyncMessage(null);
    try {
      const res = await pushAllToCloud({
        profile,
        tasks,
        notes,
        memories,
        expenses,
        alarms,
        conversations,
      });
      setCloudLastSyncedAt(res.syncedAt);
      setCloudSyncMessage(`Synced ${res.pushedCount} items to cloud.`);
    } catch (err) {
      setCloudSyncMessage(
        err instanceof Error ? err.message : 'Cloud sync failed.'
      );
    } finally {
      setCloudSyncBusy(false);
    }
  }, [profile, tasks, notes, memories, expenses, alarms, conversations, setCloudLastSyncedAt]);

  const [autoCloudSync, setAutoCloudSync] = useState<boolean>(isAutoCloudSyncEnabled);

  const handleToggleAutoCloudSync = useCallback((enabled: boolean) => {
    setAutoCloudSync(enabled);
    setAutoCloudSyncEnabled(enabled);
  }, []);

  // Debounced automatic local snapshot backup (and optional Firebase auto-sync)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (isAutoBackupEnabled()) {
        saveRollingLocalSnapshot();
      }
      if (autoCloudSync && cloudUserEmail && !cloudSyncBusy) {
        void handleCloudPush();
      }
    }, 6000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, notes, expenses, alarms, contractorSites, recurringBills, autoCloudSync, cloudUserEmail]);

  const handleCloudPull = useCallback(async () => {
    setCloudSyncBusy(true);
    setCloudSyncMessage(null);
    try {
      const pulled = await pullAllFromCloud();
      if (pulled.profile) {
        setProfile((prev) => ({ ...prev, ...pulled.profile }));
      }
      if (pulled.tasks.length > 0) setTasks(pulled.tasks);
      if (pulled.notes.length > 0) setNotes(pulled.notes);
      if (pulled.memories.length > 0) setMemories(pulled.memories);
      if (pulled.expenses.length > 0) setExpenses(pulled.expenses);
      if (pulled.alarms.length > 0) setAlarms(pulled.alarms);
      if (pulled.conversations.length > 0) setConversations(pulled.conversations);
      setCloudLastSyncedAt(Date.now());
      setCloudSyncMessage(`Restored ${pulled.pulledCount} items from cloud.`);
    } catch (err) {
      setCloudSyncMessage(
        err instanceof Error ? err.message : 'Cloud restore failed.'
      );
    } finally {
      setCloudSyncBusy(false);
    }
  }, [setProfile, setTasks, setNotes, setMemories, setExpenses, setAlarms, setConversations, setCloudLastSyncedAt]);

  const handleCloudSignIn = useCallback(async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const offlineMsg = 'Offline Mode: Gmail login ke liye internet chahiye.';
      setCloudSyncMessage(offlineMsg);
      setGmailNotice({ type: 'error', message: offlineMsg });
      return;
    }
    setCloudSyncBusy(true);
    setCloudSyncMessage(null);
    setGmailNotice(null);
    try {
      const { user, accessToken } = await googleAccountLogin();
      const email = user.email || '';
      const displayName = user.displayName || '';
      setCloudUserEmail(email || displayName || 'Signed in');
      setGoogleUser({ email, displayName });
      if (accessToken) {
        setNeedsGoogleAuth(false);
        setCloudSyncMessage(`Gmail signed in (${email || displayName}). Syncing Workspace & Cloud...`);
        setGmailNotice({
          type: 'success',
          message: `Gmail login successful: ${email || displayName}`,
        });
        void syncWithGoogleToken(accessToken);
      } else {
        setNeedsGoogleAuth(true);
        setCloudSyncMessage('Signed in with Gmail. Tap Sync Now or Restore.');
        setGmailNotice({
          type: 'success',
          message: `Signed in with Gmail: ${email || displayName}`,
        });
      }
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      const friendlyMsg =
        code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request'
          ? 'Gmail login popup band kar diya gaya.'
          : code === 'auth/popup-blocked'
            ? 'Browser ne login popup block kiya hai — popups allow karke dubara try karein.'
            : err instanceof Error
              ? err.message
              : 'Gmail login failed.';
      setCloudSyncMessage(friendlyMsg);
      setGmailNotice({ type: 'error', message: friendlyMsg });
    } finally {
      setCloudSyncBusy(false);
    }
  }, []);

  const handleCloudSignOut = useCallback(async () => {
    try {
      await logoutGoogle();
      setCloudUserEmail(null);
      setGoogleUser(null);
      setNeedsGoogleAuth(true);
      setGoogleEvents([]);
      setGoogleEmails([]);
      setGoogleTasks([]);
      setContactSyncStatus(null);
      setCloudSyncMessage('Signed out.');
      setGmailNotice({ type: 'success', message: 'Gmail account signed out.' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-out failed.';
      setCloudSyncMessage(msg);
      setGmailNotice({ type: 'error', message: msg });
    }
  }, []);

  const handleSyncGmailAndCloud = useCallback(async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setGmailNotice({
        type: 'error',
        message: 'Offline Mode: Sync ke liye internet connection chahiye.',
      });
      return;
    }
    await handleCloudPush();
    if (getAccessToken()) {
      await handleSyncGoogleContacts();
    }
    setGmailNotice({
      type: 'success',
      message: 'Cloud backup aur Gmail sync complete ho gaya.',
    });
  }, [handleCloudPush]);

  // Firebase Auth listener for Cloud Sync status
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCloudUserEmail(user ? user.email || user.displayName || 'Signed in' : null);
    });
    return () => unsub();
  }, []);

  // 1-second tick for in-app Alarms & Countdown Timers
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      setTimers((prev) => {
        let changed = false;
        const next = prev.map((t) => {
          if (!t.running) return t;
          const rem = Math.max(0, Math.ceil((t.endAt - now) / 1000));
          if (rem !== t.remainingSec) changed = true;
          if (rem <= 0) {
            changed = true;
            playAlarmChime();
            void showBrowserNotification('JARVIS Timer Done', t.label);
            setActiveAlarmAlert({ id: t.id, label: t.label, kind: 'timer' });
            return { ...t, remainingSec: 0, running: false, finished: true };
          }
          return { ...t, remainingSec: rem };
        });
        return changed ? next : prev;
      });

      setAlarms((prev) => {
        let changed = false;
        const next = prev.map((a) => {
          if (!a.enabled) return a;
          if (a.triggerAt <= now && (!a.firedAt || a.firedAt < a.triggerAt)) {
            changed = true;
            playAlarmChime();
            void showBrowserNotification(
              a.kind === 'reminder' ? 'JARVIS Reminder' : 'JARVIS Alarm',
              a.label
            );
            setActiveAlarmAlert({ id: a.id, label: a.label, kind: a.kind });
            if (a.repeatDaily && a.timeHHMM) {
              const nextTrigger = computeNextTriggerFromHHMM(a.timeHHMM);
              const updated = { ...a, triggerAt: nextTrigger, firedAt: now };
              void scheduleNativeAlarm(updated);
              return updated;
            }
            return { ...a, enabled: false, firedAt: now };
          }
          return a;
        });
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [setAlarms]);

  // Android Home Screen Widget & Quick Settings Tile launch action hook
  useEffect(() => {
    const checkPendingAction = async () => {
      const action = await consumePendingWidgetAction();
      if (!action) return;
      if (action === 'voice') {
        setActiveView('voice');
      } else if (action === 'voice_wake' || action.startsWith('voice_wake:')) {
        const wakeCmd = action.startsWith('voice_wake:')
          ? action.slice('voice_wake:'.length).trim()
          : '';
        const now = Date.now();
        if (now - lastWakeOpenAtRef.current > 1800) {
          lastWakeOpenAtRef.current = now;
          setGeminiWakeInitialCommand(wakeCmd);
          setGeminiWakeReplyText('');
          setGeminiWakeOpen(true);
        }
      } else if (action === 'hisab') {
        setActiveView('hisab');
      } else if (action === 'torch') {
        void setDeviceTorch(!deviceState.torchOn).then(() =>
          handleRefreshDeviceState()
        );
      }
    };
    void checkPendingAction();
    const onVisChange = () => {
      if (document.visibilityState === 'visible') {
        void checkPendingAction();
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, [deviceState.torchOn, handleRefreshDeviceState]);

  // Location-Based Reminders (Geofencing) Haversine check
  useEffect(() => {
    if (profile.onDemandMode || !currentLocation || geofences.length === 0) return;
    const now = Date.now();
    const COOLDOWN_MS = 10 * 60_000;
    let changed = false;
    const next = geofences.map((g) => {
      if (!g.enabled) return g;
      const dist = distanceMeters(
        currentLocation.lat,
        currentLocation.lng,
        g.lat,
        g.lng
      );
      const isInside = dist <= g.radiusMeters;
      const wasInside = Boolean(g.wasInside);
      const shouldFire =
        (g.triggerOn === 'enter' && isInside && !wasInside) ||
        (g.triggerOn === 'exit' && !isInside && wasInside);
      const cooldownOk = !g.lastTriggeredAt || now - g.lastTriggeredAt > COOLDOWN_MS;
      if (shouldFire && cooldownOk) {
        changed = true;
        playAlarmChime();
        void showBrowserNotification('JARVIS Location Reminder', g.label);
        setActiveAlarmAlert({ id: g.id, label: g.label, kind: 'reminder' });
        void scheduleNativeAlarm({
          id: `geo_${g.id}`,
          label: g.label,
          kind: 'reminder',
          triggerAt: now + 1000,
          enabled: true,
          createdAt: now,
        });
        return { ...g, wasInside: isInside, lastTriggeredAt: now };
      }
      if (isInside !== wasInside) {
        changed = true;
        return { ...g, wasInside: isInside };
      }
      return g;
    });
    if (changed) {
      setGeofences(next);
    }
  }, [currentLocation, geofences, setGeofences, profile.onDemandMode]);

  // One-time migration: switch existing noisy installs to Quiet / On-Demand Mode
  useEffect(() => {
    try {
      const FLAG = 'jarvis_ondemand_default_v1';
      if (localStorage.getItem(FLAG) === '1') return;
      localStorage.setItem(FLAG, '1');
      setProfile((prev) => ({
        ...prev,
        onDemandMode: true,
        alwaysActive: false,
        backgroundMode: false,
        lockScreenMode: false,
        lockScreenAlerts: false,
        wakeWordEnabled: false,
        autoSpeak: false,
      }));
    } catch {
      // Ignore storage errors
    }
  }, [setProfile]);

  // Self-Learning Owner Voice: slowly expand pitch tolerance when owner passes high-confidence check
  const handleAdaptivePitchSample = useCallback(
    (pitchHz: number) => {
      if (!Number.isFinite(pitchHz) || pitchHz < 65 || pitchHz > 340) return;
      setProfile((prev) => {
        if (prev.adaptiveVoiceLearning === false || !prev.ownerVoicePrint) {
          return prev;
        }
        const vp = prev.ownerVoicePrint;
        const basePitch = vp.pitchHz || pitchHz;
        const [curMin, curMax] = vp.pitchRangeHz || [basePitch, basePitch];
        const candidateRange = computePitchRangeHz([curMin, curMax, pitchHz]);
        if (!candidateRange) return prev;
        const nextMin = Math.max(Math.max(65, basePitch - 25), candidateRange[0]);
        const nextMax = Math.min(Math.min(340, basePitch + 25), candidateRange[1]);
        if (nextMin === curMin && nextMax === curMax && vp.pitchRangeHz) {
          return prev;
        }
        return {
          ...prev,
          ownerVoicePrint: {
            ...vp,
            pitchRangeHz: [nextMin, nextMax],
          },
        };
      });
    },
    [setProfile]
  );

  // Site GPS Arrival Detector: auto-brief owner when arriving within pinned site radius (suppressed in Quiet / On-Demand Mode)
  useEffect(() => {
    if (profile.onDemandMode || !currentLocation || contractorSites.length === 0) return;
    const now = Date.now();
    const COOLDOWN_MS = 4 * 60 * 60_000;

    for (const site of contractorSites) {
      if (typeof site.gpsLat !== 'number' || typeof site.gpsLng !== 'number') continue;
      const radius = site.gpsRadiusMeters || 150;
      const dist = distanceMeters(
        currentLocation.lat,
        currentLocation.lng,
        site.gpsLat,
        site.gpsLng
      );
      if (dist <= radius) {
        const lastNotified = siteArrivalNotifiedRef.current.get(site.id) || 0;
        if (now - lastNotified < COOLDOWN_MS) continue;
        siteArrivalNotifiedRef.current.set(site.id, now);
        const openSnagsCount = snagsRef.current.filter(
          (sn) => sn.siteId === site.id && !sn.done
        ).length;
        const pendingBalance = Math.max(
          0,
          (site.budget || 0) - (site.receivedAmount || 0)
        );
        setSiteArrivalBanner({
          site,
          openSnagsCount,
          pendingBalance,
          distanceMeters: Math.round(dist),
        });
        if (profileRef.current.autoSpeak) {
          void handleSpeakQuick(
            `Welcome to ${site.projectName} site, ${profileRef.current.addressAs || 'Sir'}. Aapke ${openSnagsCount} open snag points hain aur client balance ${formatInr(pendingBalance)} baaki hai.`
          );
        }
        break;
      }
    }
  }, [currentLocation, contractorSites, handleSpeakQuick, profile.onDemandMode]);

  // Custom Wake Word lifecycle (only active when user enables Hands-Free mode)
  useEffect(() => {
    if (profile.onDemandMode || profile.wakeWordEnabled === false) {
      wakeWordRef.current?.stop();
      wakeWordRef.current = null;
      setWakeWordListening(false);
      setWakeWordError(null);
      return;
    }

    const controller = new WakeWordController({
      phrase: profile.wakeWordPhrase || 'Hey Jarvis',
      onWake: (command) => {
        const now = Date.now();
        if (now - lastWakeOpenAtRef.current < 1800) {
          return;
        }
        lastWakeOpenAtRef.current = now;
        setGeminiWakeInitialCommand(command);
        setGeminiWakeReplyText('');
        setGeminiWakeOpen(true);
      },
      onStatus: (listening, err) => {
        setWakeWordListening(listening);
        if (err) setWakeWordError(err);
        else if (listening) setWakeWordError(null);
      },
    });
    wakeWordRef.current = controller;
    void controller.start();

    return () => {
      controller.stop();
      wakeWordRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.onDemandMode, profile.wakeWordEnabled, profile.wakeWordPhrase]);

  useEffect(() => {
    const ctrl = wakeWordRef.current;
    if (!ctrl) return;
    if (
      geminiWakeOpen ||
      voiceHudState.status === 'active' ||
      voiceHudState.status === 'connecting' ||
      activeView === 'voice'
    ) {
      ctrl.pause();
    } else {
      ctrl.resume();
    }
  }, [voiceHudState.status, activeView, geminiWakeOpen]);

  const handleSearchPhotos = async (
    query: string,
    skipUserBubble = false
  ) => {
    const cleanQuery = query.trim();
    if (!cleanQuery) return;

    const now = Date.now();
    const assistantMsgId = crypto.randomUUID();
    const newMessages: ChatMessage[] = [];
    if (!skipUserBubble) {
      newMessages.push({
        id: crypto.randomUUID(),
        role: 'user',
        content: cleanQuery,
        createdAt: now,
      });
    }
    newMessages.push({
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      createdAt: now + 1,
      photosLoading: true,
      isStreaming: true,
    });

    let targetConvId = activeConversationId;
    if (!targetConvId || !conversations.some((c) => c.id === targetConvId)) {
      targetConvId = crypto.randomUUID();
      const newConv: Conversation = {
        id: targetConvId,
        title: makeThreadTitle(`Photos: ${cleanQuery}`),
        updatedAt: now,
        messages: newMessages,
      };
      setConversations((prev) => [newConv, ...prev]);
      setActiveConversationId(targetConvId);
    } else {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                title:
                  c.messages.length === 0
                    ? makeThreadTitle(`Photos: ${cleanQuery}`)
                    : c.title,
                updatedAt: now,
                messages: [...c.messages, ...newMessages],
              }
            : c
        )
      );
    }

    setIsGenerating(true);
    try {
      const resp = await apiFetch('/api/photos/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: cleanQuery, limit: 4 }),
      });
      const data = (await resp.json()) as {
        photos?: PhotoItem[];
        resolvedQuery?: string;
        error?: string;
      };
      if (!resp.ok) {
        throw new Error(data.error || 'Photo search failed.');
      }

      const foundPhotos = Array.isArray(data.photos) ? data.photos : [];
      const topicLabel = data.resolvedQuery?.trim() || cleanQuery;
      const caption =
        topicLabel.toLowerCase() !== cleanQuery.toLowerCase()
          ? `Here are **${foundPhotos.length}** verified photos for **${topicLabel}** (for *"${cleanQuery}"*). Tap any photo to expand or download.`
          : `Here are **${foundPhotos.length}** verified photos for **${cleanQuery}**. Tap any photo to expand or download.`;
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                updatedAt: Date.now(),
                messages: c.messages.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        content:
                          foundPhotos.length > 0
                            ? caption
                            : `**${cleanQuery}** ke liye abhi koi verified photo nahi mili. Koi aur naam likhein ya **SVG/PNG** mode se custom artwork banwayein.`,
                        photos: foundPhotos,
                        photosLoading: false,
                        isStreaming: false,
                      }
                    : m
                ),
              }
            : c
        )
      );
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : 'Unable to fetch photos.';
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                updatedAt: Date.now(),
                messages: c.messages.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        content: '',
                        photosLoading: false,
                        photosError: errMsg,
                        isStreaming: false,
                      }
                    : m
                ),
              }
            : c
        )
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateSvgImage = async (
    prompt: string,
    options?: {
      title?: string;
      aspectRatio?: ImageAspectRatio;
      style?: string;
      skipUserBubble?: boolean;
    }
  ) => {
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) return;

    const now = Date.now();
    const aspectRatio: ImageAspectRatio = options?.aspectRatio || '1:1';
    const dims =
      aspectRatio === '16:9'
        ? { width: 1280, height: 720 }
        : aspectRatio === '4:3'
          ? { width: 960, height: 720 }
          : aspectRatio === '3:4'
            ? { width: 720, height: 960 }
            : { width: 800, height: 800 };

    const imageId = crypto.randomUUID();
    const assistantMsgId = crypto.randomUUID();
    const pendingItem: GeneratedImageItem = {
      id: imageId,
      title: options?.title || makeThreadTitle(cleanPrompt),
      prompt: cleanPrompt,
      svg: '',
      width: dims.width,
      height: dims.height,
      aspectRatio,
      style: options?.style || 'illustration',
      createdAt: now,
      isLoading: true,
    };

    const newMessages: ChatMessage[] = [];
    if (!options?.skipUserBubble) {
      newMessages.push({
        id: crypto.randomUUID(),
        role: 'user',
        content: cleanPrompt,
        createdAt: now,
      });
    }
    newMessages.push({
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      createdAt: now + 1,
      generatedImages: [pendingItem],
      isStreaming: true,
    });

    let targetConvId = activeConversationId;
    if (!targetConvId || !conversations.some((c) => c.id === targetConvId)) {
      targetConvId = crypto.randomUUID();
      const newConv: Conversation = {
        id: targetConvId,
        title: makeThreadTitle(options?.title || cleanPrompt),
        updatedAt: now,
        messages: newMessages,
      };
      setConversations((prev) => [newConv, ...prev]);
      setActiveConversationId(targetConvId);
    } else {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                title:
                  c.messages.length === 0
                    ? makeThreadTitle(options?.title || cleanPrompt)
                    : c.title,
                updatedAt: now,
                messages: [...c.messages, ...newMessages],
              }
            : c
        )
      );
    }

    setIsGenerating(true);
    try {
      const resp = await apiFetch('/api/image/svg', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: cleanPrompt,
          title: options?.title,
          aspectRatio,
          style: options?.style || 'illustration',
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.svg) {
        throw new Error(data.error || 'Failed to generate SVG/PNG artwork.');
      }

      const completedItem: GeneratedImageItem = {
        id: imageId,
        title: String(data.title || pendingItem.title),
        prompt: cleanPrompt,
        caption: data.caption ? String(data.caption) : undefined,
        svg: String(data.svg),
        width: Number(data.width) || dims.width,
        height: Number(data.height) || dims.height,
        aspectRatio: (data.aspectRatio as ImageAspectRatio) || aspectRatio,
        style: data.style ? String(data.style) : options?.style,
        createdAt: Date.now(),
        isLoading: false,
      };

      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                updatedAt: Date.now(),
                messages: c.messages.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        content:
                          completedItem.caption ||
                          `Generated **${completedItem.title}** (${completedItem.aspectRatio}) — ready to preview and download in **PNG** and **SVG**.`,
                        generatedImages: [completedItem],
                        isStreaming: false,
                      }
                    : m
                ),
              }
            : c
        )
      );
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : 'Unable to generate SVG/PNG graphic.';
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                updatedAt: Date.now(),
                messages: c.messages.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        content: '',
                        generatedImages: [
                          {
                            ...pendingItem,
                            isLoading: false,
                            error: errMsg,
                          },
                        ],
                        isStreaming: false,
                      }
                    : m
                ),
              }
            : c
        )
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSingSong = async (
    prompt: string,
    options?: {
      genre?: string;
      language?: string;
      mood?: string;
      skipUserBubble?: boolean;
    }
  ) => {
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) return;

    const now = Date.now();
    const songId = crypto.randomUUID();
    const assistantMsgId = crypto.randomUUID();
    const pendingSong: GeneratedSongItem = {
      id: songId,
      title: makeThreadTitle(cleanPrompt),
      prompt: cleanPrompt,
      language: options?.language || 'Hindi / Hinglish',
      genre: options?.genre || 'Bollywood',
      mood: options?.mood || 'Warm',
      tempoBpm: 92,
      musicalKey: 'Am',
      chordProgression: ['Am', 'F', 'C', 'G'],
      lyrics: '',
      vocalStyle: 'Warm melodic singer',
      voiceName: profile.voiceName || 'Charon',
      createdAt: now,
      isLoading: true,
    };

    const newMessages: ChatMessage[] = [];
    if (!options?.skipUserBubble) {
      newMessages.push({
        id: crypto.randomUUID(),
        role: 'user',
        content: cleanPrompt,
        createdAt: now,
      });
    }
    newMessages.push({
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      createdAt: now + 1,
      generatedSongs: [pendingSong],
      isStreaming: true,
    });

    let targetConvId = activeConversationId;
    if (!targetConvId || !conversations.some((c) => c.id === targetConvId)) {
      targetConvId = crypto.randomUUID();
      const newConv: Conversation = {
        id: targetConvId,
        title: makeThreadTitle(`Song: ${cleanPrompt}`),
        updatedAt: now,
        messages: newMessages,
      };
      setConversations((prev) => [newConv, ...prev]);
      setActiveConversationId(targetConvId);
    } else {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                title:
                  c.messages.length === 0
                    ? makeThreadTitle(`Song: ${cleanPrompt}`)
                    : c.title,
                updatedAt: now,
                messages: [...c.messages, ...newMessages],
              }
            : c
        )
      );
    }

    setIsGenerating(true);
    try {
      const resp = await apiFetch('/api/sing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: cleanPrompt,
          genre: options?.genre,
          language: options?.language,
          mood: options?.mood,
          voiceName: profile.voiceName || 'Charon',
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.audioBase64) {
        throw new Error(data.error || 'Could not synthesize song.');
      }

      const completedSong: GeneratedSongItem = {
        id: songId,
        title: String(data.title || pendingSong.title),
        prompt: cleanPrompt,
        language: String(data.language || pendingSong.language),
        genre: String(data.genre || pendingSong.genre),
        mood: String(data.mood || pendingSong.mood),
        tempoBpm: Number(data.tempoBpm) || 92,
        musicalKey: String(data.musicalKey || 'Am'),
        chordProgression: Array.isArray(data.chordProgression)
          ? data.chordProgression.map(String)
          : ['Am', 'F', 'C', 'G'],
        lyrics: String(data.lyrics || ''),
        vocalStyle: String(data.vocalStyle || ''),
        voiceName: (data.voiceName as VoiceName) || profile.voiceName || 'Charon',
        audioBase64: String(data.audioBase64),
        mimeType: String(data.mimeType || 'audio/wav'),
        autoPlay: true,
        createdAt: Date.now(),
        isLoading: false,
      };

      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                updatedAt: Date.now(),
                messages: c.messages.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        content: `Composed and singing **"${completedSong.title}"** (${completedSong.genre} · ${completedSong.tempoBpm} BPM).`,
                        generatedSongs: [completedSong],
                        isStreaming: false,
                      }
                    : m
                ),
              }
            : c
        )
      );
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : 'Unable to sing right now.';
      recordJarvisIncident({ source: 'voice', message: errMsg });
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                updatedAt: Date.now(),
                messages: c.messages.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        content: '',
                        generatedSongs: [
                          {
                            ...pendingSong,
                            isLoading: false,
                            error: errMsg,
                          },
                        ],
                        isStreaming: false,
                      }
                    : m
                ),
              }
            : c
        )
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSendMessage = async (
    text: string,
    attachments: Attachment[],
    options: {
      useWebSearch: boolean;
      thinkingMode: ThinkingMode;
      speakReply?: boolean;
      onReplyChunk?: (accumulated: string) => void;
      skipOfflineQueue?: boolean;
    },
    overrideBase?: { convId: string; historyBeforeTurn: ChatMessage[]; reuseUserMsg?: ChatMessage }
  ): Promise<boolean> => {
    if (isGeneratingRef.current) return false;
    let finalAssistantText = '';
    let completedSuccessfully = true;

    const now = Date.now();
    const userMessage: ChatMessage =
      overrideBase?.reuseUserMsg || {
        id: crypto.randomUUID(),
        role: 'user',
        content: text,
        createdAt: now,
        attachments: attachments.length > 0 ? attachments : undefined,
      };

    const lowerForVisual = text.toLowerCase();
    const expectsAutoInlinePhoto =
      typeof navigator !== 'undefined' &&
      navigator.onLine !== false &&
      !/\b(expense|kharch|hisab|hazri|attendance|quotation|invoice|bill\s*banao|delete\s*chat|delete\s*photo|delete\s*video|call\s*karo|alarm|timer|reminder|whatsapp|gmail|login|video\s*banao|app\s*banao|website\s*banao|song|gana\s*gao)\b/i.test(
        lowerForVisual
      ) &&
      (/\b(gypsum|false\s*ceiling|pop\s*(ceiling|design)|ceiling\s*design|cove\s*light|modular\s*kitchen|wardrobe|almirah|tv\s*unit|sofa\s*design|bedroom\s*design|living\s*room|drawing\s*room|hall\s*design|bathroom\s*(tile|design)|wall\s*panel|louvers|fluted\s*panel|front\s*elevation|3d\s*elevation|marble\s*flooring|tile\s*design|wallpaper|chandelier|interior\s*design|furniture\s*design|mandap|gate\s*design|railing\s*design|staircase|balcony\s*design)\b/i.test(
        lowerForVisual
      ) ||
        /\b(photo|image|pic|picture|tasveer|tasvir|sample|preview|kaisa\s*dikhta|kaisi\s*dikhti|look\s*like)\b/i.test(
          lowerForVisual
        ) ||
        (/\b(design|model|style|photo)\b/i.test(lowerForVisual) &&
          /\b(dikhao|bhejo|send|show|batao|suggest|idea)\b/i.test(
            lowerForVisual
          )));

    const assistantMessageId = crypto.randomUUID();
    const assistantPlaceholder: ChatMessage = {
      id: assistantMessageId,
      role: 'assistant',
      content: '',
      createdAt: now + 1,
      isStreaming: true,
      photosLoading: expectsAutoInlinePhoto || undefined,
      toolActions: [],
      sources: [],
    };

    let targetConvId = overrideBase?.convId || activeConversationIdRef.current;
    let historyBeforeTurn: ChatMessage[] = overrideBase?.historyBeforeTurn || [];

    if (overrideBase) {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                updatedAt: now,
                messages: [
                  ...historyBeforeTurn,
                  userMessage,
                  assistantPlaceholder,
                ],
              }
            : c
        )
      );
    } else if (!targetConvId || !conversationsRef.current.some((c) => c.id === targetConvId)) {
      targetConvId = crypto.randomUUID();
      const newConv: Conversation = {
        id: targetConvId,
        title: makeThreadTitle(text || attachments[0]?.name || 'New Chat'),
        updatedAt: now,
        messages: [userMessage, assistantPlaceholder],
      };
      setConversations((prev) => [newConv, ...prev]);
      setActiveConversationId(targetConvId);
    } else {
      const existing = conversationsRef.current.find((c) => c.id === targetConvId);
      historyBeforeTurn = existing?.messages || [];
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                title:
                  c.messages.length === 0
                    ? makeThreadTitle(text || attachments[0]?.name || 'New Chat')
                    : c.title,
                updatedAt: now,
                messages: [...c.messages, userMessage, assistantPlaceholder],
              }
            : c
        )
      );
    }

    const updateAssistantMessage = (
      updater: (msg: ChatMessage) => ChatMessage
    ) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                updatedAt: Date.now(),
                messages: c.messages.map((m) =>
                  m.id === assistantMessageId ? updater(m) : m
                ),
              }
            : c
        )
      );
    };

    const controller = new AbortController();
    abortControllerRef.current = controller;
    isGeneratingRef.current = true;
    setIsGenerating(true);

    // Instant exact recall for Location Timeline & Item Finder questions (online & offline)
    const directLocalMemoryReply =
      tryAnswerTimelineQuery(text) || tryHandleItemFinderCommand(text);
    if (directLocalMemoryReply) {
      updateAssistantMessage((m) => ({
        ...m,
        content: directLocalMemoryReply,
        isStreaming: false,
      }));
      options.onReplyChunk?.(directLocalMemoryReply);
      if (options.speakReply || profile.autoSpeak) {
        void handleSpeakQuick(directLocalMemoryReply.replace(/\*\*/g, ''));
      }
      isGeneratingRef.current = false;
      setIsGenerating(false);
      abortControllerRef.current = null;
      return true;
    }

    // Direct Chat-to-Studio shortcut when user asks to build a website or app
    const lowerStudioText = text.toLowerCase();
    const wantsWebsite =
      /\b(website|web\s*site|landing\s*page|web\s*page|portfolio\s*site)\b/.test(lowerStudioText) &&
      /\b(bana|banao|banado|bana\s*do|bana\s*de|create|make|build|design|ready)\b/.test(lowerStudioText);
    const wantsApp =
      !wantsWebsite &&
      /\bapp\b/.test(lowerStudioText) &&
      !/\b(whatsapp|open|khol|chalu|settings|install|update|uninstall|delete|remove)\b/.test(lowerStudioText) &&
      /\b(bana|banao|banado|bana\s*do|bana\s*de|create|make|build|design|ready)\b/.test(lowerStudioText);
    const wantsGitHub =
      /\b(github|git\s*hab|git\s*hub)\b/.test(lowerStudioText) &&
      /\b(jod|connect|link|download|sync|save|push|repo)\b/.test(lowerStudioText);
    if (wantsGitHub) {
      const reply =
        'GitHub Sync panel khol diya hai! Yahan se aap GitHub connect kar sakte hain, bani hui apps ko repo me save kar sakte hain, aur koi bhi repo `.zip` me download kar sakte hain.';
      updateAssistantMessage((m) => ({
        ...m,
        content: reply,
        isStreaming: false,
      }));
      options.onReplyChunk?.(reply);
      setStudioRequest({ mode: 'github', prompt: text, token: Date.now() });
      setActiveView('tools');
      isGeneratingRef.current = false;
      setIsGenerating(false);
      abortControllerRef.current = null;
      return true;
    }

    const wantsGmailLogin =
      /\b(gmail|google\s*account)\b/.test(lowerStudioText) &&
      /\b(login|log\s*in|sign\s*in|signin|connect|jod|account|khol|open)\b/.test(
        lowerStudioText
      );
    if (wantsGmailLogin) {
      const alreadyEmail = cloudUserEmail || googleUser?.email;
      const reply = alreadyEmail
        ? `Aapka Gmail account (${alreadyEmail}) pehle se logged in hai! Google & Gmail panel khol diya hai.`
        : 'Gmail login open kar diya hai! Aap upar header ya sidebar ke "Gmail Login" button se bhi kabhi bhi sign in kar sakte hain.';
      updateAssistantMessage((m) => ({
        ...m,
        content: reply,
        isStreaming: false,
      }));
      options.onReplyChunk?.(reply);
      setActiveView('google');
      if (!alreadyEmail && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        void handleCloudSignIn();
      }
      isGeneratingRef.current = false;
      setIsGenerating(false);
      abortControllerRef.current = null;
      return true;
    }

    if (wantsWebsite || wantsApp) {
      const targetMode = wantsWebsite ? 'website' : 'app';
      const reply = wantsWebsite
        ? 'AI Website Builder khol diya hai! Aapka live preview tayar ho raha hai — wahan se Theme, Edit, Fullscreen aur `.html` download sab kar sakte hain.'
        : 'AI App Builder khol diya hai! Aapka working phone-frame app ban raha hai — wahan se Edit aur `.html` download kar sakte hain.';
      updateAssistantMessage((m) => ({
        ...m,
        content: reply,
        isStreaming: false,
      }));
      options.onReplyChunk?.(reply);
      setStudioRequest({ mode: targetMode, prompt: text, token: Date.now() });
      setActiveView('tools');
      isGeneratingRef.current = false;
      setIsGenerating(false);
      abortControllerRef.current = null;
      return true;
    }

    // Offline Mode: run local router immediately OR queue complex AI/contractor commands for auto-sync
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const localReply = executeOfflineLocalCommand(text);
      const wantsOfflineVisual =
        !/\b(expense|kharch|hisab|hazri|attendance|quotation|invoice|bill\s*banao|delete|call|alarm|timer|reminder|whatsapp|gmail|login|video|app|website|song)\b/i.test(
          lowerStudioText
        ) &&
        (/\b(gypsum|false\s*ceiling|pop\s*(ceiling|design)|ceiling|cove\s*light|modular\s*kitchen|wardrobe|tv\s*unit|sofa|bedroom|living\s*room|bathroom|elevation|interior|photo|picture|tasveer|design\s*dikhao|design\s*bhejo)\b/i.test(
          lowerStudioText
        ));
      let offlineImages: GeneratedImageItem[] | undefined;
      if (wantsOfflineVisual) {
        const offlineArt = buildOfflineStudioPhoto(
          text.trim(),
          '16:9',
          'Realistic'
        );
        offlineImages = [
          {
            id: crypto.randomUUID(),
            title: offlineArt.title,
            prompt: text.trim(),
            caption: 'Offline Preview (Online aane par HD AI Photo generate hogi)',
            svg: offlineArt.svgCode,
            width: offlineArt.width,
            height: offlineArt.height,
            aspectRatio: '16:9',
            style: offlineArt.style,
            createdAt: Date.now(),
            isLoading: false,
          },
        ];
      }

      let offlineMsg = localReply || '';
      if (!localReply) {
        if (wantsOfflineVisual) {
          offlineMsg =
            'Offline Mode: Abhi internet band hai, isliye aapke topic ke hisaab se offline visual preview card chat me bhej diya hai. Online aate hi AI realistic photo bhi ban jayegi!';
        } else if (!options.skipOfflineQueue && text.trim()) {
          enqueueOfflineAction(text);
          window.dispatchEvent(new CustomEvent('jarvis_offline_queue_updated'));
          offlineMsg =
            'Basement / No-Network Offline Mode: Aapka command queue me save kar liya hai — network aate hi auto-sync hokar execute ho jayega.';
        } else {
          offlineMsg =
            'Offline mode: Internet band hai. Main offline alarm, timer, torch, volume, brightness, ringer, battery, time/date, hisab aur cached contact calls chala sakta hu.';
        }
        completedSuccessfully = wantsOfflineVisual;
      }
      updateAssistantMessage((m) => ({
        ...m,
        content: offlineMsg,
        photosLoading: false,
        generatedImages: offlineImages || m.generatedImages,
        isStreaming: false,
      }));
      options.onReplyChunk?.(offlineMsg);
      if (options.speakReply || profile.autoSpeak) {
        void handleSpeakQuick(offlineMsg);
      }
      isGeneratingRef.current = false;
      setIsGenerating(false);
      abortControllerRef.current = null;
      return completedSuccessfully;
    }

    try {
      const payloadMessages = [...historyBeforeTurn, userMessage].map((m) => ({
        role: m.role,
        content: m.content,
        attachments: m.attachments?.map((a) => ({
          name: a.name,
          mimeType: a.mimeType,
          dataBase64: a.dataBase64,
        })),
      }));

      const googleWorkspace: GoogleWorkspaceSnapshot | undefined = !needsGoogleAuth
        ? {
            connectedEmail: googleUser?.email || googleUser?.displayName || undefined,
            events: googleEvents,
            emails: googleEmails,
            tasks: googleTasks,
          }
        : undefined;

      const liveScreenFrame = screenShare.isSharing
        ? screenShare.captureFrame(1024, 0.78)
        : null;

      // Pre-fetch fresh GPS coordinates if the user is asking about their current location / nearby places
      const asksLocation =
        /\b(where am i|kahan|kaha|location|address|coordinates|gps|pincode|pin code|nearby|paas me|aas paas|nearest)\b/i.test(
          text
        );
      const geoPolicy = systemPermissionsRef.current.find(
        (p) => p.id === 'geolocation'
      );
      if (asksLocation && geoPolicy?.accessLevel === 'allow') {
        await Promise.race([
          refreshCurrentLocation({ silent: true }),
          new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 4500)),
        ]);
      }

      const asksPhoneOrCall =
        /\b(call|call\s*log|contact|contacts|dial|phone|missed|incoming|outgoing|redial|ring|lagao|laga\s*do|mila|whatsapp|sms|message|bhejo|number|pichli|aakhri|akhiri)\b/i.test(
          text
        );
      if (asksPhoneOrCall && isNativePhoneBridgeSupported()) {
        await Promise.race([
          refreshLivePhoneDataIfNative(false),
          new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
        ]);
      }

      let effectiveProfile = profileRef.current;
      if (effectiveProfile.moodAwareMode !== false) {
        const lowerMsg = text.toLowerCase();
        let nextMood: UserProfile['detectedMood'] =
          effectiveProfile.detectedMood || 'normal';
        if (
          /\b(thak\s*gaya|tired|exhausted|neend|sleepy|bimar|headache|sar\s*dard)\b/i.test(
            lowerMsg
          )
        ) {
          nextMood = 'tired';
        } else if (
          /\b(stressed|tension|pareshan|gussa|frustrated|dimag\s*kharab|anxiety)\b/i.test(
            lowerMsg
          )
        ) {
          nextMood = 'stressed';
        } else if (
          /\b(focus|deep\s*work|padhai|study\s*mode|disturb\s*mat)\b/i.test(lowerMsg)
        ) {
          nextMood = 'focused';
        } else if (/\b(fresh|ready|chill|normal\s*mode)\b/i.test(lowerMsg)) {
          nextMood = 'normal';
        }
        if (nextMood !== effectiveProfile.detectedMood) {
          effectiveProfile = { ...effectiveProfile, detectedMood: nextMood };
          setProfile((prev) => ({ ...prev, detectedMood: nextMood }));
        }
      }

      const response = await apiFetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          messages: payloadMessages,
          profile: effectiveProfile,
          memories: [
            ...memories,
            ...formatTimelineSummaryForMemory(loadLocationTimeline()),
          ],
          tasks,
          notes,
          contacts: contactsRef.current,
          connectedApps,
          smartDevices,
          smartRoutines,
          systemPermissions: systemPermissionsRef.current.map((p) => ({
            id: p.id,
            label: p.label,
            accessLevel: p.accessLevel,
            requireVoiceLock: p.requireVoiceLock,
          })),
          googleWorkspace,
          currentLocation: currentLocationRef.current || undefined,
          clientTimeContext: getClientTimeContext(),
          recentCallLogs: callLogsRef.current.slice(0, 25),
          screenContext: {
            activeView,
            isScreenSharing: screenShare.isSharing,
            displaySurface: screenShare.displaySurface || undefined,
            visibleControls: collectVisibleScreenElements(35),
            externalBridge: {
              enabled: externalBridgeConfig.enabled,
              targetOs: externalBridgeConfig.targetOs,
              connected: externalBridgeConfig.connected,
            },
          },
          liveScreenFrameBase64: liveScreenFrame?.base64,
          useWebSearch: options.useWebSearch,
          thinkingMode: options.thinkingMode,
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error(`Server error (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data: ')) continue;

          try {
            const evt = JSON.parse(trimmed.slice(6)) as {
              type: 'chunk' | 'tool_call' | 'sources' | 'error' | 'done';
              text?: string;
              name?: ToolAction['name'];
              args?: Record<string, unknown>;
              sources?: GroundingSource[];
              message?: string;
            };

            if (evt.type === 'chunk' && evt.text) {
              finalAssistantText += evt.text;
              options.onReplyChunk?.(finalAssistantText);
              updateAssistantMessage((m) => ({
                ...m,
                content: m.content + evt.text,
              }));
            } else if (evt.type === 'tool_call' && evt.name && evt.args) {
              const summary = executeToolAction(evt.name, evt.args);
              const toolAction: ToolAction = {
                id: crypto.randomUUID(),
                name: evt.name,
                summary,
                args: evt.args,
              };

              let generatedGraphic: GeneratedImageItem | null = null;
              if (
                (evt.name === 'generate_svg_image' || evt.name === 'send_chat_photo') &&
                typeof evt.args.svg === 'string' &&
                evt.args.svg.trim()
              ) {
                const rawRatio = String(evt.args.aspectRatio || '1:1');
                const aspectRatio: ImageAspectRatio =
                  rawRatio === '16:9' || rawRatio === '4:3' || rawRatio === '3:4'
                    ? rawRatio
                    : '1:1';
                generatedGraphic = {
                  id: crypto.randomUUID(),
                  title: String(evt.args.title || 'Generated Graphic'),
                  prompt: String(evt.args.prompt || ''),
                  caption: evt.args.caption ? String(evt.args.caption) : undefined,
                  svg: evt.args.svg,
                  width: Number(evt.args.width) || 800,
                  height: Number(evt.args.height) || 800,
                  aspectRatio,
                  style: evt.args.style ? String(evt.args.style) : undefined,
                  createdAt: Date.now(),
                  isLoading: false,
                };
              }

              const fetchedPhotos =
                (evt.name === 'search_photos' || evt.name === 'send_chat_photo') &&
                Array.isArray(evt.args.photos)
                  ? (evt.args.photos as PhotoItem[])
                  : null;

              let generatedSong: GeneratedSongItem | null = null;
              if (
                evt.name === 'sing_song' &&
                typeof evt.args.audioBase64 === 'string' &&
                evt.args.audioBase64.trim()
              ) {
                generatedSong = {
                  id: crypto.randomUUID(),
                  title: String(evt.args.title || 'Jarvis Melody'),
                  prompt: String(evt.args.prompt || ''),
                  language: String(evt.args.language || 'Hindi / Hinglish'),
                  genre: String(evt.args.genre || 'Acoustic Pop'),
                  mood: String(evt.args.mood || 'Warm'),
                  tempoBpm: Number(evt.args.tempoBpm) || 92,
                  musicalKey: String(evt.args.musicalKey || 'Am'),
                  chordProgression: Array.isArray(evt.args.chordProgression)
                    ? evt.args.chordProgression.map(String)
                    : ['Am', 'F', 'C', 'G'],
                  lyrics: String(evt.args.lyrics || ''),
                  vocalStyle: String(evt.args.vocalStyle || ''),
                  voiceName:
                    (evt.args.voiceName as VoiceName) || profile.voiceName || 'Charon',
                  audioBase64: evt.args.audioBase64,
                  mimeType: String(evt.args.mimeType || 'audio/wav'),
                  autoPlay: true,
                  createdAt: Date.now(),
                  isLoading: false,
                };
              }

              let resolvedLocation: LocationSnapshot | undefined = undefined;
              if (evt.name === 'get_current_location') {
                const nearbyCat =
                  typeof evt.args.nearbyCategory === 'string' &&
                  evt.args.nearbyCategory.trim()
                    ? evt.args.nearbyCategory.trim()
                    : undefined;
                if (currentLocationRef.current && !nearbyCat) {
                  resolvedLocation = currentLocationRef.current;
                }
                void refreshCurrentLocation({
                  nearbyCategory: nearbyCat,
                  silent: true,
                }).then((freshLoc) => {
                  if (!freshLoc) return;
                  updateAssistantMessage((m) => ({
                    ...m,
                    location: freshLoc,
                  }));
                });
              }

              updateAssistantMessage((m) => ({
                ...m,
                toolActions: [...(m.toolActions || []), toolAction],
                location: resolvedLocation ?? m.location,
                photosLoading:
                  fetchedPhotos || generatedGraphic ? false : m.photosLoading,
                generatedImages: generatedGraphic
                  ? [...(m.generatedImages || []), generatedGraphic]
                  : m.generatedImages,
                generatedSongs: generatedSong
                  ? [...(m.generatedSongs || []), generatedSong]
                  : m.generatedSongs,
                photos:
                  fetchedPhotos && fetchedPhotos.length > 0
                    ? [...(m.photos || []), ...fetchedPhotos]
                    : m.photos,
              }));
            } else if (evt.type === 'sources' && evt.sources) {
              updateAssistantMessage((m) => ({
                ...m,
                sources: evt.sources,
              }));
            } else if (evt.type === 'error') {
              const errMsg = evt.message || 'Unable to complete response.';
              recordJarvisIncident({ source: 'api', message: errMsg });
              updateAssistantMessage((m) => ({
                ...m,
                content: errMsg,
                photosLoading: false,
                isError: true,
                isStreaming: false,
              }));
            } else if (evt.type === 'done') {
              updateAssistantMessage((m) => ({
                ...m,
                photosLoading: false,
                isStreaming: false,
              }));
            }
          } catch {
            // Ignore partial JSON lines
          }
        }
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        updateAssistantMessage((m) => ({
          ...m,
          content: m.content || 'Stopped.',
          photosLoading: false,
          isStreaming: false,
        }));
      } else {
        const offlineFallback = executeOfflineLocalCommand(text);
        if (offlineFallback) {
          finalAssistantText = `${offlineFallback}\n\n(Server offline tha, isliye local mode se turant chala diya.)`;
          options.onReplyChunk?.(finalAssistantText);
          updateAssistantMessage((m) => ({
            ...m,
            content: finalAssistantText,
            isError: false,
            isStreaming: false,
          }));
        } else if (!options.skipOfflineQueue && text.trim()) {
          enqueueOfflineAction(text);
          window.dispatchEvent(new CustomEvent('jarvis_offline_queue_updated'));
          finalAssistantText =
            'Basement / Low-Network Mode: Command offline queue me save ho gaya hai — signal aate hi auto-sync hokar execute ho jayega.';
          completedSuccessfully = false;
          options.onReplyChunk?.(finalAssistantText);
          updateAssistantMessage((m) => ({
            ...m,
            content: finalAssistantText,
            isError: false,
            isStreaming: false,
          }));
        } else {
          completedSuccessfully = false;
          const errMsg =
            err instanceof Error
              ? err.message
              : 'Failed to reach assistant server.';
          finalAssistantText = errMsg;
          options.onReplyChunk?.(errMsg);
          recordJarvisIncident({ source: 'api', message: errMsg });
          updateAssistantMessage((m) => ({
            ...m,
            content: errMsg,
            isError: true,
            isStreaming: false,
          }));
        }
      }
    } finally {
      isGeneratingRef.current = false;
      setIsGenerating(false);
      abortControllerRef.current = null;
      updateAssistantMessage((m) => ({
        ...m,
        photosLoading: false,
        isStreaming: false,
      }));
      if ((options.speakReply || profile.autoSpeak) && finalAssistantText.trim()) {
        void handleSpeakQuick(finalAssistantText);
      }
    }
    return completedSuccessfully;
  };

  const handleSendMessageRef = useRef(handleSendMessage);
  handleSendMessageRef.current = handleSendMessage;

  useEffect(() => {
    const syncOfflineQueue = async () => {
      if (offlineSyncBusyRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const queued = loadOfflineQueue();
      if (queued.length === 0) return;
      offlineSyncBusyRef.current = true;
      window.dispatchEvent(
        new CustomEvent('jarvis_offline_syncing', { detail: { syncing: true } })
      );
      try {
        for (const item of queued) {
          if (typeof navigator !== 'undefined' && navigator.onLine === false) break;
          const ok = await handleSendMessageRef.current(item.text, [], {
            useWebSearch: false,
            thinkingMode: 'fast',
            speakReply: false,
            skipOfflineQueue: true,
          });
          if (ok) {
            removeOfflineAction(item.id);
            window.dispatchEvent(new CustomEvent('jarvis_offline_queue_updated'));
          } else {
            break;
          }
          await new Promise((r) => window.setTimeout(r, 180));
        }
      } finally {
        offlineSyncBusyRef.current = false;
        window.dispatchEvent(
          new CustomEvent('jarvis_offline_syncing', { detail: { syncing: false } })
        );
      }
    };

    const onOnline = () => {
      void syncOfflineQueue();
    };
    window.addEventListener('online', onOnline);
    void syncOfflineQueue();
    return () => window.removeEventListener('online', onOnline);
  }, []);

  const handleStopGenerating = () => {
    abortControllerRef.current?.abort();
  };

  const handleRegenerateLast = (options: {
    useWebSearch: boolean;
    thinkingMode: ThinkingMode;
  }) => {
    if (isGenerating || !activeConversation) return;
    const msgs = activeConversation.messages;
    const lastUserIdx = [...msgs]
      .reverse()
      .findIndex((m) => m.role === 'user');
    if (lastUserIdx === -1) return;
    const actualUserIdx = msgs.length - 1 - lastUserIdx;
    const targetUserMsg = msgs[actualUserIdx];
    const historyBefore = msgs.slice(0, actualUserIdx);
    void handleSendMessage(
      targetUserMsg.content,
      targetUserMsg.attachments || [],
      options,
      {
        convId: activeConversation.id,
        historyBeforeTurn: historyBefore,
        reuseUserMsg: targetUserMsg,
      }
    );
  };

  const contextTitle =
    activeView === 'chat'
      ? activeConversation?.title || profile.assistantName || 'Jarvis'
      : activeView === 'voice'
        ? `${profile.assistantName || 'Jarvis'} · Live Voice`
        : activeView === 'music'
          ? 'JARVIS Music Player'
          : activeView === 'videos'
            ? 'JARVIS Video Theater'
            : activeView === 'vision'
            ? 'Vision & Neural CV'
            : activeView === 'location'
              ? 'Live GPS Location'
              : activeView === 'home'
                ? 'Smart Home & IoT'
                : activeView === 'apps'
                  ? 'Connected Apps'
                  : activeView === 'calls'
                    ? 'Calls & Contacts'
                    : activeView === 'google'
                      ? 'Google Workspace'
                      : activeView === 'workspace'
                        ? 'Tasks & Notes'
                        : activeView === 'hub'
                          ? 'Jarvis Hub · Live'
                          : activeView === 'hisab'
                            ? 'Daily Hisab Tracker'
                            : activeView === 'docs'
                              ? 'Docs & Translator'
                              : activeView === 'life'
                                ? 'Life, Vault & Study'
                                : activeView === 'contractor'
                                  ? 'Interior Sites & Billing'
                                  : activeView === 'tools'
                                    ? 'All-in-One Free Toolkit'
                                    : activeView === 'permissions'
                                      ? 'Security & Permissions'
                                      : 'Memory & Persona';

  const googleWorkspaceSnapshot: GoogleWorkspaceSnapshot | undefined =
    !needsGoogleAuth
      ? {
          connectedEmail:
            googleUser?.email || googleUser?.displayName || undefined,
          events: googleEvents,
          emails: googleEmails,
          tasks: googleTasks,
        }
      : undefined;

  const openTasksCount = tasks.filter((t) => !t.completed).length;
  const connectedAppsCount = connectedApps.filter((a) => a.enabled).length;
  const cameraPolicyLevel =
    systemPermissions.find((p) => p.id === 'camera')?.accessLevel || 'allow';
  const geolocationPolicyLevel =
    systemPermissions.find((p) => p.id === 'geolocation')?.accessLevel || 'allow';

  const activeGmailEmail = cloudUserEmail || googleUser?.email || null;
  const activeGmailDisplayName = googleUser?.displayName || null;
  const gmailBusy = cloudSyncBusy || isSyncingContacts;

  return (
    <div className="h-screen supports-[height:100dvh]:h-[100dvh] w-screen overflow-hidden flex hud-canvas text-zinc-900 dark:text-zinc-100">
      <Sidebar
        conversations={
          decoyMode && securityConfig.lockChatInDecoy ? [] : conversations
        }
        activeConversationId={
          decoyMode && securityConfig.lockChatInDecoy ? null : activeConversationId
        }
        onSelectConversation={handleSelectConversation}
        onNewChat={handleNewChat}
        onDeleteConversation={handleDeleteConversation}
        onClearAllConversations={handleDeleteAllConversations}
        profile={profile}
        theme={theme}
        onToggleTheme={() =>
          setTheme((t) => (t === 'light' ? 'dark' : 'light'))
        }
        onOpenProfile={() => setActiveView('memory')}
        activeView={activeView}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        gmailEmail={activeGmailEmail}
        gmailDisplayName={activeGmailDisplayName}
        gmailBusy={gmailBusy}
        onGmailLogin={() => void handleCloudSignIn()}
        onGmailLogout={() => void handleCloudSignOut()}
        onOpenGoogleView={() => setActiveView('google')}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full">
        <Header
          contextTitle={contextTitle}
          onNewChat={handleNewChat}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          onDemandMode={Boolean(profile.onDemandMode)}
          onToggleOnDemandMode={handleToggleOnDemandMode}
          isLockEnabled={securityConfig.enabled}
          onLockNow={handleLockNow}
          gmailEmail={activeGmailEmail}
          gmailDisplayName={activeGmailDisplayName}
          gmailWorkspaceConnected={!needsGoogleAuth && Boolean(activeGmailEmail)}
          gmailBusy={gmailBusy}
          onGmailLogin={() => void handleCloudSignIn()}
          onGmailLogout={() => void handleCloudSignOut()}
          onOpenGoogleView={() => setActiveView('google')}
          onSyncGmailAndCloud={() => void handleSyncGmailAndCloud()}
        />

        {gmailNotice && (
          <div
            className={`px-4 sm:px-6 py-2 border-b flex items-center justify-between gap-2 text-xs shrink-0 ${
              gmailNotice.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200'
                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300'
            }`}
          >
            <span>{gmailNotice.message}</span>
            <button
              type="button"
              onClick={() => setGmailNotice(null)}
              aria-label="Dismiss Gmail notice"
              className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {screenShare.error && (
          <div className="px-4 sm:px-6 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800/60 flex items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-300 shrink-0">
            <span>{screenShare.error}</span>
            <button
              type="button"
              onClick={screenShare.clearError}
              aria-label="Dismiss screen share error"
              className="p-0.5 rounded hover:bg-amber-500/20 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {siteArrivalBanner && (
          <div className="px-4 sm:px-6 py-2 bg-sky-50 dark:bg-sky-950/60 border-b border-sky-200 dark:border-sky-500/30 flex flex-wrap items-center justify-between gap-2 text-xs text-sky-900 dark:text-sky-100 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <MapPin className="w-4 h-4 text-sky-500 shrink-0" />
              <span className="truncate">
                Arrived at <strong>{siteArrivalBanner.site.projectName}</strong> ({siteArrivalBanner.distanceMeters}m) · {siteArrivalBanner.openSnagsCount} open snags · Balance {formatInr(siteArrivalBanner.pendingBalance)}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveView('contractor');
                  setContractorSubTab('sites');
                  setSiteArrivalBanner(null);
                }}
                className="px-2.5 py-1 rounded-md bg-sky-600 hover:bg-sky-700 text-white font-medium"
              >
                Open Site
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleSpeakQuick(
                    `${siteArrivalBanner.site.projectName} site briefing: ${siteArrivalBanner.site.progressPct}% complete, ${siteArrivalBanner.openSnagsCount} open snags, aur ${formatInr(siteArrivalBanner.pendingBalance)} client payment balance hai.`
                  );
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-sky-400/50 text-sky-700 dark:text-sky-200 hover:bg-sky-500/15 font-medium"
              >
                <Volume2 className="w-3 h-3" />
                <span>Briefing</span>
              </button>
              <button
                type="button"
                onClick={() => setSiteArrivalBanner(null)}
                aria-label="Dismiss arrival banner"
                className="p-0.5 rounded hover:bg-sky-500/20"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {activeView === 'chat' && decoyMode && securityConfig.lockChatInDecoy && (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-zinc-500 dark:text-zinc-400">
            <p className="text-sm font-display font-semibold text-zinc-700 dark:text-sky-100">
              No conversations yet
            </p>
            <p className="text-xs mt-1">
              Start a new thread from the top bar whenever you are ready.
            </p>
          </div>
        )}

        {activeView === 'chat' && !(decoyMode && securityConfig.lockChatInDecoy) && (
          <ChatView
            messages={activeConversation?.messages || []}
            isGenerating={isGenerating}
            onSendMessage={handleSendMessage}
            onGenerateGraphic={(prompt, opts) =>
              void handleGenerateSvgImage(prompt, opts)
            }
            onSearchPhotos={(query) => void handleSearchPhotos(query)}
            onRegenerateLast={handleRegenerateLast}
            onStopGenerating={handleStopGenerating}
            profile={profile}
            connectedAppsCount={connectedAppsCount}
            smartDevicesCount={smartDevices.length}
            memoriesCount={memories.length}
            openTasksCount={openTasksCount}
            onOpenMemoryView={() => setActiveView('memory')}
            onOpenVoiceView={() => setActiveView('voice')}
            onOpenLocationView={() => setActiveView('location')}
            onShareLocation={(loc) => handleShareLocation(loc)}
            onToggleAutoSpeak={() =>
              setProfile((p) => ({ ...p, autoSpeak: !p.autoSpeak }))
            }
            onToggleVoiceLock={() =>
              setProfile((p) => ({
                ...p,
                voiceLockEnabled: !p.voiceLockEnabled,
              }))
            }
            onToggleAlwaysActive={() =>
              setProfile((p) => ({
                ...p,
                alwaysActive: p.alwaysActive === false ? true : false,
              }))
            }
            isScreenSharing={screenShare.isSharing}
            screenPermissionLevel={screenPolicyLevel}
            onToggleScreenShare={() =>
              screenShare.isSharing
                ? screenShare.stopScreenShare()
                : void screenShare.startScreenShare()
            }
            onCaptureScreenFrame={screenShare.captureFrame}
            onAutoFixError={handleAutoFixFromError}
            onSingSong={(prompt, opts) => void handleSingSong(prompt, opts)}
            activeConversationTitle={activeConversation?.title}
            onDeleteActiveChat={
              activeConversation
                ? () => handleDeleteConversation(activeConversation.id)
                : undefined
            }
            onClearAllChats={
              conversations.length > 0 ? handleDeleteAllConversations : undefined
            }
            onDeleteAllMediaInChat={
              activeConversation ? handleDeleteAllMediaInActiveChat : undefined
            }
            onDeleteMessage={handleDeleteMessage}
            onDeleteAttachment={handleDeleteAttachment}
            onDeletePhoto={handleDeleteChatPhoto}
            onDeleteAllPhotosInMessage={handleDeleteAllPhotosInMessage}
            onDeleteGeneratedImage={handleDeleteGeneratedImage}
            onDeleteGeneratedSong={handleDeleteGeneratedSong}
            onToggleMessageReaction={handleToggleMessageReaction}
            onToggleMessagePin={handleToggleMessagePin}
          />
        )}

        {geofenceToast && (
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 max-w-md w-[calc(100%-2rem)] px-4 py-2.5 rounded-xl border border-emerald-500/40 bg-emerald-950/95 text-emerald-100 shadow-2xl flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="truncate font-medium">{geofenceToast}</span>
            </div>
            <button
              type="button"
              onClick={() => setGeofenceToast(null)}
              className="text-emerald-300 hover:text-white shrink-0"
              aria-label="Dismiss location alert"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {(activeView === 'voice' || profile.alwaysActive !== false) && (
          <LiveVoiceView
            isVisible={activeView === 'voice'}
            profile={profile}
            memories={memories}
            tasks={tasks}
            notes={notes}
            contacts={contacts}
            callLogs={callLogs}
            connectedApps={connectedApps}
            smartDevices={smartDevices}
            smartRoutines={smartRoutines}
            systemPermissions={systemPermissions}
            cameraPermissionLevel={cameraPolicyLevel}
            screenPermissionLevel={screenPolicyLevel}
            activeView={activeView}
            isScreenSharing={screenShare.isSharing}
            screenStream={screenShare.stream}
            screenDisplaySurface={screenShare.displaySurface}
            onStartScreenShare={screenShare.startScreenShare}
            onStopScreenShare={() => screenShare.stopScreenShare()}
            onCaptureScreenFrame={screenShare.captureFrame}
            externalBridge={{
              enabled: externalBridgeConfig.enabled,
              targetOs: externalBridgeConfig.targetOs,
              connected: externalBridgeConfig.connected,
            }}
            googleWorkspace={googleWorkspaceSnapshot}
            currentLocation={currentLocation}
            muteToggleTick={voiceMuteTick}
            activateTick={voiceActivateTick}
            onVoiceStateChange={setVoiceHudState}
            onOpenLockScreen={() => setLockScreenOpen(true)}
            onRecordVisionAudit={(action, outcome, detail) =>
              recordPermissionAudit('camera', 'user', action, outcome, detail)
            }
            onToolAction={executeToolAction}
            onUpdateProfile={setProfile}
          />
        )}

        {activeView === 'music' && (
          <MusicView
            queue={musicQueue}
            currentIndex={musicCurrentIndex}
            currentTrack={currentMusicTrack}
            favorites={favoriteTracks}
            isPlaying={isMusicPlaying}
            isSearching={isMusicSearching}
            searchError={musicSearchError}
            queryLabel={musicQueryLabel}
            currentTime={musicCurrentTime}
            duration={musicDuration}
            volume={musicVolume}
            isShuffled={isMusicShuffled}
            repeatMode={musicRepeatMode}
            activeYoutubeVideoId={activeYoutubeVideoId}
            onSearch={(q) => void searchAndPlayMusic(q, { autoPlay: true })}
            onSelectTrack={(track, list, idx) =>
              playMusicTrackAt(track, list, idx, true)
            }
            onTogglePlay={toggleMusicPlayPause}
            onNext={playNextTrack}
            onPrevious={playPreviousTrack}
            onSeek={(sec) => {
              if (musicAudioRef.current) {
                musicAudioRef.current.currentTime = sec;
                setMusicCurrentTime(sec);
              }
            }}
            onVolumeChange={setMusicVolume}
            onToggleShuffle={() => setIsMusicShuffled((s) => !s)}
            onCycleRepeat={() =>
              setMusicRepeatMode((r) =>
                r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'
              )
            }
            onToggleFavorite={(track) =>
              setFavoriteTracks((prev) =>
                prev.some((f) => f.id === track.id)
                  ? prev.filter((f) => f.id !== track.id)
                  : [track, ...prev]
              )
            }
            onOpenVideo={() => {
              const q = currentMusicTrack
                ? `${currentMusicTrack.title} ${currentMusicTrack.artist} official video`
                : '';
              if (q) {
                setPendingVideoQuery(q);
                setActiveView('videos');
              } else {
                setMusicVideoOpen(true);
              }
            }}
            onSingAiSong={() => {
              setActiveView('chat');
              void handleSingSong('A soulful Bollywood romantic melody');
            }}
          />
        )}

        {activeView === 'videos' && (
          <VideoView
            favorites={favoriteVideos}
            history={videoHistory}
            initialQuery={pendingVideoQuery}
            onClearInitialQuery={() => setPendingVideoQuery(null)}
            onToggleFavorite={(video) =>
              setFavoriteVideos((prev) =>
                prev.some((f) => f.id === video.id)
                  ? prev.filter((f) => f.id !== video.id)
                  : [video, ...prev].slice(0, 100)
              )
            }
            onAddHistory={(video) =>
              setVideoHistory((prev) =>
                [video, ...prev.filter((h) => h.id !== video.id)].slice(0, 50)
              )
            }
            onClearHistory={() => setVideoHistory([])}
          />
        )}

        {activeView === 'vision' && (
          <VisionView
            scans={visionScans}
            cameraPermissionLevel={cameraPolicyLevel}
            screenPermissionLevel={screenPolicyLevel}
            isScreenSharing={screenShare.isSharing}
            screenStream={screenShare.stream}
            screenDisplaySurface={screenShare.displaySurface}
            screenShareError={screenShare.error}
            onStartScreenShare={screenShare.startScreenShare}
            onStopScreenShare={() => screenShare.stopScreenShare()}
            pendingTrigger={pendingVisionTrigger}
            onConsumeTrigger={() => setPendingVisionTrigger(null)}
            onAddScan={(scan) =>
              setVisionScans((prev) => [scan, ...prev].slice(0, 20))
            }
            onDeleteScan={handleDeleteVisionScan}
            onClearScans={() => setVisionScans([])}
            onSaveNote={(title, content) => handleAddNote(title, content)}
            onSendToChat={(summaryText) => {
              setActiveView('chat');
              void handleSendMessage(summaryText, [], {
                useWebSearch: false,
                thinkingMode: 'smart',
              });
            }}
            onRecordAudit={(action, outcome, detail) =>
              recordPermissionAudit('camera', 'user', action, outcome, detail)
            }
            onOpenPermissions={() => setActiveView('permissions')}
            onRefreshBrowserPermissions={refreshBrowserHardwareStatus}
            onSpeakText={(txt) => void handleSpeakQuick(txt)}
          />
        )}

        {activeView === 'location' && (
          <LocationView
            location={currentLocation}
            isLocating={isLocating}
            isSearchingNearby={isSearchingNearby}
            activeNearbyCategory={activeNearbyCategory}
            locationError={locationError}
            liveTrackingEnabled={liveTrackingEnabled}
            geolocationPolicyLevel={geolocationPolicyLevel}
            browserGeolocationState={browserPermissions.geolocation}
            onRefreshLocation={() => void refreshCurrentLocation()}
            onToggleLiveTracking={() =>
              setLiveTrackingEnabled((v) => !v)
            }
            onSearchNearby={(cat) => void handleSearchNearbyPlaces(cat)}
            onShareLocation={() => handleShareLocation()}
            onAskJarvisHere={() => {
              setActiveView('chat');
              void handleSendMessage(
                'Mai abhi kahan hoon aur mere aas-paas kya khaas jagah hai?',
                [],
                { useWebSearch: true, thinkingMode: 'smart' }
              );
            }}
            onAskTimeline={(prompt) => {
              setActiveView('chat');
              void handleSendMessage(prompt, [], {
                useWebSearch: false,
                thinkingMode: 'fast',
              });
            }}
            onOpenPermissions={() => setActiveView('permissions')}
          />
        )}

        {activeView === 'home' && (
          <SmartHomeView
            devices={smartDevices}
            routines={smartRoutines}
            hubConfig={smartHubConfig}
            hubSecrets={smartHubSecrets}
            onUpdateHubConfig={setSmartHubConfig}
            onUpdateHubSecrets={setSmartHubSecrets}
            onCommandDevice={(id, action, val, colorHex) => {
              handleExecuteSmartDeviceCommand(id, action, val, colorHex);
            }}
            onAddDevice={(dev) => setSmartDevices((prev) => [dev, ...prev])}
            onImportDevices={(incoming) =>
              setSmartDevices((prev) => {
                const existingByExt = new Map(
                  prev.map((d) => [d.externalId || d.id, d])
                );
                for (const item of incoming) {
                  existingByExt.set(item.externalId || item.id, item);
                }
                return Array.from(existingByExt.values());
              })
            }
            onDeleteDevice={(id) =>
              setSmartDevices((prev) => prev.filter((d) => d.id !== id))
            }
            onRunRoutine={(id) => {
              handleRunSmartRoutine(id, false);
            }}
            onAddRoutine={(rt) => setSmartRoutines((prev) => [rt, ...prev])}
            onToggleRoutine={(id) =>
              setSmartRoutines((prev) =>
                prev.map((r) =>
                  r.id === id ? { ...r, enabled: !r.enabled } : r
                )
              )
            }
            onToggleRoutineSchedule={(id) =>
              setSmartRoutines((prev) =>
                prev.map((r) =>
                  r.id === id
                    ? { ...r, scheduleEnabled: !r.scheduleEnabled }
                    : r
                )
              )
            }
            onDeleteRoutine={(id) =>
              setSmartRoutines((prev) => prev.filter((r) => r.id !== id))
            }
            onLoadSampleHome={() => {
              const sampleDevs = buildSampleSmartDevices();
              const sampleRoutines = buildSampleSmartRoutines(sampleDevs);
              setSmartDevices(sampleDevs);
              setSmartRoutines(sampleRoutines);
            }}
          />
        )}

        {activeView === 'apps' && (
          <ConnectedAppsView
            apps={connectedApps}
            googleUser={googleUser}
            needsGoogleAuth={needsGoogleAuth}
            isSyncingGoogle={isSyncingContacts}
            externalBridgeConfig={externalBridgeConfig}
            externalBridgeSecrets={externalBridgeSecrets}
            initialPairCode={initialBridgePairCode}
            onConsumeInitialPairCode={() => setInitialBridgePairCode(null)}
            onUpdateExternalBridge={setExternalBridgeConfig}
            onUpdateExternalBridgeSecrets={setExternalBridgeSecrets}
            onTestExternalBridge={handleTestExternalBridge}
            onQuickTestExternalAction={handleDispatchExternalCommand}
            onToggleApp={(id) =>
              setStoredApps((prev) =>
                mergeDefaultConnectedApps(prev).map((app) =>
                  app.id === id ? { ...app, enabled: !app.enabled } : app
                )
              )
            }
            onEnableAllApps={() =>
              setStoredApps((prev) =>
                mergeDefaultConnectedApps(prev).map((app) => ({
                  ...app,
                  enabled: true,
                }))
              )
            }
            onAddCustomApp={(input) =>
              setStoredApps((prev) => [
                ...mergeDefaultConnectedApps(prev),
                {
                  id: `custom_${crypto.randomUUID().slice(0, 8)}`,
                  name: input.name,
                  category: 'custom',
                  description:
                    input.description || `Custom shortcut for ${input.name}.`,
                  enabled: true,
                  isCustom: true,
                  launchUrl: input.launchUrl,
                  searchUrlTemplate: input.searchUrlTemplate,
                },
              ])
            }
            onDeleteCustomApp={(id) =>
              setStoredApps((prev) =>
                mergeDefaultConnectedApps(prev).filter((app) => app.id !== id)
              )
            }
            onConnectGoogle={handleConnectGoogleContacts}
            onOpenGoogleView={() => setActiveView('google')}
          />
        )}

        {activeView === 'calls' && (
          <CallsView
            contacts={contacts}
            callLogs={callLogs}
            googleUser={googleUser}
            needsGoogleAuth={needsGoogleAuth}
            isSyncingContacts={isSyncingContacts}
            isSyncingCallLog={isSyncingCallLog}
            phoneBridgeStatus={phoneBridgeStatus}
            contactSyncStatus={contactSyncStatus}
            onConnectGoogleContacts={handleConnectGoogleContacts}
            onSyncGoogleContacts={handleSyncGoogleContacts}
            onDisconnectGoogle={handleDisconnectGoogle}
            onSyncDeviceCallLogAndContacts={() =>
              void handleSyncDeviceCallLogAndContacts(true)
            }
            onOpenPhoneAppSettings={() => void openPhoneAppSettings()}
            onImportContactsBulk={handleImportContactsBulk}
            onReportContactError={(message) =>
              setContactSyncStatus({ type: 'error', message })
            }
            onAddContact={handleAddContact}
            onDeleteContact={(id) =>
              setContacts((prev) => prev.filter((c) => c.id !== id))
            }
            onPlaceCall={handlePlaceCall}
            onSendMessage={handleSendCommunicationMessage}
          />
        )}

        {activeView === 'google' && (
          <GoogleWorkspaceView
            googleUser={googleUser}
            needsGoogleAuth={needsGoogleAuth}
            isSyncing={isSyncingContacts}
            syncStatus={contactSyncStatus}
            events={googleEvents}
            emails={googleEmails}
            googleTasks={googleTasks}
            contactsCount={contacts.length}
            onConnectGoogle={handleConnectGoogleContacts}
            onSyncAll={handleSyncGoogleContacts}
            onDisconnectGoogle={handleDisconnectGoogle}
            onRequestAction={setPendingGoogleAction}
            onOpenCalls={() => setActiveView('calls')}
          />
        )}

        {activeView === 'workspace' && (
          <TasksNotesView
            tasks={tasks}
            notes={notes}
            onAddTask={handleAddTask}
            onToggleTask={(id) =>
              setTasks((prev) =>
                prev.map((t) =>
                  t.id === id ? { ...t, completed: !t.completed } : t
                )
              )
            }
            onDeleteTask={(id) =>
              setTasks((prev) => prev.filter((t) => t.id !== id))
            }
            onAddNote={handleAddNote}
            onUpdateNote={handleUpdateNote}
            onDeleteNote={(id) =>
              setNotes((prev) => prev.filter((n) => n.id !== id))
            }
          />
        )}

        {activeView === 'memory' &&
          decoyMode &&
          securityConfig.protectedViews.includes('memory') && (
            <div className="flex-1 flex items-center justify-center p-6 text-xs text-zinc-500 dark:text-zinc-400">
              No saved memory items found.
            </div>
          )}

        {activeView === 'memory' &&
          !(decoyMode && securityConfig.protectedViews.includes('memory')) && (
          <MemoryPersonaView
            profile={profile}
            onUpdateProfile={setProfile}
            memories={memories}
            onAddMemory={handleAddMemory}
            onDeleteMemory={(id) =>
              setMemories((prev) => prev.filter((m) => m.id !== id))
            }
            onClearMemories={() => setMemories([])}
          />
        )}

        {activeView === 'permissions' && (
          <PermissionsView
            policies={systemPermissions}
            browserPermissions={browserPermissions}
            auditLog={permissionAuditLog}
            hasOwnerVoicePrint={Boolean(profile.ownerVoicePrint?.audioBase64)}
            onUpdatePolicy={handleUpdatePermissionPolicy}
            onLockdownSensitive={handleLockdownSensitive}
            onResetDefaults={() => setStoredPermissions(DEFAULT_SYSTEM_PERMISSIONS)}
            onRefreshBrowserStatus={refreshBrowserHardwareStatus}
            onExportWorkspace={handleExportWorkspaceSnapshot}
            onClearAuditLog={() => setPermissionAuditLog([])}
            onOpenVoiceSetup={() => setActiveView('voice')}
            activeSection={permissionsSection}
            onChangeSection={setPermissionsSection}
            incidents={selfHealIncidents}
            diagnosticChecks={diagnosticChecks}
            serverHealth={serverHealth}
            lastHealReport={lastHealReport}
            aiAdvice={aiRepairAdvice}
            isHealing={isHealing}
            isProbingServer={isProbingServer}
            isAnalyzingAi={isAnalyzingAi}
            onRunDiagnostics={(probe) => void runFullDiagnostics(Boolean(probe))}
            onAutoRepairAll={() => void runRepairActions('all')}
            onRunRepairActions={(ids) => void runRepairActions(ids)}
            onAskAiDiagnosis={() => void runAiRootCauseDiagnosis()}
            onClearIncidents={clearJarvisIncidents}
          />
        )}

        {activeView === 'hub' && (
          <HubView
            profile={profile}
            currentLocation={currentLocation}
            alarms={alarms}
            timers={timers}
            deviceState={deviceState}
            notifications={deviceNotifications}
            wakeWordListening={wakeWordListening}
            wakeWordError={wakeWordError}
            cloudUserEmail={cloudUserEmail}
            cloudSyncBusy={cloudSyncBusy}
            cloudLastSyncedAt={cloudLastSyncedAt}
            cloudSyncMessage={cloudSyncMessage}
            preferredSubTab={hubSubTab}
            onAddAlarm={handleAddAlarm}
            onToggleAlarm={handleToggleAlarm}
            onDeleteAlarm={handleDeleteAlarm}
            onOpenSystemAlarm={(timeHHMM, label) => {
              const [h, m] = timeHHMM.split(':').map(Number);
              void openAndroidSystemAlarm(h || 7, m || 0, label);
            }}
            onAddTimer={handleAddTimer}
            onToggleTimer={handleToggleTimer}
            onResetTimer={handleResetTimer}
            onDeleteTimer={handleDeleteTimer}
            onOpenExactAlarmSettings={() => void openExactAlarmPermissionSettings()}
            onRefreshDeviceState={() => void handleRefreshDeviceState()}
            onToggleTorch={() => {
              void setDeviceTorch(!deviceState.torchOn).then(() =>
                handleRefreshDeviceState()
              );
            }}
            onSetVolume={(pct) => {
              setDeviceState((prev) => ({ ...prev, volumePct: pct }));
              void setDeviceVolume(pct);
            }}
            onSetBrightness={(pct) => {
              setDeviceState((prev) => ({ ...prev, brightnessPct: pct }));
              void setDeviceBrightness(pct);
            }}
            onSetRingerMode={(mode) => {
              void setDeviceRingerMode(mode).then(() => handleRefreshDeviceState());
            }}
            onOpenSettings={(sec) => void openDeviceSettings(sec)}
            onRefreshNotifications={() => void handleRefreshNotifications()}
            onOpenNotificationAccess={() => void openNotificationAccessSettings()}
            onReplyNotification={handleReplyNotification}
            onClearNotifications={() => {
              void clearStoredNotifications().then(() => setDeviceNotifications([]));
            }}
            onUpdateWakeWord={handleUpdateWakeWord}
            onUpdateProfile={setProfile}
            onCloudSignIn={() => void handleCloudSignIn()}
            onCloudSignOut={() => void handleCloudSignOut()}
            onCloudPush={() => void handleCloudPush()}
            onCloudPull={() => void handleCloudPull()}
            onSpeakText={(txt) => void handleSpeakQuick(txt)}
            onRequestLocation={() => {
              setActiveView('location');
            }}
            onPlayFocusMusic={() => {
              setActiveView('music');
              void searchAndPlayMusic('lofi chill instrumental study focus music', {
                autoPlay: true,
              });
            }}
            tasks={tasks}
            pendingBillsCount={
              recurringBills.filter(
                (b) => b.active && b.lastPaidMonthIso !== localTodayIso().slice(0, 7)
              ).length
            }
            pendingBillsAmount={recurringBills
              .filter((b) => b.active && b.lastPaidMonthIso !== localTodayIso().slice(0, 7))
              .reduce((sum, b) => sum + b.amount, 0)}
            activeSitesCount={contractorSites.filter((s) => s.status === 'active').length}
            autoCloudSync={autoCloudSync}
            onToggleAutoCloudSync={handleToggleAutoCloudSync}
          />
        )}

        {activeView === 'hisab' &&
          decoyMode &&
          securityConfig.protectedViews.includes('hisab') && (
            <div className="flex-1 flex items-center justify-center p-6 text-xs text-zinc-500 dark:text-zinc-400">
              No expenses recorded yet.
            </div>
          )}

        {activeView === 'hisab' &&
          !(decoyMode && securityConfig.protectedViews.includes('hisab')) && (
          <HisabView
            expenses={expenses}
            onAddExpense={handleAddExpense}
            onDeleteExpense={handleDeleteExpense}
            recurringBills={recurringBills}
            onAddRecurringBill={handleAddRecurringBill}
            onMarkBillPaid={handleMarkPredictedBillPaid}
            onDeleteRecurringBill={handleDeleteRecurringBill}
            onSetBillReminder={handleSetBillReminder}
          />
        )}

        {activeView === 'docs' &&
          decoyMode &&
          securityConfig.protectedViews.includes('docs') && (
            <div className="flex-1 flex items-center justify-center p-6 text-xs text-zinc-500 dark:text-zinc-400">
              No documents available.
            </div>
          )}

        {activeView === 'docs' &&
          !(decoyMode && securityConfig.protectedViews.includes('docs')) && (
          <DocsTranslatorView onSpeakText={(txt) => void handleSpeakQuick(txt)} />
        )}

        {activeView === 'life' && (
          <LifeView
            activeSubTab={lifeSubTab}
            onSubTabChange={setLifeSubTab}
            habits={habits}
            onAddHabit={handleAddHabit}
            onIncrementHabit={handleIncrementHabit}
            onDeleteHabit={handleDeleteHabit}
            onAddAlarm={(label, timeHHMM) =>
              handleAddAlarm({ label, kind: 'alarm', timeHHMM, repeatDaily: true })
            }
            geofences={geofences}
            currentLocation={currentLocation}
            onRefreshLocation={() => void refreshCurrentLocation()}
            onAddGeofence={handleAddGeofence}
            onToggleGeofence={handleToggleGeofence}
            onDeleteGeofence={handleDeleteGeofence}
            callSummaries={callSummaries}
            onAddCallSummary={handleAddCallSummary}
            onDeleteCallSummary={handleDeleteCallSummary}
            onAddTask={(title, notes) => handleAddTask(title, 'medium', notes)}
            deviceNotifications={deviceNotifications}
            dismissedUpiIds={dismissedUpiIds}
            onDismissUpiId={handleDismissUpiId}
            onAddExpense={handleAddExpense}
            onSpeak={(txt) => void handleSpeakQuick(txt)}
            profile={profile}
          />
        )}

        {activeView === 'tools' && (
          <ToolsView
            currentLocation={currentLocation}
            contacts={contacts}
            callLogs={callLogs}
            studioRequest={studioRequest}
            securityConfig={securityConfig}
            activeMasterPin={activeMasterPin}
            decoyMode={decoyMode}
            ownerVoicePrint={profile.ownerVoicePrint ?? null}
            onSaveOwnerVoicePrint={(vp) =>
              setProfile((prev) => ({
                ...prev,
                voiceLockEnabled: true,
                ownerVoicePrint: vp,
              }))
            }
            onUpdateSecurityConfig={handleUpdateSecurityConfig}
            onSetActiveMasterPin={setActiveMasterPin}
            onLockNow={handleLockNow}
            onRefreshLocation={() => void refreshCurrentLocation()}
            userName={profile.userName || profile.addressAs}
            onSpeak={(txt) => void handleSpeakQuick(txt)}
            onAddAlarm={(label, timeHHMM) =>
              handleAddAlarm({ label, kind: 'alarm', timeHHMM, repeatDaily: true })
            }
            onSendToChat={(prompt) => {
              setActiveView('chat');
              void handleSendMessage(prompt, [], {
                useWebSearch: false,
                thinkingMode: 'smart',
              });
            }}
          />
        )}

        {activeView === 'contractor' &&
          decoyMode &&
          securityConfig.protectedViews.includes('contractor') && (
            <div className="flex-1 flex items-center justify-center p-6 text-xs text-zinc-500 dark:text-zinc-400">
              No active projects found.
            </div>
          )}

        {activeView === 'contractor' &&
          !(decoyMode && securityConfig.protectedViews.includes('contractor')) && (
          <ContractorView
            activeSubTab={contractorSubTab}
            onSubTabChange={setContractorSubTab}
            currentLocation={currentLocation}
            sites={contractorSites}
            siteExpenses={siteExpenses}
            onAddSite={handleAddSite}
            onUpdateSite={handleUpdateSite}
            onDeleteSite={handleDeleteSite}
            onAddSiteExpense={handleAddSiteExpense}
            onDeleteSiteExpense={handleDeleteSiteExpense}
            onAddExpenseToHisab={handleAddExpense}
            workers={contractorWorkers}
            hazriRecords={hazriRecords}
            onAddWorker={handleAddWorker}
            onDeleteWorker={handleDeleteWorker}
            onUpsertHazri={handleUpsertHazri}
            businessProfile={businessProfile}
            onSaveBusinessProfile={setBusinessProfile}
            draftQuoteItems={draftQuoteItems}
            onChangeDraftQuoteItems={setDraftQuoteItems}
            quotations={contractorQuotes}
            onSaveQuotation={handleSaveQuotation}
            onDeleteQuotation={handleDeleteQuotation}
            measurements={measurements}
            onAddMeasurement={handleAddMeasurement}
            onDeleteMeasurement={handleDeleteMeasurement}
            dues={contractorDues}
            onAddDue={handleAddDue}
            onUpdateDue={handleUpdateDue}
            onDeleteDue={handleDeleteDue}
            dailyReports={dailyReports}
            onAddDailyReport={handleAddDailyReport}
            onDeleteDailyReport={handleDeleteDailyReport}
            stockItems={stockItems}
            onAddStock={handleAddStock}
            onUpdateStockQty={handleUpdateStockQty}
            onDeleteStock={handleDeleteStock}
            subContracts={subContracts}
            onAddSubContract={handleAddSubContract}
            onUpdateSubContract={handleUpdateSubContract}
            onDeleteSubContract={handleDeleteSubContract}
            sitePhotos={sitePhotos}
            onAddSitePhoto={handleAddSitePhoto}
            onDeleteSitePhoto={handleDeleteSitePhoto}
            snags={snags}
            onAddSnag={handleAddSnag}
            onToggleSnag={handleToggleSnag}
            onDeleteSnag={handleDeleteSnag}
          />
        )}

        {activeAlarmAlert && (
          <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md p-3 rounded-xl bg-sky-600 text-white shadow-xl border border-sky-300/60 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-wider opacity-85">
                {activeAlarmAlert.kind}
              </p>
              <p className="text-sm font-semibold truncate">
                {activeAlarmAlert.label}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {activeAlarmAlert.kind !== 'timer' && (
                <button
                  type="button"
                  onClick={() => {
                    handleAddAlarm({
                      label: `${activeAlarmAlert.label} (Snooze)`,
                      kind: 'reminder',
                      minutesFromNow: 5,
                    });
                    setActiveAlarmAlert(null);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-xs font-medium"
                >
                  +5m
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveAlarmAlert(null)}
                className="px-2.5 py-1 rounded-lg bg-white text-sky-700 text-xs font-semibold"
              >
                Stop
              </button>
            </div>
          </div>
        )}

        {/* Bottom HUD Dock: Live Voice Strip + Workspace View Tabs */}
        {activeView !== 'voice' &&
          (profile.alwaysActive !== false || voiceHudState.status !== 'idle') && (
            <div className="min-h-9 shrink-0 px-3 sm:px-6 py-1 border-t border-zinc-200/80 dark:border-sky-500/20 bg-white/85 dark:bg-[#070E18]/95 backdrop-blur-md flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <JarvisCore
                  size="xs"
                  micLevel={voiceHudState.micLevel}
                  aiLevel={voiceHudState.aiLevel}
                  active={voiceHudState.status === 'active'}
                  label={profile.assistantName || 'Jarvis'}
                  onClick={() => setActiveView('voice')}
                />
                <span className="font-display font-medium tracking-wide text-zinc-800 dark:text-sky-200 truncate">
                  {voiceHudState.voiceGateStatus === 'rejected'
                    ? 'Other voice blocked · Owner only'
                    : voiceHudState.voiceGateStatus === 'verifying'
                      ? 'Verifying owner voice...'
                      : voiceHudState.status === 'active'
                        ? voiceHudState.aiLevel > 0.05
                          ? `${profile.assistantName || 'Jarvis'} speaking`
                          : voiceHudState.isMuted
                            ? 'Always Active · Muted'
                            : profile.voiceLockEnabled && profile.ownerVoicePrint
                              ? 'My Voice Only · Listening'
                              : 'Always Active · Listening'
                        : voiceHudState.needsGesture
                          ? 'Always Active · Tap Activate'
                          : voiceHudState.isReconnecting ||
                              voiceHudState.status === 'connecting'
                            ? 'Reconnecting live voice...'
                            : profile.wakeWordEnabled !== false && wakeWordListening
                              ? `Say "${profile.wakeWordPhrase || 'Hey Jarvis'}" · Listening`
                              : voiceHudState.status === 'error'
                                ? 'Voice paused · Tap Activate'
                                : 'Always Active · Standby'}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => {
                    if (profile.wakeWordEnabled === false) {
                      handleUpdateWakeWord(
                        true,
                        profile.wakeWordPhrase || 'Hey Jarvis'
                      );
                    } else {
                      setGeminiWakeInitialCommand('');
                      setGeminiWakeReplyText('');
                      setGeminiWakeOpen(true);
                    }
                  }}
                  title={
                    wakeWordListening
                      ? `"${profile.wakeWordPhrase || 'Hey Jarvis'}" sun raha hai — tap karke seedha bolein`
                      : wakeWordError || 'Hey Jarvis voice assistant kholein'
                  }
                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap ${
                    wakeWordListening
                      ? 'border-cyan-500/45 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20'
                      : profile.wakeWordEnabled !== false
                        ? 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20'
                        : 'border-zinc-200 dark:border-sky-500/25 text-zinc-600 dark:text-sky-300 hover:bg-sky-500/10'
                  }`}
                >
                  {wakeWordListening && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  )}
                  <Sparkles className="w-3 h-3" />
                  <span>
                    {profile.wakeWordEnabled === false ? 'Wake Off' : 'Hey Jarvis'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (profile.ownerVoicePrint?.audioBase64) {
                      setProfile((p) => ({
                        ...p,
                        voiceLockEnabled: !p.voiceLockEnabled,
                      }));
                    } else {
                      setActiveView('voice');
                    }
                  }}
                  title={
                    profile.ownerVoicePrint
                      ? profile.voiceLockEnabled
                        ? 'Owner Voice Lock ON (Sirf aapki awaaz sunega) — Tap to pause'
                        : 'Owner Voice Lock OFF — Tap to enable'
                      : 'Set up My Voice Only lock (4.5s)'
                  }
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap ${
                    voiceHudState.voiceGateStatus === 'rejected'
                      ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : profile.voiceLockEnabled && profile.ownerVoicePrint
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                        : 'border-zinc-200 dark:border-sky-500/25 text-zinc-600 dark:text-sky-300 hover:bg-sky-500/10'
                  }`}
                >
                  {voiceHudState.voiceGateStatus === 'rejected' ? (
                    <>
                      <ShieldAlert className="w-3 h-3" />
                      <span className="hidden sm:inline">Blocked</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-3 h-3" />
                      <span className="hidden sm:inline">
                        {profile.ownerVoicePrint
                          ? profile.voiceLockEnabled
                            ? 'My Voice'
                            : 'Lock Off'
                          : 'Voice Lock'}
                      </span>
                    </>
                  )}
                </button>

                {voiceHudState.status === 'active' ? (
                  <button
                    type="button"
                    onClick={() => setVoiceMuteTick((t) => t + 1)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap ${
                      voiceHudState.isMuted
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                        : 'border-zinc-200 dark:border-sky-500/30 bg-zinc-50 dark:bg-sky-500/10 text-zinc-700 dark:text-sky-200 hover:bg-zinc-100 dark:hover:bg-sky-500/20'
                    }`}
                  >
                    {voiceHudState.isMuted ? (
                      <>
                        <MicOff className="w-3 h-3" />
                        <span>Unmute</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-3 h-3" />
                        <span>Mute</span>
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setVoiceActivateTick((t) => t + 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-medium transition-colors whitespace-nowrap"
                  >
                    <Mic className="w-3 h-3" />
                    <span>Activate</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    screenShare.isSharing
                      ? screenShare.stopScreenShare()
                      : void screenShare.startScreenShare()
                  }
                  disabled={screenPolicyLevel === 'deny'}
                  title={
                    screenShare.isSharing
                      ? 'Stop live screen share'
                      : 'Give Jarvis screen access'
                  }
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap disabled:opacity-40 ${
                    screenShare.isSharing
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                      : 'text-zinc-600 dark:text-sky-300 hover:bg-sky-500/10'
                  }`}
                >
                  {screenShare.isSharing ? (
                    <>
                      <MonitorOff className="w-3 h-3" />
                      <span className="hidden sm:inline">Screen Live</span>
                    </>
                  ) : (
                    <>
                      <Monitor className="w-3 h-3" />
                      <span className="hidden sm:inline">Share Screen</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setLockScreenOpen(true)}
                  title="Open OLED Lock Screen Mode"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-zinc-600 dark:text-sky-300 hover:bg-sky-500/10 transition-colors whitespace-nowrap"
                >
                  <Lock className="w-3 h-3" />
                  <span className="hidden sm:inline">Lock HUD</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveView('voice')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:bg-sky-500/10 transition-colors whitespace-nowrap"
                >
                  <AudioLines className="w-3 h-3" />
                  <span>Voice</span>
                </button>
              </div>
            </div>
          )}

        <MusicPlayerBar
          track={currentMusicTrack}
          isPlaying={isMusicPlaying}
          currentTime={musicCurrentTime}
          duration={musicDuration}
          videoOpen={musicVideoOpen}
          youtubeVideoId={activeYoutubeVideoId}
          onTogglePlay={toggleMusicPlayPause}
          onNext={playNextTrack}
          onPrevious={playPreviousTrack}
          onOpenMusicView={() => setActiveView('music')}
          onOpenVideo={() => setMusicVideoOpen(true)}
          onCloseVideo={() => setMusicVideoOpen(false)}
          onStopAndClose={stopAndCloseMusic}
        />

        <BottomNavTabs
          activeView={activeView}
          onChangeView={setActiveView}
          openTasksCount={openTasksCount}
          memoryCount={memories.length}
        />
      </div>
      <CallScreenOverlay
        call={lastCallDispatch}
        onClose={() => setLastCallDispatch(null)}
        onRedial={triggerNativeDial}
      />
      <AppLaunchOverlay
        launch={pendingAppLaunch}
        onClose={() => setPendingAppLaunch(null)}
      />
      <GoogleConfirmDialog
        action={pendingGoogleAction}
        isSubmitting={isApplyingGoogleAction}
        onConfirm={handleConfirmGoogleAction}
        onCancel={() => setPendingGoogleAction(null)}
      />
      <PermissionPromptDialog
        prompt={pendingPermissionPrompt}
        onDecision={(decision) => {
          const current = pendingPermissionPrompt;
          if (!current) return;
          setPendingPermissionPrompt(null);
          if (decision === 'deny') {
            recordPermissionAudit(
              current.permissionId,
              'user',
              current.toolName,
              'blocked',
              'Denied by user prompt'
            );
            return;
          }
          if (decision === 'always_allow') {
            handleUpdatePermissionPolicy(current.permissionId, {
              accessLevel: 'allow',
            });
          }
          executeToolAction(current.toolName, current.toolArgs, true);
        }}
      />
      <LockScreenOverlay
        isOpen={lockScreenOpen}
        assistantName={profile.assistantName || 'Jarvis'}
        status={voiceHudState.status}
        isMuted={voiceHudState.isMuted}
        micLevel={voiceHudState.micLevel}
        aiLevel={voiceHudState.aiLevel}
        voiceLockEnabled={Boolean(
          profile.voiceLockEnabled && profile.ownerVoicePrint
        )}
        isReconnecting={voiceHudState.isReconnecting}
        needsGesture={voiceHudState.needsGesture}
        latestTranscript={voiceHudState.latestTranscript}
        onToggleMute={() => setVoiceMuteTick((t) => t + 1)}
        onActivate={() => setVoiceActivateTick((t) => t + 1)}
        onUnlock={() => setLockScreenOpen(false)}
      />
      <ScreenControlOverlay
        isSharing={screenShare.isSharing}
        stream={screenShare.stream}
        displaySurface={screenShare.displaySurface}
        resolution={screenShare.resolution}
        targetHint={screenTargetHint}
        onDismissHint={() => setScreenTargetHint(null)}
        onInspectScreen={() => {
          setPendingVisionTrigger({
            id: crypto.randomUUID(),
            mode: 'describe',
            source: 'screen',
          });
          setActiveView('vision');
        }}
        onStopSharing={() => screenShare.stopScreenShare()}
      />
      <GeminiWakeOverlay
        isOpen={geminiWakeOpen}
        initialCommand={geminiWakeInitialCommand}
        assistantName={profile.assistantName || 'Jarvis'}
        wakePhrase={profile.wakeWordPhrase || 'Hey Jarvis'}
        voiceLockActive={Boolean(
          profile.voiceLockEnabled && profile.ownerVoicePrint?.audioBase64
        )}
        ownerVoicePrint={profile.ownerVoicePrint ?? null}
        ownerFacePrint={profile.ownerFacePrint ?? null}
        onAdaptivePitchSample={handleAdaptivePitchSample}
        replyText={geminiWakeReplyText}
        isGenerating={isGenerating}
        isSpeaking={isJarvisSpeaking}
        onClose={() => {
          setGeminiWakeOpen(false);
          setGeminiWakeInitialCommand('');
        }}
        onSubmitCommand={(cmd) => {
          setGeminiWakeReplyText('');
          void handleSendMessage(cmd, [], {
            useWebSearch: false,
            thinkingMode: 'fast',
            speakReply: true,
            onReplyChunk: (acc) => setGeminiWakeReplyText(acc),
          });
        }}
        onEnrollOwnerVoice={(vp) => {
          setProfile((prev) => ({
            ...prev,
            voiceLockEnabled: true,
            ownerVoicePrint: vp,
          }));
        }}
        onOpenLiveVoice={() => {
          setGeminiWakeOpen(false);
          setActiveView('voice');
          setVoiceActivateTick((t) => t + 1);
        }}
        onOpenChat={() => {
          setGeminiWakeOpen(false);
          setActiveView('chat');
        }}
      />
      <OfflineIndicator />
      {securityConfig.enabled && isAppLocked && (
        <PinLockOverlay
          config={securityConfig}
          ownerVoicePrint={profile.ownerVoicePrint ?? null}
          ownerName={profile.userName || profile.addressAs}
          onAdaptivePitchSample={handleAdaptivePitchSample}
          onUpdateConfig={handleUpdateSecurityConfig}
          onUnlock={handleUnlockApp}
          onResetAllLock={handleResetAllLock}
        />
      )}
    </div>
  );
}
