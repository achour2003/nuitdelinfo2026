import type { ReactNode } from 'react';

const paths: Record<string, ReactNode> = {
  hourglass: <><path d="M5 3h14M5 21h14M7 3v3c0 3 3 4 5 6-2 2-5 3-5 6v3m10-18v3c0 3-3 4-5 6 2 2 5 3 5 6v3"/><path d="M9 6h6l-3 3zM9 18l3-3 3 3z" fill="currentColor"/></>,
  play: <path d="m8 4 12 8-12 8z" fill="currentColor" strokeLinejoin="round"/>,
  clock: <><circle cx="12" cy="12" r="8.5"/><path d="M12 6v6l4 2"/></>,
  map: <><path d="m2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15m6-12v15"/></>,
  cube: <><path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/></>,
  gamepad: <><path d="M7 6h10c3 0 4 4 5 10 0 3-2 4-4 2l-3-3H9l-3 3c-2 2-4 1-4-2 1-6 2-10 5-10Z"/><path d="M5 10h6m-3-3v6m8-3h.1m3 2h.1"/></>,
  robot: <><rect x="3" y="7" width="18" height="13" rx="5"/><path d="M12 3v4m-5 6h2m6 0h2m-7 4h4"/></>,
  keyboard: <><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M5 9h1m3 0h1m3 0h1m3 0h1M5 12h1m3 0h1m3 0h1m3 0h1M8 16h8"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
  book: <><path d="M3 4h5c2 0 3 1 4 2 1-1 2-2 4-2h5v15h-5c-2 0-3 1-4 2-1-1-2-2-4-2H3zM12 6v15"/></>,
};

export function Icon({ name, size = 20 }: { name: keyof typeof paths; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
