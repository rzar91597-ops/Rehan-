export type ViewMode =
  | 'chat'
  | 'voice'
  | 'music'
  | 'videos'
  | 'vision'
  | 'location'
  | 'home'
  | 'apps'
  | 'calls'
  | 'google'
  | 'workspace'
  | 'memory'
  | 'permissions'
  | 'hub'
  | 'hisab'
  | 'docs'
  | 'life'
  | 'contractor'
  | 'tools';

export interface VideoItem {
  id: string;
  source: 'youtube' | 'url' | 'local';
  title: string;
  channel?: string;
  duration?: string;
  views?: string;
  published?: string;
  thumbnailUrl?: string;
  videoId?: string;
  url?: string;
  watchUrl?: string;
  addedAt?: number;
}

export type LanguageMode = 'auto' | 'hinglish' | 'english' | 'hindi';

export type ToneMode = 'jarvis' | 'versatile' | 'warm' | 'concise' | 'analytical';

export type ThinkingMode = 'fast' | 'smart' | 'deep';

export type MindMode = 'adaptive' | 'strategist' | 'guardian' | 'mentor' | 'executor';

export type EmotionMode = 'expressive' | 'balanced' | 'calm';

export type VoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export type AppCategory =
  | 'communication'
  | 'google'
  | 'media'
  | 'navigation'
  | 'social'
  | 'shopping'
  | 'custom';

export interface ConnectedAppConfig {
  id: string;
  name: string;
  category: AppCategory;
  description: string;
  enabled: boolean;
  isCustom?: boolean;
  launchUrl: string;
  nativeProtocolUrl?: string;
  searchUrlTemplate?: string;
}

export interface PendingAppLaunch {
  id: string;
  appId: string;
  appName: string;
  actionLabel: string;
  detail: string;
  url: string;
  nativeUrl?: string;
  category: AppCategory;
  isDirectProtocol?: boolean;
  shareTitle?: string;
  shareText?: string;
  secondaryUrl?: string;
  secondaryLabel?: string;
  createdAt: number;
}

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  dataBase64: string;
  size: number;
  previewUrl?: string;
}

export interface ToolAction {
  id: string;
  name:
    | 'save_memory'
    | 'delete_memory'
    | 'update_persona'
    | 'create_task'
    | 'complete_task'
    | 'delete_task'
    | 'save_note'
    | 'delete_note'
    | 'place_call'
    | 'schedule_calendar_event'
    | 'send_email'
    | 'create_google_task'
    | 'set_app_control'
    | 'open_app'
    | 'close_app'
    | 'send_whatsapp'
    | 'send_sms'
    | 'send_dual_message'
    | 'navigate_maps'
    | 'play_media'
    | 'control_music'
    | 'share_content'
    | 'control_smart_device'
    | 'run_smart_routine'
    | 'manage_smart_routine'
    | 'analyze_vision'
    | 'control_internal_app'
    | 'set_permission_policy'
    | 'generate_svg_image'
    | 'search_photos'
    | 'send_chat_photo'
    | 'control_screen'
    | 'inspect_screen'
    | 'control_external_app'
    | 'diagnose_and_repair_jarvis'
    | 'sing_song'
    | 'delete_chat'
    | 'delete_media'
    | 'get_current_location'
    | 'get_current_time'
    | 'set_alarm'
    | 'set_timer'
    | 'set_reminder'
    | 'read_notifications'
    | 'reply_notification'
    | 'device_control'
    | 'get_weather_briefing'
    | 'manage_expense'
    | 'translate_text'
    | 'toggle_wake_word'
    | 'send_client_site_report'
    | 'log_contractor_action';
  summary: string;
  args: Record<string, unknown>;
}

export interface GroundingSource {
  uri: string;
  title: string;
}

export type ImageAspectRatio = '1:1' | '16:9' | '4:3' | '3:4';

export interface GeneratedImageItem {
  id: string;
  title: string;
  prompt: string;
  caption?: string;
  svg: string;
  pngDataUrl?: string;
  width: number;
  height: number;
  aspectRatio: ImageAspectRatio;
  style?: string;
  createdAt: number;
  isLoading?: boolean;
  error?: string;
}

export interface PhotoItem {
  id: string;
  title: string;
  description?: string;
  imageUrl: string;
  sourceUrl: string;
  sourceName: string;
  width?: number;
  height?: number;
  author?: string;
  license?: string;
}

export interface GeneratedSongItem {
  id: string;
  title: string;
  prompt: string;
  language: string;
  genre: string;
  mood: string;
  tempoBpm: number;
  musicalKey: string;
  chordProgression: string[];
  lyrics: string;
  vocalStyle: string;
  voiceName: VoiceName;
  audioBase64?: string;
  mimeType?: string;
  autoPlay?: boolean;
  createdAt: number;
  isLoading?: boolean;
  error?: string;
}

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  album?: string;
  artworkUrl?: string;
  previewUrl?: string;
  durationMs?: number;
  genre?: string;
  releaseYear?: string;
  appleMusicUrl?: string;
  youtubeVideoId?: string | null;
  youtubeSearchUrl?: string;
  spotifySearchUrl?: string;
}

export interface NearbyPlaceItem {
  id: string;
  name: string;
  category: string;
  address?: string;
  distanceMeters?: number;
  lat: number;
  lng: number;
  googleMapsUrl: string;
}

export interface LocationSnapshot {
  lat: number;
  lng: number;
  accuracyMeters?: number | null;
  altitudeMeters?: number | null;
  speedMps?: number | null;
  headingDeg?: number | null;
  formattedAddress: string;
  shortLabel: string;
  street?: string;
  area?: string;
  city?: string;
  district?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  landmark?: string;
  plusCode?: string;
  provider: 'google_maps' | 'openstreetmap' | 'gps_only';
  googleMapsUrl: string;
  osmUrl: string;
  nearbyPlaces?: NearbyPlaceItem[];
  updatedAt: number;
}

export interface LocationTimelineEntry {
  id: string;
  dateIso: string; // YYYY-MM-DD in local timezone
  arrivedAt: number;
  leftAt: number;
  lat: number;
  lng: number;
  shortLabel: string;
  area?: string;
  city?: string;
  formattedAddress: string;
  googleMapsUrl: string;
  source: 'gps' | 'live' | 'manual';
  note?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  attachments?: Attachment[];
  generatedImages?: GeneratedImageItem[];
  generatedSongs?: GeneratedSongItem[];
  photos?: PhotoItem[];
  photosLoading?: boolean;
  photosError?: string;
  location?: LocationSnapshot;
  toolActions?: ToolAction[];
  sources?: GroundingSource[];
  reactions?: string[];
  pinned?: boolean;
  isStreaming?: boolean;
  isError?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  updatedAt: number;
  messages: ChatMessage[];
}

export interface MemoryItem {
  id: string;
  fact: string;
  category: 'preference' | 'personal' | 'work' | 'goal';
  createdAt: number;
}

export interface TaskItem {
  id: string;
  title: string;
  completed: boolean;
  priority: 'low' | 'medium' | 'high';
  dueLabel?: string;
  createdAt: number;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  updatedAt: number;
}

export interface ContactItem {
  id: string;
  name: string;
  phone: string;
  relation: string;
  source?: 'manual' | 'google' | 'device';
  createdAt: number;
}

export interface CallLogItem {
  id: string;
  contactName: string;
  phone: string;
  initiatedBy: 'manual' | 'jarvis' | 'device';
  callType?: 'incoming' | 'outgoing' | 'missed' | 'rejected' | 'unknown';
  durationSec?: number;
  source?: 'jarvis' | 'device_call_log';
  timestamp: number;
}

export interface OwnerVoiceSample {
  audioBase64: string;
  mimeType: string;
  recordedAt: number;
  durationSec: number;
  pitchHz?: number;
  label?: string;
}

export interface OwnerVoicePrint {
  audioBase64: string;
  mimeType: string;
  recordedAt: number;
  durationSec: number;
  pitchHz?: number;
  pitchRangeHz?: [number, number];
  extraSamples?: OwnerVoiceSample[];
}

export interface OwnerFacePrint {
  imageBase64: string;
  mimeType: string;
  capturedAt: number;
  faceLockEnabled?: boolean;
}

export interface UserProfile {
  userName: string;
  addressAs: string;
  assistantName: string;
  bio: string;
  languageMode: LanguageMode;
  toneMode: ToneMode;
  customInstructions: string;
  voiceName: VoiceName;
  autoSpeak: boolean;
  alwaysActive?: boolean;
  backgroundMode?: boolean;
  lockScreenMode?: boolean;
  lockScreenAlerts?: boolean;
  voiceLockEnabled?: boolean;
  adaptiveVoiceLearning?: boolean;
  ownerVoicePrint?: OwnerVoicePrint | null;
  ownerFacePrint?: OwnerFacePrint | null;
  wakeWordEnabled?: boolean;
  wakeWordPhrase?: string;
  onDemandMode?: boolean;
  moodAwareMode?: boolean;
  detectedMood?: 'normal' | 'tired' | 'stressed' | 'focused';
  mindMode?: MindMode;
  emotionMode?: EmotionMode;
}

export type SmartDeviceType =
  | 'light'
  | 'ac'
  | 'fan'
  | 'plug'
  | 'lock'
  | 'tv'
  | 'curtain'
  | 'speaker'
  | 'sensor';

export type SmartProtocol =
  | 'home_assistant'
  | 'mqtt'
  | 'webhook'
  | 'matter_ble'
  | 'virtual';

export interface SmartDevice {
  id: string;
  name: string;
  room: string;
  type: SmartDeviceType;
  protocol: SmartProtocol;
  isOn: boolean;
  brightness?: number;
  temperature?: number;
  targetMode?: 'cool' | 'heat' | 'auto' | 'fan';
  fanSpeed?: number;
  colorHex?: string;
  locked?: boolean;
  externalId?: string;
  mqttTopic?: string;
  webhookOnUrl?: string;
  webhookOffUrl?: string;
  webhookMethod?: 'GET' | 'POST';
  lastUpdated: number;
  lastProtocolStatus?: string;
}

export interface SmartHubConfig {
  haUrl: string;
  mqttBrokerUrl: string;
  mqttUsername?: string;
  mqttBaseTopic?: string;
  haConnected?: boolean;
  haLastSync?: number;
}

export interface SmartHubSecrets {
  haToken: string;
  mqttPassword: string;
}

export interface SmartRoutineAction {
  deviceId: string;
  deviceName: string;
  action:
    | 'turn_on'
    | 'turn_off'
    | 'toggle'
    | 'set_brightness'
    | 'set_temperature'
    | 'set_fan_speed'
    | 'lock'
    | 'unlock';
  value?: number;
}

export interface SmartRoutine {
  id: string;
  name: string;
  triggerPhrase: string;
  scheduleTime?: string;
  scheduleEnabled?: boolean;
  lastTriggeredDate?: string;
  actions: SmartRoutineAction[];
  speakAnnouncement?: string;
  playMediaQuery?: string;
  enabled: boolean;
  createdAt: number;
}

export type VisionAnalysisMode =
  | 'detect'
  | 'ocr'
  | 'describe'
  | 'security'
  | 'troubleshoot';

export interface VisionDetectedObject {
  label: string;
  category: string;
  confidence: number;
  box2d: [number, number, number, number];
}

export interface VisionScanResult {
  id: string;
  timestamp: number;
  mode: VisionAnalysisMode;
  sceneSummary: string;
  detectedObjects: VisionDetectedObject[];
  extractedText?: string;
  qrPayloads?: string[];
  suggestedAction?: string;
  imagePreviewDataUrl?: string;
  modelUsed: string;
}

export type SystemPermissionId =
  | 'camera'
  | 'microphone'
  | 'screen_control'
  | 'notifications'
  | 'geolocation'
  | 'bluetooth'
  | 'contacts_data'
  | 'google_workspace'
  | 'smart_home_iot'
  | 'internal_app_control';

export type PermissionAccessLevel = 'allow' | 'ask' | 'deny';

export type BrowserPermissionState =
  | 'granted'
  | 'prompt'
  | 'denied'
  | 'unsupported';

export interface SystemPermissionPolicy {
  id: SystemPermissionId;
  label: string;
  description: string;
  category: 'hardware' | 'data' | 'system';
  accessLevel: PermissionAccessLevel;
  requireVoiceLock?: boolean;
  lastAccessedAt?: number;
}

export interface PermissionAuditEntry {
  id: string;
  timestamp: number;
  permissionId: SystemPermissionId;
  actor: 'ai_assistant' | 'user' | 'scheduler';
  action: string;
  outcome: 'allowed' | 'blocked' | 'prompted';
  detail: string;
}

export interface PendingPermissionPrompt {
  id: string;
  permissionId: SystemPermissionId;
  actionLabel: string;
  detail: string;
  toolName: ToolAction['name'];
  toolArgs: Record<string, unknown>;
  createdAt: number;
}

export interface ScreenTargetHint {
  id: string;
  label: string;
  instruction: string;
  xPct: number;
  yPct: number;
  mode: 'dom' | 'shared_screen';
  createdAt: number;
}

export type ExternalBridgeOs =
  | 'windows'
  | 'macos'
  | 'linux'
  | 'android_adb'
  | 'webhook';

export interface ExternalBridgeConfig {
  enabled: boolean;
  endpointUrl: string;
  targetOs: ExternalBridgeOs;
  connected?: boolean;
  lastPingAt?: number;
  lastStatus?: string;
  pairingMode?: 'local' | 'cloud_pair';
  pairId?: string;
  pairCode?: string;
  pairedDeviceName?: string;
  pairedOs?: string;
  pairedAt?: number;
}

export interface ExternalBridgeSecrets {
  authToken: string;
  ownerSecret?: string;
}

export type SelfHealSeverity = 'healthy' | 'warning' | 'error';

export type SelfHealRepairActionId =
  | 'repair_storage'
  | 'clear_stuck_streams'
  | 'fix_voicelock_mismatch'
  | 'reset_voice_session'
  | 'clear_google_token'
  | 'reset_permissions_defaults'
  | 'test_external_bridge';

export interface SelfHealIncident {
  id: string;
  timestamp: number;
  source: 'runtime' | 'api' | 'voice' | 'render' | 'storage';
  message: string;
  detail?: string;
  resolved: boolean;
  fixApplied?: string;
}

export interface DiagnosticCheckItem {
  id: string;
  label: string;
  category: 'storage' | 'chat' | 'voice' | 'permissions' | 'server' | 'bridge';
  status: 'pass' | 'warn' | 'fail';
  detail: string;
  autoFixable: boolean;
  actionId?: SelfHealRepairActionId;
}

export interface ServerHealthSnapshot {
  ok: boolean;
  checkedAt: number;
  geminiConfigured: boolean;
  nodeVersion: string;
  uptimeSec: number;
  memoryMb: number;
  wsLiveReady: boolean;
  googleClientConfigured: boolean;
  modelProbe?: {
    ok: boolean;
    model: string;
    latencyMs: number;
    detail: string;
  };
  error?: string;
}

export interface AiRepairAdvice {
  diagnosis: string;
  rootCause: string;
  recommendedActions: SelfHealRepairActionId[];
  userSteps: string[];
}

export interface SelfHealRunReport {
  ranAt: number;
  overallStatus: SelfHealSeverity;
  checks: DiagnosticCheckItem[];
  actionsTaken: string[];
  fixedCount: number;
  serverHealth?: ServerHealthSnapshot | null;
}

export type ExpenseType = 'expense' | 'income';

export interface ExpenseItem {
  id: string;
  amount: number;
  type: ExpenseType;
  category: string;
  note: string;
  dateIso: string;
  createdAt: number;
}

export interface AlarmItem {
  id: string;
  label: string;
  kind: 'alarm' | 'reminder';
  triggerAt: number;
  timeHHMM?: string;
  repeatDaily?: boolean;
  enabled: boolean;
  firedAt?: number;
  createdAt: number;
}

export interface TimerItem {
  id: string;
  label: string;
  durationSec: number;
  remainingSec: number;
  endAt: number;
  running: boolean;
  finished?: boolean;
}

export interface DeviceNotificationItem {
  id: string;
  key: string;
  packageName: string;
  appName: string;
  title: string;
  text: string;
  timestamp: number;
  canReply: boolean;
}

export interface DeviceSystemState {
  nativeSupported: boolean;
  batteryPct: number | null;
  isCharging: boolean;
  torchOn: boolean;
  volumePct: number | null;
  brightnessPct: number | null;
  ringerMode: 'normal' | 'vibrate' | 'silent' | 'unknown';
  wifiEnabled: boolean | null;
  bluetoothEnabled: boolean | null;
  notificationAccessGranted: boolean;
  exactAlarmAllowed: boolean;
}

export interface WeatherForecastDay {
  date: string;
  minC: number;
  maxC: number;
  condition: string;
  rainChance: number;
}

export interface WeatherSnapshot {
  city: string;
  tempC: number;
  feelsLikeC: number;
  humidityPct: number;
  windKmh: number;
  condition: string;
  weatherCode: number;
  updatedAt: number;
  forecast: WeatherForecastDay[];
}

export interface NewsHeadlineItem {
  title: string;
  source: string;
  link: string;
  pubDate: string;
}

export interface BriefingSnapshot {
  topic: string;
  weather: WeatherSnapshot | null;
  headlines: NewsHeadlineItem[];
  summary: string;
  updatedAt: number;
}

export type LifeSubTab = 'habits' | 'vault' | 'geofence' | 'study';

export type HabitKind = 'habit' | 'water' | 'medicine';

export interface HabitItem {
  id: string;
  title: string;
  kind: HabitKind;
  dailyTarget: number;
  unit: string;
  completedToday: number;
  lastCompletedDate: string;
  streak: number;
  reminderTime?: string;
  notes?: string;
  createdAt: number;
}

export interface GeofenceReminder {
  id: string;
  label: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  triggerOn: 'enter' | 'exit';
  enabled: boolean;
  wasInside?: boolean;
  lastTriggeredAt?: number;
  createdAt: number;
}

export interface CallSummaryItem {
  id: string;
  contactName: string;
  transcript: string;
  summary: string;
  actionItems: string[];
  followUpReminder?: string | null;
  followUpTask?: string | null;
  createdAt: number;
}

export interface ParsedUpiTransaction {
  id: string;
  type: 'expense' | 'income';
  amount: number;
  merchant: string;
  category: string;
  rawText: string;
  source: string;
  timestamp: number;
  refId?: string;
}

export type VaultCategory = 'password' | 'card' | 'id' | 'note';

export interface VaultEntry {
  id: string;
  title: string;
  category: VaultCategory;
  secret: string;
  notes?: string;
  updatedAt: number;
}

export interface StudyFlashcard {
  front: string;
  back: string;
}

export interface StudyQuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface StudyPack {
  topic: string;
  summary: string;
  flashcards: StudyFlashcard[];
  quiz: StudyQuizQuestion[];
  createdAt: number;
}

export type ContractorSubTab =
  | 'sites'
  | 'hazri'
  | 'calc'
  | 'quotes'
  | 'pnl'
  | 'stock'
  | 'photos'
  | 'sketch'
  | 'brand';

export type SiteStatus = 'planning' | 'active' | 'on_hold' | 'completed';

export interface ContractorSite {
  id: string;
  projectName: string;
  clientName: string;
  clientPhone?: string;
  address?: string;
  gpsLat?: number;
  gpsLng?: number;
  gpsRadiusMeters?: number;
  budget: number;
  receivedAmount: number;
  progressPct: number;
  status: SiteStatus;
  notes?: string;
  createdAt: number;
}

export interface SiteExpenseItem {
  id: string;
  siteId: string;
  vendor: string;
  category: string;
  amount: number;
  dateIso: string;
  note: string;
  itemsSummary?: string;
  createdAt: number;
}

export type WorkerRole =
  | 'Carpenter'
  | 'Painter'
  | 'Electrician'
  | 'Plumber'
  | 'POP / Ceiling'
  | 'Tile Mason'
  | 'Helper'
  | 'Other';

export interface ContractorWorker {
  id: string;
  name: string;
  role: WorkerRole;
  dailyRate: number;
  phone?: string;
  siteId?: string;
  createdAt: number;
}

export type HazriStatus = 'P' | 'H' | 'A';

export interface HazriRecord {
  id: string;
  workerId: string;
  dateIso: string;
  status: HazriStatus;
  advance: number;
  siteId?: string;
  note?: string;
}

export interface QuotationLineItem {
  id: string;
  title: string;
  description?: string;
  qty: number;
  unit: string;
  rate: number;
}

export interface ContractorQuotation {
  id: string;
  quoteNumber: string;
  siteId?: string;
  clientName: string;
  clientPhone?: string;
  projectTitle: string;
  dateIso: string;
  items: QuotationLineItem[];
  discount: number;
  gstPercent: number;
  terms: string;
  totalAmount: number;
  createdAt: number;
}

export interface ContractorBusinessProfile {
  companyName: string;
  ownerName: string;
  phone: string;
  gstin?: string;
  address?: string;
}

export interface MeasurementNote {
  id: string;
  siteId?: string;
  room: string;
  text: string;
  dimensions?: string;
  materialNote?: string;
  createdAt: number;
}

export interface ContractorDueItem {
  id: string;
  kind: 'client_receivable' | 'supplier_payable';
  partyName: string;
  phone?: string;
  siteId?: string;
  amount: number;
  paidAmount: number;
  dueDateIso: string;
  note?: string;
  settled: boolean;
  createdAt: number;
}

export interface ScannedBillResult {
  vendor: string;
  dateIso: string;
  totalAmount: number;
  category: string;
  items: {
    name: string;
    qty?: string;
    qtyNum?: number;
    unit?: string;
    unitRate?: number;
    amount?: number;
  }[];
  notes: string;
}

export interface RoomPreviewResult {
  styleTitle: string;
  overview: string;
  palette: { name: string; hex: string; finish: string; usage: string }[];
  ceilingPlan: string;
  lightingPlan: string;
  flooringSuggestion: string;
  furnitureAndDecor: string[];
  estimatedBudgetInr: string;
  tintHex: string;
  tintOpacity: number;
  checklist: string[];
  afterOverlaySvg?: string;
  boqBreakdown?: { title: string; qty: number; unit: string; rate: number }[];
}

export interface DailyWorkReportItem {
  id: string;
  siteId?: string;
  dateIso: string;
  workerCount: number;
  workDone: string;
  materialNeededTomorrow?: string;
  notes?: string;
  createdAt: number;
}

export interface MaterialStockItem {
  id: string;
  siteId?: string;
  itemName: string;
  category: string;
  qty: number;
  unit: string;
  minAlertQty: number;
  supplierName?: string;
  supplierPhone?: string;
  updatedAt: number;
}

export type SubContractTrade =
  | 'POP / Ceiling'
  | 'Electrical'
  | 'Plumbing'
  | 'Painting'
  | 'Tiles / Marble'
  | 'Glass / Aluminium'
  | 'Fabrication'
  | 'Other';

export interface SubContractItem {
  id: string;
  siteId?: string;
  teamName: string;
  trade: SubContractTrade;
  phone?: string;
  contractType: 'lump_sum' | 'per_sqft';
  areaOrQty: number;
  rate: number;
  totalAmount: number;
  paidAmount: number;
  stageNote?: string;
  completed: boolean;
  createdAt: number;
}

export type SitePhotoStage = 'before' | 'progress' | 'after';

export interface SitePhotoItem {
  id: string;
  siteId?: string;
  stage: SitePhotoStage;
  caption: string;
  dateIso: string;
  dataUrl: string;
  createdAt: number;
}

export type SnagPriority = 'high' | 'medium' | 'low';

export interface SnagItem {
  id: string;
  siteId?: string;
  room: string;
  issue: string;
  priority: SnagPriority;
  assignedTo?: string;
  done: boolean;
  createdAt: number;
}

export interface MedicalScanMarker {
  name: string;
  value: string;
  status: 'normal' | 'attention' | 'high_low';
  note: string;
}

export interface MedicalScanMedicine {
  name: string;
  dosage: string;
  timingLabel: string;
  suggestedTimesHHMM: string[];
  durationDays?: number;
  instruction?: string;
}

export interface MedicalScanResult {
  documentType: 'prescription' | 'lab_report' | 'medicine_box';
  summary: string;
  markers: MedicalScanMarker[];
  medicines: MedicalScanMedicine[];
  redFlags: string[];
}

export interface ReplyNegotiatorDraft {
  tone: 'polite' | 'firm' | 'professional';
  label: string;
  replyText: string;
  whyItWorks: string;
}

export interface ReplyNegotiatorResult {
  detectedContext: string;
  drafts: ReplyNegotiatorDraft[];
}

export interface RecurringBillItem {
  id: string;
  title: string;
  amount: number;
  category: string;
  dueDayOfMonth: number;
  lastPaidMonthIso?: string;
  active: boolean;
  note?: string;
  createdAt: number;
}

export interface PredictedBillInsight {
  id: string;
  title: string;
  category: string;
  estimatedAmount: number;
  dueDayOfMonth: number;
  daysUntilDue: number;
  status: 'overdue' | 'due_soon' | 'upcoming' | 'paid';
  source: 'manual' | 'pattern';
}
export type ToolsSubTab =
  | 'sos'
  | 'pocket'
  | 'studio'
  | 'privacy'
  | 'drive'
  | 'smart'
  | 'daily'
  | 'focus'
  | 'namaz'
  | 'travel'
  | 'weather'
  | 'vehicle'
  | 'health'
  | 'shop'
  | 'mood'
  | 'fun';

export interface SavedPlace {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  reminderText?: string;
  googleMapsUrl: string;
  createdAt: number;
}

export interface VehicleRecord {
  id: string;
  name: string;
  type: 'bike' | 'car' | 'scooty' | 'van';
  plateNumber: string;
  insuranceExpiryIso?: string;
  nextServiceDateIso?: string;
  lastServiceOdo?: number;
  createdAt: number;
}

export interface FuelLogEntry {
  id: string;
  vehicleId: string;
  dateIso: string;
  odometerKm: number;
  liters: number;
  costInr: number;
  createdAt: number;
}

export interface UdhaarEntry {
  id: string;
  partyName: string;
  phone?: string;
  kind: 'given' | 'taken'; // given = lene hain (receivable), taken = dene hain (payable)
  amount: number;
  note: string;
  dateIso: string;
  settled: boolean;
  createdAt: number;
}

export interface TravelTrackItem {
  id: string;
  kind: 'pnr' | 'train' | 'flight';
  code: string;
  label: string;
  dateIso?: string;
  createdAt: number;
}

export interface HealthDailyLog {
  dateIso: string;
  steps: number;
  waterMl: number;
}

export interface RoomFurnitureItem {
  id: string;
  kind:
    | 'bed'
    | 'wardrobe'
    | 'sofa'
    | 'tv'
    | 'table'
    | 'dining'
    | 'kitchen'
    | 'desk'
    | 'door'
    | 'window';
  label: string;
  xFt: number;
  yFt: number;
  wFt: number;
  hFt: number;
  rotation: number;
  color: string;
}

export interface MedicalIdCard {
  fullName: string;
  bloodGroup: string;
  allergies: string;
  conditions: string;
  medications: string;
  emergencyName: string;
  emergencyPhone: string;
  doctorPhone?: string;
  organDonor?: boolean;
  notes?: string;
}

export type ShoppingCategory =
  | 'Grocery'
  | 'Kitchen'
  | 'Medicine'
  | 'Hardware'
  | 'Personal'
  | 'Other';

export interface ShoppingItem {
  id: string;
  name: string;
  qty: string;
  category: ShoppingCategory;
  checked: boolean;
  createdAt: number;
}

export interface WarrantyItem {
  id: string;
  productName: string;
  brand?: string;
  purchaseDateIso: string;
  warrantyMonths: number;
  amount?: number;
  serialOrInvoice?: string;
  seller?: string;
  billThumbDataUrl?: string;
  createdAt: number;
}

export type DiaryMoodId =
  | 'laughing'
  | 'excited'
  | 'happy'
  | 'calm'
  | 'tired'
  | 'stressed'
  | 'sad'
  | 'angry';

export interface MoodDiaryEntry {
  id: string;
  dateIso: string;
  mood: DiaryMoodId;
  note: string;
  createdAt: number;
}
