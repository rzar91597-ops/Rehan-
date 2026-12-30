import type {
  BrowserPermissionState,
  PermissionAccessLevel,
  SystemPermissionId,
  SystemPermissionPolicy,
  ToolAction,
} from '../types/assistant';

export const DEFAULT_SYSTEM_PERMISSIONS: SystemPermissionPolicy[] = [
  {
    id: 'camera',
    label: 'Camera & Neural Vision',
    description:
      'Live camera capture, object detection, OCR document scanning, and real-time Voice Vision streaming.',
    category: 'hardware',
    accessLevel: 'allow',
  },
  {
    id: 'microphone',
    label: 'Microphone & Voice Lock',
    description:
      'Voice dictation, Always-Active Live Voice link, and biometric speaker verification.',
    category: 'hardware',
    accessLevel: 'allow',
  },
  {
    id: 'screen_control',
    label: 'Screen Share & UI Control',
    description:
      'Live browser screen capture, screen vision analysis, in-app UI automation, and External App Bridge OS clicks/typing.',
    category: 'hardware',
    accessLevel: 'allow',
    requireVoiceLock: false,
  },
  {
    id: 'notifications',
    label: 'Lock-Screen Notifications',
    description:
      'Display spoken summaries, routine confirmations, and alerts when the app runs in the background.',
    category: 'hardware',
    accessLevel: 'allow',
  },
  {
    id: 'geolocation',
    label: 'Location & Navigation',
    description:
      'Browser geolocation queries and turn-by-turn route launches in Google Maps.',
    category: 'hardware',
    accessLevel: 'allow',
  },
  {
    id: 'bluetooth',
    label: 'Bluetooth LE & Matter Pairing',
    description:
      'Direct Web Bluetooth LE scanning and pairing with nearby Matter or BLE smart devices.',
    category: 'hardware',
    accessLevel: 'allow',
  },
  {
    id: 'contacts_data',
    label: 'Contacts, Calls & Messaging',
    description:
      'Read saved phone contacts and prepare phone calls, WhatsApp messages, or SMS drafts.',
    category: 'data',
    accessLevel: 'allow',
  },
  {
    id: 'google_workspace',
    label: 'Google Workspace (Gmail, Calendar, Tasks)',
    description:
      'Read signed-in workspace context and draft emails, calendar events, or Google Tasks.',
    category: 'data',
    accessLevel: 'allow',
  },
  {
    id: 'smart_home_iot',
    label: 'Smart Home & IoT Bridges',
    description:
      'Send appliance commands, trigger routines, and dispatch Home Assistant, MQTT, or Webhook requests.',
    category: 'data',
    accessLevel: 'allow',
    requireVoiceLock: false,
  },
  {
    id: 'internal_app_control',
    label: 'Internal App Control & Governance',
    description:
      'Allow Jarvis to switch tabs, toggle themes, enable/disable connected apps, manage persona, and modify system settings.',
    category: 'system',
    accessLevel: 'allow',
    requireVoiceLock: false,
  },
];

export function mergeDefaultPermissions(
  stored: SystemPermissionPolicy[] | undefined | null
): SystemPermissionPolicy[] {
  const byId = new Map<SystemPermissionId, SystemPermissionPolicy>();
  if (Array.isArray(stored)) {
    for (const item of stored) {
      if (item && item.id) {
        byId.set(item.id, item);
      }
    }
  }
  return DEFAULT_SYSTEM_PERMISSIONS.map((def) => {
    const existing = byId.get(def.id);
    if (!existing) return def;
    return {
      ...def,
      accessLevel: existing.accessLevel || def.accessLevel,
      requireVoiceLock:
        typeof existing.requireVoiceLock === 'boolean'
          ? existing.requireVoiceLock
          : def.requireVoiceLock,
      lastAccessedAt: existing.lastAccessedAt,
    };
  });
}

async function queryNavigatorPermission(
  name: string
): Promise<BrowserPermissionState> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return 'unsupported';
  }
  try {
    const status = await navigator.permissions.query({
      name: name as PermissionName,
    });
    if (
      status.state === 'granted' ||
      status.state === 'prompt' ||
      status.state === 'denied'
    ) {
      return status.state;
    }
    return 'unsupported';
  } catch {
    return 'unsupported';
  }
}

export async function queryBrowserHardwarePermissions(): Promise<
  Record<SystemPermissionId, BrowserPermissionState>
> {
  const [cam, mic, geo] = await Promise.all([
    queryNavigatorPermission('camera'),
    queryNavigatorPermission('microphone'),
    queryNavigatorPermission('geolocation'),
  ]);

  let notifState: BrowserPermissionState = 'unsupported';
  if (typeof Notification !== 'undefined') {
    notifState =
      Notification.permission === 'granted'
        ? 'granted'
        : Notification.permission === 'denied'
          ? 'denied'
          : 'prompt';
  }

  const nav = navigator as Navigator & { bluetooth?: unknown };
  const bleState: BrowserPermissionState = nav.bluetooth ? 'prompt' : 'unsupported';
  const screenState: BrowserPermissionState =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && 'getDisplayMedia' in navigator.mediaDevices)
      ? 'prompt'
      : 'unsupported';

  return {
    camera: cam,
    microphone: mic,
    screen_control: screenState,
    notifications: notifState,
    geolocation: geo,
    bluetooth: bleState,
    contacts_data: 'granted',
    google_workspace: 'granted',
    smart_home_iot: 'granted',
    internal_app_control: 'granted',
  };
}

export function mapToolToPermission(
  name: ToolAction['name'],
  args: Record<string, unknown>
): { permissionId: SystemPermissionId; isHighPrivilege: boolean } {
  switch (name) {
    case 'analyze_vision':
      return { permissionId: 'camera', isHighPrivilege: false };
    case 'control_screen':
    case 'inspect_screen':
      return { permissionId: 'screen_control', isHighPrivilege: false };
    case 'control_external_app':
      return { permissionId: 'screen_control', isHighPrivilege: true };
    case 'place_call':
    case 'send_whatsapp':
    case 'send_sms':
    case 'send_dual_message':
    case 'send_client_site_report':
      return { permissionId: 'contacts_data', isHighPrivilege: false };
    case 'schedule_calendar_event':
    case 'send_email':
    case 'create_google_task':
      return { permissionId: 'google_workspace', isHighPrivilege: false };
    case 'navigate_maps':
    case 'get_current_location':
      return { permissionId: 'geolocation', isHighPrivilege: false };
    case 'control_smart_device': {
      const action = String(args.action || '').toLowerCase();
      return {
        permissionId: 'smart_home_iot',
        isHighPrivilege: action === 'unlock',
      };
    }
    case 'run_smart_routine':
    case 'manage_smart_routine':
      return { permissionId: 'smart_home_iot', isHighPrivilege: false };
    case 'set_permission_policy':
      return { permissionId: 'internal_app_control', isHighPrivilege: true };
    case 'delete_memory':
      return {
        permissionId: 'internal_app_control',
        isHighPrivilege: args.clearAll === true,
      };
    case 'control_internal_app': {
      const action = String(args.action || '').toLowerCase();
      return {
        permissionId: 'internal_app_control',
        isHighPrivilege:
          action === 'lockdown_permissions' || action === 'export_workspace',
      };
    }
    case 'delete_chat':
      return {
        permissionId: 'internal_app_control',
        isHighPrivilege: String(args.scope || '').toLowerCase() === 'all',
      };
    case 'delete_media':
      return {
        permissionId: 'internal_app_control',
        isHighPrivilege: String(args.scope || '').toLowerCase() === 'all',
      };
    case 'set_app_control':
    case 'update_persona':
    case 'open_app':
    case 'close_app':
    case 'play_media':
    case 'control_music':
    case 'share_content':
    case 'save_memory':
    case 'create_task':
    case 'complete_task':
    case 'delete_task':
    case 'save_note':
    case 'delete_note':
    case 'generate_svg_image':
    case 'search_photos':
    case 'diagnose_and_repair_jarvis':
    case 'sing_song':
    case 'set_alarm':
    case 'set_timer':
    case 'set_reminder':
    case 'get_weather_briefing':
    case 'manage_expense':
    case 'translate_text':
    case 'toggle_wake_word':
    case 'log_contractor_action':
      return { permissionId: 'internal_app_control', isHighPrivilege: false };
    case 'read_notifications':
    case 'reply_notification':
      return { permissionId: 'notifications', isHighPrivilege: false };
    case 'device_control':
      return { permissionId: 'internal_app_control', isHighPrivilege: false };
    default:
      return { permissionId: 'internal_app_control', isHighPrivilege: false };
  }
}

export function describePermissionLevel(level: PermissionAccessLevel): string {
  if (level === 'allow') return 'Allow';
  if (level === 'ask') return 'Ask Every Time';
  return 'Deny';
}
