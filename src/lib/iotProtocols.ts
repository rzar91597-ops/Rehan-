import { apiFetch } from './apiBase';
import type {
  SmartDevice,
  SmartHubConfig,
  SmartHubSecrets,
  SmartRoutine,
} from '../types/assistant';

export type SmartCommandAction =
  | 'turn_on'
  | 'turn_off'
  | 'toggle'
  | 'set_brightness'
  | 'set_temperature'
  | 'set_fan_speed'
  | 'set_color'
  | 'lock'
  | 'unlock';

export function buildSampleSmartDevices(): SmartDevice[] {
  const now = Date.now();
  return [
    {
      id: 'dev_living_light',
      name: 'Living Room Light',
      room: 'Living Room',
      type: 'light',
      protocol: 'virtual',
      isOn: false,
      brightness: 80,
      colorHex: '#38BDF8',
      lastUpdated: now,
    },
    {
      id: 'dev_bedroom_ac',
      name: 'Bedroom AC',
      room: 'Bedroom',
      type: 'ac',
      protocol: 'virtual',
      isOn: false,
      temperature: 23,
      targetMode: 'cool',
      lastUpdated: now,
    },
    {
      id: 'dev_bedroom_fan',
      name: 'Bedroom Fan',
      room: 'Bedroom',
      type: 'fan',
      protocol: 'virtual',
      isOn: false,
      fanSpeed: 60,
      lastUpdated: now,
    },
    {
      id: 'dev_main_lock',
      name: 'Main Door Lock',
      room: 'Entrance',
      type: 'lock',
      protocol: 'virtual',
      isOn: true,
      locked: true,
      lastUpdated: now,
    },
    {
      id: 'dev_coffee_plug',
      name: 'Coffee Maker Plug',
      room: 'Kitchen',
      type: 'plug',
      protocol: 'virtual',
      isOn: false,
      lastUpdated: now,
    },
    {
      id: 'dev_living_tv',
      name: 'Living Room TV',
      room: 'Living Room',
      type: 'tv',
      protocol: 'virtual',
      isOn: false,
      lastUpdated: now,
    },
  ];
}

export function buildSampleSmartRoutines(devices: SmartDevice[]): SmartRoutine[] {
  const findId = (namePart: string) =>
    devices.find((d) => d.name.toLowerCase().includes(namePart.toLowerCase()));

  const light = findId('Living Room Light');
  const ac = findId('Bedroom AC');
  const fan = findId('Bedroom Fan');
  const lock = findId('Main Door');
  const coffee = findId('Coffee');
  const tv = findId('TV');

  const now = Date.now();
  const routines: SmartRoutine[] = [];

  if (light || coffee) {
    routines.push({
      id: 'routine_good_morning',
      name: 'Good Morning',
      triggerPhrase: 'Good morning',
      scheduleTime: '07:00',
      scheduleEnabled: false,
      enabled: true,
      speakAnnouncement: 'Good morning. Lights and coffee maker are ready.',
      actions: [
        ...(light
          ? [
              {
                deviceId: light.id,
                deviceName: light.name,
                action: 'turn_on' as const,
              },
              {
                deviceId: light.id,
                deviceName: light.name,
                action: 'set_brightness' as const,
                value: 85,
              },
            ]
          : []),
        ...(coffee
          ? [
              {
                deviceId: coffee.id,
                deviceName: coffee.name,
                action: 'turn_on' as const,
              },
            ]
          : []),
      ],
      createdAt: now,
    });
  }

  if (light || tv) {
    routines.push({
      id: 'routine_movie_night',
      name: 'Movie Night',
      triggerPhrase: 'Movie night',
      enabled: true,
      speakAnnouncement: 'Dimming lights and powering on the living room TV.',
      actions: [
        ...(light
          ? [
              {
                deviceId: light.id,
                deviceName: light.name,
                action: 'set_brightness' as const,
                value: 20,
              },
            ]
          : []),
        ...(tv
          ? [
              {
                deviceId: tv.id,
                deviceName: tv.name,
                action: 'turn_on' as const,
              },
            ]
          : []),
      ],
      createdAt: now,
    });
  }

  if (light || ac || lock || tv || fan) {
    routines.push({
      id: 'routine_good_night',
      name: 'Good Night',
      triggerPhrase: 'Good night',
      scheduleTime: '23:00',
      scheduleEnabled: false,
      enabled: true,
      speakAnnouncement: 'Good night. Doors locked and bedroom climate set.',
      actions: [
        ...(light
          ? [{ deviceId: light.id, deviceName: light.name, action: 'turn_off' as const }]
          : []),
        ...(tv
          ? [{ deviceId: tv.id, deviceName: tv.name, action: 'turn_off' as const }]
          : []),
        ...(lock
          ? [{ deviceId: lock.id, deviceName: lock.name, action: 'lock' as const }]
          : []),
        ...(ac
          ? [
              {
                deviceId: ac.id,
                deviceName: ac.name,
                action: 'set_temperature' as const,
                value: 24,
              },
            ]
          : []),
        ...(fan
          ? [
              {
                deviceId: fan.id,
                deviceName: fan.name,
                action: 'set_fan_speed' as const,
                value: 45,
              },
            ]
          : []),
      ],
      createdAt: now,
    });
  }

  return routines;
}

export function findSmartDeviceByTarget(
  target: string,
  room: string | undefined,
  devices: SmartDevice[]
): SmartDevice | null {
  const q = target.toLowerCase().trim();
  const roomQ = room?.toLowerCase().trim() || '';

  const pool = roomQ
    ? devices.filter((d) => d.room.toLowerCase().includes(roomQ))
    : devices;
  const searchList = pool.length > 0 ? pool : devices;

  const exact = searchList.find((d) => d.name.toLowerCase() === q);
  if (exact) return exact;

  const partial = searchList.find(
    (d) =>
      d.name.toLowerCase().includes(q) ||
      q.includes(d.name.toLowerCase()) ||
      d.type.toLowerCase() === q
  );
  if (partial) return partial;

  if (roomQ) {
    return (
      searchList.find((d) => d.type.toLowerCase().includes(q)) ||
      searchList[0] ||
      null
    );
  }
  return null;
}

export function findSmartRoutineByName(
  query: string,
  routines: SmartRoutine[]
): SmartRoutine | null {
  const q = query.toLowerCase().trim();
  if (!q) return null;
  return (
    routines.find((r) => r.name.toLowerCase() === q) ||
    routines.find((r) => r.triggerPhrase.toLowerCase() === q) ||
    routines.find(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        q.includes(r.name.toLowerCase()) ||
        r.triggerPhrase.toLowerCase().includes(q) ||
        q.includes(r.triggerPhrase.toLowerCase())
    ) ||
    null
  );
}

export function applySmartDeviceCommandLocal(
  device: SmartDevice,
  action: SmartCommandAction,
  value?: number,
  colorHex?: string
): { updated: SmartDevice; summary: string } {
  const now = Date.now();
  const next: SmartDevice = { ...device, lastUpdated: now };
  let summary = `${device.name} updated`;

  switch (action) {
    case 'turn_on':
      next.isOn = true;
      summary = `${device.name} turned On`;
      break;
    case 'turn_off':
      next.isOn = false;
      summary = `${device.name} turned Off`;
      break;
    case 'toggle':
      next.isOn = !device.isOn;
      summary = `${device.name} turned ${next.isOn ? 'On' : 'Off'}`;
      break;
    case 'set_brightness': {
      const pct = Math.max(1, Math.min(100, Math.round(value ?? 75)));
      next.isOn = true;
      next.brightness = pct;
      summary = `${device.name} brightness set to ${pct}%`;
      break;
    }
    case 'set_temperature': {
      const temp = Math.max(16, Math.min(32, Math.round(value ?? 22)));
      next.isOn = true;
      next.temperature = temp;
      summary = `${device.name} set to ${temp}°C`;
      break;
    }
    case 'set_fan_speed': {
      const spd = Math.max(0, Math.min(100, Math.round(value ?? 60)));
      next.isOn = spd > 0;
      next.fanSpeed = spd;
      summary =
        spd > 0
          ? `${device.name} speed set to ${spd}%`
          : `${device.name} turned Off`;
      break;
    }
    case 'set_color': {
      const safeHex =
        colorHex && /^#[0-9a-f]{6}$/i.test(colorHex) ? colorHex : '#38BDF8';
      next.isOn = true;
      next.colorHex = safeHex;
      summary = `${device.name} color set to ${safeHex}`;
      break;
    }
    case 'lock':
      next.locked = true;
      next.isOn = true;
      summary = `${device.name} locked`;
      break;
    case 'unlock':
      next.locked = false;
      next.isOn = true;
      summary = `${device.name} unlocked`;
      break;
  }

  return { updated: next, summary };
}

export async function dispatchIotBridgeCommand(
  device: SmartDevice,
  hubConfig: SmartHubConfig,
  hubSecrets: SmartHubSecrets,
  action: SmartCommandAction,
  value?: number,
  colorHex?: string
): Promise<{ ok: boolean; statusText: string }> {
  if (device.protocol === 'virtual' || device.protocol === 'matter_ble') {
    return {
      ok: true,
      statusText:
        device.protocol === 'matter_ble'
          ? 'Local BLE/Matter state updated'
          : 'Synced in workspace',
    };
  }

  try {
    const resp = await apiFetch('/api/iot/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        protocol: device.protocol,
        device: {
          name: device.name,
          type: device.type,
          externalId: device.externalId,
          mqttTopic: device.mqttTopic,
          webhookOnUrl: device.webhookOnUrl,
          webhookOffUrl: device.webhookOffUrl,
          webhookMethod: device.webhookMethod || 'POST',
        },
        action,
        value,
        colorHex,
        hubConfig: {
          haUrl: hubConfig.haUrl,
          mqttBrokerUrl: hubConfig.mqttBrokerUrl,
          mqttUsername: hubConfig.mqttUsername,
          mqttBaseTopic: hubConfig.mqttBaseTopic,
        },
        secrets: {
          haToken: hubSecrets.haToken,
          mqttPassword: hubSecrets.mqttPassword,
        },
      }),
    });

    const data = (await resp.json()) as {
      ok?: boolean;
      message?: string;
      error?: string;
    };

    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        statusText: data.error || 'Bridge rejected command',
      };
    }

    return {
      ok: true,
      statusText: data.message || 'Dispatched via IoT bridge',
    };
  } catch (err) {
    return {
      ok: false,
      statusText:
        err instanceof Error ? err.message : 'Unable to reach IoT bridge',
    };
  }
}

export async function pairBluetoothSmartDevice(): Promise<{
  id: string;
  name: string;
}> {
  const nav = navigator as Navigator & {
    bluetooth?: {
      requestDevice: (options: {
        acceptAllDevices?: boolean;
        optionalServices?: string[];
      }) => Promise<{ id: string; name?: string }>;
    };
  };

  if (!nav.bluetooth) {
    throw new Error(
      'Web Bluetooth is only available in Chrome/Edge over HTTPS on supported devices.'
    );
  }

  const device = await nav.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: ['battery_service', 'device_information'],
  });

  return {
    id: device.id,
    name: device.name?.trim() || 'Bluetooth Smart Device',
  };
}
