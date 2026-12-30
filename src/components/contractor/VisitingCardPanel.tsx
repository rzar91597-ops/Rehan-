import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Download, QrCode, Share2 } from 'lucide-react';
import type { ContractorBusinessProfile } from '../../types/assistant';

interface VisitingCardPanelProps {
  businessProfile: ContractorBusinessProfile;
}

type CardPaletteId = 'obsidian_gold' | 'royal_navy' | 'emerald_luxe' | 'ivory_gold';

const CARD_PALETTES: Array<{
  id: CardPaletteId;
  label: string;
  bg1: string;
  bg2: string;
  accent: string;
  text: string;
  subText: string;
}> = [
  {
    id: 'obsidian_gold',
    label: 'Black & Gold',
    bg1: '#0B0F17',
    bg2: '#1B1F2A',
    accent: '#F59E0B',
    text: '#FFFFFF',
    subText: '#CBD5E1',
  },
  {
    id: 'royal_navy',
    label: 'Navy & Cyan',
    bg1: '#061326',
    bg2: '#0F294A',
    accent: '#38BDF8',
    text: '#FFFFFF',
    subText: '#BAE6FD',
  },
  {
    id: 'emerald_luxe',
    label: 'Emerald & Gold',
    bg1: '#04221C',
    bg2: '#0B3B31',
    accent: '#FBBF24',
    text: '#FFFFFF',
    subText: '#A7F3D0',
  },
  {
    id: 'ivory_gold',
    label: 'Ivory Classic',
    bg1: '#FAF7F0',
    bg2: '#ECE4D3',
    accent: '#B45309',
    text: '#1C1917',
    subText: '#57534E',
  },
];

export function VisitingCardPanel({ businessProfile }: VisitingCardPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [company, setCompany] = useState(
    businessProfile.companyName || 'Rehan Interiors'
  );
  const [ownerName, setOwnerName] = useState(businessProfile.ownerName || 'Rehan');
  const [phone, setPhone] = useState(businessProfile.phone || '8738647315');
  const [tagline, setTagline] = useState('Complete Interior, Modular Kitchen & False Ceiling');
  const [address, setAddress] = useState(
    businessProfile.address || 'Residential & Commercial Interior Experts'
  );
  const [paletteId, setPaletteId] = useState<CardPaletteId>('obsidian_gold');

  const palette =
    CARD_PALETTES.find((p) => p.id === paletteId) || CARD_PALETTES[0];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1050;
    const H = 600;
    canvas.width = W;
    canvas.height = H;

    let cancelled = false;

    const draw = async () => {
      // Background gradient
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, palette.bg1);
      grad.addColorStop(1, palette.bg2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Decorative accent stripe
      ctx.fillStyle = palette.accent;
      ctx.fillRect(0, 0, 18, H);
      ctx.fillRect(60, 178, 120, 4);

      // Subtle architectural grid lines
      ctx.strokeStyle = palette.accent + '22';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(36, 36, W - 72, H - 72);

      // Company Title
      ctx.fillStyle = palette.accent;
      ctx.font = 'bold 54px system-ui, -apple-system, sans-serif';
      ctx.fillText(company.trim() || 'Rehan Interiors', 64, 130);

      // Tagline
      ctx.fillStyle = palette.subText;
      ctx.font = '500 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(tagline.trim().slice(0, 56), 64, 224);

      // Owner Name & Role
      ctx.fillStyle = palette.text;
      ctx.font = 'bold 38px system-ui, -apple-system, sans-serif';
      ctx.fillText(ownerName.trim() || 'Rehan', 64, 340);

      ctx.fillStyle = palette.accent;
      ctx.font = '600 20px system-ui, -apple-system, sans-serif';
      ctx.fillText('FOUNDER & INTERIOR CONTRACTOR', 64, 376);

      // Contact info
      ctx.fillStyle = palette.text;
      ctx.font = 'bold 30px monospace';
      ctx.fillText(`📞  ${phone.trim() || '8738647315'}`, 64, 462);

      ctx.fillStyle = palette.subText;
      ctx.font = '400 20px system-ui, -apple-system, sans-serif';
      ctx.fillText(address.trim().slice(0, 54), 64, 512);

      // Real vCard QR Code
      const vcard = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `FN:${ownerName.trim() || 'Rehan'} - ${company.trim() || 'Rehan Interiors'}`,
        `ORG:${company.trim() || 'Rehan Interiors'}`,
        `TEL;TYPE=CELL:${phone.trim() || '8738647315'}`,
        `NOTE:${tagline.trim()}`,
        'END:VCARD',
      ].join('\n');

      try {
        const qrDataUrl = await QRCode.toDataURL(vcard, {
          width: 240,
          margin: 1,
          color: { dark: '#0B0F17', light: '#FFFFFF' },
        });
        if (cancelled) return;
        const img = new Image();
        img.onload = () => {
          if (cancelled) return;
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.roundRect(744, 170, 240, 240, 18);
          ctx.fill();
          ctx.drawImage(img, 756, 182, 216, 216);

          ctx.fillStyle = palette.subText;
          ctx.font = '600 16px system-ui, -apple-system, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('Scan to Save Contact', 864, 444);
          ctx.textAlign = 'left';
        };
        img.src = qrDataUrl;
      } catch {
        // Skip QR if generation fails
      }
    };

    void draw();
    return () => {
      cancelled = true;
    };
  }, [company, ownerName, phone, tagline, address, palette]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `${company.trim().replace(/\s+/g, '-').toLowerCase() || 'rehan-interiors'}-qr-card.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handleShare = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
      if (blob && navigator.canShare && navigator.canShare({ files: [new File([blob], 'card.png', { type: 'image/png' })] })) {
        await navigator.share({
          title: `${company} — Digital Visiting Card`,
          text: `${ownerName} | ${company} | ${phone}`,
          files: [new File([blob], 'rehan-interiors-card.png', { type: 'image/png' })],
        });
        return;
      }
    } catch {
      // Fallback to download
    }
    handleDownload();
  };

  return (
    <div className="p-4 rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-sky-100 flex items-center gap-2">
            <QrCode className="w-4 h-4 text-amber-500" />
            <span>Digital QR Visiting Card</span>
          </h3>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Client camera se QR scan karte hi aapka number seedha phone contacts me save ho jayega.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleShare()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300 text-xs font-medium"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PNG</span>
          </button>
        </div>
      </div>

      {/* Live Preview Canvas */}
      <div className="rounded-xl overflow-hidden border border-zinc-300 dark:border-sky-500/25 shadow-lg bg-zinc-950">
        <canvas ref={canvasRef} className="w-full h-auto block" />
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <input
          value={company}
          onChange={(e) => setCompany(e.target.value)}
          placeholder="Company Name"
          className="px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
        />
        <input
          value={ownerName}
          onChange={(e) => setOwnerName(e.target.value)}
          placeholder="Owner Name"
          className="px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
        />
        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="Phone Number"
          className="px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
        />
        <input
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="City / Address"
          className="px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
        />
        <input
          value={tagline}
          onChange={(e) => setTagline(e.target.value)}
          placeholder="Services / Tagline"
          className="sm:col-span-2 px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {CARD_PALETTES.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPaletteId(p.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              paletteId === p.id
                ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}
