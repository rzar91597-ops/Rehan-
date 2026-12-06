import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  Lock,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
  XCircle,
} from 'lucide-react';
import { DEFAULT_SYSTEM_PERMISSIONS } from '../lib/permissions';
import type {
  AiRepairAdvice,
  BrowserPermissionState,
  DiagnosticCheckItem,
  PermissionAccessLevel,
  PermissionAuditEntry,
  SelfHealIncident,
  SelfHealRepairActionId,
  SelfHealRunReport,
  ServerHealthSnapshot,
  SystemPermissionId,
  SystemPermissionPolicy,
} from '../types/assistant';

interface PermissionsViewProps {
  policies: SystemPermissionPolicy[];
  browserPermissions: Record<SystemPermissionId, BrowserPermissionState>;
  auditLog: PermissionAuditEntry[];
  hasOwnerVoicePrint: boolean;
  onUpdatePolicy: (
    id: SystemPermissionId,
    updates: Partial<Pick<SystemPermissionPolicy, 'accessLevel' | 'requireVoiceLock'>>
  ) => void;
  onLockdownSensitive: () => void;
  onResetDefaults: () => void;
  onRefreshBrowserStatus: () => void;
  onExportWorkspace: () => void;
  onClearAuditLog: () => void;
  onOpenVoiceSetup: () => void;
  // Self-Heal & Diagnostics props
  activeSection?: 'permissions' | 'self_heal';
  onChangeSection?: (section: 'permissions' | 'self_heal') => void;
  incidents?: SelfHealIncident[];
  diagnosticChecks?: DiagnosticCheckItem[];
  serverHealth?: ServerHealthSnapshot | null;
  lastHealReport?: SelfHealRunReport | null;
  aiAdvice?: AiRepairAdvice | null;
  isHealing?: boolean;
  isProbingServer?: boolean;
  isAnalyzingAi?: boolean;
  onRunDiagnostics?: (probeModels?: boolean) => void;
  onAutoRepairAll?: () => void;
  onRunRepairActions?: (actionIds: SelfHealRepairActionId[]) => void;
  onAskAiDiagnosis?: () => void;
  onClearIncidents?: () => void;
}

const LEVELS: PermissionAccessLevel[] = ['allow', 'ask', 'deny'];

function formatStatusIcon(status: DiagnosticCheckItem['status']) {
  if (status === 'pass') {
    return <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />;
  }
  if (status === 'warn') {
    return <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />;
  }
  return <XCircle className="w-4 h-4 text-red-500 shrink-0" />;
}

export function PermissionsView({
  policies,
  browserPermissions,
  auditLog,
  hasOwnerVoicePrint,
  onUpdatePolicy,
  onLockdownSensitive,
  onResetDefaults,
  onRefreshBrowserStatus,
  onExportWorkspace,
  onClearAuditLog,
  onOpenVoiceSetup,
  activeSection,
  onChangeSection,
  incidents = [],
  diagnosticChecks = [],
  serverHealth = null,
  lastHealReport = null,
  aiAdvice = null,
  isHealing = false,
  isProbingServer = false,
  isAnalyzingAi = false,
  onRunDiagnostics,
  onAutoRepairAll,
  onRunRepairActions,
  onAskAiDiagnosis,
  onClearIncidents,
}: PermissionsViewProps) {
  const [localSection, setLocalSection] = useState<'permissions' | 'self_heal'>('permissions');
  const currentSection = activeSection || localSection;
  const setSection = (sec: 'permissions' | 'self_heal') => {
    setLocalSection(sec);
    onChangeSection?.(sec);
  };

  const [auditFilter, setAuditFilter] = useState<'all' | 'allowed' | 'prompted' | 'blocked'>('all');

  const allowedCount = policies.filter((p) => p.accessLevel === 'allow').length;
  const askCount = policies.filter((p) => p.accessLevel === 'ask').length;
  const deniedCount = policies.filter((p) => p.accessLevel === 'deny').length;
  const voiceLockedCount = policies.filter((p) => p.requireVoiceLock).length;

  const unresolvedIncidentsCount = incidents.filter((i) => !i.resolved).length;
  const failingChecksCount = diagnosticChecks.filter((c) => c.status === 'fail').length;
  const warningChecksCount = diagnosticChecks.filter((c) => c.status === 'warn').length;
  const fixableChecksCount = diagnosticChecks.filter((c) => c.autoFixable).length;

  const filteredAudit =
    auditFilter === 'all'
      ? auditLog
      : auditLog.filter((entry) => entry.outcome === auditFilter);

  const renderSection = (
    title: string,
    subtitle: string,
    category: SystemPermissionPolicy['category']
  ) => {
    const items = policies.filter((p) => p.category === category);
    return (
      <section className="space-y-3">
        <div>
          <h3 className="font-display text-sm font-semibold tracking-wide text-zinc-900 dark:text-sky-100">
            {title}
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{subtitle}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {items.map((policy) => {
            const hwState = browserPermissions[policy.id] || 'unsupported';
            return (
              <div
                key={policy.id}
                className="p-4 rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]/90 hud-corners flex flex-col justify-between gap-3.5"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-3">
                    <h4 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {policy.label}
                    </h4>
                    {hwState !== 'denied' && hwState !== 'unsupported' && (
                      <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-sky-300/80 shrink-0">
                        OS: {hwState}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {policy.description}
                  </p>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800/80">
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-[#060B14] border border-zinc-200/70 dark:border-zinc-800">
                    {LEVELS.map((lvl) => {
                      const active = policy.accessLevel === lvl;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => onUpdatePolicy(policy.id, { accessLevel: lvl })}
                          className={`py-1.5 rounded-md text-xs font-medium capitalize transition-colors ${
                            active
                              ? lvl === 'deny'
                                ? 'bg-red-600 text-white'
                                : lvl === 'ask'
                                  ? 'bg-amber-500 text-zinc-950'
                                  : 'bg-sky-600 text-white'
                              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                          }`}
                        >
                          {lvl}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-zinc-700 dark:text-zinc-300">
                      <input
                        type="checkbox"
                        checked={Boolean(policy.requireVoiceLock)}
                        onChange={(e) =>
                          onUpdatePolicy(policy.id, {
                            requireVoiceLock: e.target.checked,
                          })
                        }
                        className="accent-sky-600 w-3.5 h-3.5"
                      />
                      <Lock className="w-3 h-3 text-sky-500" />
                      <span>Confirm sensitive actions</span>
                    </label>

                    <span className="font-mono tabular-nums">
                      {policy.lastAccessedAt
                        ? `Used ${new Date(policy.lastAccessedAt).toLocaleTimeString('en-US', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}`
                        : 'Unused'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header & Section Switcher */}
        <div className="flex flex-col gap-4 border-b border-zinc-200 dark:border-sky-500/20 pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold tracking-wide text-zinc-900 dark:text-sky-100 flex items-center gap-2">
                {currentSection === 'self_heal' ? (
                  <Wrench className="w-5 h-5 text-sky-500" />
                ) : (
                  <Shield className="w-5 h-5 text-sky-500" />
                )}
                <span>
                  {currentSection === 'self_heal'
                    ? 'Jarvis Self-Heal & Diagnostics'
                    : 'System Permissions & Internal App Control'}
                </span>
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                {currentSection === 'self_heal'
                  ? 'Scan local storage, chat streams, audio/voice pipeline, and backend model health — and auto-repair faults without erasing personal data.'
                  : 'Enforce Allow, Ask, or Deny policies across device hardware, user data, smart home IoT, and autonomous app controls.'}
              </p>
            </div>

            <div className="inline-flex items-center p-1 rounded-lg bg-zinc-100 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/20 self-start">
              <button
                type="button"
                onClick={() => setSection('permissions')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  currentSection === 'permissions'
                    ? 'bg-sky-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Permissions</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSection('self_heal');
                  onRunDiagnostics?.(false);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  currentSection === 'self_heal'
                    ? 'bg-sky-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>Self-Heal</span>
                {(unresolvedIncidentsCount > 0 || failingChecksCount > 0 || warningChecksCount > 0) && (
                  <span className="font-mono tabular-nums text-[10px] opacity-90">
                    ({unresolvedIncidentsCount + failingChecksCount + warningChecksCount})
                  </span>
                )}
              </button>
            </div>
          </div>

          {currentSection === 'permissions' ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onRefreshBrowserStatus}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sync OS Status</span>
              </button>
              <button
                type="button"
                onClick={onExportWorkspace}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Snapshot</span>
              </button>
              <button
                type="button"
                onClick={onLockdownSensitive}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Lockdown Mode</span>
              </button>
              <button
                type="button"
                onClick={onResetDefaults}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Defaults ({DEFAULT_SYSTEM_PERMISSIONS.length})</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isHealing}
                onClick={() => onAutoRepairAll?.()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>{isHealing ? 'Repairing...' : 'Auto-Repair All'}</span>
              </button>
              <button
                type="button"
                disabled={isProbingServer}
                onClick={() => onRunDiagnostics?.(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Run Full Scan</span>
              </button>
              <button
                type="button"
                disabled={isProbingServer}
                onClick={() => onRunDiagnostics?.(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-60 whitespace-nowrap shrink-0 transition-colors"
              >
                <Cpu className="w-3.5 h-3.5" />
                <span>{isProbingServer ? 'Probing Model...' : 'Probe AI Engine'}</span>
              </button>
              <button
                type="button"
                disabled={isAnalyzingAi}
                onClick={() => onAskAiDiagnosis?.()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 disabled:opacity-60 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isAnalyzingAi ? 'Analyzing...' : 'AI Root-Cause Diagnosis'}</span>
              </button>
            </div>
          )}
        </div>

        {currentSection === 'self_heal' ? (
          <div className="space-y-6">
            {/* Summary Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]/90">
                <div className="text-[11px] font-mono uppercase text-zinc-500 dark:text-zinc-400">
                  Checks Passed
                </div>
                <div className="text-xl font-display font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
                  {diagnosticChecks.filter((c) => c.status === 'pass').length}/{diagnosticChecks.length}
                </div>
              </div>
              <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]/90">
                <div className="text-[11px] font-mono uppercase text-zinc-500 dark:text-zinc-400">
                  Auto-Fixable Faults
                </div>
                <div className="text-xl font-display font-semibold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
                  {fixableChecksCount}
                </div>
              </div>
              <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]/90">
                <div className="text-[11px] font-mono uppercase text-zinc-500 dark:text-zinc-400">
                  Open Incidents
                </div>
                <div className="text-xl font-display font-semibold tabular-nums text-red-600 dark:text-red-400 mt-1">
                  {unresolvedIncidentsCount}
                </div>
              </div>
              <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]/90">
                <div className="text-[11px] font-mono uppercase text-zinc-500 dark:text-zinc-400">
                  Backend Link
                </div>
                <div className="text-xl font-display font-semibold text-zinc-900 dark:text-sky-300 mt-1">
                  {serverHealth ? (serverHealth.ok ? 'Online' : 'Degraded') : 'Unchecked'}
                </div>
              </div>
            </div>

            {/* Last Repair Summary Banner */}
            {lastHealReport && (
              <div className="p-4 rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]/90 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="font-display font-semibold text-zinc-900 dark:text-sky-100 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-500" />
                    <span>Latest Self-Heal Report</span>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                    {new Date(lastHealReport.ranAt).toLocaleTimeString('en-US', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                    {' · '}
                    {lastHealReport.fixedCount} repaired
                  </span>
                </div>
                {lastHealReport.actionsTaken.length > 0 ? (
                  <ul className="text-xs text-zinc-600 dark:text-zinc-300 space-y-1 list-disc list-inside">
                    {lastHealReport.actionsTaken.map((action, idx) => (
                      <li key={`${idx}-${action}`}>{action}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    System verified healthy — no damaged storage slices or hung streams required cleanup.
                  </p>
                )}
              </div>
            )}

            {/* AI Root-Cause Advice */}
            {aiAdvice && (
              <section className="p-4 rounded-xl border border-sky-500/30 bg-sky-500/5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-display font-semibold text-zinc-900 dark:text-sky-100">
                    <Sparkles className="w-4 h-4 text-sky-500" />
                    <span>AI Root-Cause Diagnosis</span>
                  </div>
                  {aiAdvice.recommendedActions.length > 0 && onRunRepairActions && (
                    <button
                      type="button"
                      disabled={isHealing}
                      onClick={() => onRunRepairActions(aiAdvice.recommendedActions)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      <span>Apply Recommended ({aiAdvice.recommendedActions.length})</span>
                    </button>
                  )}
                </div>

                <div className="space-y-1.5 text-xs">
                  <p className="text-zinc-800 dark:text-zinc-100 leading-relaxed">
                    {aiAdvice.diagnosis}
                  </p>
                  <p className="text-zinc-500 dark:text-zinc-400">
                    Root Cause: {aiAdvice.rootCause}
                  </p>
                </div>

                {aiAdvice.userSteps.length > 0 && (
                  <ol className="text-xs text-zinc-700 dark:text-zinc-300 space-y-1 list-decimal list-inside pt-1 border-t border-sky-500/20">
                    {aiAdvice.userSteps.map((step, idx) => (
                      <li key={`${idx}-${step}`}>{step}</li>
                    ))}
                  </ol>
                )}
              </section>
            )}

            {/* Server & AI Engine Snapshot */}
            <section className="p-4 rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]/90 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-display font-semibold text-zinc-900 dark:text-sky-100">
                  <Cpu className="w-4 h-4 text-sky-500" />
                  <span>Server &amp; AI Runtime Status</span>
                </div>
                {serverHealth && (
                  <span className="font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                    Node {serverHealth.nodeVersion} · Uptime {serverHealth.uptimeSec}s · RSS {serverHealth.memoryMb} MB
                  </span>
                )}
              </div>

              {serverHealth ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200/70 dark:border-zinc-800">
                    <div className="text-zinc-500 dark:text-zinc-400">Gemini API Key</div>
                    <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                      {serverHealth.geminiConfigured ? 'Configured on server' : 'Missing in Secrets'}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200/70 dark:border-zinc-800">
                    <div className="text-zinc-500 dark:text-zinc-400">Live Voice WebSocket</div>
                    <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                      {serverHealth.wsLiveReady ? 'Ready' : 'Offline'}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200/70 dark:border-zinc-800">
                    <div className="text-zinc-500 dark:text-zinc-400">Model Live Probe</div>
                    <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5 truncate">
                      {serverHealth.modelProbe
                        ? `${serverHealth.modelProbe.ok ? 'OK' : 'Failed'} · ${serverHealth.modelProbe.latencyMs}ms`
                        : serverHealth.error || 'Click "Probe AI Engine" to test'}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Click &quot;Run Full Scan&quot; to inspect backend availability and live model latency.
                </p>
              )}

              {serverHealth?.modelProbe && (
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  {serverHealth.modelProbe.model}: {serverHealth.modelProbe.detail}
                </p>
              )}
            </section>

            {/* Client Diagnostic Checks */}
            <section className="space-y-3">
              <div>
                <h3 className="font-display text-sm font-semibold tracking-wide text-zinc-900 dark:text-sky-100">
                  Client Health Checks
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Real-time inspection of workspace storage, chat streams, Voice Lock configuration, audio pipeline, and permissions.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {diagnosticChecks.map((check) => (
                  <div
                    key={check.id}
                    className="p-4 rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]/90 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {formatStatusIcon(check.status)}
                          <h4 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {check.label}
                          </h4>
                        </div>
                        <span className="font-mono text-[10px] uppercase text-zinc-500 dark:text-zinc-400">
                          {check.category} · {check.status}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                        {check.detail}
                      </p>
                    </div>

                    {check.autoFixable && check.actionId && onRunRepairActions && (
                      <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800/80 flex justify-end">
                        <button
                          type="button"
                          disabled={isHealing}
                          onClick={() => onRunRepairActions([check.actionId!])}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                        >
                          <Wrench className="w-3 h-3" />
                          <span>Repair Now</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* Runtime & API Incident Log */}
            <section className="rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]/90 overflow-hidden">
              <div className="px-4 py-3 border-b border-zinc-200 dark:border-sky-500/20 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-display font-semibold tracking-wide text-zinc-800 dark:text-sky-200">
                  <Activity className="w-4 h-4 text-sky-500" />
                  <span>Captured Incident Log ({incidents.length})</span>
                </div>
                {incidents.length > 0 && onClearIncidents && (
                  <button
                    type="button"
                    onClick={onClearIncidents}
                    className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-red-500 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear Log</span>
                  </button>
                )}
              </div>

              {incidents.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center py-8">
                  No runtime, API, voice, or storage incidents captured.
                </p>
              ) : (
                <div className="max-h-72 overflow-y-auto overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-zinc-50 dark:bg-[#060B14] text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800 sticky top-0">
                      <tr>
                        <th className="px-4 py-2 font-medium">Time</th>
                        <th className="px-4 py-2 font-medium">Source</th>
                        <th className="px-4 py-2 font-medium">Error</th>
                        <th className="px-4 py-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                      {incidents.map((inc) => (
                        <tr key={inc.id}>
                          <td className="px-4 py-2 font-mono tabular-nums text-zinc-500 whitespace-nowrap">
                            {new Date(inc.timestamp).toLocaleTimeString('en-US', {
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                            })}
                          </td>
                          <td className="px-4 py-2 font-mono text-zinc-700 dark:text-sky-300 uppercase whitespace-nowrap">
                            {inc.source}
                          </td>
                          <td className="px-4 py-2 text-zinc-700 dark:text-zinc-300 max-w-md">
                            <div className="truncate">{inc.message}</div>
                            {inc.fixApplied && (
                              <div className="text-[11px] text-emerald-600 dark:text-emerald-400 truncate mt-0.5">
                                Fix: {inc.fixApplied}
                              </div>
                            )}
                          </td>
                          <td
                            className={`px-4 py-2 font-mono uppercase whitespace-nowrap ${
                              inc.resolved
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {inc.resolved ? 'Resolved' : 'Open'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        ) : (
          <>
            {/* Summary KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]/90">
                <div className="text-[11px] font-mono uppercase text-zinc-500 dark:text-zinc-400">
                  Allowed Policies
                </div>
                <div className="text-xl font-display font-semibold tabular-nums text-sky-600 dark:text-sky-400 mt-1">
                  {allowedCount}
                </div>
              </div>
              <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]/90">
                <div className="text-[11px] font-mono uppercase text-zinc-500 dark:text-zinc-400">
                  Ask Before Running
                </div>
                <div className="text-xl font-display font-semibold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
                  {askCount}
                </div>
              </div>
              <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]/90">
                <div className="text-[11px] font-mono uppercase text-zinc-500 dark:text-zinc-400">
                  Blocked (Deny)
                </div>
                <div className="text-xl font-display font-semibold tabular-nums text-red-600 dark:text-red-400 mt-1">
                  {deniedCount}
                </div>
              </div>
              <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]/90">
                <div className="text-[11px] font-mono uppercase text-zinc-500 dark:text-zinc-400">
                  Guarded Categories
                </div>
                <div className="text-xl font-display font-semibold tabular-nums text-zinc-900 dark:text-zinc-100 mt-1">
                  {voiceLockedCount}
                </div>
              </div>
            </div>

            {!hasOwnerVoicePrint && (
              <div className="p-3.5 rounded-xl border border-sky-500/30 bg-sky-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-zinc-700 dark:text-sky-200">
                  <ShieldCheck className="w-4 h-4 text-sky-500 shrink-0" />
                  <span>
                    Enroll your Owner Voiceprint in Live Voice to combine biometric speaker locking with guarded system policies.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onOpenVoiceSetup}
                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-medium whitespace-nowrap shrink-0"
                >
                  Open Voice Lock
                </button>
              </div>
            )}

            {/* Policy Sections */}
            {renderSection(
              'Hardware Sensors',
              'Browser and physical sensor permissions enforced across Vision, Voice, Navigation, and BLE pairing.',
              'hardware'
            )}

            {renderSection(
              'Personal Data & Connected Bridges',
              'Controls access to saved phone contacts, Google Workspace services, and smart home IoT hubs.',
              'data'
            )}

            {renderSection(
              'Internal App Governance',
              'Controls whether Jarvis can autonomously change app views, themes, connected apps, or security policies.',
              'system'
            )}

            {/* Audit Log */}
            <section className="rounded-xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B]/90 hud-corners overflow-hidden">
              <div className="px-4 py-3 border-b border-zinc-200 dark:border-sky-500/20 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-display font-semibold tracking-wide text-zinc-800 dark:text-sky-200">
                  <Activity className="w-4 h-4 text-sky-500" />
                  <span>Access &amp; Control Audit Log ({auditLog.length})</span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 text-xs">
                    {(['all', 'allowed', 'prompted', 'blocked'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setAuditFilter(f)}
                        className={`px-2 py-1 rounded capitalize transition-colors ${
                          auditFilter === f
                            ? 'bg-sky-600 text-white'
                            : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>

                  {auditLog.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearAuditLog}
                      className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-red-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              </div>

              {filteredAudit.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center py-8">
                  No audit events recorded for this filter yet.
                </p>
              ) : (
                <div className="max-h-72 overflow-y-auto overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-zinc-50 dark:bg-[#060B14] text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800 sticky top-0">
                      <tr>
                        <th className="px-4 py-2 font-medium">Time</th>
                        <th className="px-4 py-2 font-medium">Permission</th>
                        <th className="px-4 py-2 font-medium">Action</th>
                        <th className="px-4 py-2 font-medium">Outcome</th>
                        <th className="px-4 py-2 font-medium">Detail</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                      {filteredAudit.slice(0, 80).map((entry) => (
                        <tr key={entry.id}>
                          <td className="px-4 py-2 font-mono tabular-nums text-zinc-500 whitespace-nowrap">
                            {new Date(entry.timestamp).toLocaleTimeString('en-US', {
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                            })}
                          </td>
                          <td className="px-4 py-2 font-mono text-zinc-700 dark:text-sky-300 whitespace-nowrap">
                            {entry.permissionId}
                          </td>
                          <td className="px-4 py-2 font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                            {entry.action}
                          </td>
                          <td
                            className={`px-4 py-2 font-mono uppercase whitespace-nowrap ${
                              entry.outcome === 'blocked'
                                ? 'text-red-600 dark:text-red-400'
                                : entry.outcome === 'prompted'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {entry.outcome}
                          </td>
                          <td className="px-4 py-2 text-zinc-600 dark:text-zinc-400 max-w-xs truncate">
                            {entry.detail}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
