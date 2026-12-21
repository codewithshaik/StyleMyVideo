import React from 'react';

/** Small line-icon set drawn for the engine (24x24 viewBox, stroke = currentColor). */
export const ICONS: Record<string, React.ReactNode> = {
  bed: <><path d="M3 18V8m0 6h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5" /><circle cx="7" cy="11" r="2" /></>,
  bath: <><path d="M4 12h16v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-3zM6 12V6a2 2 0 0 1 4 0" /><path d="M7 19l-1 2m11-2 1 2" /></>,
  area: <><path d="M4 4h16v16H4z" /><path d="M4 9h5V4m6 16v-5h5" /></>,
  car: <><path d="M5 16h14l-1.5-5a2 2 0 0 0-2-1.5h-7a2 2 0 0 0-2 1.5L5 16z" /><circle cx="8" cy="17" r="1.6" /><circle cx="16" cy="17" r="1.6" /></>,
  pool: <><path d="M3 17c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0M8 14V5a2 2 0 0 1 4 0m-4 4h6m0 5V5" /></>,
  home: <><path d="M3 11l9-7 9 7v9H3z" /><path d="M10 20v-6h4v6" /></>,
  money: <><circle cx="12" cy="12" r="9" /><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2m0 8v2" /></>,
  star: <path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z" />,
  check: <path d="M4 12.5l5 5L20 6.5" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  pin: <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  bolt: <path d="M13 2L4 14h7l-1 8 9-12h-7z" />,
  chart: <><path d="M4 20V4m0 16h16" /><path d="M8 16v-4m4 4V8m4 8v-6" /></>,
  heart: <path d="M12 20s-8-4.9-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6.1-8 11-8 11z" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  play: <path d="M7 4l13 8-13 8z" />,
};

export const Icon: React.FC<{name: string; size: number; color?: string; draw?: number}> = ({name, size, color = 'currentColor', draw = 1}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"
    style={{strokeDasharray: 80, strokeDashoffset: 80 * (1 - draw)}}>
    {ICONS[name] ?? ICONS.star}
  </svg>
);
