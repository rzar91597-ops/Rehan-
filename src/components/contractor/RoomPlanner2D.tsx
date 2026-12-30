import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Box,
  Download,
  LayoutGrid,
  RotateCw,
  Trash2,
} from 'lucide-react';
import type { RoomFurnitureItem } from '../../types/assistant';
import { RoomViewer3D } from './RoomViewer3D';

const STORAGE_KEY = 'jarvis_room_layouts_v1';

const PRESET_ITEMS: Array<{
  kind: RoomFurnitureItem['kind'];
  label: string;
  wFt: number;
  hFt: number;
  color: string;
}> = [
  { kind: 'bed', label: 'King Bed', wFt: 6, hFt: 6.5, color: '#38bdf8' },
  { kind: 'wardrobe', label: 'Wardrobe', wFt: 6, hFt: 2, color: '#a78bfa' },
  { kind: 'sofa', label: '3-Seat Sofa', wFt: 7, hFt: 3, color: '#fbbf24' },
  { kind: 'tv', label: 'TV Unit', wFt: 6, hFt: 1.5, color: '#64748b' },
  { kind: 'table', label: 'Center Table', wFt: 3.5, hFt: 2, color: '#f59e0b' },
  { kind: 'dining', label: 'Dining Table', wFt: 5, hFt: 3, color: '#fb7185' },
  { kind: 'kitchen', label: 'Kitchen Counter', wFt: 8, hFt: 2, color: '#2dd4bf' },
  { kind: 'desk', label: 'Study Desk', wFt: 4, hFt: 2, color: '#818cf8' },
  { kind: 'door', label: 'Door', wFt: 3, hFt: 0.5, color: '#10b981' },
  { kind: 'window', label: 'Window', wFt: 4, hFt: 0.4, color: '#0ea5e9' },
];

const FLOOR_THEMES = [
  { name: 'Warm Ivory Tile', hex: '#f1ede4' },
  { name: 'Italian Marble', hex: '#e5e7eb' },
  { name: 'Wood Oak', hex: '#d6b892' },
  { name: 'Slate Dark', hex: '#1e293b' },
];

const WALL_COLORS = [
  { name: 'Sky Blueprint', hex: '#0ea5e9' },
  { name: 'Charcoal', hex: '#334155' },
  { name: 'Emerald', hex: '#10b981' },
  { name: 'Amber Gold', hex: '#d97706' },
];

interface SavedLayout {
  roomName: string;
  lenFt: number;
  widFt: number;
  floorHex: string;
  wallHex: string;
  items: RoomFurnitureItem[];
}

function loadSaved(): SavedLayout {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<SavedLayout>;
      if (Array.isArray(p.items)) {
        return {
          roomName: p.roomName || 'Master Bedroom',
          lenFt: Number(p.lenFt) || 14,
          widFt: Number(p.widFt) || 12,
          floorHex: p.floorHex || FLOOR_THEMES[0].hex,
          wallHex: p.wallHex || WALL_COLORS[0].hex,
          items: p.items,
        };
      }
    }
  } catch {
    // ignore
  }
  return {
    roomName: 'Master Bedroom',
    lenFt: 14,
    widFt: 12,
    floorHex: FLOOR_THEMES[0].hex,
    wallHex: WALL_COLORS[0].hex,
    items: [
      { id: 'def_bed', kind: 'bed', label: 'King Bed', xFt: 4, yFt: 1, wFt: 6, hFt: 6.5, rotation: 0, color: '#38bdf8' },
      { id: 'def_ward', kind: 'wardrobe', label: 'Wardrobe', xFt: 0.5, yFt: 9.5, wFt: 6, hFt: 2, rotation: 0, color: '#a78bfa' },
      { id: 'def_door', kind: 'door', label: 'Door', xFt: 10, yFt: 11.5, wFt: 3, hFt: 0.5, rotation: 0, color: '#10b981' },
    ],
  };
}

export function RoomPlanner2D() {
  const initial = loadSaved();
  const [roomName, setRoomName] = useState(initial.roomName);
  const [lenFt, setLenFt] = useState(initial.lenFt);
  const [widFt, setWidFt] = useState(initial.widFt);
  const [floorHex, setFloorHex] = useState(initial.floorHex);
  const [wallHex, setWallHex] = useState(initial.wallHex);
  const [items, setItems] = useState<RoomFurnitureItem[]>(initial.items);
  const [selectedId, setSelectedId] = useState<string | null>(initial.items[0]?.id || null);
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('3d');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);

  useEffect(() => {
    try {
      const payload: SavedLayout = { roomName, lenFt, widFt, floorHex, wallHex, items };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }, [roomName, lenFt, widFt, floorHex, wallHex, items]);

  const safeLen = Math.max(6, Math.min(40, lenFt || 14));
  const safeWid = Math.max(6, Math.min(40, widFt || 12));
  const scale = 30; // px per foot
  const svgW = safeLen * scale;
  const svgH = safeWid * scale;

  const selectedItem = items.find((i) => i.id === selectedId) || null;
  const floorSqft = Math.round(safeLen * safeWid);
  const wallPaintSqft = Math.round(2 * (safeLen + safeWid) * 10 * 0.9);
  const paintLiters = Math.max(1, Math.ceil((wallPaintSqft * 2) / 130));

  const addItem = (preset: (typeof PRESET_ITEMS)[number]) => {
    const id = `itm_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const next: RoomFurnitureItem = {
      id,
      kind: preset.kind,
      label: preset.label,
      xFt: 1,
      yFt: 1,
      wFt: Math.min(preset.wFt, safeLen - 1),
      hFt: Math.min(preset.hFt, safeWid - 1),
      rotation: 0,
      color: preset.color,
    };
    setItems((prev) => [...prev, next]);
    setSelectedId(id);
  };

  const moveSelected = (dx: number, dy: number) => {
    if (!selectedId) return;
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== selectedId) return it;
        return {
          ...it,
          xFt: Math.max(0, Math.min(safeLen - it.wFt, Math.round((it.xFt + dx) * 2) / 2)),
          yFt: Math.max(0, Math.min(safeWid - it.hFt, Math.round((it.yFt + dy) * 2) / 2)),
        };
      })
    );
  };

  const rotateSelected = () => {
    if (!selectedId) return;
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== selectedId) return it;
        const newW = Math.min(it.hFt, safeLen);
        const newH = Math.min(it.wFt, safeWid);
        return {
          ...it,
          wFt: newW,
          hFt: newH,
          xFt: Math.max(0, Math.min(safeLen - newW, it.xFt)),
          yFt: Math.max(0, Math.min(safeWid - newH, it.yFt)),
          rotation: (it.rotation + 90) % 360,
        };
      })
    );
  };

  const deleteSelected = () => {
    if (!selectedId) return;
    setItems((prev) => prev.filter((it) => it.id !== selectedId));
    setSelectedId(null);
  };

  const handlePointerDown = (e: React.PointerEvent, item: RoomFurnitureItem) => {
    e.stopPropagation();
    setSelectedId(item.id);
    draggingRef.current = {
      id: item.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: item.xFt,
      origY: item.yFt,
    };
    (e.target as Element).setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const pxToFtX = safeLen / rect.width;
    const pxToFtY = safeWid / rect.height;
    const dxFt = (e.clientX - draggingRef.current.startX) * pxToFtX;
    const dyFt = (e.clientY - draggingRef.current.startY) * pxToFtY;
    const targetId = draggingRef.current.id;
    const origX = draggingRef.current.origX;
    const origY = draggingRef.current.origY;
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== targetId) return it;
        const nx = Math.round((origX + dxFt) * 2) / 2;
        const ny = Math.round((origY + dyFt) * 2) / 2;
        return {
          ...it,
          xFt: Math.max(0, Math.min(safeLen - it.wFt, nx)),
          yFt: Math.max(0, Math.min(safeWid - it.hFt, ny)),
        };
      })
    );
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
  };

  const handleExportPng = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const svgText = serializer.serializeToString(svgRef.current);
    const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const pad = 44;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(760, svgW * 2 + pad * 2);
      canvas.height = svgH * 2 + 130;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#060B14';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#38BDF8';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(`REHAN INTERIORS · ${roomName} (${safeLen}ft × ${safeWid}ft)`, pad, 36);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '14px sans-serif';
      ctx.fillText(`Floor Area: ${floorSqft} sqft · Est. Wall Paint (2 coats): ${paintLiters} L · Mob: 8738647315`, pad, 60);

      ctx.drawImage(img, pad, 82, svgW * 2, svgH * 2);
      URL.revokeObjectURL(url);

      const a = document.createElement('a');
      a.download = `rehan-interiors-${roomName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
    };
    img.src = url;
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-sky-500/20 dark:bg-[#0B1220]/90 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-sky-100">
            <Box className="h-4 w-4 text-sky-500" />
            2D &amp; 3D Room Interior Designer
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            2D me furniture set karein ya seedha 3D me ghumakar dekhein, false ceiling &amp; lighting badlein, aur PNG export karein.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg overflow-hidden border border-slate-300 dark:border-sky-500/30">
            <button
              type="button"
              onClick={() => setViewMode('2d')}
              className={`px-3 py-1.5 text-xs font-semibold flex items-center gap-1 ${
                viewMode === '2d'
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              2D Plan
            </button>
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className={`px-3 py-1.5 text-xs font-semibold flex items-center gap-1 ${
                viewMode === '3d'
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              3D Live View
            </button>
          </div>
          {viewMode === '2d' && (
            <button
              type="button"
              onClick={handleExportPng}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Download className="h-3.5 w-3.5" />
              2D PNG
            </button>
          )}
        </div>
      </div>

      {/* Room Dimensions & Themes */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
        <label className="col-span-2 text-[11px] text-slate-500 dark:text-slate-400">
          Room Name
          <input
            type="text"
            value={roomName}
            onChange={(e) => setRoomName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </label>
        <label className="text-[11px] text-slate-500 dark:text-slate-400">
          Length (ft)
          <input
            type="number"
            min={6}
            max={40}
            value={lenFt}
            onChange={(e) => setLenFt(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </label>
        <label className="text-[11px] text-slate-500 dark:text-slate-400">
          Width (ft)
          <input
            type="number"
            min={6}
            max={40}
            value={widFt}
            onChange={(e) => setWidFt(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </label>
        <div className="col-span-2 flex flex-col justify-end text-[11px] text-slate-600 dark:text-slate-300">
          <span className="font-semibold">
            {floorSqft} sqft · ~{paintLiters} L wall paint (2 coats)
          </span>
          <div className="flex items-center gap-1.5 mt-1">
            {FLOOR_THEMES.map((f) => (
              <button
                key={f.name}
                type="button"
                title={`Floor: ${f.name}`}
                onClick={() => setFloorHex(f.hex)}
                className={`w-5 h-5 rounded-full border ${
                  floorHex === f.hex ? 'border-sky-500 ring-2 ring-sky-400/50' : 'border-slate-400/60'
                }`}
                style={{ backgroundColor: f.hex }}
              />
            ))}
            <span className="text-[10px] text-slate-400 mx-1">|</span>
            {WALL_COLORS.map((w) => (
              <button
                key={w.name}
                type="button"
                title={`Wall Accent: ${w.name}`}
                onClick={() => setWallHex(w.hex)}
                className={`w-5 h-5 rounded-md border ${
                  wallHex === w.hex ? 'border-white ring-2 ring-sky-400/60' : 'border-slate-500/40'
                }`}
                style={{ backgroundColor: w.hex }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Add Furniture palette */}
      <div className="flex flex-wrap gap-1.5">
        {PRESET_ITEMS.map((p) => (
          <button
            key={p.kind}
            type="button"
            onClick={() => addItem(p)}
            className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-sky-200 hover:border-sky-500"
          >
            + {p.label}
          </button>
        ))}
      </div>

      {viewMode === '3d' ? (
        <RoomViewer3D
          roomName={roomName}
          lenFt={safeLen}
          widFt={safeWid}
          floorHex={floorHex}
          wallHex={wallHex}
          items={items}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onMoveSelected={moveSelected}
          onRotateSelected={rotateSelected}
          onDeleteSelected={deleteSelected}
        />
      ) : (
        <>
          {/* Interactive 2D Grid */}
          <div className="overflow-auto rounded-xl border border-slate-300 dark:border-sky-500/30 bg-slate-100 dark:bg-[#060B14] p-3 flex justify-center">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full max-w-[600px] h-auto select-none touch-none rounded shadow-inner"
              style={{ backgroundColor: floorHex }}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              onClick={() => setSelectedId(null)}
            >
              {/* 1 ft grid lines */}
              {Array.from({ length: Math.floor(safeLen) + 1 }).map((_, idx) => (
                <line
                  key={`v_${idx}`}
                  x1={idx * scale}
                  y1={0}
                  x2={idx * scale}
                  y2={svgH}
                  stroke="#64748b"
                  strokeOpacity="0.22"
                  strokeWidth="1"
                />
              ))}
              {Array.from({ length: Math.floor(safeWid) + 1 }).map((_, idx) => (
                <line
                  key={`h_${idx}`}
                  x1={0}
                  y1={idx * scale}
                  x2={svgW}
                  y2={idx * scale}
                  stroke="#64748b"
                  strokeOpacity="0.22"
                  strokeWidth="1"
                />
              ))}

              {/* Outer wall frame */}
              <rect
                x="2"
                y="2"
                width={svgW - 4}
                height={svgH - 4}
                fill="none"
                stroke={wallHex}
                strokeWidth="6"
              />

              {/* Furniture items */}
              {items.map((it) => {
                const active = it.id === selectedId;
                return (
                  <g
                    key={it.id}
                    onPointerDown={(e) => handlePointerDown(e, it)}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedId(it.id);
                    }}
                    style={{ cursor: 'move' }}
                  >
                    <rect
                      x={it.xFt * scale}
                      y={it.yFt * scale}
                      width={it.wFt * scale}
                      height={it.hFt * scale}
                      rx="4"
                      fill={it.color}
                      fillOpacity="0.88"
                      stroke={active ? '#0f172a' : '#ffffff'}
                      strokeWidth={active ? 3 : 1.5}
                    />
                    <text
                      x={(it.xFt + it.wFt / 2) * scale}
                      y={(it.yFt + it.hFt / 2) * scale - 2}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill="#0f172a"
                      fontSize="11"
                      fontWeight="bold"
                    >
                      {it.label}
                    </text>
                    {it.hFt >= 1.2 && (
                      <text
                        x={(it.xFt + it.wFt / 2) * scale}
                        y={(it.yFt + it.hFt / 2) * scale + 10}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fill="#1e293b"
                        fontSize="9"
                      >
                        {it.wFt}×{it.hFt} ft
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Selected item controls */}
          {selectedItem && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 p-2.5 text-xs">
              <span className="font-semibold text-slate-900 dark:text-sky-100">
                Selected: {selectedItem.label} ({selectedItem.wFt}×{selectedItem.hFt} ft)
              </span>
              <div className="flex flex-wrap items-center gap-1">
                <button type="button" onClick={() => moveSelected(-0.5, 0)} className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700" title="Left"><ArrowLeft className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => moveSelected(0, -0.5)} className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700" title="Up"><ArrowUp className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => moveSelected(0, 0.5)} className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700" title="Down"><ArrowDown className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => moveSelected(0.5, 0)} className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700" title="Right"><ArrowRight className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={rotateSelected} className="px-2 py-1.5 rounded-lg bg-sky-600 text-white flex items-center gap-1"><RotateCw className="w-3.5 h-3.5" /> Rotate</button>
                <button type="button" onClick={deleteSelected} className="px-2 py-1.5 rounded-lg bg-rose-600 text-white flex items-center gap-1"><Trash2 className="w-3.5 h-3.5" /> Remove</button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
