function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildOfflineStudioPhoto(
  prompt: string,
  aspectRatio: '1:1' | '16:9' | '9:16',
  style: string
): {
  kind: 'svg';
  svgCode: string;
  title: string;
  promptUsed: string;
  width: number;
  height: number;
  aspectRatio: '1:1' | '16:9' | '9:16';
  style: string;
} {
  const dims =
    aspectRatio === '16:9'
      ? { w: 1280, h: 720 }
      : aspectRatio === '9:16'
        ? { w: 720, h: 1280 }
        : { w: 900, h: 900 };

  const palettes: Record<string, [string, string, string]> = {
    Realistic: ['#0F172A', '#1E3A8A', '#38BDF8'],
    '3D Render': ['#1E1B4B', '#6D28D9', '#22D3EE'],
    Cinematic: ['#090D16', '#991B1B', '#F59E0B'],
    Poster: ['#18181B', '#BE185D', '#FACC15'],
    Minimal: ['#0F172A', '#0F766E', '#A7F3D0'],
  };
  const [c1, c2, accent] = palettes[style] || palettes.Realistic;
  const title = prompt.trim().slice(0, 42) || 'AI Concept Art';
  const safeTitle = escapeHtml(title);
  const safeStyle = escapeHtml(style || 'Artwork');

  const svgCode = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dims.w} ${dims.h}" width="${dims.w}" height="${dims.h}">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${c1}" />
      <stop offset="60%" stop-color="${c2}" />
      <stop offset="100%" stop-color="#050911" />
    </linearGradient>
    <radialGradient id="orb" cx="50%" cy="42%" r="45%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.75" />
      <stop offset="55%" stop-color="${c2}" stop-opacity="0.25" />
      <stop offset="100%" stop-color="transparent" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="${dims.w}" height="${dims.h}" fill="url(#bg)" />
  <circle cx="${Math.round(dims.w * 0.5)}" cy="${Math.round(dims.h * 0.42)}" r="${Math.round(Math.min(dims.w, dims.h) * 0.36)}" fill="url(#orb)" />
  <circle cx="${Math.round(dims.w * 0.5)}" cy="${Math.round(dims.h * 0.42)}" r="${Math.round(Math.min(dims.w, dims.h) * 0.19)}" fill="none" stroke="${accent}" stroke-width="3" stroke-opacity="0.55" />
  <path d="M 0 ${Math.round(dims.h * 0.72)} Q ${Math.round(dims.w * 0.35)} ${Math.round(dims.h * 0.6)} ${dims.w} ${Math.round(dims.h * 0.74)} L ${dims.w} ${dims.h} L 0 ${dims.h} Z" fill="rgba(5,9,17,0.72)" />
  <rect x="${Math.round(dims.w * 0.08)}" y="${Math.round(dims.h * 0.77)}" width="${Math.round(dims.w * 0.84)}" height="${Math.round(dims.h * 0.16)}" rx="24" fill="rgba(9,16,28,0.82)" stroke="${accent}" stroke-opacity="0.4" stroke-width="2" />
  <text x="${Math.round(dims.w * 0.12)}" y="${Math.round(dims.h * 0.835)}" fill="${accent}" font-family="system-ui, sans-serif" font-size="${Math.round(Math.min(dims.w, dims.h) * 0.026)}" font-weight="700" letter-spacing="2">OFFLINE STUDIO · ${safeStyle.toUpperCase()}</text>
  <text x="${Math.round(dims.w * 0.12)}" y="${Math.round(dims.h * 0.89)}" fill="#F8FAFC" font-family="system-ui, sans-serif" font-size="${Math.round(Math.min(dims.w, dims.h) * 0.042)}" font-weight="700">${safeTitle}</text>
</svg>`;

  return {
    kind: 'svg',
    svgCode,
    title,
    promptUsed: prompt,
    width: dims.w,
    height: dims.h,
    aspectRatio,
    style,
  };
}

export function buildOfflineVideoStoryboard(
  topic: string,
  format: '9:16' | '16:9',
  style: string
): {
  title: string;
  format: '9:16' | '16:9';
  scenes: Array<{
    heading: string;
    caption: string;
    accent: string;
    bgTop: string;
    bgBottom: string;
    imageDataUrl: string | null;
  }>;
} {
  const cleanTopic = topic.trim() || 'Smart Daily Tips';
  const styleAccents: Record<string, string> = {
    Cinematic: '#F59E0B',
    Motivational: '#38BDF8',
    Tech: '#22D3EE',
    Travel: '#34D399',
  };
  const accent = styleAccents[style] || '#38BDF8';
  return {
    title: cleanTopic,
    format,
    scenes: [
      {
        heading: '1. Shuruat (Hook)',
        caption: `${cleanTopic} — aaj samjhte hain iska sabse smart aur asaan tareeka.`,
        accent,
        bgTop: '#0B1324',
        bgBottom: '#1E293B',
        imageDataUrl: null,
      },
      {
        heading: '2. Khaas Baat',
        caption: 'Sahi planning aur daily consistency se chhota step bhi bada farq lata hai.',
        accent: '#A78BFA',
        bgTop: '#160E2E',
        bgBottom: '#0F172A',
        imageDataUrl: null,
      },
      {
        heading: '3. Pro Tip',
        caption: 'Pehle simple checklist banayein, phir step-by-step action lein.',
        accent: '#34D399',
        bgTop: '#06201B',
        bgBottom: '#0B1324',
        imageDataUrl: null,
      },
      {
        heading: '4. Aakhri Sandesh',
        caption: `${cleanTopic} par aaj hi shuruat karein — save & share karna na bhulein!`,
        accent: '#FB7185',
        bgTop: '#240B1A',
        bgBottom: '#090D16',
        imageDataUrl: null,
      },
    ],
  };
}

export function buildOfflineStudioHtml(
  kind: 'website' | 'app',
  prompt: string,
  themeStyle: string
): string {
  const title = escapeHtml(prompt.trim().slice(0, 60) || (kind === 'website' ? 'Smart Business Website' : 'Jarvis Utility App'));
  const isLight = /light|minimal/i.test(themeStyle);
  const isGold = /gold|luxury/i.test(themeStyle);
  const bg = isLight ? '#F8FAFC' : '#070B14';
  const card = isLight ? '#FFFFFF' : '#0F172A';
  const text = isLight ? '#0F172A' : '#F1F5F9';
  const muted = isLight ? '#475569' : '#94A3B8';
  const accent = isGold ? '#F59E0B' : '#0EA5E9';

  if (kind === 'app') {
    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <style>
    * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 0; background: ${bg}; color: ${text}; padding: 16px; }
    .app { max-width: 440px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
    .header { background: ${card}; border: 1px solid ${accent}44; border-radius: 18px; padding: 16px; }
    .badge { display: inline-block; font-size: 11px; font-weight: 700; color: ${accent}; text-transform: uppercase; letter-spacing: 0.08em; }
    h1 { margin: 6px 0 4px; font-size: 18px; }
    p { margin: 0; color: ${muted}; font-size: 13px; }
    .card { background: ${card}; border: 1px solid ${accent}33; border-radius: 16px; padding: 14px; }
    .row { display: flex; gap: 8px; }
    input { flex: 1; padding: 10px 12px; border-radius: 10px; border: 1px solid ${accent}55; background: transparent; color: ${text}; font-size: 14px; }
    button { padding: 10px 14px; border: 0; border-radius: 10px; background: ${accent}; color: #fff; font-weight: 600; cursor: pointer; }
    ul { list-style: none; padding: 0; margin: 10px 0 0; display: flex; flex-direction: column; gap: 8px; }
    li { display: flex; justify-content: space-between; align-items: center; padding: 10px 12px; border-radius: 10px; background: ${accent}15; font-size: 13px; }
    .del { background: #ef4444; padding: 4px 9px; font-size: 11px; }
  </style>
</head>
<body>
  <div class="app">
    <div class="header">
      <span class="badge">Offline App Mode</span>
      <h1>${title}</h1>
      <p>100% offline working app — aapka data phone me save rahega.</p>
    </div>
    <div class="card">
      <div class="row">
        <input id="itemInput" placeholder="Naya item / entry likhein..." />
        <button onclick="addEntry()">Add</button>
      </div>
      <ul id="list"></ul>
    </div>
  </div>
  <script>
    const KEY = 'offline_app_' + ${JSON.stringify(title.slice(0, 24))};
    let items = JSON.parse(localStorage.getItem(KEY) || '["Sample Entry 1","Sample Entry 2"]');
    function render() {
      localStorage.setItem(KEY, JSON.stringify(items));
      document.getElementById('list').innerHTML = items.map((t, i) =>
        '<li><span>' + String(t).replace(/</g,'&lt;') + '</span><button class="del" onclick="removeItem(' + i + ')">Delete</button></li>'
      ).join('');
    }
    function addEntry() {
      const el = document.getElementById('itemInput');
      if (!el.value.trim()) return;
      items.unshift(el.value.trim());
      el.value = '';
      render();
    }
    function removeItem(i) { items.splice(i, 1); render(); }
    render();
  </script>
</body>
</html>`;
  }

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <style>
    * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 0; background: ${bg}; color: ${text}; line-height: 1.5; }
    header { padding: 20px 24px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid ${accent}33; }
    .logo { font-weight: 800; font-size: 18px; color: ${accent}; }
    .hero { max-width: 960px; margin: 0 auto; padding: 56px 24px 36px; text-align: center; }
    .pill { display: inline-block; padding: 4px 12px; border-radius: 999px; background: ${accent}22; color: ${accent}; font-size: 12px; font-weight: 700; }
    h1 { font-size: clamp(28px, 5vw, 46px); margin: 14px 0 12px; line-height: 1.15; }
    .sub { color: ${muted}; max-width: 620px; margin: 0 auto 24px; }
    .cta { display: inline-block; padding: 12px 24px; border-radius: 12px; background: ${accent}; color: #fff; text-decoration: none; font-weight: 700; border: 0; cursor: pointer; }
    .grid { max-width: 960px; margin: 0 auto; padding: 20px 24px 56px; display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; }
    .card { background: ${card}; border: 1px solid ${accent}33; border-radius: 16px; padding: 20px; }
    .card h3 { margin: 0 0 8px; font-size: 16px; }
    .card p { margin: 0; color: ${muted}; font-size: 13px; }
  </style>
</head>
<body>
  <header>
    <div class="logo">${title}</div>
    <button class="cta" onclick="document.getElementById('contactMsg').textContent='Offline preview ready — contact form online par active hoga.'">Contact Us</button>
  </header>
  <section class="hero">
    <span class="pill">Offline Template Ready</span>
    <h1>${title}</h1>
    <p class="sub">Clean, fast aur mobile-friendly website layout. Online aane par aap isse AI se aur customize bhi kar sakte hain.</p>
    <p id="contactMsg" style="color:${accent};font-size:13px;min-height:18px;margin-bottom:12px;"></p>
    <button class="cta" onclick="document.getElementById('services').scrollIntoView({behavior:'smooth'})">Explore Services</button>
  </section>
  <section id="services" class="grid">
    <div class="card"><h3>Fast & Responsive</h3><p>Mobile, tablet aur desktop par clean layout ke saath turant load hota hai.</p></div>
    <div class="card"><h3>Custom Branding</h3><p>Aapke business naam, theme aur services ke hisaab se tayar.</p></div>
    <div class="card"><h3>Direct Export</h3><p>Ise .html me download karke kisi bhi browser ya GitHub par host karein.</p></div>
  </section>
</body>
</html>`;
}
