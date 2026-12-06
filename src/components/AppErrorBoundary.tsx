import React from 'react';
import { AlertTriangle, RefreshCw, ShieldCheck, Wrench } from 'lucide-react';
import {
  markAllIncidentsResolved,
  recordJarvisIncident,
  repairStorageIntegritySync,
  sanitizeDiagnosticText,
} from '../lib/selfHeal';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  repairSummary: string | null;
}

export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      repairSummary: null,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<AppErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: sanitizeDiagnosticText(
        error?.message || 'Unexpected rendering error occurred.',
        280
      ),
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    recordJarvisIncident({
      source: 'render',
      message: error?.message || 'React render crash',
      detail: info?.componentStack
        ? info.componentStack.split('\n').slice(0, 3).join(' ').trim()
        : undefined,
    });
  }

  private handleAutoRepairAndRecover = () => {
    const res = repairStorageIntegritySync();
    const summary =
      res.actionsTaken.length > 0
        ? res.actionsTaken.join('; ')
        : 'Verified storage & cleared stuck state.';
    markAllIncidentsResolved(summary);
    this.setState({
      hasError: false,
      errorMessage: '',
      repairSummary: summary,
    });
  };

  private handleRepairAndReload = () => {
    const res = repairStorageIntegritySync();
    markAllIncidentsResolved(
      res.actionsTaken.join('; ') || 'Recovered storage before reload.'
    );
    window.location.reload();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#060B14] text-zinc-100 flex items-center justify-center p-6">
        <div className="w-full max-w-lg rounded-2xl border border-sky-500/25 bg-[#09101B] p-6 space-y-5 shadow-2xl">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-semibold text-sky-100">
                Jarvis Self-Heal Recovery Mode
              </h1>
              <p className="text-xs text-zinc-400 mt-1">
                A UI component encountered a runtime malfunction. Your saved memories, tasks, notes, and contacts remain preserved.
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#05080F] border border-zinc-800 text-xs font-mono text-amber-300 break-words">
            {this.state.errorMessage || 'Unknown rendering error'}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={this.handleAutoRepairAndRecover}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium whitespace-nowrap transition-colors"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Auto-Repair &amp; Recover</span>
            </button>
            <button
              type="button"
              onClick={this.handleRepairAndReload}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-zinc-700 hover:bg-zinc-800 text-zinc-200 text-xs font-medium whitespace-nowrap transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Repair &amp; Reload App</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-zinc-500 pt-2 border-t border-zinc-800/80">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span>
              Only corrupted cache/stream flags are repaired; personal memories &amp; tasks are protected.
            </span>
          </div>
        </div>
      </div>
    );
  }
}
