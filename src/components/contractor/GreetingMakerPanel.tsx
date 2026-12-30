import React, { useEffect, useRef, useState } from 'react';
import { Download, Sparkles } from 'lucide-react';
import type { ContractorBusinessProfile } from '../../types/assistant';

interface GreetingMakerPanelProps {
  businessProfile: ContractorBusinessProfile;
}

const TEMPLATES = [
  {
    id: 'eid',
    label: 'Eid Mubarak',
    emoji: '🌙',
    title: 'Eid Mubarak!',
    body: 'Aapko aur aapke poore parivar ko dher saari khushiyan aur barkat mubarak ho.',
    bg1: '#042F2E',
    bg2: '#0F766E',
    accent: '#FBBF24',
  },
  {
    id: 'diwali',
    label: 'Diwali',
    emoji: '🪔',
    title: 'Shubh Deepavali!',
    body: 'Is Diwali aapke ghar me sukh, samriddhi aur khushiyon ki roshni sada bani rahe.',
    bg1: '#3B0764',
    bg2: '#7E22CE',
    accent: '#FDE047',
  },
  {
    id: 'handover',
    label: 'Site Handover',
    emoji: '🏠',
    title: 'Congratulations!',
    body: 'Naye sapnon ke ghar ke safar ke liye dher saari shubhkamnayein. Thank you for trusting us!',
    bg1: '#0C1426',
    bg2: '#1E3A5F',
    accent: '#38BDF8',
  },
  {
    id: 'jummah',
    label: 'Jummah',
    emoji: '✨',
    title: 'Jummah Mubarak',
    body: 'Allah aapke ghar aur karobar me sukoon, sehat aur barkat ata farmaye.',
    bg1: '#052E16',
    bg2: '#166534',
    accent: '#FDE68A',
  },
  {
    id: 'newyear',
    label: 'New Year',
    emoji: '🎉',
    title: 'Happy New Year!',
    body: 'Naya saal aapke liye kamyabi, khushhali aur naye aashiyane ki khushi lekar aaye.',
    bg1: '#171717',
    bg2: '#27272A',
    accent: '#F59E0B',
  },
  {
    id: 'birthday',
    label: 'Birthday',
    emoji: '🎂',
    title: 'Happy Birthday!',
    body: 'Janmdin ki dher saari badhai — aapka har din khushiyon aur sehat se bhara rahe.',
    bg1: '#4C0519',
    bg2: '#9F1239',
    accent: '#FDA4AF',
  },
];

export function GreetingMakerPanel({ businessProfile }: GreetingMakerPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tplId, setTplId] = useState('eid');
  const tpl = TEMPLATES.find((t) => t.id === tplId) || TEMPLATES[0];

  const [headline, setHeadline] = useState(tpl.title);
  const [message, setMessage] = useState(tpl.body);
  const [clientName, setClientName] = useState('');

  const selectTemplate = (id: string) => {
    const next = TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];
    setTplId(id);
    setHeadline(next.title);
    setMessage(next.body);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1080;
    const H = 1080;
    canvas.width = W;
    canvas.height = H;

    // Background gradient
    const grad = ctx.createRadialGradient(W / 2, H * 0.35, 80, W / 2, H / 2, W * 0.78);
    grad.addColorStop(0, tpl.bg2);
    grad.addColorStop(1, tpl.bg1);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Ornate double border
    ctx.strokeStyle = tpl.accent + '88';
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 48, W - 96, H - 96);
    ctx.strokeStyle = tpl.accent + '44';
    ctx.lineWidth = 2;
    ctx.strokeRect(66, 66, W - 132, H - 132);

    ctx.textAlign = 'center';

    // Top Emoji Emblem
    ctx.font = '120px system-ui, sans-serif';
    ctx.fillText(tpl.emoji, W / 2, 270);

    // Headline
    ctx.fillStyle = tpl.accent;
    ctx.font = 'bold 78px system-ui, -apple-system, sans-serif';
    ctx.fillText(headline.trim() || tpl.title, W / 2, 410);

    // Optional Client Greeting
    let bodyY = 500;
    if (clientName.trim()) {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 38px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Dear ${clientName.trim()},`, W / 2, 490);
      bodyY = 560;
    }

    // Wrapped Message
    ctx.fillStyle = '#F1F5F9';
    ctx.font = '400 36px system-ui, -apple-system, sans-serif';
    const words = (message.trim() || tpl.body).split(/\s+/);
    let line = '';
    const maxW = W - 220;
    let y = bodyY;
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, W / 2, y);
        line = w;
        y += 52;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, W / 2, y);

    // Divider
    ctx.fillStyle = tpl.accent;
    ctx.fillRect(W / 2 - 90, 810, 180, 4);

    // Brand Footer
    ctx.fillStyle = tpl.accent;
    ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
    ctx.fillText(businessProfile.companyName || 'Rehan Interiors', W / 2, 885);

    ctx.fillStyle = '#E2E8F0';
    ctx.font = '600 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `${businessProfile.ownerName || 'Rehan'}  ·  📞 ${businessProfile.phone || '8738647315'}`,
      W / 2,
      938
    );

    ctx.textAlign = 'left';
  }, [tpl, headline, message, clientName, businessProfile]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `rehan-interiors-${tpl.id}-greeting.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="p-4 rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-sky-100 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-sky-500" />
            <span>Festival &amp; Client Greeting Poster Maker</span>
          </h3>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            WhatsApp status ya client wishes poster automatic Rehan Interiors branding ke saath.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download Poster</span>
        </button>
      </div>

      {/* Template Pills */}
      <div className="flex flex-wrap gap-1.5">
        {TEMPLATES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => selectTemplate(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              tplId === t.id
                ? 'bg-sky-600 text-white border-sky-600'
                : 'bg-zinc-50 dark:bg-[#060C16] border-zinc-200 dark:border-sky-500/20 text-zinc-700 dark:text-zinc-200'
            }`}
          >
            {t.emoji} {t.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
        <div className="rounded-xl overflow-hidden border border-zinc-300 dark:border-sky-500/25 shadow-lg bg-zinc-950 max-w-[340px] mx-auto w-full">
          <canvas ref={canvasRef} className="w-full h-auto block" />
        </div>

        <div className="space-y-2.5 text-xs">
          <input
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            placeholder="Client / Dost ka naam (optional)"
            className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
          />
          <input
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="Headline"
            className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
          />
          <textarea
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Greeting message..."
            className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100 resize-none"
          />
        </div>
      </div>
    </div>
  );
}
