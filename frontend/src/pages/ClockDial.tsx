import { useEffect, useState } from 'react';

const ROMAN = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
const YEARS = ['2006', '2016', '2026', '2036', '2046'];

/** Ornate museum clock: roman numerals, brass rings, hands that sweep through the years. */
export function ClockDial({ reducedMotion }: { reducedMotion: boolean }) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (reducedMotion) return;
    let raf = 0;
    const start = performance.now();
    const loop = (now: number) => {
      setT((now - start) / 1000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [reducedMotion]);
  const minute = reducedMotion ? 60 : (t * 24) % 360;
  const hour = reducedMotion ? 300 : (t * 2) % 360;
  const yearIdx = reducedMotion ? 4 : Math.floor(t / 2.2) % YEARS.length;

  return (
    <svg className="dial" viewBox="-200 -200 400 400" aria-hidden="true">
      <defs>
        <linearGradient id="brass" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#f6dfa4" />
          <stop offset="0.5" stopColor="#c69a4c" />
          <stop offset="1" stopColor="#7d5a26" />
        </linearGradient>
        <radialGradient id="face" cx="0.5" cy="0.45" r="0.6">
          <stop offset="0" stopColor="#18203a" />
          <stop offset="1" stopColor="#090d1a" />
        </radialGradient>
      </defs>
      <circle r="190" fill="none" stroke="url(#brass)" strokeWidth="6" />
      <circle r="178" fill="url(#face)" stroke="url(#brass)" strokeWidth="2" />
      <circle r="150" fill="none" stroke="rgba(232,201,138,0.25)" strokeWidth="1" strokeDasharray="2 6" />
      {Array.from({ length: 60 }, (_, i) => {
        const a = (i / 60) * Math.PI * 2;
        const long = i % 5 === 0;
        return (
          <line
            key={i}
            x1={Math.sin(a) * (long ? 158 : 166)}
            y1={-Math.cos(a) * (long ? 158 : 166)}
            x2={Math.sin(a) * 172}
            y2={-Math.cos(a) * 172}
            stroke={long ? '#e8c98a' : 'rgba(232,201,138,0.45)'}
            strokeWidth={long ? 3 : 1}
          />
        );
      })}
      {ROMAN.map((r, i) => {
        const a = (i / 12) * Math.PI * 2;
        return (
          <text key={r} x={Math.sin(a) * 132} y={-Math.cos(a) * 132 + 8} textAnchor="middle" className="dial__num">
            {r}
          </text>
        );
      })}
      <text y="-58" textAnchor="middle" className="dial__brand">
        TEMPORA
      </text>
      <text y="78" textAnchor="middle" className="dial__year">
        {YEARS[yearIdx]}
      </text>
      <g transform={`rotate(${hour})`}>
        <path d="M-6 10 L0 -86 L6 10 Z" fill="url(#brass)" />
      </g>
      <g transform={`rotate(${minute})`}>
        <path d="M-3.5 14 L0 -140 L3.5 14 Z" fill="#f4ead6" />
        <circle cy="-118" r="5" fill="#5ef2e0" />
      </g>
      <circle r="10" fill="url(#brass)" />
      <circle r="4" fill="#090d1a" />
    </svg>
  );
}
