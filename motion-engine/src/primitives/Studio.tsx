import React from 'react';
import {AbsoluteFill, Easing, Img, interpolate, OffthreadVideo, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {fontFor} from './fonts';
import {seeded} from './util';

/**
 * Studio Kinetic: the pieces of the `studio-kinetic` template (see templates/studio-kinetic/style-sheet.md).
 * The cut-out speaker on a designed stage, a light grotesk line plus a heavy glowing word behind the
 * head, design-app select boxes, corner brackets, pixel blocks, crosses, social cards, inserts and
 * duotone / halftone / pixel transitions. All positions are fractions of the frame.
 */
export type StudioTheme = {
  name: string; light: boolean; bg: string; bg2: string; accent: string; accent2: string; ink: string; soft: string;
  bigFill: string; bigGlow: string; extrude: string; flash: string;
};
export const THEMES: Record<string, StudioTheme> = {
  'neon-blue': {name: 'neon-blue', light: false, bg: '#04060c', bg2: '#101a33', accent: '#1e6bff', accent2: '#36c6ff', ink: '#ffffff', soft: 'rgba(255,255,255,.82)',
    bigFill: 'linear-gradient(180deg,#b9e6ff 0%,#4aa8ff 38%,#1f5cff 70%,#1238c9 100%)', bigGlow: '#2b86ff', extrude: '#0a2380', flash: '#19d3ff'},
  'studio-red': {name: 'studio-red', light: true, bg: '#f2eff0', bg2: '#ffffff', accent: '#d3122c', accent2: '#ff4d5e', ink: '#8c1020', soft: 'rgba(140,16,32,.85)',
    bigFill: 'linear-gradient(180deg,#ff3347 0%,#d3122c 45%,#8f0718 100%)', bigGlow: 'rgba(211,18,44,.0)', extrude: '#5e0410', flash: '#ff2a3d'},
  burgundy: {name: 'burgundy', light: false, bg: '#2a030c', bg2: '#6a0d22', accent: '#f7ebdd', accent2: '#ffc83d', ink: '#ffffff', soft: 'rgba(255,240,232,.9)',
    bigFill: 'linear-gradient(180deg,#ffffff 0%,#fbf1e2 55%,#e5d2b8 100%)', bigGlow: 'rgba(255,235,210,.45)', extrude: '#6b1022', flash: '#ff2fb4'},
};
export const themeOf = (t?: unknown) => THEMES[String(t)] ?? THEMES['neon-blue'];

export type Head = {x: number; y: number; h: number};
export type StudioProps = {kind: string; theme?: string; sceneStart: number; head?: (f: number) => Head | null; subject?: string; video?: string;
  objectPosition?: string; [k: string]: unknown};

const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const out = Easing.out(Easing.cubic);
const back = Easing.out(Easing.back(1.6));
const useT = () => { const f = useCurrentFrame(); const {fps, width: W, height: H, durationInFrames: D} = useVideoConfig(); return {f, fps, W, H, D, t: f / fps}; };
const n = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const s = (v: unknown, d = '') => (typeof v === 'string' ? v : d);
const ramp = (t: number, a: number, len: number, e = out) => interpolate(t, [a, a + len], [0, 1], {...clamp, easing: e});

/* ---------- stage ---------- */

/** Background stage: spotlight cone and floor pool (dark themes) or a seamless cyclorama (light theme), optional glass card. */
const Stage: React.FC<StudioProps> = (p) => {
  const {t, W, H} = useT();
  const th = themeOf(p.theme);
  const card = p.card !== false && th.name === 'neon-blue';
  const intro = ramp(t, 0, 0.3);
  if (th.light) return <AbsoluteFill style={{background: `radial-gradient(ellipse 120% 70% at 50% 35%, ${th.bg2} 0%, ${th.bg} 70%, #e2dddf 100%)`}}>
    <div style={{position: 'absolute', left: '-10%', right: '-10%', top: '78%', height: '30%', background: 'radial-gradient(ellipse 50% 30% at 50% 20%, rgba(0,0,0,.18), transparent 70%)'}} />
  </AbsoluteFill>;
  return <AbsoluteFill style={{background: `radial-gradient(ellipse 140% 90% at 50% 40%, ${th.bg2} 0%, ${th.bg} 55%, #000 100%)`}}>
    {/* spotlight cone from the top centre */}
    <div style={{position: 'absolute', left: '50%', top: -H * 0.02, width: W * 0.9, height: H * 0.75, transform: 'translateX(-50%)', opacity: 0.55 * intro,
      background: 'linear-gradient(180deg, rgba(255,255,255,.55) 0%, rgba(255,255,255,.12) 45%, rgba(255,255,255,0) 100%)',
      clipPath: 'polygon(44% 0, 56% 0, 100% 100%, 0 100%)', filter: 'blur(18px)'}} />
    <div style={{position: 'absolute', left: '50%', top: H * 0.005, width: W * 0.13, height: H * 0.018, transform: 'translateX(-50%)', borderRadius: '50%',
      background: 'rgba(255,255,255,.95)', boxShadow: '0 0 40px 18px rgba(255,255,255,.55)', opacity: intro}} />
    {/* floor pool and texture */}
    <div style={{position: 'absolute', left: '-15%', right: '-15%', top: H * 0.74, height: H * 0.3,
      background: 'radial-gradient(ellipse 50% 38% at 50% 40%, rgba(170,180,200,.42), rgba(60,64,72,.18) 55%, transparent 75%)'}} />
    <div style={{position: 'absolute', left: 0, right: 0, top: H * 0.74, bottom: 0, opacity: 0.25,
      backgroundImage: 'radial-gradient(rgba(255,255,255,.35) 1px, transparent 1.4px)', backgroundSize: `${W * 0.012}px ${W * 0.012}px`,
      maskImage: 'radial-gradient(ellipse 50% 50% at 50% 30%, #000, transparent)', WebkitMaskImage: 'radial-gradient(ellipse 50% 50% at 50% 30%, #000, transparent)'}} />
    {card ? <GlassCard theme={th} W={W} H={H} k={ramp(t, 0.05, 0.4)} /> : null}
    <AbsoluteFill style={{background: 'radial-gradient(ellipse 85% 75% at 50% 45%, transparent 55%, rgba(0,0,0,.75) 100%)'}} />
  </AbsoluteFill>;
};

const GlassCard: React.FC<{theme: StudioTheme; W: number; H: number; k: number}> = ({theme: th, W, H, k}) => (
  <div style={{position: 'absolute', left: W * 0.2, width: W * 0.6, top: H * 0.33, height: H * 0.48, borderRadius: W * 0.035, opacity: k,
    transform: `scale(${0.92 + 0.08 * k})`, padding: 3,
    background: `linear-gradient(160deg, ${th.accent}cc 0%, ${th.accent2}99 100%)`, boxShadow: `0 0 ${W * 0.04}px ${th.accent}44`}}>
    <div style={{width: '100%', height: '100%', borderRadius: W * 0.033, background: `linear-gradient(170deg, ${th.accent}22 0%, #080b14f2 40%, #0b0f1cf2 80%, ${th.accent}26 100%)`}} />
  </div>
);

/** Where the stage places the speaker: scale k and offset (fractions) so the head median lands at (hx, hy) with height hh. */
const usePlacement = (p: StudioProps) => {
  const ref = React.useMemo(() => {
    if (!p.head) return null;
    const pts: Head[] = [];
    for (let i = 0; i < 600; i += 15) { const h = p.head(p.sceneStart + i); if (h) pts.push(h); }
    if (!pts.length) return null;
    const med = (k: keyof Head) => [...pts].sort((a, b) => a[k] - b[k])[Math.floor(pts.length / 2)][k];
    return {x: med('x'), y: med('y'), h: med('h')};
  }, [p.head, p.sceneStart]);
  const hx = n(p.hx, 0.5), hy = n(p.hy, 0.36), hh = n(p.hh, 0.075);
  const k = ref ? hh / Math.max(0.02, ref.h) : 1;
  return {k, ox: ref ? hx - ref.x * k : 0, oy: ref ? hy - ref.y * k : 0};
};

/** The cut-out speaker on the stage, with a contact shadow and an optional coloured outline. */
const Subject: React.FC<StudioProps> = (p) => {
  const {f, W, H} = useT();
  const {k, ox, oy} = usePlacement(p);
  const dx = ox * W, dy = oy * H;
  if (!p.subject) return null;
  const settle = interpolate(f, [0, 10], [1.04, 1], {...clamp, easing: out});
  const outline = typeof p.outline === 'string' ? p.outline : '';
  const ow = W * 0.006;
  return <AbsoluteFill style={{transformOrigin: '0 0', transform: `translate(${dx}px, ${dy}px) scale(${k * settle})`}}>
    <AbsoluteFill style={{filter: outline
      ? `drop-shadow(${ow}px 0 0 ${outline}) drop-shadow(-${ow}px 0 0 ${outline}) drop-shadow(0 ${ow}px 0 ${outline}) drop-shadow(0 -${ow}px 0 ${outline}) drop-shadow(0 18px 24px rgba(0,0,0,.45))`
      : 'drop-shadow(0 18px 26px rgba(0,0,0,.55)) contrast(1.06) saturate(1.05)'}}>
      <OffthreadVideo src={staticFile(p.subject)} transparent muted startFrom={p.sceneStart} style={{width: '100%', height: '100%', objectFit: 'cover', objectPosition: p.objectPosition}} />
    </AbsoluteFill>
  </AbsoluteFill>;
};

/** Full-screen insert image with a slow push (the reels' illustration shots). */
const Image: React.FC<StudioProps> = (p) => {
  const {f, D} = useT();
  const z = interpolate(f, [0, D], [1.08, 1.0]);
  return <AbsoluteFill style={{overflow: 'hidden', background: '#000'}}>
    <Img src={staticFile(s(p.src))} style={{width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${z})`, filter: 'contrast(1.08) saturate(1.1)'}} />
    <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(0,0,0,.55) 0%, transparent 35%, transparent 70%, rgba(0,0,0,.4) 100%)'}} />
  </AbsoluteFill>;
};

/* ---------- typography ---------- */

/** Light grotesk line: each word fades up from blur and a small tilt, 0.07 s apart, with an optional "•••" leader. */
const Line: React.FC<StudioProps> = (p) => {
  const {t, W, H} = useT();
  const th = themeOf(p.theme);
  const words = s(p.text).split(/\s+/).filter(Boolean);
  const size = n(p.size, 0.058) * W;
  const color = s(p.color, th.light ? th.soft : th.ink);
  const font = s(p.font, 'sans');
  return <div style={{position: 'absolute', left: n(p.x, 0.5) * W, top: n(p.y, 0.1) * H, transform: 'translate(-50%,-50%)', display: 'flex', alignItems: 'baseline',
    gap: size * 0.26, whiteSpace: 'nowrap', fontFamily: fontFor(font), fontWeight: font === 'serif' ? 500 : n(p.weight, 400),
    fontStyle: p.italic ? 'italic' : 'normal', fontSize: size, color, letterSpacing: font === 'serif' ? 0 : '-0.02em',
    textShadow: th.light ? 'none' : '0 2px 14px rgba(0,0,0,.45)'}}>
    {p.leader ? <span style={{color: th.accent, letterSpacing: '0.1em', opacity: ramp(t, 0, 0.15), fontWeight: 900}}>•••</span> : null}
    {words.map((w, i) => { const e = ramp(t, n(p.delay, 0) + i * n(p.stagger, 0.07), 0.28);
      return <span key={i} style={{display: 'inline-block', opacity: e, filter: `blur(${((1 - e) * 6).toFixed(2)}px)`,
        transform: `translateY(${(1 - e) * size * 0.35}px) rotate(${(1 - e) * -8}deg)`, transformOrigin: '0 100%'}}>{w}</span>; })}
    {p.leader ? <span style={{color: th.accent, letterSpacing: '0.1em', opacity: ramp(t, 0.1 + words.length * 0.07, 0.15), fontWeight: 900}}>•••</span> : null}
  </div>;
};

/** Heavy display word: letters slide in from the left with motion blur, extruded and glowing, then settle. */
const Big: React.FC<StudioProps> = (p) => {
  const {t, W, H} = useT();
  const th = themeOf(p.theme);
  const text = s(p.text);
  const style = s(p.style, 'fill'); // fill | outline
  const font = s(p.font, 'heavy');
  const maxW = n(p.maxWidth, 0.9) * W;
  const fam = font === 'heavy' ? fontFor('sans') : fontFor(font);
  const per = font === 'display' ? 0.46 : 0.62; // average advance per letter (em)
  const size = Math.min(n(p.size, 0.24) * W, maxW / Math.max(1, text.length * per));
  const settle = interpolate(t, [0.18 + text.length * 0.035, 0.45 + text.length * 0.035], [1.04, 1], {...clamp, easing: out});
  const ext = Math.max(2, Math.round(size * 0.045));
  const shadows = Array.from({length: ext}, (_, i) => `${(i + 1) * 0.6}px ${i + 1}px 0 ${th.extrude}`).join(', ');
  const letter = (ch: string, i: number, layer: 'back' | 'front' | 'fill') => {
    const e = ramp(t, n(p.delay, 0) + i * 0.035, 0.22);
    const clip: React.CSSProperties = layer === 'fill' ? {backgroundImage: th.bigFill, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent'} : {};
    return <span key={`${layer}${i}`} style={{...clip, display: 'inline-block', opacity: e, transform: `translateX(${(1 - e) * -size * 0.6}px) skewX(${(1 - e) * -12}deg)`,
      filter: e < 1 ? `blur(${((1 - e) * 10).toFixed(2)}px)` : undefined, whiteSpace: 'pre'}}>{ch}</span>;
  };
  const base: React.CSSProperties = {position: 'absolute', left: 0, top: 0, fontFamily: fam, fontWeight: font === 'heavy' ? 900 : 400, fontSize: size,
    lineHeight: 1, letterSpacing: font === 'heavy' ? '-0.045em' : '0', whiteSpace: 'nowrap', fontStyle: p.italic ? 'italic' : 'normal',
    textTransform: p.upper ? 'uppercase' : 'none'};
  return <div style={{position: 'absolute', left: n(p.x, 0.5) * W, top: n(p.y, 0.2) * H, transform: `translate(-50%,-50%) scale(${settle})`}}>
    <div style={{position: 'relative', fontFamily: fam, fontWeight: 900, fontSize: size, lineHeight: 1, whiteSpace: 'nowrap', visibility: 'hidden',
      letterSpacing: base.letterSpacing, textTransform: base.textTransform}}>{text}</div>
    {style === 'outline'
      ? <div style={{...base, color: 'transparent', WebkitTextStroke: `${Math.max(2, size * 0.02)}px ${th.light ? th.accent : '#ffffff'}`,
        textShadow: th.light ? 'none' : `0 0 ${size * 0.15}px ${th.bigGlow}`}}>{[...text].map((c, i) => letter(c, i, 'front'))}</div>
      : <>
        <div style={{...base, color: th.extrude, textShadow: `${shadows}${th.light ? `, 0 ${size * 0.08}px ${size * 0.12}px rgba(0,0,0,.25)` : `, 0 0 ${size * 0.25}px ${th.bigGlow}, 0 0 ${size * 0.5}px ${th.bigGlow}88`}`}}>
          {[...text].map((c, i) => letter(c, i, 'back'))}</div>
        <div style={base}>{[...text].map((c, i) => letter(c, i, 'fill'))}</div>
      </>}
  </div>;
};

/** Design-app text selection: thin box with corner handles, a highlight bar filling left to right while words type in. */
const Select: React.FC<StudioProps> = (p) => {
  const {t, W, H} = useT();
  const th = themeOf(p.theme);
  const text = s(p.text);
  const size = n(p.size, 0.05) * W;
  const fill = ramp(t, 0.05, 0.35, Easing.inOut(Easing.cubic));
  const shown = Math.ceil(text.length * ramp(t, 0.05, 0.4, Easing.linear));
  const box = ramp(t, 0, 0.12);
  const hs = W * 0.011;
  const handle = (l: string, tp: string): React.CSSProperties => ({position: 'absolute', [l.startsWith('-') ? 'right' : 'left']: -hs / 2, [tp.startsWith('-') ? 'bottom' : 'top']: -hs / 2,
    width: hs, height: hs, background: '#fff', border: `1px solid ${th.light ? th.accent : '#0b1430'}`});
  return <div style={{position: 'absolute', left: n(p.x, 0.5) * W, top: n(p.y, 0.12) * H, transform: `translate(-50%,-50%) scale(${0.9 + 0.1 * box})`, opacity: box,
    padding: `${size * 0.12}px ${size * 0.35}px`, border: `1.5px solid ${th.light ? th.accent : '#ffffff'}`, whiteSpace: 'nowrap'}}>
    <div style={{position: 'absolute', left: 2, top: 2, bottom: 2, width: `calc(${fill * 100}% - 4px)`,
      background: `linear-gradient(90deg, ${th.accent2}, ${th.accent})`, opacity: th.light ? 0.2 : 0.85, boxShadow: th.light ? 'none' : `0 0 ${size * 0.6}px ${th.accent2}88`}} />
    <span style={{position: 'relative', fontFamily: fontFor('sans'), fontWeight: 400, fontSize: size, letterSpacing: '-0.02em', color: th.light ? th.ink : '#fff'}}>
      {text.slice(0, shown)}<span style={{opacity: 0}}>{text.slice(shown)}</span></span>
    <i style={handle('l', 't')} /><i style={handle('-r', 't')} /><i style={handle('l', '-b')} /><i style={handle('-r', '-b')} />
  </div>;
};

/** ⌜ ⌟ corner brackets that draw outward around a word. */
const Brackets: React.FC<StudioProps> = (p) => {
  const {t, W, H} = useT();
  const th = themeOf(p.theme);
  const e = ramp(t, n(p.delay, 0), 0.3, back);
  const x = n(p.x, 0.5) * W, y = n(p.y, 0.2) * H, w = n(p.w, 0.8) * W * (0.85 + 0.15 * e), h = n(p.h, 0.1) * H;
  const arm = W * 0.045, lw = Math.max(3, W * 0.007);
  const c = p.color ? s(p.color) : th.light ? th.accent : '#ffffff';
  const corner = (l: number, tp: number, sx: number, sy: number) => <div style={{position: 'absolute', left: l, top: tp, width: arm, height: arm * 0.75,
    borderLeft: sx > 0 ? `${lw}px solid ${c}` : undefined, borderRight: sx < 0 ? `${lw}px solid ${c}` : undefined,
    borderTop: sy > 0 ? `${lw}px solid ${c}` : undefined, borderBottom: sy < 0 ? `${lw}px solid ${c}` : undefined, transform: `translate(${sx < 0 ? -arm : 0}px, ${sy < 0 ? -arm * 0.75 : 0}px)`}} />;
  return <div style={{position: 'absolute', left: x - w / 2, top: y - h / 2, width: w, height: h, opacity: e}}>
    {corner(0, 0, 1, 1)}{corner(w, h, -1, -1)}
  </div>;
};

/** "Not [because]" row: plain words and white-boxed words, popping in left to right. */
const Boxed: React.FC<StudioProps> = (p) => {
  const {t, W, H} = useT();
  const th = themeOf(p.theme);
  const rows = (p.rows as {text: string; boxed?: boolean; size?: number; weight?: number}[][]) ?? [];
  return <div style={{position: 'absolute', left: n(p.x, 0.5) * W, top: n(p.y, 0.45) * H, transform: 'translate(-50%,-50%)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: W * 0.012}}>
    {rows.map((row, r) => <div key={r} style={{display: 'flex', alignItems: 'center', gap: W * 0.035}}>
      {row.map((w, i) => { const at = n(p.delay, 0) + (r * 2 + i) * 0.14; const e = ramp(t, at, 0.22, back); const sz = (w.size ?? 0.1) * W;
        return <span key={i} style={{display: 'inline-block', transform: `scale(${0.6 + 0.4 * e})`, opacity: Math.min(1, e * 1.4), fontFamily: fontFor('sans'),
          fontWeight: w.weight ?? (w.boxed ? 500 : 800), fontSize: sz, letterSpacing: '-0.04em', lineHeight: 1,
          ...(w.boxed ? {background: '#fff', color: th.light ? th.accent : '#7a0f24', padding: `${sz * 0.02}px ${sz * 0.14}px ${sz * 0.08}px`, borderRadius: sz * 0.12} : {color: '#fff'})}}>{w.text}</span>; })}
    </div>)}
  </div>;
};

/** Curved line on an arc, tilted in 3D, with a silver gradient (ref 3 "last month"). */
const Arc: React.FC<StudioProps> = (p) => {
  const {t, W, H} = useT();
  const text = s(p.text);
  const e = ramp(t, 0, 0.45);
  const size = n(p.size, 0.07) * W;
  const r = n(p.radius, 0.35) * W;
  return <div style={{position: 'absolute', left: n(p.x, 0.5) * W, top: n(p.y, 0.4) * H, transform: `translate(-50%,-50%) perspective(900px) rotateX(${(1 - e) * 60 + 18}deg) rotateZ(${n(p.rotate, -18)}deg)`, opacity: e}}>
    <svg width={r * 2.2} height={r * 1.2} viewBox={`0 0 ${r * 2.2} ${r * 1.2}`} style={{overflow: 'visible'}}>
      <defs><path id={`arc-${text}`} d={`M ${r * 0.1} ${r * 1.1} A ${r} ${r} 0 0 1 ${r * 2.1} ${r * 1.1}`} />
        <linearGradient id={`arcg-${text}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#bfc4cc" /></linearGradient></defs>
      <text fontFamily={fontFor('sans')} fontWeight={800} fontSize={size} fill={`url(#arcg-${text})`} letterSpacing={-size * 0.03}
        style={{filter: 'drop-shadow(0 3px 0 #6c707a) drop-shadow(0 8px 14px rgba(0,0,0,.4))'}}>
        <textPath href={`#arc-${text}`} startOffset="50%" textAnchor="middle">{text}</textPath></text>
    </svg>
  </div>;
};

/* ---------- decorations ---------- */

/** × and + crosses popping in with a quarter spin. */
const Crosses: React.FC<StudioProps> = (p) => {
  const {t, W, H} = useT();
  const pts = (p.points as [number, number, number?][]) ?? [[0.17, 0.38, 0.05], [0.8, 0.52, 0.075]];
  return <AbsoluteFill>{pts.map(([x, y, sz = 0.05], i) => { const e = ramp(t, n(p.delay, 0.1) + i * 0.12, 0.3, back); const L = sz * W; const lw = L * 0.22;
    const wob = Math.sin(t * 2 + i) * 6;
    return <div key={i} style={{position: 'absolute', left: x * W, top: y * H, width: L, height: L, transform: `translate(-50%,-50%) rotate(${(1 - e) * 90 + 45 + (i % 2 ? 0 : 45) + wob}deg) scale(${e})`}}>
      <div style={{position: 'absolute', left: (L - lw) / 2, top: 0, width: lw, height: L, borderRadius: lw, background: '#fff', boxShadow: '0 0 12px rgba(255,255,255,.5)'}} />
      <div style={{position: 'absolute', top: (L - lw) / 2, left: 0, height: lw, width: L, borderRadius: lw, background: '#fff', boxShadow: '0 0 12px rgba(255,255,255,.5)'}} />
    </div>; })}</AbsoluteFill>;
};

/** Pixel blocks: clusters of squares that flicker and step, in the theme colour. */
const Pixels: React.FC<StudioProps> = (p) => {
  const {f, W, H} = useT();
  const th = themeOf(p.theme);
  const spots = (p.points as [number, number][]) ?? [[0.12, 0.08], [0.86, 0.1]];
  const cell = n(p.cell, 0.03) * W;
  const life = n(p.life, 40);
  return <AbsoluteFill style={{mixBlendMode: th.light ? 'multiply' : 'screen'}}>{spots.map(([x, y], si) => {
    const step = Math.floor(f / 4);
    const r = seeded(si * 101 + step);
    const cells = Array.from({length: 5}, () => [Math.floor(r() * 4) - 2, Math.floor(r() * 3) - 1, r()] as const);
    const alive = f < life;
    return <div key={si} style={{position: 'absolute', left: x * W, top: y * H}}>
      {alive ? cells.map(([cx, cy, o], i) => <div key={i} style={{position: 'absolute', left: cx * cell, top: cy * cell, width: cell, height: cell,
        background: o > 0.5 ? th.accent : th.accent2, opacity: 0.45 + o * 0.55, boxShadow: th.light ? 'none' : `0 0 ${cell}px ${th.accent2}`}} />) : null}
    </div>;
  })}</AbsoluteFill>;
};

/** A row of small squares lighting up one per frame (ref 1 above the head). */
const SquaresRow: React.FC<StudioProps> = (p) => {
  const {f, W, H} = useT();
  const th = themeOf(p.theme);
  const nsq = n(p.count, 6), sz = W * 0.033;
  return <div style={{position: 'absolute', left: n(p.x, 0.5) * W, top: n(p.y, 0.3) * H, transform: 'translate(-50%,-50%)', display: 'flex', gap: sz * 0.25}}>
    {Array.from({length: nsq}, (_, i) => { const on = f >= i * 2; const flick = (Math.floor(f / 5) + i) % 7 === 0 ? 0.45 : 1;
      return <div key={i} style={{width: sz, height: sz * 0.85, borderRadius: sz * 0.12, background: th.accent, opacity: on ? flick : 0, boxShadow: `0 0 ${sz * 0.6}px ${th.accent}`}} />; })}
  </div>;
};

/** Hand-drawn ring drawn around a phrase in ~0.3 s, with line boil. */
const Ring: React.FC<StudioProps> = (p) => {
  const {f, t, W, H} = useT();
  const th = themeOf(p.theme);
  const e = ramp(t, n(p.delay, 0), 0.35);
  const rx = n(p.w, 0.2) * W, ry = n(p.h, 0.06) * H, cx = n(p.x, 0.5) * W, cy = n(p.y, 0.12) * H;
  const r = seeded(Math.floor(f / 3));
  const pts = Array.from({length: 26}, (_, i) => { const a = (i / 24) * Math.PI * 2 * 1.08 - 1.7; const j = 1 + (r() - 0.5) * 0.08;
    return `${(cx + Math.cos(a) * rx * j).toFixed(1)},${(cy + Math.sin(a) * ry * j).toFixed(1)}`; });
  const L = (rx + ry) * 7;
  return <svg width={W} height={H} style={{position: 'absolute', inset: 0}}>
    <polyline points={pts.join(' ')} fill="none" stroke={s(p.color, th.light ? th.accent : th.accent)} strokeWidth={W * 0.01} strokeLinecap="round" strokeLinejoin="round"
      strokeDasharray={L} strokeDashoffset={L * (1 - e)} style={{filter: th.light ? 'none' : `drop-shadow(0 0 6px ${th.accent})`}} />
  </svg>;
};

/** Sweeping gradient arc around the subject (ref 1, 7.2 s). */
const Sweep: React.FC<StudioProps> = (p) => {
  const {t, W, H} = useT();
  const th = themeOf(p.theme);
  const head = ramp(t, 0, 0.55, Easing.inOut(Easing.cubic)), tail = ramp(t, 0.25, 0.55, Easing.inOut(Easing.cubic));
  const L = W * 3;
  return <svg width={W} height={H} style={{position: 'absolute', inset: 0}}>
    <defs><linearGradient id="sweepg" x1="0" x2="1"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor={th.accent} /></linearGradient></defs>
    <path d={`M ${W * 0.08} ${H * 0.62} C ${W * 0.05} ${H * 0.95}, ${W * 0.75} ${H * 0.95}, ${W * 0.92} ${H * 0.55}`} fill="none" stroke="url(#sweepg)" strokeWidth={W * 0.012}
      strokeLinecap="round" strokeDasharray={`${L * (head - tail)} ${L}`} strokeDashoffset={-L * tail} style={{filter: `drop-shadow(0 0 8px ${th.accent})`}} />
  </svg>;
};

/** Capsules and a chevron flying in from the top corners (ref 1). */
const Pills: React.FC<StudioProps> = (p) => {
  const {t, W, H} = useT();
  const th = themeOf(p.theme);
  const e1 = ramp(t, 0, 0.35, back), e2 = ramp(t, 0.12, 0.35, back), e3 = ramp(t, 0.24, 0.35, back);
  const y = n(p.y, 0.1) * H;
  const pill = (x: number, rot: number, e: number, w: number, from: number): React.CSSProperties => ({position: 'absolute', left: x * W, top: y, width: w * W, height: W * 0.075,
    borderRadius: W, background: `linear-gradient(135deg, ${th.accent2}, ${th.accent})`, transform: `translate(-50%,-50%) translateX(${(1 - e) * from * W}px) rotate(${rot}deg) scale(${e})`,
    boxShadow: `0 0 ${W * 0.04}px ${th.accent}99`, opacity: Math.min(1, e * 2)});
  return <AbsoluteFill>
    <div style={pill(0.13, -45, e1, 0.2, -0.3)} />
    <div style={pill(0.08, 45, e2, 0.15, -0.3)} />
    <div style={pill(0.88, -50, e3, 0.17, 0.3)} />
  </AbsoluteFill>;
};

/** Slow-twinkling asterisks and floating organic blob outlines (ref 3). */
const Sparkles: React.FC<StudioProps> = (p) => {
  const {t, W, H} = useT();
  const stars = (p.stars as [number, number, number?][]) ?? [[0.12, 0.2], [0.85, 0.33, 0.7], [0.1, 0.78], [0.82, 0.85, 0.6]];
  const blobs = (p.blobs as [number, number][]) ?? [];
  const e = ramp(t, 0, 0.3);
  return <AbsoluteFill style={{opacity: e}}>
    {stars.map(([x, y, sc = 1], i) => <div key={i} style={{position: 'absolute', left: x * W, top: y * H, transform: `translate(-50%,-50%) rotate(${t * 40 + i * 20}deg) scale(${sc * (0.85 + 0.15 * Math.sin(t * 5 + i))})`,
      color: '#fff', fontSize: W * 0.06, lineHeight: 1, fontWeight: 900, fontFamily: fontFor('sans')}}>✱</div>)}
    {blobs.map(([x, y], i) => <svg key={`b${i}`} width={W * 0.2} height={W * 0.12} style={{position: 'absolute', left: x * W, top: y * H + Math.sin(t * 1.5 + i) * 6, overflow: 'visible'}}>
      {[[0.22, 0.6, 0.18], [0.55, 0.42, 0.11], [0.78, 0.32, 0.06]].map(([bx, by, br], k) => {
        const r = seeded(i * 7 + k); const pts = Array.from({length: 17}, (_, q) => { const a = (q / 16) * Math.PI * 2; const rr = br * W * (0.88 + 0.12 * Math.sin(q * 1.3 + r() * 6));
          return `${(bx * W * 0.2 + Math.cos(a) * rr).toFixed(1)},${(by * W * 0.12 + Math.sin(a) * rr).toFixed(1)}`; });
        return <polygon key={k} points={pts.join(' ')} fill="none" stroke="#fff" strokeWidth={W * 0.005} strokeLinejoin="round" style={{filter: 'blur(.3px)'}} />;
      })}
    </svg>)}
  </AbsoluteFill>;
};

/** Capsule widgets: dots filling one by one, and a waveform (ref 3). */
const Widgets: React.FC<StudioProps> = (p) => {
  const {f, t, W, H} = useT();
  const th = themeOf(p.theme);
  const e = ramp(t, 0, 0.25, back);
  const dots = Math.min(4, Math.floor(f / 6) + 1);
  return <AbsoluteFill style={{opacity: Math.min(1, e * 1.5)}}>
    <div style={{position: 'absolute', left: n(p.x, 0.62) * W, top: n(p.y, 0.52) * H, transform: `translate(-50%,-50%) scale(${e})`, width: W * 0.24, height: W * 0.075,
      borderRadius: W, border: `${W * 0.006}px solid #fff`, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: W * 0.014}}>
      {Array.from({length: 4}, (_, i) => <div key={i} style={{width: W * 0.035, height: W * 0.035, borderRadius: W * 0.006, background: '#fff', opacity: i < dots ? 1 : 0.15}} />)}
    </div>
    <div style={{position: 'absolute', left: n(p.wx, 0.5) * W, top: n(p.wy, 0.6) * H, transform: `translate(-50%,-50%) scaleX(${e})`, width: W * 0.62, height: W * 0.07,
      borderRadius: W, background: `linear-gradient(90deg, ${th.light ? th.accent : '#8d0c22'}, ${th.light ? th.accent2 : '#c8102e'})`, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: W * 0.006}}>
      {Array.from({length: 38}, (_, i) => { const a = Math.abs(Math.sin(i * 1.7 + t * 9) * Math.sin(i * 0.31)) * (i > 12 && i < 26 ? 1 : 0.45);
        return <div key={i} style={{width: W * 0.004, height: W * (0.008 + a * 0.05), background: '#fff', borderRadius: 2}} />; })}
    </div>
  </AbsoluteFill>;
};

/* ---------- cards, inserts, stickers ---------- */

/** Social cards fanning in beside the subject, 0.12 s apart. */
const Cards: React.FC<StudioProps> = (p) => {
  const {f, fps, W, H} = useT();
  const th = themeOf(p.theme);
  const photos = (p.photos as string[]) ?? [];
  const side = s(p.side, 'right');
  return <AbsoluteFill>{photos.slice(0, 4).map((ph, i) => {
    const sp = spring({frame: f - i * Math.round(fps * 0.12), fps, config: {damping: 14, stiffness: 170}});
    const sx = side === 'right' ? 1 : -1;
    const x = (side === 'right' ? 0.8 : 0.2) + sx * (i % 2) * 0.05, y = n(p.y, 0.5) + i * 0.085;
    return <div key={i} style={{position: 'absolute', left: x * W, top: y * H, width: W * 0.2, height: W * 0.28, borderRadius: W * 0.025, overflow: 'hidden',
      transform: `translate(-50%,-50%) translateX(${(1 - sp) * sx * W * 0.5}px) rotate(${sx * (6 - i * 4) * sp}deg) scale(${0.7 + 0.3 * sp})`,
      border: `${W * 0.006}px solid #fff`, boxShadow: `0 ${W * 0.02}px ${W * 0.05}px rgba(0,0,0,.45)${th.light ? '' : `, 0 0 ${W * 0.03}px ${th.accent}55`}`, background: '#fff'}}>
      <Img src={staticFile(ph)} style={{width: '100%', height: '78%', objectFit: 'cover'}} />
      <div style={{height: '22%', padding: W * 0.008, display: 'flex', flexDirection: 'column', gap: W * 0.005}}>
        <div style={{height: W * 0.008, width: '70%', borderRadius: 4, background: th.accent}} /><div style={{height: W * 0.006, width: '45%', borderRadius: 4, background: '#ccc'}} /></div>
    </div>;
  })}</AbsoluteFill>;
};

/** Picture-in-picture photo card with a theme border and a halftone burst behind (ref 2). */
const Pip: React.FC<StudioProps> = (p) => {
  const {t, W, H} = useT();
  const th = themeOf(p.theme);
  const e = ramp(t, 0, 0.35, back), burst = ramp(t, 0, 0.5);
  const x = n(p.x, 0.5) * W, y = n(p.y, 0.3) * H, w = n(p.w, 0.42) * W, h = w * 1.05;
  return <AbsoluteFill>
    <div style={{position: 'absolute', left: x, top: y, width: w * 2.4, height: w * 2.4, transform: `translate(-50%,-50%) scale(${0.4 + burst})`, opacity: (1 - burst) * 0.9,
      backgroundImage: `radial-gradient(${th.accent} 28%, transparent 32%)`, backgroundSize: `${W * 0.018}px ${W * 0.018}px`, borderRadius: '50%',
      maskImage: 'radial-gradient(circle, transparent 30%, #000 45%, transparent 70%)', WebkitMaskImage: 'radial-gradient(circle, transparent 30%, #000 45%, transparent 70%)'}} />
    <div style={{position: 'absolute', left: x, top: y, width: w, height: h, transform: `translate(-50%,-50%) scale(${e})`, borderRadius: W * 0.03,
      border: `${W * 0.008}px solid ${th.accent}`, overflow: 'hidden', boxShadow: '0 20px 50px rgba(0,0,0,.25)', background: '#fff'}}>
      <Img src={staticFile(s(p.src))} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
    </div>
  </AbsoluteFill>;
};

/** Phone frame over the background with text typing in (ref 2 ending). */
const Phone: React.FC<StudioProps> = (p) => {
  const {t, W, H} = useT();
  const th = themeOf(p.theme);
  const e = ramp(t, 0, 0.35);
  const lines = (p.lines as string[]) ?? [];
  const total = lines.join(' ').length; const shown = Math.floor(total * ramp(t, 0.15, Math.max(0.6, total * 0.03), Easing.linear));
  let left = shown;
  return <div style={{position: 'absolute', left: W * 0.2, top: H * 0.14, width: W * 0.6, height: H * 0.62, borderRadius: W * 0.08, opacity: e,
    border: `${W * 0.006}px solid ${th.accent}88`, background: 'rgba(255,255,255,.12)', backdropFilter: 'blur(2px)', transform: `translateY(${(1 - e) * 40}px)`}}>
    <div style={{position: 'absolute', top: W * 0.035, left: '50%', width: W * 0.13, height: W * 0.03, transform: 'translateX(-50%)', borderRadius: W, background: th.accent}} />
    <div style={{position: 'absolute', top: W * 0.11, left: 0, right: 0, textAlign: 'center', fontFamily: fontFor('sans'), color: th.ink}}>
      {lines.map((l, i) => { const vis = l.slice(0, Math.max(0, left)); left -= l.length + 1;
        return <div key={i} style={{fontSize: W * (i < 2 ? 0.045 : 0.075), fontWeight: i < 2 ? 400 : 900, letterSpacing: '-0.03em', lineHeight: 1.05,
          color: i < 2 ? th.ink : th.accent, textTransform: i < 2 ? 'none' : 'uppercase'}}>{vis || '\u00a0'}</div>; })}
    </div>
  </div>;
};

/** Simple drawn stickers: rocket and play button, drifting (ref 2). */
const Stickers: React.FC<StudioProps> = (p) => {
  const {t, W, H} = useT();
  const th = themeOf(p.theme);
  const e = ramp(t, 0, 0.3, back);
  const S = W * 0.16;
  return <AbsoluteFill>
    <svg viewBox="0 0 100 100" width={S} height={S} style={{position: 'absolute', left: W * 0.08, top: H * 0.5 + Math.sin(t * 2) * 8, transform: `rotate(-35deg) scale(${e})`, filter: 'drop-shadow(0 6px 8px rgba(0,0,0,.25))'}}>
      <path d="M50 6 C68 22 72 48 64 72 L36 72 C28 48 32 22 50 6 Z" fill="#fff" stroke="#222" strokeWidth="3" />
      <circle cx="50" cy="38" r="9" fill="#fff" stroke="#222" strokeWidth="3" /><circle cx="50" cy="38" r="4" fill={th.accent} />
      <path d="M36 58 L22 76 L36 72 Z M64 58 L78 76 L64 72 Z" fill={th.accent} stroke="#222" strokeWidth="3" />
      <path d="M42 74 L50 94 L58 74 Z" fill={th.accent} />
    </svg>
    <div style={{position: 'absolute', right: W * 0.1, top: H * 0.27 + Math.cos(t * 2) * 6, width: W * 0.11, height: W * 0.11, borderRadius: W * 0.025, background: '#fff',
      border: `${W * 0.006}px solid ${th.accent}`, transform: `rotate(12deg) scale(${e})`, display: 'grid', placeItems: 'center', boxShadow: '0 6px 10px rgba(0,0,0,.2)'}}>
      <div style={{width: W * 0.065, height: W * 0.05, borderRadius: W * 0.01, background: th.accent, display: 'grid', placeItems: 'center'}}>
        <div style={{width: 0, height: 0, borderLeft: `${W * 0.02}px solid #fff`, borderTop: `${W * 0.012}px solid transparent`, borderBottom: `${W * 0.012}px solid transparent`}} /></div>
    </div>
  </AbsoluteFill>;
};

/** Meme sunglasses that drop from the top and lock onto the eyes (head track). */
const Shades: React.FC<StudioProps> = (p) => {
  const {f, fps, W, H} = useT();
  const pl = usePlacement(p);
  const hd = p.head?.(p.sceneStart + f);
  if (!hd) return null;
  const sp = spring({frame: f - Math.round(n(p.delay, 0.3) * fps), fps, config: {damping: 12, stiffness: 120}});
  // the head anchor follows the subject's placement transform when given (stage fit)
  const {k, ox, oy} = pl;
  const cx = (hd.x * k + ox) * W, cy = (hd.y * k + oy + hd.h * k * 0.02) * H, w = hd.h * k * H * 1.15;
  const y = cy - (1 - sp) * H * 0.6;
  return <svg viewBox="0 0 120 40" width={w} height={w / 3} style={{position: 'absolute', left: cx - w / 2, top: y - w / 6, opacity: sp > 0.01 ? 1 : 0}}>
    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => <rect key={i} x={i * 10} y={0} width={10} height={6} fill="#0a0a0a" />)}
    {[[4, 6], [64, 6]].map(([x, y0], j) => <g key={j}>
      <rect x={x} y={y0} width={52} height={8} fill="#0a0a0a" /><rect x={x + 4} y={y0 + 8} width={44} height={8} fill="#0a0a0a" /><rect x={x + 10} y={y0 + 16} width={32} height={8} fill="#0a0a0a" />
      <rect x={x + 8} y={y0 + 2} width={8} height={4} fill="#fff" /><rect x={x + 16} y={y0 + 6} width={6} height={4} fill="#fff" /></g>)}
  </svg>;
};

/** Poster collage backdrop: off-white paper, a big coloured poster with a condensed title, side photo cards (ref 3). */
const Poster: React.FC<StudioProps> = (p) => {
  const {t, W, H} = useT();
  const th = themeOf(p.theme);
  const e = ramp(t, 0, 0.35);
  const photos = (p.photos as string[]) ?? [];
  const color = s(p.color, '#d0101f');
  return <AbsoluteFill style={{background: '#f6f5f3'}}>
    <div style={{position: 'absolute', left: W * 0.2, top: H * 0.09, width: W * 0.62, height: H * 0.73, background: color, transform: `translateY(${(1 - e) * 40}px)`, opacity: e,
      boxShadow: '0 20px 40px rgba(0,0,0,.2)'}}>
      <div style={{position: 'absolute', top: H * 0.02, left: 0, right: 0, textAlign: 'center', fontFamily: fontFor('display'), fontSize: W * 0.14, color: '#7c0a14', letterSpacing: '0.02em', lineHeight: 1}}>{s(p.title, 'THE HOOK')}</div>
      <div style={{position: 'absolute', inset: 0, opacity: 0.18, backgroundImage: 'repeating-linear-gradient(0deg, #000 0 2px, transparent 2px 6px)'}} />
    </div>
    {photos.slice(0, 3).map((ph, i) => { const pe = ramp(t, 0.1 + i * 0.1, 0.35, back); const pos = [[0.13, 0.33, 0.24, 0.2], [0.14, 0.62, 0.3, 0.3], [0.9, 0.55, 0.18, 0.22]][i];
      return <div key={i} style={{position: 'absolute', left: pos[0] * W, top: pos[1] * H, width: pos[2] * W, height: pos[3] * H, transform: `translate(-50%,-50%) scale(${pe})`,
        borderRadius: W * 0.03, overflow: 'hidden', boxShadow: '0 12px 30px rgba(0,0,0,.3)'}}><Img src={staticFile(ph)} style={{width: '100%', height: '100%', objectFit: 'cover'}} /></div>; })}
  </AbsoluteFill>;
};

/** Stacked orange label boxes with heavy words, sliding in from the left (ref 3 poster). */
const Labels: React.FC<StudioProps> = (p) => {
  const {t, W, H} = useT();
  const words = (p.words as string[]) ?? [];
  const color = s(p.color, '#ff8a00');
  return <div style={{position: 'absolute', left: n(p.x, 0.08) * W, top: n(p.y, 0.33) * H}}>
    {words.map((w, i) => { const e = ramp(t, i * 0.14, 0.25, back);
      return <div key={i} style={{display: 'table', marginBottom: W * 0.012, background: color, padding: `${W * 0.004}px ${W * 0.025}px`, transform: `translateX(${(1 - e) * -W * 0.4}px) rotate(-2deg)`,
        fontFamily: fontFor('sans'), fontWeight: 900, fontSize: W * (i === 1 ? 0.1 : 0.075), color: '#111', letterSpacing: '-0.03em', lineHeight: 1.05, textTransform: 'uppercase'}}>{w}</div>; })}
  </div>;
};

/** Dark end card: small word above a bracketed glowing word (ref 1 "To / Ignore"). */
const EndCard: React.FC<StudioProps> = (p) => {
  const {t, W, H} = useT();
  const th = themeOf(p.theme);
  return <AbsoluteFill style={{background: `radial-gradient(ellipse 70% 50% at 50% 50%, ${th.light ? '#fff' : '#0d1220'}, ${th.light ? th.bg : '#000'})`}}>
    <AbsoluteFill style={{opacity: 0.2, backgroundImage: `radial-gradient(${th.light ? th.accent : '#9fb6ff'} 1px, transparent 1.5px)`, backgroundSize: `${W * 0.06}px ${W * 0.06}px`}} />
    <Line kind="line" theme={p.theme} sceneStart={p.sceneStart} text={s(p.small, 'To')} x={0.6} y={0.44} size={0.05} />
    <Big kind="big" theme={p.theme} sceneStart={p.sceneStart} text={s(p.text, 'Ignore')} x={0.5} y={0.5} size={0.2} delay={0.12} />
    <Brackets kind="brackets" theme={p.theme} sceneStart={p.sceneStart} x={0.5} y={0.5} w={0.78} h={0.1} delay={0.05} />
    <div style={{opacity: 0, height: t}} />
  </AbsoluteFill>;
};

/** Hook: dark top-down shot with a huge extruded glowing title half off-frame, LED dot screen over the first frames. */
const Hook: React.FC<StudioProps> = (p) => {
  const {t, W, H} = useT();
  const th = themeOf(p.theme);
  const led = 1 - ramp(t, 0.05, 0.2);
  const slide = interpolate(t, [0, 0.5], [W * 0.12, -W * 0.04]);
  return <AbsoluteFill style={{background: '#000', overflow: 'hidden'}}>
    {p.video ? <OffthreadVideo src={staticFile(s(p.video))} muted startFrom={p.sceneStart} style={{width: '100%', height: '100%', objectFit: 'cover', objectPosition: p.objectPosition,
      filter: 'brightness(.45) saturate(.8) blur(3px)', transform: 'scale(1.15)'}} /> : null}
    <div style={{position: 'absolute', left: 0, right: 0, top: '50%', transform: `translate(${slide}px, -50%)`, textAlign: 'center'}}>
      {(p.lines as string[] ?? ['STYLE', 'MY VIDEO']).map((l, i) => <div key={i} style={{position: 'relative', height: W * (i === 1 ? 0.3 : 0.18)}}>
        <Big kind="big" theme="neon-blue" sceneStart={p.sceneStart} text={l} x={0.5} y={0} size={i === 1 ? 0.32 : 0.2} font="display" upper maxWidth={0.94} />
      </div>)}
    </div>
    <AbsoluteFill style={{opacity: led, backgroundImage: `radial-gradient(${th.flash} 30%, transparent 36%)`, backgroundSize: `${W * 0.018}px ${W * 0.018}px`, mixBlendMode: 'screen'}} />
  </AbsoluteFill>;
};

/* ---------- transitions (drawn on top, each ~0.3 s) ---------- */

/** Duotone flash that drains down the frame with a ragged edge, halftone border shrinking away. */
const Drain: React.FC<StudioProps> = (p) => {
  const {f, t, W, H} = useT();
  const th = themeOf(p.theme);
  const e = ramp(t, 0.03, n(p.len, 0.38), Easing.in(Easing.quad));
  const r = seeded(Math.floor(f / 2));
  const edge = Array.from({length: 11}, (_, i) => `${i * 10}% ${(e * 115 + (r() - 0.5) * 8).toFixed(1)}%`);
  const clip = `polygon(0 100%, 100% 100%, ${edge.reverse().join(', ')})`;
  const border = 1 - ramp(t, 0, 0.4);
  return <AbsoluteFill>
    <AbsoluteFill style={{clipPath: clip, background: th.flash, mixBlendMode: 'color'}} />
    <AbsoluteFill style={{clipPath: clip, background: th.flash, mixBlendMode: 'screen', opacity: 0.45}} />
    <AbsoluteFill style={{opacity: border, backgroundImage: `radial-gradient(${th.light ? th.accent : '#ffffff'} 30%, transparent 36%)`, backgroundSize: `${W * 0.02}px ${W * 0.02}px`,
      maskImage: 'radial-gradient(ellipse 60% 55% at 50% 50%, transparent 60%, #000 75%)', WebkitMaskImage: 'radial-gradient(ellipse 60% 55% at 50% 50%, transparent 60%, #000 75%)'}} />
  </AbsoluteFill>;
};

/** Ring of halftone dots expanding from the centre and fading. */
const Halftone: React.FC<StudioProps> = (p) => {
  const {t, W} = useT();
  const th = themeOf(p.theme);
  const e = ramp(t, 0, 0.4);
  const r0 = 20 + e * 60;
  return <AbsoluteFill style={{opacity: 1 - e, backgroundImage: `radial-gradient(${s(p.color, th.light ? th.accent : th.accent2)} 30%, transparent 36%)`,
    backgroundSize: `${W * 0.018}px ${W * 0.018}px`,
    maskImage: `radial-gradient(circle at 50% 45%, transparent ${r0 - 15}%, #000 ${r0}%, transparent ${r0 + 15}%)`,
    WebkitMaskImage: `radial-gradient(circle at 50% 45%, transparent ${r0 - 15}%, #000 ${r0}%, transparent ${r0 + 15}%)`}} />;
};

/** Pixel dissolve: theme blocks cover the cut for a few frames. */
const PixelCut: React.FC<StudioProps> = (p) => {
  const {f, W, H} = useT();
  const th = themeOf(p.theme);
  const cell = W / 9;
  const cols = 9, rows = Math.ceil(H / cell);
  const r = seeded(17);
  const blocks: React.ReactNode[] = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const at = r() * 5; const life = 2 + r() * 4;
    if (f >= at && f < at + life) blocks.push(<div key={`${x}-${y}`} style={{position: 'absolute', left: x * cell, top: y * cell, width: cell, height: cell,
      background: r() > 0.5 ? th.accent : th.accent2, opacity: 0.85}} />);
  }
  return <AbsoluteFill>{blocks}</AbsoluteFill>;
};

/** Wavy white-hot light streak with a glow sweeping up through the frame (ref 2). */
const Streak: React.FC<StudioProps> = (p) => {
  const {t, W, H} = useT();
  const th = themeOf(p.theme);
  const e = ramp(t, 0, 0.35, Easing.inOut(Easing.cubic));
  const L = H * 2.2;
  const d = `M ${W * 0.52} ${H * 1.05} C ${W * 0.3} ${H * 0.8}, ${W * 0.7} ${H * 0.6}, ${W * 0.45} ${H * 0.4} S ${W * 0.6} ${H * 0.1}, ${W * 0.5} ${-H * 0.05}`;
  return <svg width={W} height={H} style={{position: 'absolute', inset: 0, opacity: 1 - ramp(t, 0.3, 0.15)}}>
    <path d={d} fill="none" stroke={th.flash} strokeWidth={W * 0.06} strokeLinecap="round" strokeDasharray={`${L * 0.3} ${L}`} strokeDashoffset={L * (0.3 - e * 1.3)} style={{filter: `blur(${W * 0.02}px)`}} opacity={0.7} />
    <path d={d} fill="none" stroke="#fff" strokeWidth={W * 0.01} strokeLinecap="round" strokeDasharray={`${L * 0.3} ${L}`} strokeDashoffset={L * (0.3 - e * 1.3)} />
  </svg>;
};

const KINDS: Record<string, React.FC<StudioProps>> = {
  stage: Stage, subject: Subject, image: Image, line: Line, big: Big, select: Select, brackets: Brackets, boxed: Boxed, arc: Arc,
  crosses: Crosses, pixels: Pixels, squares: SquaresRow, ring: Ring, sweep: Sweep, pills: Pills, sparkles: Sparkles, widgets: Widgets,
  cards: Cards, pip: Pip, phone: Phone, stickers: Stickers, shades: Shades, poster: Poster, labels: Labels, endcard: EndCard, hook: Hook,
  drain: Drain, halftone: Halftone, pixelcut: PixelCut, streak: Streak,
};
export const STUDIO_KINDS = Object.keys(KINDS);

export const Studio: React.FC<StudioProps> = (p) => {
  const C = KINDS[p.kind];
  return C ? <C {...p} /> : null;
};
