export type ViewMode =
  | 'chat'
  | 'voice'
  | 'music'
  | 'vision'
  | 'location'
  | 'home'
  | 'apps'
  | 'calls'
  | 'google'
  | 'workspace'
  | 'memory'
  | 'permissions';

export type LanguageMode = 'auto' | 'hinglish' | 'english' | 'hindi';

export type ToneMode = 'jarvis' | 'versatile' | 'warm' | 'concise' | 'analytical';

export type ThinkingMode = 'fast' | 'smart' | 'deep';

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
    | 'control_screen'
    | 'inspect_screen'
    | 'control_external_app'
    | 'diagnose_and_repair_jarvis'
    | 'sing_song'
    | 'delete_chat'
    | 'delete_media'
    | 'get_current_location'
    | 'get_current_time';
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

export interface OwnerVoicePrint {
  audioBase64: string;
  mimeType: string;
  recordedAt: number;
  durationSec: number;
  pitchHz?: number;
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
  ownerVoicePrint?: OwnerVoicePrint | null;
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

export type VisionAnalysisMode = 'detect' | 'ocr' | 'describe' | 'security';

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

