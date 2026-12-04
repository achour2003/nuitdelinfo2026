import type { Mood } from './reactions';

/**
 * Tiko — an original mascot: a small hovering robot whose face is a clock
 * screen. The clock hands show its mood (no protected character involved).
 * Decorative SVG: meaning is always conveyed by text next to it.
 */
const EYES: Record<Mood, { l: string; r: string }> = {
  happy: { l: 'M30 46 q6 -7 12 0', r: 'M58 46 q6 -7 12 0' },
  proud: { l: 'M30 46 q6 -9 12 0', r: 'M58 46 q6 -9 12 0' },
  worried: { l: 'M30 42 l12 5', r: 'M70 42 l-12 5' },
  thinking: { l: 'M30 45 h12', r: 'M58 45 h12' },
  surprised: { l: 'M36 45 m-5 0 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0', r: 'M64 45 m-5 0 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0' },
  neutral: { l: 'M36 45 m-3 0 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0', r: 'M64 45 m-3 0 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0' },
};

const MOUTH: Record<Mood, string> = {
  happy: 'M40 60 q10 9 20 0',
  proud: 'M38 59 q12 12 24 0',
  worried: 'M40 64 q10 -7 20 0',
  thinking: 'M44 62 h12',
  surprised: 'M50 62 m-4 0 a4 5 0 1 0 8 0 a4 5 0 1 0 -8 0',
  neutral: 'M42 61 q8 4 16 0',
};

/** Clock hands angle per mood: a tiny "time" signature on its forehead. */
const HANDS: Record<Mood, number> = { happy: 60, proud: 0, worried: 200, thinking: 120, surprised: 330, neutral: 90 };

export function Tiko({ mood, size = 96, animated = true }: { mood: Mood; size?: number; animated?: boolean }) {
  const eyes = EYES[mood];
  const accent = mood === 'worried' ? '#f56565' : mood === 'proud' ? '#f6e05e' : '#4fd1c5';
  return (
    <svg
      className={`tiko ${animated ? 'tiko--animated' : ''} tiko--${mood}`}
      width={size}
      height={size * 1.2}
      viewBox="0 0 100 120"
      aria-hidden="true"
      focusable="false"
    >
      {/* antenna */}
      <line x1="50" y1="14" x2="50" y2="4" stroke="#a0aec0" strokeWidth="3" strokeLinecap="round" />
      <circle className="tiko__beacon" cx="50" cy="4" r="4" fill={accent} />
      {/* gear ears */}
      <circle cx="10" cy="46" r="8" fill="#2d3748" stroke="#f6ad55" strokeWidth="3" strokeDasharray="4 3" />
      <circle cx="90" cy="46" r="8" fill="#2d3748" stroke="#f6ad55" strokeWidth="3" strokeDasharray="4 3" />
      {/* head */}
      <rect x="14" y="14" width="72" height="66" rx="22" fill="#e2e8f0" stroke="#2d3748" strokeWidth="3" />
      {/* screen */}
      <rect x="22" y="22" width="56" height="50" rx="16" fill="#0e1726" />
      {/* forehead clock */}
      <g transform="translate(50 30)">
        <circle r="5" fill="none" stroke={accent} strokeWidth="1.5" opacity="0.8" />
        <line x1="0" y1="0" x2="0" y2="-4" stroke={accent} strokeWidth="1.5" transform={`rotate(${HANDS[mood]})`} />
        <line x1="0" y1="0" x2="3" y2="0" stroke={accent} strokeWidth="1.5" />
      </g>
      <g stroke={accent} strokeWidth="3.5" fill={mood === 'surprised' ? accent : 'none'} strokeLinecap="round">
        <path d={eyes.l} />
        <path d={eyes.r} />
      </g>
      <path d={MOUTH[mood]} stroke={accent} strokeWidth="3" fill="none" strokeLinecap="round" />
      {/* body */}
      <rect x="32" y="82" width="36" height="20" rx="8" fill="#cbd5e0" stroke="#2d3748" strokeWidth="3" />
      <circle cx="50" cy="92" r="4" fill="#f6ad55" />
      {/* hover jet */}
      <ellipse className="tiko__jet" cx="50" cy="112" rx="16" ry="4" fill={accent} opacity="0.45" />
    </svg>
  );
}
