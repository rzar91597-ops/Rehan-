import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  ExternalLink,
  Languages,
  Newspaper,
  RefreshCw,
  Shirt,
  Sparkles,
  Tag,
  Utensils,
  Volume2,
} from 'lucide-react';
import { apiFetch } from '../../lib/apiBase';

type SmartToolId = 'food' | 'outfit' | 'price' | 'shayari' | 'translate' | 'news';

interface NewsItem {
  title: string;
  link: string;
  pubDate: string;
  source: string;
}

interface SmartAiHubPanelProps {
  onSpeak: (text: string) => void;
}

export function SmartAiHubPanel({ onSpeak }: SmartAiHubPanelProps) {
  const [tool, setTool] = useState<SmartToolId>('food');
  const [text, setText] = useState('');
  const [extra, setExtra] = useState('');
  const [targetLang, setTargetLang] = useState('English');
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Live news state
  const [newsTopic, setNewsTopic] = useState('india');
  const [newsItems, setNewsItems] = useState<NewsItem[]>([]);
  const [newsLoading, setNewsLoading] = useState(false);

  const switchTool = (next: SmartToolId) => {
    setTool(next);
    setResult(null);
    setError(null);
    setImageBase64(null);
    setText('');
    if (next === 'outfit') setExtra('Shaadi / Party');
    else if (next === 'shayari') setExtra('Attitude');
    else setExtra('');
  };

  const fetchNews = async (topic: string) => {
    setNewsLoading(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/news?topic=${encodeURIComponent(topic)}`);
      const json = (await res.json()) as { ok: boolean; items?: NewsItem[]; error?: string };
      if (!res.ok || !json.ok) throw new Error(json.error || 'News load failed.');
      setNewsItems(json.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load news.');
    } finally {
      setNewsLoading(false);
    }
  };

  useEffect(() => {
    if (tool === 'news') {
      void fetchNews(newsTopic);
    }
  }, [tool, newsTopic]);

  const handlePhotoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setImageBase64(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const runSmartAnalysis = async () => {
    if (tool === 'news') return;
    if (tool === 'translate' && !text.trim()) return;
    if (tool === 'price' && !text.trim() && !imageBase64) return;
    if (tool === 'food' && !text.trim() && !imageBase64) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await apiFetch('/api/smart/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: tool,
          text,
          extra,
          targetLang,
          imageBase64: imageBase64 || undefined,
          mimeType: imageBase64?.match(/^data:(.*?);/)?.[1] || 'image/jpeg',
        }),
      });
      const json = (await res.json()) as { ok: boolean; result?: string; error?: string };
      if (!res.ok || !json.ok || !json.result) {
        throw new Error(json.error || 'Analysis failed.');
      }
      setResult(json.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  const TOOLS: Array<{ id: SmartToolId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'food', label: 'Food Checker', icon: Utensils },
    { id: 'outfit', label: 'Outfit Style', icon: Shirt },
    { id: 'price', label: 'Price Check', icon: Tag },
    { id: 'shayari', label: 'Shayari & Status', icon: Sparkles },
    { id: 'translate', label: 'Translator', icon: Languages },
    { id: 'news', label: '60s News Bite', icon: Newspaper },
  ];

  return (
    <div className="space-y-4">
      {/* Sub-pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {TOOLS.map((t) => {
          const Icon = t.icon;
          const active = tool === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => switchTool(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'bg-white dark:bg-[#09101B] border-zinc-200 dark:border-sky-500/20 text-zinc-700 dark:text-zinc-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Live 60s News Bite */}
      {tool === 'news' ? (
        <div className="p-4 rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'india', label: 'India' },
                { id: 'hindi', label: 'Hindi' },
                { id: 'cricket', label: 'Cricket' },
                { id: 'tech', label: 'Tech' },
                { id: 'business', label: 'Business' },
                { id: 'world', label: 'World' },
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setNewsTopic(cat.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium border ${
                    newsTopic === cat.id
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'border-zinc-200 dark:border-sky-500/20 text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              {newsItems.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onSpeak(
                      `Top ${newsTopic} headlines: ` +
                        newsItems.map((n, i) => `${i + 1}. ${n.title}`).join('. ')
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Sunao (60s)</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void fetchNews(newsTopic)}
                className="p-2 rounded-lg border border-zinc-200 dark:border-sky-500/20 text-zinc-600 dark:text-sky-300"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${newsLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {error && <div className="text-xs text-red-500">{error}</div>}
          <div className="space-y-2">
            {newsItems.map((item, idx) => (
              <a
                key={`${item.link}_${idx}`}
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start justify-between gap-3 p-3 rounded-xl border border-zinc-200/80 dark:border-sky-500/15 bg-zinc-50 dark:bg-[#060C16] hover:border-sky-500/40 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {idx + 1}. {item.title}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {item.source}
                  </div>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-sky-500 shrink-0 mt-0.5" />
              </a>
            ))}
          </div>
        </div>
      ) : (
        /* Shared AI Tool Card */
        <div className="p-4 rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] space-y-3">
          {tool === 'outfit' && (
            <div className="flex flex-wrap gap-1.5">
              {['Shaadi / Party', 'Casual Outing', 'Interview / Meeting', 'Garmi Travel', 'Eid / Festive'].map((ev) => (
                <button
                  key={ev}
                  type="button"
                  onClick={() => setExtra(ev)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium border ${
                    extra === ev
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'border-zinc-200 dark:border-sky-500/20 text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {ev}
                </button>
              ))}
            </div>
          )}

          {tool === 'shayari' && (
            <div className="flex flex-wrap gap-1.5">
              {['Attitude', 'Pyar', 'Dosti', 'Hard Work', 'Akela', 'Success', 'Funny'].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setExtra(m)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium border ${
                    extra === m
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'border-zinc-200 dark:border-sky-500/20 text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          )}

          {tool === 'translate' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-zinc-500 dark:text-zinc-400">Target Language:</span>
              {['English', 'Hindi', 'Urdu', 'Arabic', 'Punjabi', 'Marathi', 'Tamil'].map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setTargetLang(lang)}
                  className={`px-2.5 py-1 rounded-md border font-medium ${
                    targetLang === lang
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'border-zinc-200 dark:border-sky-500/20 text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
          )}

          {tool === 'price' && (
            <input
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
              placeholder="Seller kitna maang raha hai? (e.g. ₹2500)"
              className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
            />
          )}

          <textarea
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              tool === 'food'
                ? 'Khane ka naam likhein ya neeche photo daalein (e.g. 1 plate Chicken Biryani + Raita)...'
                : tool === 'outfit'
                  ? 'Apne paas ke kapde ya color preference likhein (optional)...'
                  : tool === 'price'
                    ? 'Product ka naam likhein ya photo daalein (e.g. Wireless Earbuds)...'
                    : tool === 'shayari'
                      ? 'Koi khaas topic? (optional, e.g. barish, zindagi, dost)'
                      : 'Jo bolna ya translate karna hai yahan likhein...'
            }
            className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100 resize-none"
          />

          {(tool === 'food' || tool === 'outfit' || tool === 'price') && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoPick}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300 text-xs font-medium"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{imageBase64 ? 'Photo Selected ✓' : 'Photo Upload Karein'}</span>
              </button>
              {imageBase64 && (
                <button
                  type="button"
                  onClick={() => setImageBase64(null)}
                  className="text-xs text-red-500"
                >
                  Remove Photo
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={() => void runSmartAnalysis()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold disabled:opacity-50"
          >
            <Sparkles className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>
              {loading
                ? 'Soch raha hai...'
                : tool === 'translate'
                  ? `Translate to ${targetLang}`
                  : tool === 'shayari'
                    ? 'Generate Shayari & Status'
                    : 'Analyze with Jarvis'}
            </span>
          </button>

          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-500">
              {error}
            </div>
          )}

          {result && (
            <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#060C16] border border-sky-500/25 space-y-2.5">
              <div className="text-xs text-zinc-900 dark:text-zinc-100 whitespace-pre-wrap leading-relaxed">
                {result}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-200/70 dark:border-sky-500/15">
                <button
                  type="button"
                  onClick={() => onSpeak(result)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Sunao</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-600/15 text-sky-700 dark:text-sky-300 text-[11px] font-medium"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(result)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium"
                >
                  WhatsApp Share
                </a>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
