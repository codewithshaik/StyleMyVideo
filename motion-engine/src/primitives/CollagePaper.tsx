import React, {useMemo} from 'react';
import {AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {hash, seeded} from './util';

export type CollageItem = {
  src: string; x: number; y: number; w: number; rot?: number;
  /** frame (relative to the scene) the item lands */
  at: number; torn?: boolean; border?: boolean; caption?: string; tape?: boolean;
};

export const PAPER_PACKS = {
  newsprint: {base: '#ece4d2', ink: '#1d1a16', accent: '#e8452c', marker: 'rgba(255, 214, 0, .75)'},
  kraft: {base: '#c9a57a', ink: '#2b1d10', accent: '#1f4e79', marker: 'rgba(255, 245, 160, .7)'},
  christmas: {base: '#f3ead8', ink: '#1e3b2a', accent: '#b3202b', marker: 'rgba(214, 170, 60, .7)'},
  night: {base: '#1c2230', ink: '#f2efe6', accent: '#ffcc33', marker: 'rgba(255, 204, 51, .5)'},
} as const;
export type PaperPack = keyof typeof PAPER_PACKS;

/** Jagged polygon for a torn paper edge, as CSS clip-path. */
const tornPath = (seed: number, depth = 0.025) => {
  const r = seeded(seed);
  const pts: string[] = [];
  const n = 26;
  for (let i = 0; i <= n; i++) pts.push(`${(i / n) * 100}% ${(r() * depth * 100).toFixed(2)}%`);
  for (let i = 0; i <= n; i++) pts.push(`${(100 - r() * depth * 100).toFixed(2)}% ${(i / n) * 100}%`);
  for (let i = n; i >= 0; i--) pts.push(`${(i / n) * 100}% ${(100 - r() * depth * 100).toFixed(2)}%`);
  for (let i = n; i >= 0; i--) pts.push(`${(r() * depth * 100).toFixed(2)}% ${(i / n) * 100}%`);
  return `polygon(${pts.join(',')})`;
};

/**
 * Paper-grain background + torn photo cutouts that land on a stop-motion clock
 * (12 fps steps), blended with multiply so ink and photos sit "in" the paper.
 */
export const CollagePaper: React.FC<{pack?: PaperPack; items?: CollageItem[]; stopMotion?: number; grain?: number; children?: React.ReactNode}> = ({pack = 'newsprint', items = [], stopMotion = 12, grain = 0.35, children}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const step = Math.max(1, Math.round(fps / stopMotion));
  const f = Math.floor(frame / step) * step; // stepped time = paper animation feel
  const p = PAPER_PACKS[pack];
  const jitter = seeded(f + 11);
  const min = Math.min(width, height);
  return (
    <AbsoluteFill style={{background: p.base, overflow: 'hidden'}}>
      <PaperGrain seed={Math.floor(f / step) % 3} opacity={grain} />
      {items.map((it, i) => {
        const s = spring({frame: f - it.at, fps, config: {damping: 13, stiffness: 140}});
        if (f < it.at) return null;
        const r = (it.rot ?? 0) + interpolate(s, [0, 1], [-14, 0]) + (jitter() - 0.5) * 0.6;
        const y = interpolate(s, [0, 1], [-0.25, 0]) * height;
        const w = it.w * width;
        return (
          <div key={i} style={{position: 'absolute', left: it.x * width - w / 2, top: it.y * height + y, width: w,
            transform: `rotate(${r}deg) scale(${interpolate(s, [0, 1], [1.15, 1])})`, transformOrigin: '50% 0%',
            filter: 'drop-shadow(0 10px 18px rgba(0,0,0,.35))'}}>
            <div style={{background: it.border === false ? 'transparent' : '#fbf8f1', padding: it.border === false ? 0 : min * 0.012,
              clipPath: it.torn !== false ? tornPath(hash(it.src) + i) : undefined}}>
              <Img src={staticFile(it.src)} style={{width: '100%', display: 'block', filter: 'sepia(.25) contrast(1.05) saturate(.9)', mixBlendMode: 'multiply'}} />
              {it.caption ? <div style={{fontFamily: 'Georgia, serif', fontSize: min * 0.03, color: p.ink, padding: `${min * 0.01}px 0 0`}}>{it.caption}</div> : null}
            </div>
            {it.tape !== false ? <div style={{position: 'absolute', top: -min * 0.018, left: '38%', width: '24%', height: min * 0.04,
              background: 'rgba(240, 232, 200, .75)', transform: 'rotate(-4deg)', boxShadow: '0 1px 2px rgba(0,0,0,.15)'}} /> : null}
          </div>
        );
      })}
      {children}
      <AbsoluteFill style={{background: 'radial-gradient(ellipse at center, transparent 55%, rgba(60,40,20,.28))', pointerEvents: 'none'}} />
    </AbsoluteFill>
  );
};

export const PaperGrain: React.FC<{seed?: number; opacity?: number}> = ({seed = 1, opacity = 0.35}) => {
  const id = useMemo(() => `grain${seed}`, [seed]);
  return (
    <svg width="100%" height="100%" style={{position: 'absolute', inset: 0, opacity, mixBlendMode: 'multiply'}}>
      <filter id={id}>
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" seed={seed} />
        <feColorMatrix type="saturate" values="0" />
        <feComponentTransfer><feFuncA type="linear" slope="0.6" /></feComponentTransfer>
      </filter>
      <rect width="100%" height="100%" filter={`url(#${id})`} />
    </svg>
  );
};

/** Highlighter-marker swipe behind a phrase (Vox style). */
export const MarkerText: React.FC<{text: string; pack?: PaperPack; x?: number; y?: number; size?: number; at?: number}> = ({text, pack = 'newsprint', x = 0.5, y = 0.8, size = 0.06, at = 0}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const p = PAPER_PACKS[pack];
  const s = spring({frame: frame - at, fps, config: {damping: 20}});
  const fs = Math.min(width, height) * size;
  return (
    <div style={{position: 'absolute', left: `${x * 100}%`, top: `${y * 100}%`, transform: 'translate(-50%,-50%)', maxWidth: width * 0.88,
      fontFamily: 'Georgia, "Times New Roman", serif', fontWeight: 700, fontSize: fs, lineHeight: 1.15, color: p.ink, textAlign: 'center'}}>
      <span style={{backgroundImage: `linear-gradient(${p.marker}, ${p.marker})`, backgroundRepeat: 'no-repeat',
        backgroundSize: `${s * 100}% 42%`, backgroundPosition: '0 88%', boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone', padding: '0 .15em'}}>{text}</span>
    </div>
  );
};
