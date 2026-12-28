import React, { useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Copy,
  FileText,
  Languages,
  Loader2,
  Mic,
  MicOff,
  Upload,
  Volume2,
} from 'lucide-react';
import { apiFetch } from '../lib/apiBase';

interface DocsTranslatorViewProps {
  onSpeakText: (text: string) => void;
}

const LANGUAGES = [
  'Auto',
  'Hindi',
  'English',
  'Hinglish',
  'Urdu',
  'Bengali',
  'Tamil',
  'Marathi',
  'Gujarati',
  'Punjabi',
  'Arabic',
];

export function DocsTranslatorView({ onSpeakText }: DocsTranslatorViewProps) {
  const [activeTab, setActiveTab] = useState<'docs' | 'translate'>('docs');

  // Document reader state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [docFile, setDocFile] = useState<{
    name: string;
    mimeType: string;
    dataBase64: string;
    size: number;
  } | null>(null);
  const [docQuestion, setDocQuestion] = useState('');
  const [docAnswer, setDocAnswer] = useState('');
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);

  // Translator state
  const [sourceLang, setSourceLang] = useState('Auto');
  const [targetLang, setTargetLang] = useState('Hindi');
  const [inputText, setInputText] = useState('');
  const [translation, setTranslation] = useState('');
  const [transliteration, setTransliteration] = useState('');
  const [transLoading, setTransLoading] = useState(false);
  const [transError, setTransError] = useState<string | null>(null);
  const [copiedFlag, setCopiedFlag] = useState<'doc' | 'trans' | null>(null);
  const [micActive, setMicActive] = useState(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const handleFilePick = (file: File | undefined) => {
    if (!file) return;
    setDocError(null);
    if (file.size > 10 * 1024 * 1024) {
      setDocError('File size must be 10 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.slice(result.indexOf(',') + 1) : result;
      setDocFile({
        name: file.name,
        mimeType: file.type || (file.name.endsWith('.csv') ? 'text/csv' : file.name.endsWith('.txt') ? 'text/plain' : 'application/pdf'),
        dataBase64: base64,
        size: file.size,
      });
      setDocAnswer('');
    };
    reader.onerror = () => setDocError('Could not read the selected file.');
    reader.readAsDataURL(file);
  };

  const handleAnalyzeDoc = async () => {
    if (!docFile) return;
    setDocLoading(true);
    setDocError(null);
    try {
      const res = await apiFetch('/api/document/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: docFile.name,
          mimeType: docFile.mimeType,
          dataBase64: docFile.dataBase64,
          question: docQuestion.trim(),
        }),
      });
      const data = (await res.json()) as { answer?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Document analysis failed.');
      }
      setDocAnswer(data.answer || 'No summary generated.');
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Analysis failed.');
    } finally {
      setDocLoading(false);
    }
  };

  const handleTranslate = async () => {
    if (!inputText.trim()) return;
    setTransLoading(true);
    setTransError(null);
    try {
      const res = await apiFetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: inputText.trim(),
          sourceLang,
          targetLang,
        }),
      });
      const data = (await res.json()) as {
        translation?: string;
        transliteration?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Translation failed.');
      }
      setTranslation(data.translation || '');
      setTransliteration(data.transliteration || '');
    } catch (err) {
      setTransError(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setTransLoading(false);
    }
  };

  const handleSwapLangs = () => {
    if (sourceLang === 'Auto') {
      setSourceLang(targetLang);
      setTargetLang('English');
    } else {
      const prevSrc = sourceLang;
      setSourceLang(targetLang);
      setTargetLang(prevSrc);
    }
    if (translation) {
      setInputText(translation);
      setTranslation('');
      setTransliteration('');
    }
  };

  const handleToggleMic = () => {
    if (micActive) {
      recognitionRef.current?.stop();
      setMicActive(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
        onend: () => void;
        onerror: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
        onend: () => void;
        onerror: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      setTransError('Voice dictation is unavailable in this browser.');
      return;
    }
    const rec = new Ctor();
    rec.lang = sourceLang === 'Hindi' ? 'hi-IN' : 'en-IN';
    rec.interimResults = false;
    rec.onresult = (e) => {
      const txt = e.results?.[0]?.[0]?.transcript || '';
      if (txt) {
        setInputText((prev) => (prev ? `${prev} ${txt}` : txt));
      }
    };
    rec.onend = () => setMicActive(false);
    rec.onerror = () => setMicActive(false);
    recognitionRef.current = rec;
    setMicActive(true);
    try {
      rec.start();
    } catch {
      setMicActive(false);
    }
  };

  const copyText = (text: string, which: 'doc' | 'trans') => {
    if (!text) return;
    void navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedFlag(which);
    window.setTimeout(() => setCopiedFlag(null), 1500);
  };

  return (
    <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 space-y-4">
      <div className="flex items-center gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 max-w-md mx-auto">
        <button
          type="button"
          onClick={() => setActiveTab('docs')}
          className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-display font-medium ${
            activeTab === 'docs'
              ? 'bg-white dark:bg-sky-500/20 text-sky-700 dark:text-sky-200 border border-zinc-200 dark:border-sky-400/40'
              : 'text-zinc-600 dark:text-zinc-400'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          PDF / Bill Reader
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('translate')}
          className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-display font-medium ${
            activeTab === 'translate'
              ? 'bg-white dark:bg-sky-500/20 text-sky-700 dark:text-sky-200 border border-zinc-200 dark:border-sky-400/40'
              : 'text-zinc-600 dark:text-zinc-400'
          }`}
        >
          <Languages className="w-3.5 h-3.5" />
          Live Translator
        </button>
      </div>

      <div className="max-w-3xl mx-auto">
        {activeTab === 'docs' ? (
          <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 space-y-4">
            <div className="space-y-1">
              <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100">
                Document, PDF & Bill Analyzer
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Upload PDF, TXT, CSV ya bill/document photo (max 10 MB) aur summary ya koi bhi sawal puchhein.
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.csv,image/png,image/jpeg,image/webp"
              onChange={(e) => handleFilePick(e.target.files?.[0])}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full p-5 rounded-xl border-2 border-dashed border-zinc-300 dark:border-sky-500/35 hover:border-sky-500 bg-zinc-50 dark:bg-[#060B14] flex flex-col items-center gap-1.5 text-center transition-colors"
            >
              <Upload className="w-5 h-5 text-sky-500" />
              <span className="text-sm font-medium text-zinc-800 dark:text-sky-100">
                {docFile ? docFile.name : 'Choose PDF, TXT, CSV or Image'}
              </span>
              {docFile && (
                <span className="text-[11px] text-zinc-500">
                  {(docFile.size / 1024).toFixed(1)} KB · Tap to replace
                </span>
              )}
            </button>

            <div className="flex gap-2">
              <input
                type="text"
                value={docQuestion}
                onChange={(e) => setDocQuestion(e.target.value)}
                placeholder="Optional question (e.g. Total bill amount kitna hai?)"
                className="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
              />
              <button
                type="button"
                onClick={() => void handleAnalyzeDoc()}
                disabled={!docFile || docLoading}
                className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-60"
              >
                {docLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Analyze
              </button>
            </div>

            {docError && (
              <p className="text-xs text-red-500">{docError}</p>
            )}

            {docAnswer && (
              <div className="p-4 rounded-xl bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/20 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-wider font-display text-sky-600 dark:text-sky-300">
                    Summary & Answer
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copyText(docAnswer, 'doc')}
                      className="text-xs text-zinc-600 dark:text-sky-200 flex items-center gap-1"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedFlag === 'doc' ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSpeakText(docAnswer)}
                      className="text-xs text-sky-600 dark:text-sky-300 flex items-center gap-1"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Speak
                    </button>
                  </div>
                </div>
                <p className="text-sm text-zinc-800 dark:text-sky-100 whitespace-pre-wrap leading-relaxed">
                  {docAnswer}
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={sourceLang}
                onChange={(e) => setSourceLang(e.target.value)}
                className="flex-1 min-w-[120px] px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleSwapLangs}
                className="p-2 rounded-lg border border-zinc-200 dark:border-sky-500/25 text-zinc-700 dark:text-sky-200 hover:border-sky-400"
                aria-label="Swap languages"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
              <select
                value={targetLang}
                onChange={(e) => setTargetLang(e.target.value)}
                className="flex-1 min-w-[120px] px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
              >
                {LANGUAGES.filter((l) => l !== 'Auto').map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative">
              <textarea
                rows={4}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Type ya mic se bolo..."
                className="w-full p-3 text-sm rounded-xl bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100 focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleToggleMic}
                className={`px-3 py-2 rounded-lg border text-xs font-medium flex items-center gap-1.5 ${
                  micActive
                    ? 'bg-red-500/15 border-red-400 text-red-600 dark:text-red-300'
                    : 'border-zinc-200 dark:border-sky-500/25 text-zinc-700 dark:text-sky-200'
                }`}
              >
                {micActive ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {micActive ? 'Stop Mic' : 'Speak'}
              </button>
              <button
                type="button"
                onClick={() => void handleTranslate()}
                disabled={!inputText.trim() || transLoading}
                className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-60"
              >
                {transLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Translate
              </button>
            </div>

            {transError && <p className="text-xs text-red-500">{transError}</p>}

            {translation && (
              <div className="p-4 rounded-xl bg-sky-500/5 dark:bg-sky-500/10 border border-sky-500/25 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-wider font-display text-sky-600 dark:text-sky-300">
                    {targetLang} Translation
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copyText(translation, 'trans')}
                      className="text-xs text-zinc-600 dark:text-sky-200 flex items-center gap-1"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedFlag === 'trans' ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSpeakText(translation)}
                      className="text-xs text-sky-600 dark:text-sky-300 flex items-center gap-1"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Speak
                    </button>
                  </div>
                </div>
                <p className="text-base text-zinc-900 dark:text-sky-100 whitespace-pre-wrap">
                  {translation}
                </p>
                {transliteration && (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 italic">
                    {transliteration}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
