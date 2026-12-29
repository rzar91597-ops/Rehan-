import React, { useState } from 'react';
import { EMOTION_META, type JarvisEmotionId } from '../lib/emotionEngine';

interface JarvisCoreProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  micLevel?: number;
  aiLevel?: number;
  active?: boolean;
  label?: string;
  assistantName?: string;
  emotion?: JarvisEmotionId;
  onClick?: () => void;
}

const SIZE_MAP = {
  xs: 'w-7 h-7',
  sm: 'w-9 h-9',
  md: 'w-16 h-16',
  lg: 'w-36 h-36 sm:w-40 sm:h-40',
  xl: 'w-56 h-56 sm:w-64 sm:h-64',
};

const REFERENCE_CORE_IMAGE =
  '/assets/aistudio/file_00000000360c9211a8480525559cfe49__1__decfccab.png';

const RADIAL_TICKS = Array.from({ length: 36 }, (_, idx) => idx * 10);
const WAVE_BARS = Array.from({ length: 24 }, (_, idx) => idx * 15);

function formatHudWordmark(name?: string): string {
  const clean = (name || 'Jarvis').trim().toUpperCase();
  if (!clean) return 'J.A.R.V.I.S';
  if (clean.includes('.')) return clean;
  if (clean.length <= 8) return clean.split('').join('.');
  return clean;
}

export function JarvisCore({
  size = 'lg',
  micLevel = 0,
  aiLevel = 0,
  active = false,
  label = 'J.A.R.V.I.S Core',
  assistantName,
  emotion = 'calm',
  onClick,
}: JarvisCoreProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const isUserSpeaking = micLevel > 0.05;
  const isAiSpeaking = aiLevel > 0.05;
  const intensity = Math.max(micLevel, aiLevel);
  const coreScale = 1 + intensity * 0.14;
  const isLarge = size === 'lg' || size === 'xl';

  const emotionMeta = EMOTION_META[emotion] || EMOTION_META.calm;
  const ringStroke = isUserSpeaking ? '#FBBF24' : emotionMeta.ringStroke;
  const secondaryStroke = isUserSpeaking ? '#F59E0B' : emotionMeta.secondaryStroke;
  const wordmark = formatHudWordmark(assistantName);

  const visual = (
    <div
      className={`relative w-full h-full flex items-center justify-center select-none ${
        emotion === 'laughing' && active ? 'animate-bounce' : ''
      }`}
    >
      {/* J.A.R.V.I.S Core Photo */}
      {!imgFailed && (
        <div
          className={`absolute rounded-full overflow-hidden bg-[#020A14] ${
            isLarge
              ? 'inset-2 border border-cyan-400/35'
              : 'inset-[2px] border border-cyan-400/40'
          }`}
          style={{
            boxShadow: isLarge ? emotionMeta.glowShadow : undefined,
            borderColor: emotion !== 'calm' ? ringStroke : undefined,
            transform: `scale(${1 + intensity * 0.06})`,
            transition: 'transform 120ms ease-out, box-shadow 350ms ease, border-color 350ms ease',
          }}
        >
          <img
            src={REFERENCE_CORE_IMAGE}
            alt={`${assistantName || 'J.A.R.V.I.S'} logo`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-[50%_18%] opacity-95"
          />
          {isLarge && (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle at 50% 50%, rgba(2,10,20,0) 56%, rgba(2,10,20,0.42) 84%, rgba(2,6,11,0.82) 100%)',
              }}
            />
          )}
        </div>
      )}

      {/* Animated Concentric HUD Reticle & Reactive Audio Overlay */}
      <svg
        viewBox="0 0 200 200"
        className="relative z-10 w-full h-full"
        aria-hidden={Boolean(onClick)}
        role={onClick ? undefined : 'img'}
        aria-label={onClick ? undefined : label}
      >
        <defs>
          <radialGradient id={`jarvisGlow-${size}`} cx="50%" cy="50%" r="50%">
            <stop
              offset="0%"
              stopColor={isUserSpeaking ? '#F59E0B' : '#22D3EE'}
              stopOpacity={active || intensity > 0.05 ? '0.22' : '0.1'}
            />
            <stop offset="62%" stopColor="#0891B2" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#0891B2" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="100" cy="100" r="96" fill={`url(#jarvisGlow-${size})`} />

        {/* Outer Protruding HUD Crosshairs (matching reference 45° / 90° target lines) */}
        {isLarge && (
          <g stroke={ringStroke} strokeOpacity="0.72" strokeLinecap="round">
            <line x1="100" y1="6" x2="100" y2="26" strokeWidth="1.4" />
            <line x1="100" y1="174" x2="100" y2="194" strokeWidth="1.4" />
            <line x1="6" y1="100" x2="22" y2="100" strokeWidth="1.2" />
            <line x1="178" y1="100" x2="194" y2="100" strokeWidth="1.2" />
            <line x1="158" y1="42" x2="174" y2="26" strokeWidth="1.4" />
            <line x1="42" y1="158" x2="26" y2="174" strokeWidth="1.4" />
          </g>
        )}

        {/* Outer Fine Calibration Degree Ticks */}
        {isLarge && (
          <g className="text-cyan-300/45">
            {RADIAL_TICKS.map((deg) => (
              <line
                key={deg}
                x1="100"
                y1="14"
                x2="100"
                y2={deg % 30 === 0 ? '20' : '17'}
                stroke="currentColor"
                strokeWidth={deg % 30 === 0 ? '1.3' : '0.8'}
                transform={`rotate(${deg} 100 100)`}
              />
            ))}
          </g>
        )}

        {/* Outer Crisp Cyan Orbit Ring */}
        <g
          className="jarvis-orbit-cw"
          style={{ transformOrigin: '100px 100px' }}
        >
          <circle
            cx="100"
            cy="100"
            r="83"
            fill="none"
            stroke={ringStroke}
            strokeOpacity={active || isAiSpeaking ? '0.92' : '0.68'}
            strokeWidth={isLarge ? '1.8' : '3.5'}
            strokeDasharray="110 14 48 16"
            strokeLinecap="round"
          />
          <circle
            cx="100"
            cy="100"
            r="77"
            fill="none"
            stroke={secondaryStroke}
            strokeOpacity="0.6"
            strokeWidth={isLarge ? '1.2' : '2.5'}
            strokeDasharray="3 6"
          />
        </g>

        {/* Middle Counter-Rotating Segmented Reticle Rings */}
        <g
          className="jarvis-orbit-ccw"
          style={{ transformOrigin: '100px 100px' }}
        >
          <circle
            cx="100"
            cy="100"
            r="68"
            fill="none"
            stroke={ringStroke}
            strokeOpacity={imgFailed ? '0.82' : isLarge ? '0.24' : '0.32'}
            strokeWidth={isLarge ? '1.4' : '2.2'}
            strokeDasharray="62 18 30 18"
            strokeLinecap="round"
          />
          <circle
            cx="100"
            cy="100"
            r="61"
            fill="none"
            stroke={secondaryStroke}
            strokeOpacity={imgFailed ? '0.58' : '0.16'}
            strokeWidth={isLarge ? '1.0' : '1.6'}
            strokeDasharray="44 26 22 24"
          />
        </g>

        {/* Radial Audio Pulse Bars */}
        {isLarge && (
          <g>
            {WAVE_BARS.map((deg, idx) => {
              const harmonic =
                0.35 + 0.65 * Math.abs(Math.sin((idx + 1) * 1.7 + intensity * 6));
              const barLen = 4 + intensity * 14 * harmonic;
              return (
                <line
                  key={deg}
                  x1="100"
                  y1={70 - barLen}
                  x2="100"
                  y2="70"
                  stroke={ringStroke}
                  strokeOpacity={intensity > 0.04 ? '0.9' : '0.25'}
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  transform={`rotate(${deg} 100 100)`}
                />
              );
            })}
          </g>
        )}

        {/* Inner Core Ring (scaled dynamically on voice activity) */}
        <g
          style={{
            transform: `scale(${coreScale})`,
            transformOrigin: '100px 100px',
            transition: 'transform 100ms ease-out',
          }}
        >
          <circle
            cx="100"
            cy="100"
            r={isLarge ? '54' : '42'}
            fill="none"
            stroke={ringStroke}
            strokeWidth={isLarge ? '1.2' : '2.4'}
            strokeOpacity={imgFailed ? '0.85' : isLarge ? '0.22' : '0.35'}
            strokeDasharray={isLarge ? '54 14 26 14' : undefined}
          />
          {!isLarge && imgFailed && (
            <>
              <circle
                cx="100"
                cy="100"
                r="28"
                fill={secondaryStroke}
                fillOpacity={active || intensity > 0.05 ? '0.24' : '0.14'}
                stroke={ringStroke}
                strokeWidth="2.5"
              />
              <circle
                cx="100"
                cy="100"
                r="10"
                fill={isUserSpeaking ? '#FBBF24' : '#E0F7FA'}
              />
            </>
          )}
        </g>
      </svg>

      {/* Fallback or Custom Assistant Wordmark */}
      {isLarge && (imgFailed || wordmark !== 'J.A.R.V.I.S') && (
        <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none px-4">
          <span
            className={`px-2 py-0.5 rounded bg-[#020A14]/75 font-display font-bold uppercase text-center leading-none drop-shadow-[0_0_14px_rgba(103,232,249,0.9)] ${
              size === 'xl'
                ? 'text-base sm:text-lg tracking-[0.26em]'
                : 'text-xs sm:text-sm tracking-[0.2em]'
            } ${isUserSpeaking ? 'text-amber-100' : 'text-cyan-50'}`}
          >
            {wordmark}
          </span>
        </div>
      )}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        title={label}
        className={`${SIZE_MAP[size]} relative flex items-center justify-center rounded-full cursor-pointer transition-transform hover:scale-[1.03] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400`}
      >
        {visual}
      </button>
    );
  }

  return (
    <div
      className={`${SIZE_MAP[size]} relative flex items-center justify-center shrink-0`}
    >
      {visual}
    </div>
  );
}
