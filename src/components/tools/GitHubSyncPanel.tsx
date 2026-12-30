import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Github,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  UploadCloud,
} from 'lucide-react';
import { isTrustedOAuthOrigin } from '../../lib/oauthOrigin';

export interface PendingGitHubArtifact {
  kind: 'website' | 'app';
  html: string;
  suggestedName: string;
}

interface GitHubUser {
  login: string;
  name: string;
  avatarUrl: string;
  profileUrl: string;
}

interface GitHubRepo {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  defaultBranch: string;
  isPrivate: boolean;
  htmlUrl: string;
  updatedAt: string;
  description: string;
}

interface GitHubSyncPanelProps {
  artifact?: PendingGitHubArtifact | null;
  onStatusChange?: (connected: boolean) => void;
}

function parseOwnerRepoInput(input: string): { owner: string; repo: string } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  // Support full GitHub URL or owner/repo shorthand
  const urlMatch = trimmed.match(/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git|\/.*)?$/i);
  if (urlMatch) return { owner: urlMatch[1], repo: urlMatch[2] };
  const slashMatch = trimmed.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
  if (slashMatch) return { owner: slashMatch[1], repo: slashMatch[2] };
  return null;
}

export function GitHubSyncPanel({ artifact, onStatusChange }: GitHubSyncPanelProps) {
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [connected, setConnected] = useState(false);
  const [user, setUser] = useState<GitHubUser | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [copiedCallback, setCopiedCallback] = useState(false);

  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [reposLoading, setReposLoading] = useState(false);
  const [repoSearch, setRepoSearch] = useState('');
  const [reposError, setReposError] = useState<string | null>(null);

  // Quick download by public URL or owner/repo
  const [quickRepoInput, setQuickRepoInput] = useState('');
  const [quickError, setQuickError] = useState<string | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  // Save generated Website/App to GitHub
  const [saveRepoName, setSaveRepoName] = useState('');
  const [savePrivate, setSavePrivate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<{
    repo: string;
    owner: string;
    htmlUrl: string;
    downloadUrl: string;
  } | null>(null);

  const popupRef = useRef<Window | null>(null);
  const pollRef = useRef<number | null>(null);

  const callbackUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : '/auth/callback';

  const stopPolling = () => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  useEffect(() => {
    if (artifact?.suggestedName) {
      const slug = artifact.suggestedName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 36);
      setSaveRepoName(slug || `jarvis-${artifact.kind}`);
      setSaveSuccess(null);
      setSaveError(null);
    }
  }, [artifact?.suggestedName, artifact?.kind, artifact?.html]);

  const fetchRepos = useCallback(async () => {
    setReposLoading(true);
    setReposError(null);
    try {
      const resp = await fetch('/api/github/repos', { credentials: 'include' });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Repos load nahi ho payin.');
      }
      setRepos(Array.isArray(data.repos) ? data.repos : []);
    } catch (err) {
      setReposError(err instanceof Error ? err.message : 'Repos load failed.');
    } finally {
      setReposLoading(false);
    }
  }, []);

  const refreshStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const resp = await fetch('/api/github/status', { credentials: 'include' });
      const data = await resp.json();
      const isConn = Boolean(data.connected);
      setConfigured(Boolean(data.configured));
      setConnected(isConn);
      setUser(data.user || null);
      onStatusChange?.(isConn);
      if (isConn) {
        void fetchRepos();
      } else {
        setRepos([]);
      }
    } catch {
      setConnected(false);
      onStatusChange?.(false);
    } finally {
      setLoadingStatus(false);
    }
  }, [fetchRepos, onStatusChange]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setAuthError(null);
        void refreshStatus();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setAuthError(event.data.error || 'GitHub connection cancel ya fail hua.');
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      stopPolling();
    };
  }, [refreshStatus]);

  const handleConnect = async () => {
    setAuthError(null);
    setConnecting(true);
    try {
      const resp = await fetch('/api/github/auth/url', { credentials: 'include' });
      const data = await resp.json();
      if (!resp.ok || !data.url) {
        setConfigured(!data.needsSetup);
        throw new Error(data.error || 'GitHub login URL nahi mil paya.');
      }
      const popup = window.open(data.url, 'oauth_popup', 'width=620,height=720');
      if (!popup) {
        setConnecting(false);
        setAuthError('Popup block ho gaya hai. Browser me popups allow karke dobara try karein.');
        return;
      }
      popupRef.current = popup;
      stopPolling();
      pollRef.current = window.setInterval(() => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        void refreshStatus();
      }, 500);
    } catch (err) {
      setConnecting(false);
      setAuthError(err instanceof Error ? err.message : 'GitHub connect error.');
    }
  };

  const handleDisconnect = async () => {
    try {
      await fetch('/api/github/logout', { method: 'POST', credentials: 'include' });
    } catch {
      // ignore
    }
    setConnected(false);
    setUser(null);
    setRepos([]);
    setSaveSuccess(null);
    onStatusChange?.(false);
  };

  const handleCopyCallback = async () => {
    try {
      await navigator.clipboard.writeText(callbackUrl);
      setCopiedCallback(true);
      window.setTimeout(() => setCopiedCallback(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownloadZip = async (owner: string, repo: string, ref?: string) => {
    const key = `${owner}/${repo}`;
    setDownloadingKey(key);
    setQuickError(null);
    try {
      const qs = new URLSearchParams({ owner, repo });
      if (ref) qs.set('ref', ref);
      const resp = await fetch(`/api/github/download?${qs.toString()}`, {
        credentials: 'include',
      });
      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        throw new Error(errData.error || 'ZIP download nahi ho paya.');
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${repo}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (err) {
      setQuickError(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleQuickDownload = () => {
    const parsed = parseOwnerRepoInput(quickRepoInput);
    if (!parsed) {
      setQuickError('Sahi GitHub link ya username/repo dalein (jaise: owner/repo).');
      return;
    }
    void handleDownloadZip(parsed.owner, parsed.repo);
  };

  const handleSaveArtifact = async () => {
    if (!artifact?.html || !saveRepoName.trim() || saving) return;
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      const resp = await fetch('/api/github/save', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repoName: saveRepoName.trim(),
          html: artifact.html,
          kind: artifact.kind,
          description: `Created with Jarvis AI ${artifact.kind === 'website' ? 'Website' : 'App'} Builder`,
          isPrivate: savePrivate,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'GitHub par save nahi ho paya.');
      }
      setSaveSuccess({
        repo: data.repo,
        owner: data.owner,
        htmlUrl: data.htmlUrl,
        downloadUrl: data.downloadUrl,
      });
      void fetchRepos();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const filteredRepos = repos.filter((r) => {
    const q = repoSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      r.name.toLowerCase().includes(q) ||
      r.fullName.toLowerCase().includes(q) ||
      r.description.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      {/* Connection Card */}
      <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {connected && user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.login}
                className="w-10 h-10 rounded-xl border border-sky-500/30"
              />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-zinc-900 dark:bg-sky-500/15 text-white dark:text-sky-200 flex items-center justify-center shrink-0">
                <Github className="w-5 h-5" />
              </div>
            )}
            <div>
              <h4 className="text-sm font-display font-bold text-zinc-900 dark:text-sky-100">
                {connected
                  ? `Connected: ${user?.name || user?.login || 'GitHub'}`
                  : 'GitHub Account Connect Karein'}
              </h4>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {connected
                  ? `@${user?.login || ''} — Bani hui Apps/Websites seedha GitHub par save aur .zip download karein.`
                  : 'Apna GitHub account jodein taaki Jarvis apps save kar sake aur repos .zip me download kar sake.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {loadingStatus ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Checking...
              </span>
            ) : connected ? (
              <button
                type="button"
                onClick={handleDisconnect}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300 text-xs font-semibold hover:bg-rose-500/20"
              >
                <LogOut className="w-3.5 h-3.5" />
                Disconnect
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConnect}
                disabled={connecting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-sky-500 dark:hover:bg-sky-400 text-white text-xs font-semibold shadow-sm disabled:opacity-50"
              >
                {connecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Github className="w-3.5 h-3.5" />}
                {connecting ? 'Connecting...' : 'Connect GitHub'}
              </button>
            )}
          </div>
        </div>

        {authError && (
          <div className="text-xs text-rose-600 dark:text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
            {authError}
          </div>
        )}

        {!connected && !configured && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-2 text-[11px] text-amber-800 dark:text-amber-200">
            <div className="font-semibold">One-Time GitHub OAuth Setup Required:</div>
            <p>
              GitHub Developer Settings me OAuth App banakar niche wala Callback URL dalein aur{' '}
              <code>GITHUB_CLIENT_ID</code> व <code>GITHUB_CLIENT_SECRET</code> ko AI Studio{' '}
              <strong>Settings &gt; Secrets</strong> me add karein.
            </p>
            <div className="flex items-center gap-2 bg-white/80 dark:bg-zinc-950/60 border border-amber-500/30 rounded-lg px-2.5 py-1.5">
              <code className="flex-1 text-[10px] truncate">{callbackUrl}</code>
              <button
                type="button"
                onClick={handleCopyCallback}
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 dark:text-amber-300 shrink-0"
              >
                {copiedCallback ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedCallback ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Save Latest Generated App/Website to GitHub */}
      {artifact?.html && (
        <div className="rounded-2xl border border-sky-500/30 bg-sky-500/5 dark:bg-[#0B1626] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-display font-bold text-sky-800 dark:text-sky-100 flex items-center gap-1.5">
              <UploadCloud className="w-4 h-4 text-sky-500" />
              Ready {artifact.kind === 'website' ? 'Website' : 'App'} ko GitHub par Save Karein
            </h4>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-200 font-semibold">
              index.html + README.md
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={saveRepoName}
              onChange={(e) => setSaveRepoName(e.target.value)}
              placeholder="Repo name (jaise: mera-billing-app)"
              className="flex-1 rounded-xl border border-zinc-300 dark:border-sky-500/25 bg-white dark:bg-[#09101B] px-3 py-2 text-xs text-zinc-900 dark:text-sky-100 focus:outline-none focus:border-sky-500"
            />
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-300 dark:border-sky-500/25 bg-white dark:bg-[#09101B] text-xs text-zinc-700 dark:text-zinc-200 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={savePrivate}
                onChange={(e) => setSavePrivate(e.target.checked)}
                className="accent-sky-500"
              />
              <Lock className="w-3 h-3" /> Private
            </label>
            <button
              type="button"
              onClick={handleSaveArtifact}
              disabled={!connected || saving || !saveRepoName.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-white text-xs font-semibold shrink-0"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5" />}
              {saving ? 'Saving...' : connected ? 'Save to GitHub' : 'Pehle Connect Karein'}
            </button>
          </div>

          {saveError && (
            <div className="text-xs text-rose-600 dark:text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
              {saveError}
            </div>
          )}

          {saveSuccess && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-emerald-700 dark:text-emerald-200 font-medium">
                Saved to <strong>{saveSuccess.owner}/{saveSuccess.repo}</strong>!
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={saveSuccess.downloadUrl}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white text-[11px] font-semibold"
                >
                  <Download className="w-3 h-3" /> Download .zip
                </a>
                <a
                  href={saveSuccess.htmlUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-500/40 text-emerald-700 dark:text-emerald-200 text-[11px] font-medium"
                >
                  <ExternalLink className="w-3 h-3" /> Open Repo
                </a>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Quick Download any GitHub Repo as ZIP (Works for public repos even without OAuth!) */}
      <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 space-y-2.5">
        <div className="text-xs font-display font-bold text-zinc-900 dark:text-sky-100">
          Kisi Bhi GitHub Repo ko ZIP me Download Karein
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={quickRepoInput}
            onChange={(e) => setQuickRepoInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleQuickDownload();
            }}
            placeholder="Paste GitHub URL ya owner/repo (jaise: facebook/react)"
            className="flex-1 rounded-xl border border-zinc-300 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#0D1626] px-3 py-2 text-xs text-zinc-900 dark:text-sky-100 placeholder:text-zinc-400 focus:outline-none focus:border-sky-500"
          />
          <button
            type="button"
            onClick={handleQuickDownload}
            disabled={!quickRepoInput.trim() || downloadingKey !== null}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-white text-xs font-semibold shrink-0"
          >
            {downloadingKey ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            Download ZIP
          </button>
        </div>
        {quickError && (
          <div className="text-xs text-rose-600 dark:text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
            {quickError}
          </div>
        )}
      </div>

      {/* Connected User Repositories List */}
      {connected && (
        <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-display font-bold text-zinc-900 dark:text-sky-100">
              Aapki GitHub Repositories ({repos.length})
            </h4>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={repoSearch}
                  onChange={(e) => setRepoSearch(e.target.value)}
                  placeholder="Search repo..."
                  className="pl-7 pr-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#0D1626] text-[11px] text-zinc-900 dark:text-sky-100 focus:outline-none focus:border-sky-500"
                />
              </div>
              <button
                type="button"
                onClick={() => void fetchRepos()}
                disabled={reposLoading}
                className="p-1.5 rounded-lg border border-zinc-300 dark:border-sky-500/25 text-zinc-600 dark:text-sky-200 hover:bg-sky-500/10"
                title="Refresh repos"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${reposLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {reposError && (
            <div className="text-xs text-rose-600 dark:text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
              {reposError}
            </div>
          )}

          {reposLoading && repos.length === 0 ? (
            <div className="py-6 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Repositories load ho rahi hain...
            </div>
          ) : filteredRepos.length === 0 ? (
            <div className="py-6 text-center text-xs text-zinc-400">
              Koi repository nahi mili.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
              {filteredRepos.map((repo) => {
                const key = `${repo.owner}/${repo.name}`;
                const busy = downloadingKey === key;
                return (
                  <div
                    key={repo.id}
                    className="rounded-xl border border-zinc-200 dark:border-sky-500/15 bg-zinc-50 dark:bg-[#0D1626] p-3 flex flex-col justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-display font-semibold text-zinc-900 dark:text-sky-100 truncate">
                          {repo.name}
                        </span>
                        {repo.isPrivate && (
                          <span className="inline-flex items-center gap-0.5 text-[9px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 shrink-0">
                            <Lock className="w-2.5 h-2.5" /> Private
                          </span>
                        )}
                      </div>
                      {repo.description && (
                        <p className="text-[10px] text-zinc-500 dark:text-zinc-400 line-clamp-2 mt-0.5">
                          {repo.description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[10px] text-zinc-400 truncate">
                        {repo.defaultBranch}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <a
                          href={repo.htmlUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg border border-zinc-300 dark:border-sky-500/20 text-zinc-600 dark:text-sky-200 hover:bg-sky-500/10"
                          title="Open on GitHub"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleDownloadZip(repo.owner, repo.name, repo.defaultBranch)}
                          disabled={busy}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-white text-[10px] font-semibold"
                        >
                          {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                          ZIP
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
