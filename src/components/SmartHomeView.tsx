import React, { useMemo, useState } from 'react';
import { apiFetch } from '../lib/apiBase';
import {
  Activity,
  Blinds,
  Bluetooth,
  CheckCircle2,
  Clock,
  Fan,
  Home,
  Lightbulb,
  Lock,
  Play,
  Plug,
  Plus,
  Radio,
  RefreshCw,
  Server,
  Snowflake,
  Sparkles,
  Speaker,
  Trash2,
  Tv,
  Unlock,
  Webhook,
  Workflow,
  X,
} from 'lucide-react';
import {
  pairBluetoothSmartDevice,
  type SmartCommandAction,
} from '../lib/iotProtocols';
import type {
  SmartDevice,
  SmartDeviceType,
  SmartHubConfig,
  SmartHubSecrets,
  SmartProtocol,
  SmartRoutine,
  SmartRoutineAction,
} from '../types/assistant';

interface SmartHomeViewProps {
  devices: SmartDevice[];
  routines: SmartRoutine[];
  hubConfig: SmartHubConfig;
  hubSecrets: SmartHubSecrets;
  onUpdateHubConfig: (next: SmartHubConfig) => void;
  onUpdateHubSecrets: (next: SmartHubSecrets) => void;
  onCommandDevice: (
    deviceId: string,
    action: SmartCommandAction,
    value?: number,
    colorHex?: string
  ) => void;
  onAddDevice: (device: SmartDevice) => void;
  onImportDevices: (devices: SmartDevice[]) => void;
  onDeleteDevice: (deviceId: string) => void;
  onRunRoutine: (routineId: string) => void;
  onAddRoutine: (routine: SmartRoutine) => void;
  onToggleRoutine: (routineId: string) => void;
  onToggleRoutineSchedule: (routineId: string) => void;
  onDeleteRoutine: (routineId: string) => void;
  onLoadSampleHome: () => void;
}

type HomeSubTab = 'devices' | 'routines' | 'protocols';

const PROTOCOL_LABELS: Record<SmartProtocol, string> = {
  home_assistant: 'Home Assistant',
  mqtt: 'MQTT',
  webhook: 'Webhook HTTP',
  matter_ble: 'Matter / BLE',
  virtual: 'Workspace Sandbox',
};

const LIGHT_SWATCHES = [
  '#F8FAFC',
  '#FDE047',
  '#38BDF8',
  '#A855F7',
  '#FB7185',
];

function renderDeviceIcon(device: SmartDevice) {
  const activeClass = device.isOn
    ? 'text-sky-600 dark:text-sky-400'
    : 'text-zinc-400 dark:text-zinc-500';
  switch (device.type) {
    case 'light':
      return <Lightbulb className={`w-5 h-5 ${activeClass}`} />;
    case 'ac':
      return <Snowflake className={`w-5 h-5 ${activeClass}`} />;
    case 'fan':
      return (
        <Fan
          className={`w-5 h-5 ${activeClass} ${device.isOn ? 'animate-spin' : ''}`}
          style={device.isOn ? { animationDuration: '2.5s' } : undefined}
        />
      );
    case 'plug':
      return <Plug className={`w-5 h-5 ${activeClass}`} />;
    case 'lock':
      return device.locked !== false ? (
        <Lock className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
      ) : (
        <Unlock className="w-5 h-5 text-amber-600 dark:text-amber-400" />
      );
    case 'tv':
      return <Tv className={`w-5 h-5 ${activeClass}`} />;
    case 'curtain':
      return <Blinds className={`w-5 h-5 ${activeClass}`} />;
    case 'speaker':
      return <Speaker className={`w-5 h-5 ${activeClass}`} />;
    default:
      return <Activity className={`w-5 h-5 ${activeClass}`} />;
  }
}

export function SmartHomeView({
  devices,
  routines,
  hubConfig,
  hubSecrets,
  onUpdateHubConfig,
  onUpdateHubSecrets,
  onCommandDevice,
  onAddDevice,
  onImportDevices,
  onDeleteDevice,
  onRunRoutine,
  onAddRoutine,
  onToggleRoutine,
  onToggleRoutineSchedule,
  onDeleteRoutine,
  onLoadSampleHome,
}: SmartHomeViewProps) {
  const [subTab, setSubTab] = useState<HomeSubTab>('devices');
  const [selectedRoom, setSelectedRoom] = useState<string>('All');
  const [showAddDevice, setShowAddDevice] = useState(false);
  const [showAddRoutine, setShowAddRoutine] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Add Device Form State
  const [devName, setDevName] = useState('');
  const [devRoom, setDevRoom] = useState('Living Room');
  const [devType, setDevType] = useState<SmartDeviceType>('light');
  const [devProtocol, setDevProtocol] = useState<SmartProtocol>('home_assistant');
  const [devExternalId, setDevExternalId] = useState('');
  const [devMqttTopic, setDevMqttTopic] = useState('');
  const [devWebhookOn, setDevWebhookOn] = useState('');
  const [devWebhookOff, setDevWebhookOff] = useState('');
  const [devWebhookMethod, setDevWebhookMethod] = useState<'GET' | 'POST'>('POST');

  // Add Routine Form State
  const [routineName, setRoutineName] = useState('');
  const [routinePhrase, setRoutinePhrase] = useState('');
  const [routineTime, setRoutineTime] = useState('07:30');
  const [routineScheduleEnabled, setRoutineScheduleEnabled] = useState(false);
  const [routineAnnouncement, setRoutineAnnouncement] = useState('');
  const [routineMediaQuery, setRoutineMediaQuery] = useState('');
  const [routineActions, setRoutineActions] = useState<SmartRoutineAction[]>([]);
  const [draftActionDeviceId, setDraftActionDeviceId] = useState('');
  const [draftActionType, setDraftActionType] =
    useState<SmartRoutineAction['action']>('turn_on');
  const [draftActionValue, setDraftActionValue] = useState('75');

  // Hub Testing & Discovery
  const [isDiscoveringHa, setIsDiscoveringHa] = useState(false);
  const [isTestingMqtt, setIsTestingMqtt] = useState(false);
  const [isPairingBle, setIsPairingBle] = useState(false);

  const rooms = useMemo(() => {
    const set = new Set<string>();
    devices.forEach((d) => {
      if (d.room.trim()) set.add(d.room.trim());
    });
    return ['All', ...Array.from(set)];
  }, [devices]);

  const filteredDevices = useMemo(() => {
    if (selectedRoom === 'All') return devices;
    return devices.filter((d) => d.room === selectedRoom);
  }, [devices, selectedRoom]);

  const activeDevicesCount = devices.filter((d) => d.isOn).length;

  const handleCreateDevice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!devName.trim()) return;
    const now = Date.now();
    const newDevice: SmartDevice = {
      id: `dev_${crypto.randomUUID().slice(0, 8)}`,
      name: devName.trim(),
      room: devRoom.trim() || 'Home',
      type: devType,
      protocol: devProtocol,
      isOn: false,
      brightness: devType === 'light' ? 80 : undefined,
      temperature: devType === 'ac' ? 23 : undefined,
      fanSpeed: devType === 'fan' ? 60 : undefined,
      locked: devType === 'lock' ? true : undefined,
      colorHex: devType === 'light' ? '#38BDF8' : undefined,
      externalId:
        devProtocol === 'home_assistant' ? devExternalId.trim() : undefined,
      mqttTopic: devProtocol === 'mqtt' ? devMqttTopic.trim() : undefined,
      webhookOnUrl:
        devProtocol === 'webhook' ? devWebhookOn.trim() : undefined,
      webhookOffUrl:
        devProtocol === 'webhook' ? devWebhookOff.trim() : undefined,
      webhookMethod: devProtocol === 'webhook' ? devWebhookMethod : undefined,
      lastUpdated: now,
    };
    onAddDevice(newDevice);
    setDevName('');
    setDevExternalId('');
    setDevMqttTopic('');
    setDevWebhookOn('');
    setDevWebhookOff('');
    setShowAddDevice(false);
    setStatusBanner({
      type: 'success',
      message: `Added "${newDevice.name}" (${PROTOCOL_LABELS[newDevice.protocol]}).`,
    });
  };

  const handlePairBle = async () => {
    setIsPairingBle(true);
    setStatusBanner(null);
    try {
      const ble = await pairBluetoothSmartDevice();
      const newDevice: SmartDevice = {
        id: `ble_${crypto.randomUUID().slice(0, 8)}`,
        name: ble.name,
        room: 'Nearby BLE',
        type: 'plug',
        protocol: 'matter_ble',
        isOn: true,
        externalId: ble.id,
        lastUpdated: Date.now(),
        lastProtocolStatus: 'Paired via Web Bluetooth LE',
      };
      onAddDevice(newDevice);
      setStatusBanner({
        type: 'success',
        message: `Paired Bluetooth LE device "${ble.name}".`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Bluetooth pairing cancelled or unsupported in this browser.',
      });
    } finally {
      setIsPairingBle(false);
    }
  };

  const handleDiscoverHomeAssistant = async () => {
    setIsDiscoveringHa(true);
    setStatusBanner(null);
    try {
      const resp = await apiFetch('/api/iot/ha/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          haUrl: hubConfig.haUrl,
          haToken: hubSecrets.haToken,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        devices?: SmartDevice[];
        count?: number;
        error?: string;
      };
      if (!resp.ok || !data.ok || !data.devices) {
        throw new Error(data.error || 'Home Assistant discovery failed.');
      }
      onImportDevices(data.devices);
      onUpdateHubConfig({
        ...hubConfig,
        haConnected: true,
        haLastSync: Date.now(),
      });
      setStatusBanner({
        type: 'success',
        message: `Synced ${data.devices.length} entities from Home Assistant.`,
      });
      setSubTab('devices');
    } catch (err) {
      setStatusBanner({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Failed to connect to Home Assistant.',
      });
    } finally {
      setIsDiscoveringHa(false);
    }
  };

  const handleTestMqttBroker = async () => {
    setIsTestingMqtt(true);
    setStatusBanner(null);
    try {
      const resp = await apiFetch('/api/iot/mqtt/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brokerUrl: hubConfig.mqttBrokerUrl,
          username: hubConfig.mqttUsername,
          password: hubSecrets.mqttPassword,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'MQTT connection test failed.');
      }
      setStatusBanner({
        type: 'success',
        message: data.message || 'MQTT broker reachable.',
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Unable to reach MQTT broker.',
      });
    } finally {
      setIsTestingMqtt(false);
    }
  };

  const handleAppendRoutineAction = () => {
    const dev =
      devices.find((d) => d.id === draftActionDeviceId) || devices[0];
    if (!dev) return;
    const needsValue =
      draftActionType === 'set_brightness' ||
      draftActionType === 'set_temperature' ||
      draftActionType === 'set_fan_speed';
    setRoutineActions((prev) => [
      ...prev,
      {
        deviceId: dev.id,
        deviceName: dev.name,
        action: draftActionType,
        value: needsValue ? Number(draftActionValue) || 50 : undefined,
      },
    ]);
  };

  const handleCreateRoutine = (e: React.FormEvent) => {
    e.preventDefault();
    if (!routineName.trim()) return;
    const newRoutine: SmartRoutine = {
      id: `routine_${crypto.randomUUID().slice(0, 8)}`,
      name: routineName.trim(),
      triggerPhrase: routinePhrase.trim() || routineName.trim(),
      scheduleTime: routineTime || undefined,
      scheduleEnabled: routineScheduleEnabled,
      actions: routineActions,
      speakAnnouncement: routineAnnouncement.trim() || undefined,
      playMediaQuery: routineMediaQuery.trim() || undefined,
      enabled: true,
      createdAt: Date.now(),
    };
    onAddRoutine(newRoutine);
    setRoutineName('');
    setRoutinePhrase('');
    setRoutineAnnouncement('');
    setRoutineMediaQuery('');
    setRoutineActions([]);
    setRoutineScheduleEnabled(false);
    setShowAddRoutine(false);
    setStatusBanner({
      type: 'success',
      message: `Created routine "${newRoutine.name}" (say "${newRoutine.triggerPhrase}").`,
    });
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 bg-transparent">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Header Card */}
        <div className="p-5 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 hud-corners backdrop-blur-md flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <Home className="w-5 h-5 text-sky-600 dark:text-sky-400" />
              <h2 className="font-display text-lg font-semibold tracking-wide text-zinc-900 dark:text-sky-100">
                Smart Home &amp; IoT Command
              </h2>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Alexa-style voice control, multi-device routines, Home Assistant, MQTT, Webhooks, and Bluetooth LE.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="text-xs font-mono tabular-nums text-zinc-500 dark:text-sky-300/80">
              <span>{activeDevicesCount}</span>
              <span>/{devices.length} Active</span>
              <span className="mx-2 text-zinc-300 dark:text-zinc-700">|</span>
              <span>{routines.length} Routines</span>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-[#070B11] border border-zinc-200 dark:border-sky-500/20">
              <button
                type="button"
                onClick={() => setSubTab('devices')}
                className={`px-3 py-1.5 rounded-md text-xs font-display font-medium transition-colors ${
                  subTab === 'devices'
                    ? 'bg-white dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
                }`}
              >
                Devices
              </button>
              <button
                type="button"
                onClick={() => setSubTab('routines')}
                className={`px-3 py-1.5 rounded-md text-xs font-display font-medium transition-colors ${
                  subTab === 'routines'
                    ? 'bg-white dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
                }`}
              >
                Routines
              </button>
              <button
                type="button"
                onClick={() => setSubTab('protocols')}
                className={`px-3 py-1.5 rounded-md text-xs font-display font-medium transition-colors ${
                  subTab === 'protocols'
                    ? 'bg-white dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-sky-200'
                }`}
              >
                Protocols &amp; Hubs
              </button>
            </div>
          </div>
        </div>

        {statusBanner && (
          <div
            className={`px-4 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
              statusBanner.type === 'success'
                ? 'border-emerald-300 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                : 'border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-300'
            }`}
          >
            <span>{statusBanner.message}</span>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              aria-label="Dismiss status message"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* DEVICES SUB-TAB */}
        {subTab === 'devices' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {rooms.map((room) => (
                  <button
                    key={room}
                    type="button"
                    onClick={() => setSelectedRoom(room)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      selectedRoom === room
                        ? 'border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                        : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#09101B] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    {room}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePairBle}
                  disabled={isPairingBle}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-sky-500/30 bg-white dark:bg-[#09101B] hover:bg-zinc-50 dark:hover:bg-sky-500/10 text-xs font-medium text-zinc-700 dark:text-sky-200 transition-colors disabled:opacity-50"
                >
                  <Bluetooth className="w-3.5 h-3.5 text-sky-500" />
                  <span>{isPairingBle ? 'Scanning...' : 'Pair Bluetooth LE'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddDevice((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Appliance</span>
                </button>
              </div>
            </div>

            {showAddDevice && (
              <form
                onSubmit={handleCreateDevice}
                className="p-5 rounded-xl bg-white dark:bg-[#09101B]/95 border border-zinc-200 dark:border-sky-500/30 hud-corners space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-sky-100">
                    Register Smart Appliance
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAddDevice(false)}
                    className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      Device Name
                    </label>
                    <input
                      type="text"
                      required
                      value={devName}
                      onChange={(e) => setDevName(e.target.value)}
                      placeholder="e.g. Bedroom AC"
                      className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      Room
                    </label>
                    <input
                      type="text"
                      value={devRoom}
                      onChange={(e) => setDevRoom(e.target.value)}
                      placeholder="Living Room"
                      className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      Appliance Type
                    </label>
                    <select
                      value={devType}
                      onChange={(e) => setDevType(e.target.value as SmartDeviceType)}
                      className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100"
                    >
                      <option value="light">Smart Light</option>
                      <option value="ac">AC / Thermostat</option>
                      <option value="fan">Ceiling / Smart Fan</option>
                      <option value="plug">Smart Plug / Switch</option>
                      <option value="lock">Smart Door Lock</option>
                      <option value="tv">Smart TV</option>
                      <option value="curtain">Blinds / Curtain</option>
                      <option value="speaker">Smart Speaker</option>
                      <option value="sensor">Sensor</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      IoT Protocol
                    </label>
                    <select
                      value={devProtocol}
                      onChange={(e) => setDevProtocol(e.target.value as SmartProtocol)}
                      className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100"
                    >
                      <option value="home_assistant">Home Assistant REST</option>
                      <option value="mqtt">MQTT / Zigbee2MQTT / Tasmota</option>
                      <option value="webhook">Webhook HTTP / Shelly / IFTTT</option>
                      <option value="matter_ble">Matter / Bluetooth LE</option>
                      <option value="virtual">Workspace Sandbox</option>
                    </select>
                  </div>
                </div>

                {devProtocol === 'home_assistant' && (
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      Home Assistant Entity ID
                    </label>
                    <input
                      type="text"
                      value={devExternalId}
                      onChange={(e) => setDevExternalId(e.target.value)}
                      placeholder="light.living_room_main"
                      className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                )}

                {devProtocol === 'mqtt' && (
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      MQTT Command Topic (leave blank to auto-derive from base topic)
                    </label>
                    <input
                      type="text"
                      value={devMqttTopic}
                      onChange={(e) => setDevMqttTopic(e.target.value)}
                      placeholder="zigbee2mqtt/living_light/set or cmnd/tasmota_plug/POWER"
                      className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                )}

                {devProtocol === 'webhook' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                        Turn On / Action URL (supports {'{state}'}, {'{value}'})
                      </label>
                      <input
                        type="url"
                        value={devWebhookOn}
                        onChange={(e) => setDevWebhookOn(e.target.value)}
                        placeholder="https://maker.ifttt.com/trigger/..."
                        className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                        Turn Off / Lock URL (optional)
                      </label>
                      <input
                        type="url"
                        value={devWebhookOff}
                        onChange={(e) => setDevWebhookOff(e.target.value)}
                        placeholder="https://..."
                        className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                        HTTP Method
                      </label>
                      <select
                        value={devWebhookMethod}
                        onChange={(e) =>
                          setDevWebhookMethod(e.target.value as 'GET' | 'POST')
                        }
                        className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100"
                      >
                        <option value="POST">POST (JSON payload)</option>
                        <option value="GET">GET</option>
                      </select>
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddDevice(false)}
                    className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium"
                  >
                    Save Appliance
                  </button>
                </div>
              </form>
            )}

            {devices.length === 0 ? (
              <div className="p-8 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 hud-corners text-center space-y-4">
                <div className="w-12 h-12 rounded-xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center mx-auto">
                  <Home className="w-6 h-6 text-sky-600 dark:text-sky-400" />
                </div>
                <div className="space-y-1 max-w-md mx-auto">
                  <h3 className="font-display text-base font-semibold text-zinc-900 dark:text-sky-100">
                    Connect Your Smart Home Hardware
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Link Home Assistant, an MQTT/Zigbee2MQTT broker, HTTP Webhooks, or nearby Bluetooth LE devices — or load sample rooms to test voice commands right away.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAddDevice(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Appliance</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubTab('protocols')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-sky-500/30 bg-white dark:bg-sky-500/10 text-zinc-800 dark:text-sky-200 text-xs font-medium"
                  >
                    <Server className="w-3.5 h-3.5" />
                    <span>Connect Hub</span>
                  </button>
                  <button
                    type="button"
                    onClick={onLoadSampleHome}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                    <span>Load Sample Smart Home</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredDevices.map((dev) => {
                  const isLock = dev.type === 'lock';
                  const isLocked = dev.locked !== false;

                  return (
                    <div
                      key={dev.id}
                      className={`p-4 rounded-xl border transition-colors hud-corners backdrop-blur-md flex flex-col justify-between gap-4 ${
                        dev.isOn
                          ? 'bg-white dark:bg-[#0B1524]/95 border-sky-300 dark:border-sky-400/45'
                          : 'bg-white dark:bg-[#09101B]/90 border-zinc-200 dark:border-sky-500/20'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="p-2 rounded-lg bg-zinc-100 dark:bg-[#060B14] border border-zinc-200/80 dark:border-sky-500/20 shrink-0">
                            {renderDeviceIcon(dev)}
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-sky-100 truncate">
                              {dev.name}
                            </h3>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                              {dev.room} · {PROTOCOL_LABELS[dev.protocol]}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              onCommandDevice(
                                dev.id,
                                isLock ? (isLocked ? 'unlock' : 'lock') : 'toggle'
                              )
                            }
                            className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                              isLock
                                ? isLocked
                                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-amber-500/10 border-amber-500/40 text-amber-700 dark:text-amber-300'
                                : dev.isOn
                                  ? 'bg-sky-600 border-sky-600 text-white'
                                  : 'bg-zinc-100 dark:bg-[#070B11] border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                            }`}
                          >
                            {isLock
                              ? isLocked
                                ? 'Locked'
                                : 'Unlocked'
                              : dev.isOn
                                ? 'ON'
                                : 'OFF'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteDevice(dev.id)}
                            aria-label={`Delete ${dev.name}`}
                            className="p-1.5 rounded-md text-zinc-400 hover:text-red-500 hover:bg-red-500/10 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Device-Specific Interactive Controls */}
                      {dev.type === 'light' && (
                        <div className="space-y-2.5 pt-1 border-t border-zinc-100 dark:border-zinc-800/80">
                          <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                            <span>Brightness</span>
                            <span className="font-mono tabular-nums text-zinc-800 dark:text-sky-300">
                              {dev.brightness ?? 80}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={1}
                            max={100}
                            value={dev.brightness ?? 80}
                            onChange={(e) =>
                              onCommandDevice(
                                dev.id,
                                'set_brightness',
                                Number(e.target.value)
                              )
                            }
                            className="w-full accent-sky-600 h-1.5"
                          />
                          <div className="flex items-center gap-2 pt-0.5">
                            {LIGHT_SWATCHES.map((hex) => (
                              <button
                                key={hex}
                                type="button"
                                onClick={() =>
                                  onCommandDevice(dev.id, 'set_color', undefined, hex)
                                }
                                aria-label={`Set light color ${hex}`}
                                className={`w-4 h-4 rounded-full border ${
                                  dev.colorHex?.toLowerCase() === hex.toLowerCase()
                                    ? 'border-sky-500 scale-110'
                                    : 'border-zinc-300 dark:border-zinc-700'
                                }`}
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                        </div>
                      )}

                      {dev.type === 'ac' && (
                        <div className="space-y-2 pt-1 border-t border-zinc-100 dark:border-zinc-800/80">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              Target Temp
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  onCommandDevice(
                                    dev.id,
                                    'set_temperature',
                                    Math.max(16, (dev.temperature ?? 23) - 1)
                                  )
                                }
                                className="w-6 h-6 rounded border border-zinc-200 dark:border-zinc-700 text-xs font-mono hover:bg-zinc-100 dark:hover:bg-zinc-800"
                              >
                                -
                              </button>
                              <span className="font-mono text-sm font-semibold tabular-nums text-sky-700 dark:text-sky-300 min-w-[3ch] text-center">
                                {dev.temperature ?? 23}°C
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  onCommandDevice(
                                    dev.id,
                                    'set_temperature',
                                    Math.min(32, (dev.temperature ?? 23) + 1)
                                  )
                                }
                                className="w-6 h-6 rounded border border-zinc-200 dark:border-zinc-700 text-xs font-mono hover:bg-zinc-100 dark:hover:bg-zinc-800"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {dev.type === 'fan' && (
                        <div className="space-y-2 pt-1 border-t border-zinc-100 dark:border-zinc-800/80">
                          <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                            <span>Fan Speed</span>
                            <span className="font-mono tabular-nums text-zinc-800 dark:text-sky-300">
                              {dev.fanSpeed ?? 60}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={dev.fanSpeed ?? 60}
                            onChange={(e) =>
                              onCommandDevice(
                                dev.id,
                                'set_fan_speed',
                                Number(e.target.value)
                              )
                            }
                            className="w-full accent-sky-600 h-1.5"
                          />
                        </div>
                      )}

                      {dev.lastProtocolStatus && (
                        <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 truncate pt-1 border-t border-zinc-100 dark:border-zinc-800/70">
                          {dev.lastProtocolStatus}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ROUTINES SUB-TAB */}
        {subTab === 'routines' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Say a trigger phrase in Live Voice or Chat (e.g. &ldquo;Good morning&rdquo;) or enable daily clock triggers.
              </p>
              <button
                type="button"
                onClick={() => setShowAddRoutine((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Routine</span>
              </button>
            </div>

            {showAddRoutine && (
              <form
                onSubmit={handleCreateRoutine}
                className="p-5 rounded-xl bg-white dark:bg-[#09101B]/95 border border-zinc-200 dark:border-sky-500/30 hud-corners space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-sky-100">
                    New Automation Routine
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAddRoutine(false)}
                    className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      Routine Name
                    </label>
                    <input
                      type="text"
                      required
                      value={routineName}
                      onChange={(e) => setRoutineName(e.target.value)}
                      placeholder="Study Mode"
                      className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      Voice Trigger Phrase
                    </label>
                    <input
                      type="text"
                      value={routinePhrase}
                      onChange={(e) => setRoutinePhrase(e.target.value)}
                      placeholder="Time to study"
                      className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      Daily Schedule (Optional)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="time"
                        value={routineTime}
                        onChange={(e) => setRoutineTime(e.target.value)}
                        className="flex-1 px-2.5 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                      />
                      <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={routineScheduleEnabled}
                          onChange={(e) => setRoutineScheduleEnabled(e.target.checked)}
                          className="accent-sky-600"
                        />
                        <span>Daily</span>
                      </label>
                    </div>
                  </div>
                </div>

                {/* Action Steps Builder */}
                <div className="p-3 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                  <div className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                    Add Appliance Actions
                  </div>
                  {devices.length === 0 ? (
                    <p className="text-xs text-zinc-400">
                      Add at least one appliance in Devices first to attach device steps.
                    </p>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={draftActionDeviceId || devices[0]?.id || ''}
                        onChange={(e) => setDraftActionDeviceId(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-900 dark:text-zinc-100"
                      >
                        {devices.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={draftActionType}
                        onChange={(e) =>
                          setDraftActionType(
                            e.target.value as SmartRoutineAction['action']
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-900 dark:text-zinc-100"
                      >
                        <option value="turn_on">Turn On</option>
                        <option value="turn_off">Turn Off</option>
                        <option value="toggle">Toggle</option>
                        <option value="set_brightness">Set Brightness %</option>
                        <option value="set_temperature">Set AC Temp °C</option>
                        <option value="set_fan_speed">Set Fan Speed %</option>
                        <option value="lock">Lock Door</option>
                        <option value="unlock">Unlock Door</option>
                      </select>
                      {(draftActionType === 'set_brightness' ||
                        draftActionType === 'set_temperature' ||
                        draftActionType === 'set_fan_speed') && (
                        <input
                          type="number"
                          value={draftActionValue}
                          onChange={(e) => setDraftActionValue(e.target.value)}
                          className="w-20 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-zinc-700 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                        />
                      )}
                      <button
                        type="button"
                        onClick={handleAppendRoutineAction}
                        className="px-3 py-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300 text-xs font-medium"
                      >
                        + Add Step
                      </button>
                    </div>
                  )}

                  {routineActions.length > 0 && (
                    <div className="space-y-1 pt-1">
                      {routineActions.map((act, idx) => (
                        <div
                          key={`${act.deviceId}-${idx}`}
                          className="flex items-center justify-between text-xs px-2.5 py-1 rounded bg-white dark:bg-[#09101B] border border-zinc-200/80 dark:border-zinc-800"
                        >
                          <span>
                            {act.deviceName}: {act.action.replace('_', ' ')}
                            {typeof act.value === 'number' ? ` (${act.value})` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setRoutineActions((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            className="text-zinc-400 hover:text-red-500"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      Voice Announcement (Optional)
                    </label>
                    <input
                      type="text"
                      value={routineAnnouncement}
                      onChange={(e) => setRoutineAnnouncement(e.target.value)}
                      placeholder="Study mode activated."
                      className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      Launch Media / Playlist Search (Optional)
                    </label>
                    <input
                      type="text"
                      value={routineMediaQuery}
                      onChange={(e) => setRoutineMediaQuery(e.target.value)}
                      placeholder="lo-fi focus beats"
                      className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddRoutine(false)}
                    className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium"
                  >
                    Save Routine
                  </button>
                </div>
              </form>
            )}

            {routines.length === 0 ? (
              <div className="p-8 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 hud-corners text-center space-y-3">
                <Workflow className="w-7 h-7 text-sky-500 mx-auto" />
                <p className="text-sm font-medium text-zinc-800 dark:text-sky-100">
                  No automation routines yet
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                  Create scenes like &ldquo;Good Morning&rdquo;, &ldquo;Movie Night&rdquo;, or &ldquo;Good Night&rdquo; to control multiple appliances with one command or on a daily schedule.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {routines.map((rt) => (
                  <div
                    key={rt.id}
                    className="p-4 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 hud-corners space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-sky-100">
                          {rt.name}
                        </h3>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Trigger: &ldquo;{rt.triggerPhrase}&rdquo;
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onToggleRoutine(rt.id)}
                          className={`px-2 py-0.5 rounded text-[11px] font-medium border ${
                            rt.enabled
                              ? 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                              : 'border-zinc-200 dark:border-zinc-700 text-zinc-400'
                          }`}
                        >
                          {rt.enabled ? 'Active' : 'Paused'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRoutine(rt.id)}
                          aria-label={`Delete ${rt.name}`}
                          className="p-1 text-zinc-400 hover:text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {rt.actions.length > 0 && (
                      <div className="space-y-1 border-t border-b border-zinc-100 dark:border-zinc-800/80 py-2">
                        {rt.actions.map((act, idx) => (
                          <div
                            key={`${rt.id}-${idx}`}
                            className="text-xs text-zinc-600 dark:text-zinc-300 flex items-center gap-2"
                          >
                            <CheckCircle2 className="w-3 h-3 text-sky-500 shrink-0" />
                            <span>
                              {act.deviceName} · {act.action.replace('_', ' ')}
                              {typeof act.value === 'number' ? ` (${act.value})` : ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1">
                      {rt.scheduleTime ? (
                        <button
                          type="button"
                          onClick={() => onToggleRoutineSchedule(rt.id)}
                          className={`inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums px-2 py-1 rounded border ${
                            rt.scheduleEnabled
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                              : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          <span>
                            Daily {rt.scheduleTime} ({rt.scheduleEnabled ? 'On' : 'Off'})
                          </span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-zinc-400">On-demand</span>
                      )}

                      <button
                        type="button"
                        onClick={() => onRunRoutine(rt.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Run Now</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* PROTOCOLS & HUBS SUB-TAB */}
        {subTab === 'protocols' && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl border border-sky-200 dark:border-sky-500/25 bg-sky-50/70 dark:bg-sky-950/20 text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
              Hub access tokens and MQTT passwords stay strictly in your active browser session memory (or optional server environment variables) and are never written to browser storage. Because this app runs in the cloud, Home Assistant and MQTT bridges require public HTTPS / remote tunnel endpoints (e.g. Nabu Casa, Cloudflare Tunnel, or cloud <span className="font-mono">mqtts://</span>/<span className="font-mono">wss://</span> brokers), while nearby Bluetooth LE works directly from your phone.
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Home Assistant Card */}
              <div className="p-5 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 hud-corners space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Server className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-sky-100">
                      Home Assistant REST API
                    </h3>
                  </div>
                  {hubConfig.haConnected && (
                    <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                      Synced
                    </span>
                  )}
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      Remote Home Assistant URL
                    </label>
                    <input
                      type="url"
                      value={hubConfig.haUrl}
                      onChange={(e) =>
                        onUpdateHubConfig({ ...hubConfig, haUrl: e.target.value })
                      }
                      placeholder="https://your-home.ui.nabu.casa"
                      className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      Long-Lived Access Token (Session Only)
                    </label>
                    <input
                      type="password"
                      value={hubSecrets.haToken}
                      onChange={(e) =>
                        onUpdateHubSecrets({
                          ...hubSecrets,
                          haToken: e.target.value,
                        })
                      }
                      placeholder="Paste HA Bearer Token"
                      className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleDiscoverHomeAssistant}
                    disabled={isDiscoveringHa}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isDiscoveringHa ? 'animate-spin' : ''}`}
                    />
                    <span>
                      {isDiscoveringHa
                        ? 'Discovering Entities...'
                        : 'Discover & Import Devices'}
                    </span>
                  </button>
                </div>
              </div>

              {/* MQTT / Zigbee2MQTT / Tasmota Card */}
              <div className="p-5 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 hud-corners space-y-4">
                <div className="flex items-center gap-2.5">
                  <Radio className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-sky-100">
                    MQTT / Zigbee2MQTT / Tasmota
                  </h3>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      Broker URL (mqtts:// or wss://)
                    </label>
                    <input
                      type="text"
                      value={hubConfig.mqttBrokerUrl}
                      onChange={(e) =>
                        onUpdateHubConfig({
                          ...hubConfig,
                          mqttBrokerUrl: e.target.value,
                        })
                      }
                      placeholder="mqtts://broker.hivemq.com:8883"
                      className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                        Username
                      </label>
                      <input
                        type="text"
                        value={hubConfig.mqttUsername || ''}
                        onChange={(e) =>
                          onUpdateHubConfig({
                            ...hubConfig,
                            mqttUsername: e.target.value,
                          })
                        }
                        placeholder="Optional"
                        className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                        Password (Session)
                      </label>
                      <input
                        type="password"
                        value={hubSecrets.mqttPassword}
                        onChange={(e) =>
                          onUpdateHubSecrets({
                            ...hubSecrets,
                            mqttPassword: e.target.value,
                          })
                        }
                        placeholder="Optional"
                        className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      Default Base Topic
                    </label>
                    <input
                      type="text"
                      value={hubConfig.mqttBaseTopic || 'jarvis/home'}
                      onChange={(e) =>
                        onUpdateHubConfig({
                          ...hubConfig,
                          mqttBaseTopic: e.target.value,
                        })
                      }
                      placeholder="jarvis/home"
                      className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleTestMqttBroker}
                    disabled={isTestingMqtt}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 text-xs font-medium disabled:opacity-50"
                  >
                    <Radio className="w-3.5 h-3.5" />
                    <span>
                      {isTestingMqtt ? 'Connecting...' : 'Test Broker Connection'}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Webhooks & Matter BLE Guide Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 hud-corners space-y-2">
                <div className="flex items-center gap-2">
                  <Webhook className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  <h4 className="font-display text-xs font-semibold text-zinc-900 dark:text-sky-100">
                    HTTP Webhooks (Shelly Cloud / IFTTT / ESP32)
                  </h4>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Add any appliance with protocol <span className="font-medium">Webhook HTTP</span> and supply public On/Off endpoints. Jarvis automatically injects <span className="font-mono">{'{state}'}</span> and <span className="font-mono">{'{value}'}</span> variables or posts JSON payloads.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 hud-corners flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <Bluetooth className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    <h4 className="font-display text-xs font-semibold text-zinc-900 dark:text-sky-100">
                      Matter &amp; Web Bluetooth LE
                    </h4>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Pair nearby Bluetooth LE smart bulbs, switches, or Matter sensors directly from Chrome/Edge on Android or desktop.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handlePairBle}
                  disabled={isPairingBle}
                  className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 text-xs font-medium"
                >
                  <Bluetooth className="w-3.5 h-3.5" />
                  <span>{isPairingBle ? 'Scanning...' : 'Scan & Pair Device'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
