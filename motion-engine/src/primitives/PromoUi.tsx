import React from 'react';
import {AbsoluteFill, OffthreadVideo, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {loadFont as loadInterTight} from '@remotion/google-fonts/InterTight';
import {loadFont as loadArchivo} from '@remotion/google-fonts/ArchivoBlack';
import {loadFont as loadBangers} from '@remotion/google-fonts/Bangers';
import {loadFont as loadMono} from '@remotion/google-fonts/JetBrainsMono';
import {loadFont as loadAnton} from '@remotion/google-fonts/Anton';
import {loadFont as loadPlayfair} from '@remotion/google-fonts/PlayfairDisplay';

/**
 * Building blocks of the app promo (Promo.tsx): the product's own interface redrawn as sharp vector UI, so the
 * camera can push into it, plus the caption styles and frame layouts the product offers. All fonts are OFL.
 */
const L = {subsets: ['latin' as const]};
export const SANS = loadInterTight('normal', {weights: ['400', '500', '600', '700', '800'], ...L}).fontFamily;
const ARCHIVO = loadArchivo('normal', {weights: ['400'], ...L}).fontFamily;
const BANGERS = loadBangers('normal', {weights: ['400'], ...L}).fontFamily;
export const MONO = loadMono('normal', {weights: ['400', '600'], ...L}).fontFamily;
const ANTON = loadAnton('normal', {weights: ['400'], ...L}).fontFamily;
const SERIF = loadPlayfair('italic', {weights: ['700'], ...L}).fontFamily;

export const C = {ink: '#04060d', panel: '#0b1228', panel2: '#070b1a', line: 'rgba(140,165,255,.16)', blue: '#7f9dff', deep: '#2f57ff', gold: '#f5cd65', red: '#ee4b3a', text: '#f3f6ff', dim: '#93a0c4', green: '#59d98c'};

// ---- easing (inputs in beats)
export const cl = (x: number) => Math.max(0, Math.min(1, x));
export const out = (x: number, p = 4) => 1 - Math.pow(1 - cl(x), p);
export const io = (x: number) => { const v = cl(x); return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; };
export const back = (x: number) => { const v = cl(x) - 1; return 1 + 2.4 * v * v * v + 1.4 * v * v; };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Decaying pulse that starts on `at`. */
export const kick = (b: number, at: number, len = 0.5) => (b < at ? 0 : Math.pow(1 - cl((b - at) / len), 3));

/** The product mark: three slanted bars that slide in one after the other. */
export const Mark: React.FC<{size: number; b?: number}> = ({size, b = 99}) => (
  <svg width={size * 1.5} height={size} viewBox="0 0 150 100" style={{overflow: 'visible', display: 'block'}}>
    {[0, 1, 2].map((i) => {
      const p = back((b - i * 0.12) / 0.7);
      return <path key={i} d={`M${30 + i * 42} 4 h30 l-34 92 h-30 z`} fill={['#ff6a4a', '#f5553f', '#e23c33'][i]} opacity={cl(p * 1.6)} transform={`translate(${(1 - p) * 40} ${(1 - p) * -90})`} />;
    })}
  </svg>
);

export const Cursor: React.FC<{x: number; y: number; s?: number; click?: number}> = ({x, y, s = 1, click = 0}) => (
  <div style={{position: 'absolute', left: x, top: y, width: 0, height: 0, zIndex: 50}}>
    {click > 0 ? <div style={{position: 'absolute', left: -70 * s, top: -70 * s, width: 140 * s, height: 140 * s, borderRadius: '50%', border: `${4 * s}px solid rgba(255,255,255,${0.75 * click})`, transform: `scale(${1.15 - click * 0.85})`}} /> : null}
    <svg width={62 * s} height={74 * s} viewBox="0 0 62 74" style={{position: 'absolute', left: -6 * s, top: -5 * s, transform: `scale(${1 - 0.16 * click})`, transformOrigin: '6px 5px', filter: 'drop-shadow(0 8px 10px rgba(0,0,0,.55))'}}>
      <path d="M6 5 L6 56 L19 45 L28 66 L38 61.5 L29 41.5 L46 40 Z" fill="#fff" stroke="#0a0d18" strokeWidth="4" strokeLinejoin="round" />
    </svg>
  </div>
);

export const Panel: React.FC<{style?: React.CSSProperties; children?: React.ReactNode}> = ({style, children}) => (
  <div style={{position: 'absolute', borderRadius: 34, background: `linear-gradient(160deg, #101a3a 0%, ${C.panel} 45%, ${C.panel2} 100%)`, border: `2px solid ${C.line}`,
    boxShadow: '0 50px 110px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.08)', color: C.text, fontFamily: SANS, overflow: 'hidden', ...style}}>{children}</div>
);

// ---- caption styles, with the sample words the product shows for each
export type CapId = 'bold' | 'creator' | 'stack' | 'steps' | 'snake' | 'orbit' | 'neon3d' | 'serif' | 'comic' | 'terminal' | 'simple' | 'marker';
export const CAPS: Record<CapId, {name: string; words: string[]}> = {
  bold: {name: 'Bold', words: ['Make', 'it', 'count']}, creator: {name: 'Creator Bold', words: ['BIG', 'THINGS', 'AHEAD']},
  stack: {name: 'Stack', words: ['BUILD', 'IT', 'UP']}, steps: {name: 'Steps', words: ['STEP', 'BY', 'STEP']},
  snake: {name: 'Snake', words: ['RIDE', 'THE', 'WAVE']}, orbit: {name: 'Orbit', words: ['ROUND', 'WE', 'GO']},
  neon3d: {name: 'Neon 3D', words: ['TURN', 'IT', 'UP']}, serif: {name: 'Paper Serif', words: ['In', 'full', 'bloom']},
  comic: {name: 'Comic Pop', words: ['KAPOW!']}, terminal: {name: 'Terminal', words: ['signal', 'found']},
  simple: {name: 'Simple', words: ['Make', 'it', 'count']}, marker: {name: 'Marker Sweep', words: ['Make', 'it', 'count']},
};
export const CAP_IDS = Object.keys(CAPS) as CapId[];

const extrude = (color: string, n: number, step: number) => Array.from({length: n}, (_, i) => `${((i + 1) * step).toFixed(2)}px ${((i + 1) * step).toFixed(2)}px 0 ${color}`).join(',');

/** One caption, `size` = font size; `b` = beats since it appeared (each word lands a quarter beat after the last). */
export const Cap: React.FC<{id: CapId; size: number; b?: number; color?: string; words?: string[]}> = ({id, size, b = 99, color, words}) => {
  const w = words ?? CAPS[id].words;
  const s = size;
  const shadow = `0 ${s * 0.05}px ${s * 0.18}px rgba(0,0,0,.65)`;
  const base: Record<CapId, React.CSSProperties> = {
    bold: {fontFamily: ARCHIVO, fontSize: s * 0.82, color: '#fff', textShadow: `0 0 ${s * 0.06}px #000, ${shadow}`},
    creator: {fontFamily: ANTON, fontSize: s, color: '#fff', textShadow: `0 ${s * 0.04}px 0 #000, ${shadow}`},
    stack: {fontFamily: ANTON, fontSize: s * 1.05, color: '#fff6d8', textShadow: shadow, lineHeight: 1.12},
    steps: {fontFamily: ANTON, fontSize: s, color: '#fff0c2', textShadow: shadow},
    snake: {fontFamily: BANGERS, fontSize: s * 1.1, color: '#8dfbb0', textShadow: `0 ${s * 0.05}px 0 #0c4a2b, ${shadow}`},
    orbit: {fontFamily: ANTON, fontSize: s * 0.92, color: '#dcd6ff', textShadow: shadow},
    neon3d: {fontFamily: ANTON, fontSize: s * 1.14, color: '#f4ff7a', textShadow: `${extrude('#ff4fd0', 3, s * 0.018)}, ${extrude('#6a35ff', 6, s * 0.018)}, 0 0 ${s * 0.5}px rgba(190,90,255,.55)`},
    serif: {fontFamily: SERIF, fontStyle: 'italic', fontSize: s, color: '#fff4df', textShadow: shadow},
    comic: {fontFamily: BANGERS, fontSize: s * 1.65, color: '#ffc93c', WebkitTextStroke: `${s * 0.035}px #b3170f`, textShadow: `${extrude('#e8361f', 5, s * 0.02)}`},
    terminal: {fontFamily: MONO, fontWeight: 600, fontSize: s * 0.76, color: '#8bf0b0', textShadow: `0 0 ${s * 0.3}px rgba(70,240,140,.5)`},
    simple: {fontFamily: SANS, fontWeight: 500, fontSize: s * 0.72, color: '#fff', textShadow: shadow},
    marker: {fontFamily: ARCHIVO, fontSize: s * 0.82, color: '#ffe06a', textShadow: shadow},
  };
  const accent = (i: number) => (id === 'creator' && i === 1 ? C.gold : id === 'terminal' && i === 1 ? '#ffd76a' : undefined);
  const cell = (word: string, i: number, extra: React.CSSProperties = {}) => {
    const p = back((b - i * 0.25) / 0.4);
    return <span key={i} style={{display: 'inline-block', opacity: cl((b - i * 0.25) / 0.12 + 0.01), transform: `translateY(${(1 - p) * s * 0.35}px) scale(${mix(0.72, 1, p)})`, ...(accent(i) && !color ? {color: accent(i)} : {}), ...extra}}>{word}</span>;
  };
  const st: React.CSSProperties = {...base[id], ...(color ? {color} : {}), whiteSpace: 'nowrap', lineHeight: base[id].lineHeight ?? 1.1, letterSpacing: id === 'terminal' ? 0 : '-0.01em'};
  const t = Math.min(b, 40);
  if (id === 'stack') return <div style={{...st, textAlign: 'center'}}>{w.map((x, i) => <div key={i}>{cell(x, i)}</div>)}</div>;
  if (id === 'steps') return <div style={{...st, position: 'relative', width: s * 5, height: s * 2.4}}>{w.map((x, i) => <div key={i} style={{position: 'absolute', left: i * s * 1.7, top: (2 - i) * s * 0.62}}>{cell(x, i)}</div>)}</div>;
  if (id === 'snake') return <div style={{...st, display: 'flex', gap: s * 0.3}}>{w.map((x, i) => <div key={i} style={{transform: `translateY(${Math.sin(t * 1.6 + i * 1.7) * s * 0.34}px) rotate(${Math.cos(t * 1.6 + i * 1.7) * 5}deg)`}}>{cell(x, i)}</div>)}</div>;
  if (id === 'orbit') return <div style={{...st, position: 'relative', width: s * 4.6, height: s * 2.6}}>{w.map((x, i) => {
    const a = t * 0.55 - 2 + i * 2.09;
    return <div key={i} style={{position: 'absolute', left: '50%', top: '50%', transform: `translate(-50%,-50%) translate(${Math.cos(a) * s * 1.35}px, ${Math.sin(a) * s * 0.8}px)`}}>{cell(x, i)}</div>;
  })}</div>;
  return <div style={{...st, display: 'flex', gap: s * 0.24, position: 'relative', transform: id === 'comic' ? 'rotate(-5deg)' : undefined}}>
    {id === 'marker' ? <div style={{position: 'absolute', left: -s * 0.2, right: -s * 0.2, top: s * 0.12, bottom: -s * 0.02, background: 'rgba(245,190,50,.32)', borderRadius: s * 0.1, transform: `scaleX(${out(b / 1.1, 3)})`, transformOrigin: 'left'}} /> : null}
    {w.map((x, i) => cell(x, i))}
  </div>;
};

// ---- footage in a clip
export type Shot = {src: string; from: number; heads?: [number, number, number][]};
/** Face centre around source second `t`: averaged over a second, so the crop glides instead of shaking. */
const faceAt = (heads: Shot['heads'], t: number): [number, number] => {
  if (!heads?.length) return [0.52, 0.27];
  let x = 0, y = 0, n = 0;
  for (let k = -5; k <= 5; k++) { const u = Math.max(0, Math.min(heads.length - 1.001, t * 10 + k)), i = Math.floor(u), q = u - i, a = heads[i], z = heads[Math.min(heads.length - 1, i + 1)]; x += mix(a[0], z[0], q); y += mix(a[1], z[1], q); n++; }
  return [x / n, y / n];
};
/** Footage cropped into a box with the speaker's face at `tx, ty` (0..1 of the box), as far as the frame reaches. */
export const Foot: React.FC<{shot: Shot; w: number; h: number; zoom?: number; tx?: number; ty?: number}> = ({shot, w, h, zoom = 1, tx = 0.5, ty = 0.36}) => {
  const frame = useCurrentFrame(), {fps} = useVideoConfig(), [fx, fy] = faceAt(shot.heads, (shot.from + frame) / fps);
  const sw = Math.max(w, (h * 9) / 16) * zoom, sh = (sw * 16) / 9;
  const x = Math.min(0, Math.max(w - sw, w * tx - fx * sw)), y = Math.min(0, Math.max(h - sh, h * ty - fy * sh));
  return <div style={{position: 'relative', width: w, height: h, overflow: 'hidden', background: '#05070f'}}>
    <OffthreadVideo src={staticFile(shot.src)} trimBefore={Math.round(shot.from)} muted style={{position: 'absolute', left: x, top: y, width: sw, height: sh, maxWidth: 'none'}} />
  </div>;
};

/** A drawn game scene (neon road) for the streamer layout, so no real game is shown. */
export const Game: React.FC<{w: number; h: number; b: number}> = ({w, h, b}) => {
  const hz = h * 0.42;
  return <svg width={w} height={h} style={{display: 'block', background: 'linear-gradient(#160a3c, #4b1a7a 40%, #0a0720 42%)'}}>
    <defs><linearGradient id="sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffd36a" /><stop offset="1" stopColor="#ff4f8b" /></linearGradient></defs>
    <circle cx={w / 2} cy={hz - h * 0.05} r={h * 0.2} fill="url(#sun)" />
    <path d={`M0 ${hz} L${w * 0.14} ${hz - h * 0.12} L${w * 0.26} ${hz - h * 0.03} L${w * 0.4} ${hz - h * 0.09} L${w * 0.5} ${hz} L${w * 0.66} ${hz - h * 0.11} L${w * 0.8} ${hz - h * 0.02} L${w * 0.9} ${hz - h * 0.08} L${w} ${hz} Z`} fill="#1b0f45" />
    <rect x="0" y={hz} width={w} height={h - hz} fill="#0b0726" />
    {Array.from({length: 9}, (_, i) => { const k = ((i + b * 2) % 9) / 9; const y = hz + (h - hz) * k * k; return <line key={i} x1="0" x2={w} y1={y} y2={y} stroke="#7b4dff" strokeOpacity={0.25 + k * 0.5} strokeWidth={1 + k * 3} />; })}
    {Array.from({length: 13}, (_, i) => <line key={i} x1={w / 2 + (i - 6) * w * 0.02} y1={hz} x2={w / 2 + (i - 6) * w * 0.28} y2={h} stroke="#7b4dff" strokeOpacity=".55" strokeWidth="2" />)}
    <g transform={`translate(${w / 2 + Math.sin(b * 1.4) * w * 0.12} ${h * 0.82})`}><path d={`M${-w * 0.09} 0 l${w * 0.025} ${-h * 0.07} h${w * 0.13} l${w * 0.025} ${h * 0.07} v${h * 0.05} h${-w * 0.18} z`} fill="#ff3d6e" /><rect x={-w * 0.075} y={h * 0.005} width={w * 0.035} height={h * 0.018} fill="#ffe27a" /><rect x={w * 0.04} y={h * 0.005} width={w * 0.035} height={h * 0.018} fill="#ffe27a" /></g>
  </svg>;
};

export type LayoutId = 'fill' | 'fit' | 'upper' | 'lower' | 'inset' | 'square' | 'landscape' | 'smart' | 'streamer' | 'podcast' | 'custom';
export const LAYOUTS: Record<LayoutId, {name: string; sub: string}> = {
  fit: {name: 'Vertical fit', sub: 'the whole frame'}, fill: {name: 'Vertical fill', sub: 'edge to edge'}, upper: {name: 'Vertical upper', sub: ''}, lower: {name: 'Vertical lower', sub: ''}, inset: {name: 'Vertical inset', sub: ''},
  square: {name: 'Square', sub: '1:1'}, landscape: {name: 'Landscape', sub: '16:9'}, smart: {name: 'Smart portrait', sub: 'follows the face'}, streamer: {name: 'Streamer', sub: 'facecam + game'},
  podcast: {name: 'Podcast', sub: 'speaker split'}, custom: {name: 'Custom split', sub: 'draw your own'},
};
export const LAYOUT_IDS = Object.keys(LAYOUTS) as LayoutId[];

/** The product's little frame-layout icons. */
export const LayoutIcon: React.FC<{id: LayoutId; h: number}> = ({id, h}) => {
  const w = h * 0.56, blue = 'linear-gradient(160deg,#7f97e6,#4560b8)', gold = 'linear-gradient(#f5cd65,#c99a35)';
  const box = (st: React.CSSProperties) => <div style={{position: 'absolute', background: blue, ...st}} />;
  const wide = id === 'landscape' ? h * 0.95 : id === 'square' ? h * 0.7 : w;
  const tall = id === 'landscape' ? h * 0.54 : id === 'square' ? h * 0.7 : h;
  return <div style={{height: h, display: 'grid', placeItems: 'center'}}><div style={{position: 'relative', width: wide, height: tall, borderRadius: h * 0.08, overflow: 'hidden', background: '#1a2140', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.12)'}}>
    {['fill', 'smart', 'square', 'landscape'].includes(id) ? box({inset: 0}) : null}
    {id === 'fit' ? box({left: 0, right: 0, top: '33%', height: '34%'}) : null}{id === 'upper' ? box({left: 0, right: 0, top: '4%', height: '78%'}) : null}
    {id === 'lower' ? box({left: 0, right: 0, bottom: '4%', height: '78%'}) : null}{id === 'inset' ? box({left: '8%', right: '8%', top: '12%', bottom: '14%'}) : null}
    {id === 'streamer' ? <>{box({left: 0, right: 0, top: 0, height: '32%', background: gold})}{box({left: 0, right: 0, bottom: 0, height: '66%'})}</> : null}
    {id === 'podcast' ? <>{box({left: 0, right: 0, top: 0, height: '49%', background: 'linear-gradient(#9db0f2,#7288d6)'})}{box({left: 0, right: 0, bottom: 0, height: '49%', background: 'linear-gradient(#6f78b8,#4b5290)'})}</> : null}
    {id === 'custom' ? <>{box({left: 0, right: 0, top: 0, height: '49%', background: 'linear-gradient(#8fc0ff,#5f8ee0)'})}{box({left: 0, right: 0, bottom: 0, height: '49%', background: gold})}</> : null}
    {id === 'smart' ? <div style={{position: 'absolute', left: '28%', right: '28%', top: '24%', height: '26%', border: `${Math.max(1.5, h * 0.025)}px solid ${C.gold}`, borderRadius: h * 0.04}} /> : null}
    <div style={{position: 'absolute', left: '28%', right: '28%', bottom: '10%', height: Math.max(2, h * 0.035), background: '#fff', borderRadius: 9}} />
  </div></div>;
};

/** The 9:16 result: footage in a frame layout with a caption. */
export const ClipView: React.FC<{w: number; h: number; a: Shot; b2?: Shot; layout?: LayoutId; cap?: CapId | null; capB?: number; beat: number; capColor?: string; capWords?: string[]; capSize?: number; capY?: number;
  zoom?: number; ty?: number; children?: React.ReactNode}> = ({w, h, a, b2, layout = 'fill', cap = 'bold', capB = 99, beat, capColor, capWords, capSize = 0.15, capY = 0.74, zoom = 1.25, ty, children}) => {
  let body: React.ReactNode;
  if (layout === 'streamer') body = <><Foot shot={a} w={w} h={h * 0.36} zoom={1.45} ty={0.45} /><div style={{height: h * 0.006, background: '#151515'}} /><Game w={w} h={h * 0.634} b={beat} /></>;
  else if (layout === 'podcast') body = <><Foot shot={a} w={w} h={h * 0.497} zoom={1.4} ty={0.42} /><div style={{height: h * 0.006, background: C.gold}} /><Foot shot={b2 ?? a} w={w} h={h * 0.497} zoom={1.4} ty={0.42} /></>;
  else if (layout === 'custom') body = <><Foot shot={b2 ?? a} w={w} h={h * 0.6} zoom={1.45} ty={0.4} /><div style={{height: h * 0.006, background: C.gold}} /><Game w={w} h={h * 0.394} b={beat} /></>;
  else if (layout === 'square' || layout === 'fit' || layout === 'landscape') {
    const fh = layout === 'square' ? w : (w * 9) / 16;
    body = <><AbsoluteFill style={{filter: 'blur(26px) brightness(.45)', transform: 'scale(1.15)'}}><Foot shot={a} w={w} h={h} zoom={1.4} /></AbsoluteFill><div style={{position: 'absolute', left: 0, top: (h - fh) / 2}}><Foot shot={a} w={w} h={fh} zoom={layout === 'square' ? 1.25 : 1.02} ty={0.4} /></div></>;
  } else body = <Foot shot={a} w={w} h={h} zoom={zoom} ty={ty ?? (layout === 'smart' ? 0.36 : 0.3)} />;
  const box = layout === 'smart' ? out((beat - 0.35) / 0.6) : 0;
  return <div style={{position: 'relative', width: w, height: h, overflow: 'hidden', background: '#0a0d18'}}>
    {body}
    <div style={{position: 'absolute', inset: 0, background: 'linear-gradient(transparent 55%, rgba(3,5,12,.55))'}} />
    {box ? <div style={{position: 'absolute', left: w * 0.5, top: h * 0.35, width: w * 0.56, height: w * 0.62, transform: `translate(-50%,-50%) scale(${mix(1.6, 1, box)})`, opacity: box}}>
      {[[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y], i) => <div key={i} style={{position: 'absolute', [x ? 'right' : 'left']: 0, [y ? 'bottom' : 'top']: 0, width: '26%', height: '23%', borderColor: C.gold, borderStyle: 'solid', borderWidth: 0, [x ? 'borderRightWidth' : 'borderLeftWidth']: w * 0.011, [y ? 'borderBottomWidth' : 'borderTopWidth']: w * 0.011}} />)}
    </div> : null}
    {cap ? <div style={{position: 'absolute', left: 0, right: 0, top: h * capY, transform: 'translateY(-50%)', display: 'grid', placeItems: 'center'}}><Cap id={cap} size={w * capSize} b={capB} color={capColor} words={capWords} /></div> : null}
    {children}
  </div>;
};

export const Phone: React.FC<{w: number; h: number; style?: React.CSSProperties; glow?: number; children?: React.ReactNode}> = ({w, h, style, glow = 0.35, children}) => (
  <div style={{position: 'absolute', width: w, height: h, borderRadius: w * 0.075, overflow: 'hidden', background: '#05070f',
    boxShadow: `0 0 0 ${Math.max(2, w * 0.005)}px rgba(190,205,255,.28), 0 ${w * 0.1}px ${w * 0.24}px rgba(0,0,0,.7), 0 0 ${w * 0.3}px rgba(70,110,255,${glow})`, ...style}}>{children}</div>
);
