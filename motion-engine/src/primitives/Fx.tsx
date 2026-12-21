import React from 'react';
import {AbsoluteFill, Easing, Freeze, Img, interpolate, OffthreadVideo, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {fontFor} from './fonts';
import {SubjectLayer} from './SubjectLayer';
import {seeded} from './util';
import {SKILL_FX, SKILL_KINDS, type SkillKind} from './SkillFx';

/**
 * Effect overlays and compositing pieces, one `fx` layer each. Text effects follow the motion
 * design rules: words fade up from blur with a small rise, no bounce on editorial text.
 */
export type FxKind = 'spotlight' | 'depth-scatter' | 'video-wall' | 'ui-world' | 'clone' | 'shatter' | 'before-after' | 'freeze-sticker'
  | 'headline-wall' | 'sticky' | 'doodle' | 'glass-type' | 'stack' | 'scene-text' | 'serif-flow' | 'cover-story' | 'comments'
  | 'chips' | 'prompt-box' | 'checklist' | 'chart' | 'bokeh' | 'solid' | 'green-screen-bg' | 'paper' | SkillKind;
export const FX_KINDS: FxKind[] = ['spotlight', 'depth-scatter', 'video-wall', 'ui-world', 'clone', 'shatter', 'before-after', 'freeze-sticker',
  'headline-wall', 'sticky', 'doodle', 'glass-type', 'stack', 'scene-text', 'serif-flow', 'cover-story', 'comments', 'chips', 'prompt-box',
  'checklist', 'chart', 'bokeh', 'solid', 'green-screen-bg', 'paper', ...SKILL_KINDS];

export type Head = {x: number; y: number; h: number};
export type FxProps = {kind: FxKind; head?: (frame: number) => Head | null; video?: string; subject?: string; objectPosition?: string;
  sceneStart: number; text?: string; words?: string[]; items?: (string | {name?: string; text: string; value?: number})[];
  photos?: string[]; clips?: string[]; color?: string; accent?: string; half?: 'back' | 'front'; x?: number; y?: number;
  label?: string; chart?: 'bar' | 'line'; image?: string; [k: string]: unknown};

const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const out = Easing.out(Easing.cubic);
const useT = () => { const f = useCurrentFrame(); const {fps, width, height, durationInFrames} = useVideoConfig(); return {f, fps, W: width, H: height, D: durationInFrames, t: f / fps}; };

/** Blur-to-sharp rise for one item that starts at `at` seconds. */
const rise = (t: number, at: number, len = 0.45) => {
  const e = interpolate(t, [at, at + len], [0, 1], {...clamp, easing: out});
  return {opacity: e, filter: `blur(${((1 - e) * 10).toFixed(2)}px)`, transform: `translateY(${((1 - e) * 18).toFixed(2)}px)`};
};

const Spotlight: React.FC<FxProps> = ({head, sceneStart}) => {
  const {f, W, H} = useT();
  const hd = head?.(sceneStart + f) ?? {x: 0.5, y: 0.35, h: 0.12};
  const r = Math.max(W, H) * (0.12 + hd.h * 0.7);
  const e = interpolate(f, [0, 12], [0, 1], clamp);
  return <AbsoluteFill style={{opacity: e, background: `radial-gradient(circle ${r}px at ${hd.x * W}px ${(hd.y + hd.h * 0.6) * H}px, rgba(0,0,0,0) 0%, rgba(0,0,0,0) 40%, rgba(0,0,0,.95) 100%)`}} />;
};

const Bokeh: React.FC<FxProps> = ({color = '#ffd38a'}) => {
  const {f, W, H} = useT();
  const rnd = seeded(7);
  const orbs = Array.from({length: 18}, () => ({x: rnd(), y: rnd(), r: 0.02 + rnd() * 0.06, s: rnd() * 2 - 1, o: 0.25 + rnd() * 0.5}));
  return <AbsoluteFill style={{mixBlendMode: 'screen'}}>{orbs.map((o, i) => (
    <div key={i} style={{position: 'absolute', left: (o.x + Math.sin(f / 60 + i) * 0.02) * W, top: (o.y + o.s * f / 900) * H, width: o.r * W, height: o.r * W,
      borderRadius: '50%', background: `radial-gradient(circle, ${color} 0%, ${color}88 45%, transparent 70%)`, opacity: o.o * interpolate(f, [0, 15], [0, 1], clamp), filter: 'blur(2px)'}} />))}
  </AbsoluteFill>;
};

const DepthScatter: React.FC<FxProps> = ({words = ['focus', 'build', 'ship', 'learn', 'grow', 'repeat'], half = 'back', color = '#fff', head, sceneStart}) => {
  const {f, t, W, H} = useT();
  const hd = head?.(sceneStart + f) ?? {x: 0.5, y: 0.3, h: 0.12};
  return <AbsoluteFill>{words.map((w, i) => {
    if ((i % 2 === 0) !== (half === 'back')) return null; // even words behind the subject, odd in front
    const rnd = seeded(31 + i);
    const d = half === 'back' ? 0.15 + rnd() * 0.4 : 0.65 + rnd() * 0.35; // depth 0 far .. 1 near
    const ang = (i / words.length) * Math.PI * 2 - Math.PI / 2;
    const rx = 0.32 + rnd() * 0.12, ry = 0.18 + rnd() * 0.1;
    const x = hd.x + Math.cos(ang + t * 0.15 * (0.5 + d)) * rx, y = hd.y + 0.12 + Math.sin(ang + t * 0.15 * (0.5 + d)) * ry;
    const size = W * (0.045 + d * 0.06);
    const hw = (w.length * size * 0.3) / W; // keep the whole word on screen
    const xs = Math.min(1 - 0.03 - hw, Math.max(0.03 + hw, x));
    const r = rise(t, 0.12 * i);
    return <div key={i} style={{position: 'absolute', left: xs * W, top: y * H, transform: `translate(-50%,-50%) ${r.transform}`, opacity: r.opacity * (0.55 + d * 0.45),
      filter: `blur(${(half === 'back' ? (1 - d) * 5 : (d - 0.65) * 10).toFixed(2)}px)`, fontFamily: fontFor('display'), fontSize: size, color, textTransform: 'uppercase',
      textShadow: '0 6px 24px rgba(0,0,0,.45)', whiteSpace: 'nowrap'}}>{w}</div>;
  })}</AbsoluteFill>;
};

const VideoWall: React.FC<FxProps> = ({video, clips = [], photos = [], sceneStart}) => {
  const {f, W, H} = useT();
  const cols = W > H ? 4 : 3, rows = W > H ? 3 : 4;
  const srcs = [...clips, ...photos];
  return <AbsoluteFill style={{background: '#0b0b0e', display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: W * 0.01, padding: W * 0.01}}>
    {Array.from({length: cols * rows}, (_, i) => {
      const src = srcs.length ? srcs[i % srcs.length] : video;
      const e = interpolate(f, [i * 1.5, i * 1.5 + 10], [0, 1], {...clamp, easing: out});
      const style: React.CSSProperties = {width: '100%', height: '100%', objectFit: 'cover', borderRadius: W * 0.012, filter: `hue-rotate(${(i * 37) % 360}deg) saturate(${0.7 + (i % 3) * 0.2}) brightness(.75)`};
      return <div key={i} style={{opacity: e, transform: `scale(${0.85 + 0.15 * e})`, overflow: 'hidden', borderRadius: W * 0.012}}>
        {!src ? null : /\.(jpe?g|png|webp)$/i.test(src) ? <Img src={staticFile(src)} style={style} />
          : <OffthreadVideo src={staticFile(src)} muted startFrom={sceneStart + (i * 23) % 120} style={style} />}
      </div>;
    })}
  </AbsoluteFill>;
};

const UiWorld: React.FC<FxProps> = ({accent = '#7c5cff', label = 'Dashboard'}) => {
  const {f, t, W, H} = useT();
  const u = W / 100;
  const bar = (i: number, h: number) => interpolate(t, [0.3 + i * 0.06, 0.9 + i * 0.06], [0, h], {...clamp, easing: out});
  return <AbsoluteFill style={{background: 'linear-gradient(160deg,#101322,#0a0b12)', fontFamily: fontFor('sans'), color: '#e7e9f3', padding: 3 * u, display: 'flex', gap: 2.5 * u}}>
    <div style={{width: 18 * u, borderRadius: 2 * u, background: 'rgba(255,255,255,.04)', padding: 2 * u, display: 'flex', flexDirection: 'column', gap: 2 * u, ...rise(t, 0)}}>
      <div style={{width: 6 * u, height: 6 * u, borderRadius: 1.5 * u, background: accent}} />
      {Array.from({length: 6}, (_, i) => <div key={i} style={{height: 1.4 * u, width: `${60 + (i * 13) % 35}%`, borderRadius: u, background: 'rgba(255,255,255,.12)'}} />)}
    </div>
    <div style={{flex: 1, display: 'flex', flexDirection: 'column', gap: 2.5 * u}}>
      <div style={{fontSize: 3.6 * u, fontWeight: 800, ...rise(t, 0.1)}}>{label}</div>
      <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 * u}}>
        {['Views', 'Watch time', 'Followers', 'Saves'].map((k, i) => <div key={k} style={{borderRadius: 2 * u, padding: 2 * u, background: 'rgba(255,255,255,.05)', border: '1px solid rgba(255,255,255,.08)', ...rise(t, 0.15 + i * 0.07)}}>
          <div style={{fontSize: 2.2 * u, opacity: 0.6}}>{k}</div>
          <div style={{fontSize: 4.4 * u, fontWeight: 800}}>{Math.round(interpolate(t, [0.3, 1.4], [0, [128, 42, 9, 3][i]], {...clamp, easing: out}))}{['K', 'h', 'K', 'K'][i]}</div>
        </div>)}
      </div>
      <div style={{flex: 1, borderRadius: 2 * u, background: 'rgba(255,255,255,.04)', display: 'flex', alignItems: 'flex-end', gap: 1.4 * u, padding: 2 * u, ...rise(t, 0.3)}}>
        {Array.from({length: 12}, (_, i) => <div key={i} style={{flex: 1, height: `${bar(i, 25 + ((i * 37) % 70))}%`, borderRadius: u, background: i === 9 ? accent : 'rgba(255,255,255,.18)'}} />)}
      </div>
    </div>
    <div style={{position: 'absolute', inset: 0, background: `radial-gradient(circle at 50% ${30 + Math.sin(f / 40) * 4}%, ${accent}22, transparent 60%)`}} />
  </AbsoluteFill>;
};

const Clone: React.FC<FxProps> = ({subject, objectPosition, sceneStart}) => {
  const {f} = useT();
  if (!subject) return null;
  const copies = [{dx: -0.36, s: 0.72, lag: 10}, {dx: 0.36, s: 0.72, lag: 20}];
  return <AbsoluteFill>{copies.map((c, i) => {
    const e = interpolate(f, [i * 6, i * 6 + 12], [0, 1], {...clamp, easing: out});
    return <AbsoluteFill key={i} style={{transform: `translateX(${c.dx * 100 * e}%) scale(${1 - (1 - c.s) * e})`, transformOrigin: '50% 100%', opacity: e, filter: 'brightness(.85) saturate(.9)'}}>
      <SubjectLayer src={subject} startFrom={Math.max(0, sceneStart - c.lag)} objectPosition={objectPosition} shadow />
    </AbsoluteFill>;
  })}</AbsoluteFill>;
};

/** Breaks the shot into 3D shards that fly apart, revealing what is underneath. */
const Shatter: React.FC<FxProps> = ({video, objectPosition, sceneStart}) => {
  const {f, fps, W, H} = useT();
  if (!video) return null;
  const rnd = seeded(5);
  const n = 4, m = 6;
  const shards: {poly: string; cx: number; cy: number}[] = [];
  const jx = Array.from({length: (n + 1) * (m + 1)}, (_, i) => (i % (n + 1) === 0 || i % (n + 1) === n ? 0 : (rnd() - 0.5) * 0.12));
  const jy = Array.from({length: (n + 1) * (m + 1)}, (_, i) => (i < n + 1 || i >= m * (n + 1) ? 0 : (rnd() - 0.5) * 0.08));
  const P = (i: number, j: number) => [i / n + jx[j * (n + 1) + i], j / m + jy[j * (n + 1) + i]];
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
    for (const tri of [[a, b, c], [a, c, d]]) shards.push({poly: tri.map(([x, y]) => `${(x * 100).toFixed(2)}% ${(y * 100).toFixed(2)}%`).join(','), cx: (tri[0][0] + tri[1][0] + tri[2][0]) / 3, cy: (tri[0][1] + tri[1][1] + tri[2][1]) / 3});
  }
  const t0 = fps * 0.25;
  return <AbsoluteFill style={{perspective: 1600}}>{shards.map((s, i) => {
    const r = seeded(100 + i);
    const k = interpolate(f, [t0 + r() * 4, t0 + fps * 0.9], [0, 1], {...clamp, easing: Easing.in(Easing.quad)});
    const dx = (s.cx - 0.5) * W * 1.4 * k, dy = ((s.cy - 0.5) * H * 1.1 + H * 0.4 * k) * k, dz = (r() * 900 - 200) * k;
    return <AbsoluteFill key={i} style={{clipPath: `polygon(${s.poly})`, transform: `translate3d(${dx}px, ${dy}px, ${dz}px) rotateX(${(r() - 0.5) * 220 * k}deg) rotateY(${(r() - 0.5) * 220 * k}deg)`,
      transformOrigin: `${s.cx * 100}% ${s.cy * 100}%`, opacity: 1 - interpolate(k, [0.7, 1], [0, 1], clamp), filter: `brightness(${1 + 0.4 * k})`}}>
      <Freeze frame={0}><OffthreadVideo src={staticFile(video)} muted startFrom={sceneStart} style={{width: '100%', height: '100%', objectFit: 'cover', objectPosition}} /></Freeze>
    </AbsoluteFill>;
  })}</AbsoluteFill>;
};

const BeforeAfter: React.FC<FxProps> = ({video, objectPosition, sceneStart, label = 'BEFORE', text = 'AFTER', delay = 0}) => {
  const {f: f0, fps, W, H} = useT();
  if (!video) return null;
  // delay (s): hold the flat shot before the slider moves, e.g. while a reveal plays over the start
  const f = f0 - Number(delay) * fps;
  const x = interpolate(f, [0, fps * 0.5, fps * 1.3, fps * 1.9], [1, 0.5, 0.5, 0.35], {...clamp, easing: Easing.inOut(Easing.cubic)});
  const tag = (s: string, left: boolean): React.CSSProperties => ({position: 'absolute', top: H * 0.06, [left ? 'left' : 'right']: W * 0.05, padding: `${W * 0.01}px ${W * 0.022}px`,
    borderRadius: 999, background: 'rgba(0,0,0,.55)', color: '#fff', fontFamily: fontFor('sans'), fontWeight: 800, fontSize: W * 0.032, letterSpacing: '.08em'});
  return <AbsoluteFill>
    <AbsoluteFill style={{clipPath: `inset(0 ${(1 - x) * 100}% 0 0)`}}>
      <OffthreadVideo src={staticFile(video)} muted startFrom={sceneStart} style={{width: '100%', height: '100%', objectFit: 'cover', objectPosition, filter: 'grayscale(.85) contrast(.8) brightness(.85)'}} />
    </AbsoluteFill>
    <div style={{position: 'absolute', top: 0, bottom: 0, left: x * W - 2, width: 4, background: '#fff', boxShadow: '0 0 24px rgba(0,0,0,.5)'}}>
      <div style={{position: 'absolute', top: '50%', left: -W * 0.03, width: W * 0.06, height: W * 0.06, borderRadius: '50%', background: '#fff', transform: 'translateY(-50%)'}} />
    </div>
    <div style={tag(label, true)}>{label}</div><div style={tag(text, false)}>{text}</div>
  </AbsoluteFill>;
};

const FreezeSticker: React.FC<FxProps> = ({subject, objectPosition, sceneStart, label = 'THIS GUY', accent = '#ffd400'}) => {
  const {f, fps, W, H} = useT();
  if (!subject) return null;
  const s = spring({frame: f, fps, config: {damping: 14, stiffness: 160}});
  const outline = Math.max(4, W * 0.008);
  return <AbsoluteFill>
    <AbsoluteFill style={{background: 'rgba(10,10,14,.55)', opacity: Math.min(1, f / 6)}} />
    <AbsoluteFill style={{transform: `translate(${-0.12 * W * s}px, ${0.02 * H * s}px) scale(${1 - 0.25 * s}) rotate(${-6 * s}deg)`, transformOrigin: '50% 40%',
      filter: `drop-shadow(${outline}px 0 0 #fff) drop-shadow(-${outline}px 0 0 #fff) drop-shadow(0 ${outline}px 0 #fff) drop-shadow(0 -${outline}px 0 #fff) drop-shadow(0 20px 30px rgba(0,0,0,.5))`}}>
      <Freeze frame={0}><SubjectLayer src={subject} startFrom={sceneStart} objectPosition={objectPosition} shadow={false} /></Freeze>
    </AbsoluteFill>
    <div style={{position: 'absolute', right: W * 0.07, top: H * 0.22, ...rise(f / fps, 0.35), transform: `${rise(f / fps, 0.35).transform} rotate(4deg)`,
      background: accent, color: '#111', fontFamily: fontFor('display'), fontSize: W * 0.075, padding: `${W * 0.01}px ${W * 0.03}px`, borderRadius: W * 0.015}}>{label}</div>
    <svg width={W} height={H} style={{position: 'absolute', inset: 0}}>
      <path d={`M ${W * 0.8} ${H * 0.29} Q ${W * 0.72} ${H * 0.36} ${W * 0.6} ${H * 0.36}`} stroke="#fff" strokeWidth={W * 0.008} fill="none" strokeLinecap="round"
        strokeDasharray={W} strokeDashoffset={W * (1 - interpolate(f, [fps * 0.4, fps * 0.8], [0, 1], clamp))} />
    </svg>
  </AbsoluteFill>;
};

const HeadlineWall: React.FC<FxProps> = ({text = 'BUILD IN PUBLIC', color = '#fff', accent = '#ffd400'}) => {
  const {f, W, H} = useT();
  const rows = 9, size = H / rows * 0.92;
  return <AbsoluteFill style={{background: '#0d0d10', overflow: 'hidden'}}>
    {Array.from({length: rows}, (_, r) => {
      const dir = r % 2 ? 1 : -1, x = ((f * 3 * dir) % (W * 1.5));
      return <div key={r} style={{position: 'absolute', top: r * (H / rows), left: -W * 0.5 + x, whiteSpace: 'nowrap', fontFamily: fontFor('display'), fontSize: size,
        lineHeight: 1, color: r === Math.floor(rows / 2) ? accent : color, opacity: interpolate(f, [r * 1.5, r * 1.5 + 8], [0, r === Math.floor(rows / 2) ? 1 : 0.22], clamp), textTransform: 'uppercase'}}>
        {`${text} · `.repeat(6)}</div>;
    })}
  </AbsoluteFill>;
};

const Sticky: React.FC<FxProps> = ({head, sceneStart, text = 'Founder', accent = '#ffd400'}) => {
  const {f, fps, W, H} = useT();
  const hd = head?.(sceneStart + f) ?? {x: 0.5, y: 0.3, h: 0.12};
  const ax = hd.x * W + hd.h * H * 0.5, ay = hd.y * H;
  const lx = ax + W * 0.14, ly = ay - H * 0.07;
  const e = interpolate(f, [0, fps * 0.35], [0, 1], {...clamp, easing: out});
  return <AbsoluteFill>
    <svg width={W} height={H} style={{position: 'absolute'}}><circle cx={ax} cy={ay} r={W * 0.008} fill="#fff" opacity={e} />
      <line x1={ax} y1={ay} x2={ax + (lx - ax) * e} y2={ay + (ly - ay) * e} stroke="#fff" strokeWidth={W * 0.004} /></svg>
    <div style={{position: 'absolute', left: lx, top: ly, transform: 'translate(0,-50%)', opacity: e, background: 'rgba(255,255,255,.92)', color: '#111',
      fontFamily: fontFor('sans'), fontWeight: 800, fontSize: W * 0.036, padding: `${W * 0.012}px ${W * 0.025}px`, borderRadius: 999, borderLeft: `${W * 0.012}px solid ${accent}`, whiteSpace: 'nowrap'}}>{text}</div>
  </AbsoluteFill>;
};

/** Hand-drawn marks with line boil: the stroke wobbles to a new random shape every 3 frames. */
const Doodle: React.FC<FxProps> = ({head, sceneStart, color = '#ffe14d'}) => {
  const {f, fps, W, H} = useT();
  const hd = head?.(sceneStart + f) ?? {x: 0.5, y: 0.3, h: 0.12};
  const seed = Math.floor(f / 3) % 6;
  const draw = (at: number) => 1 - interpolate(f, [fps * at, fps * (at + 0.45)], [0, 1], {...clamp, easing: out});
  const cx = hd.x * W, cy = hd.y * H, r = hd.h * H * 0.85;
  const sw = W * 0.009;
  const L = W * 3;
  return <AbsoluteFill>
    <svg width={W} height={H} style={{position: 'absolute'}}>
      <defs><filter id={`boil-${seed}`}><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves={2} seed={seed} /><feDisplacementMap in="SourceGraphic" scale={W * 0.006} /></filter></defs>
      <g filter={`url(#boil-${seed})`} fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
        <ellipse cx={cx} cy={cy} rx={r * 0.95} ry={r * 1.15} strokeDasharray={L} strokeDashoffset={L * draw(0.1)} transform={`rotate(-8 ${cx} ${cy})`} />
        <path d={`M ${cx + r * 2.6} ${cy - r * 1.6} C ${cx + r * 2.2} ${cy - r * 0.4}, ${cx + r * 1.8} ${cy - r * 0.2}, ${cx + r * 1.15} ${cy - r * 0.15} m 0 0 l ${r * 0.35} ${-r * 0.3} m ${-r * 0.35} ${r * 0.3} l ${r * 0.45} ${r * 0.15}`}
          strokeDasharray={L} strokeDashoffset={L * draw(0.45)} />
        <path d={`M ${W * 0.15} ${H * 0.82} q ${W * 0.18} ${-H * 0.012} ${W * 0.35} 0 t ${W * 0.35} 0`} strokeDasharray={L} strokeDashoffset={L * draw(0.7)} />
        <path d={`M ${W * 0.17} ${H * 0.18} l ${W * 0.02} ${W * 0.05} l ${W * 0.05} ${W * 0.006} l ${-W * 0.04} ${W * 0.035} l ${W * 0.015} ${W * 0.05} l ${-W * 0.045} ${-W * 0.028} l ${-W * 0.045} ${W * 0.028} l ${W * 0.015} ${-W * 0.05} l ${-W * 0.04} ${-W * 0.035} l ${W * 0.05} ${-W * 0.006} z`}
          strokeDasharray={L} strokeDashoffset={L * draw(0.9)} />
      </g>
    </svg>
  </AbsoluteFill>;
};

const GlassType: React.FC<FxProps> = ({text = 'Clarity', x = 0.5, y = 0.7}) => {
  const {f, fps, W, H} = useT();
  const s = interpolate(f, [0, fps * 0.6], [0, 1], {...clamp, easing: out});
  const sheen = ((f / fps) * 0.6) % 1.6 - 0.3;
  return <div style={{position: 'absolute', left: x * W, top: y * H, transform: `translate(-50%,-50%) perspective(1200px) rotateX(${(1 - s) * 30 + 8}deg) rotateY(-10deg)`, opacity: s,
    padding: `${W * 0.03}px ${W * 0.06}px`, borderRadius: W * 0.05, background: 'rgba(255,255,255,.14)', backdropFilter: 'blur(18px) saturate(1.4)', WebkitBackdropFilter: 'blur(18px) saturate(1.4)',
    border: '1.5px solid rgba(255,255,255,.4)', boxShadow: '0 30px 80px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.5)', overflow: 'hidden'}}>
    <div style={{fontFamily: fontFor('sans'), fontWeight: 800, fontSize: W * 0.12, letterSpacing: '-0.04em', color: 'rgba(255,255,255,.95)', textShadow: '0 2px 0 rgba(255,255,255,.3), 0 10px 30px rgba(0,0,0,.25)'}}>{text}</div>
    <div style={{position: 'absolute', top: 0, bottom: 0, left: `${sheen * 100}%`, width: '25%', background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent)', transform: 'skewX(-20deg)'}} />
  </div>;
};

const Stack: React.FC<FxProps> = ({photos = [], items = ['Idea', 'Script', 'Shoot', 'Edit'], accent = '#7c5cff'}) => {
  const {f, fps, W, H} = useT();
  const cards = photos.length ? photos.slice(0, 5) : items.slice(0, 5);
  return <AbsoluteFill style={{perspective: 1800}}>
    {cards.map((c, i) => {
      const s = spring({frame: f - i * 5, fps, config: {damping: 16, stiffness: 140}});
      const top = cards.length - 1 - i;
      const shuffle = interpolate(f, [fps * 1.2, fps * 1.7], [0, 1], {...clamp, easing: Easing.inOut(Easing.cubic)});
      const lift = i === cards.length - 1 ? Math.sin(shuffle * Math.PI) * -H * 0.25 : 0;
      return <div key={i} style={{position: 'absolute', left: '50%', top: '58%', width: W * 0.62, height: W * 0.42, marginLeft: -W * 0.31, marginTop: -W * 0.21,
        transform: `translateY(${(top * -H * 0.035) * s + (1 - s) * H * 0.4 + lift}px) translateZ(${-top * 60}px) rotateX(18deg) rotateZ(${(i - cards.length / 2) * 2.5}deg)`,
        borderRadius: W * 0.03, overflow: 'hidden', background: i % 2 ? '#1d1f29' : accent, boxShadow: '0 30px 60px rgba(0,0,0,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: s}}>
        {photos.length ? <Img src={staticFile(c as string)} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
          : <span style={{fontFamily: fontFor('display'), fontSize: W * 0.09, color: '#fff', textTransform: 'uppercase'}}>{typeof c === 'string' ? c : c.text}</span>}
      </div>;
    })}
  </AbsoluteFill>;
};

const SceneText: React.FC<FxProps> = ({text = 'STUDIO', color = '#fff', x = 0.5, y = 0.2}) => {
  const {f, fps, W, H} = useT();
  const e = interpolate(f, [0, fps * 0.7], [0, 1], {...clamp, easing: out});
  return <div style={{position: 'absolute', left: x * W, top: y * H, transform: `translate(-50%,-50%) perspective(1400px) rotateY(${-22 + 3 * Math.sin(f / 50)}deg) rotateX(4deg)`,
    fontFamily: fontFor('display'), fontSize: Math.min(W * 0.3, (W * 1.15) / Math.max(1, text.length)), color, opacity: 0.92 * e, letterSpacing: `${(1 - e) * 0.2}em`, textTransform: 'uppercase',
    textShadow: '0 20px 40px rgba(0,0,0,.45)', whiteSpace: 'nowrap', filter: `blur(${((1 - e) * 8).toFixed(2)}px)`}}>{text}</div>;
};

const SerifFlow: React.FC<FxProps> = ({text = 'Every great story starts small', color = '#fff', y = 0.74}) => {
  const {t, W, H} = useT();
  const ws = text.split(/\s+/);
  return <div style={{position: 'absolute', left: W * 0.08, right: W * 0.08, top: y * H, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', columnGap: W * 0.02,
    fontFamily: fontFor('serif'), fontStyle: 'italic', fontWeight: 500, fontSize: W * 0.075, lineHeight: 1.08, color, textShadow: '0 4px 24px rgba(0,0,0,.4)'}}>
    {ws.map((w, i) => { const r = rise(t, 0.08 * i, 0.6); return <span key={i} style={{...r, display: 'inline-block', transform: `${r.transform} translateX(${(1 - r.opacity) * 20}px)`}}>{w}</span>; })}
  </div>;
};

const CoverStory: React.FC<FxProps> = ({half = 'back', text = 'CREATOR', items = ['The 5 a.m. edit', 'Why hooks win', 'Inside the studio'], accent = '#e63946'}) => {
  const {t, W, H} = useT();
  if (half === 'back') return <AbsoluteFill>
    <div style={{position: 'absolute', top: H * 0.035, left: 0, right: 0, textAlign: 'center', fontFamily: fontFor('serif'), fontWeight: 700, fontSize: Math.min(W * 0.25, (W * 1.2) / Math.max(1, text.length)), color: accent, letterSpacing: '-0.03em', lineHeight: 1, ...rise(t, 0, 0.6)}}>{text}</div>
  </AbsoluteFill>;
  return <AbsoluteFill style={{fontFamily: fontFor('sans'), color: '#fff'}}>
    <div style={{position: 'absolute', top: H * 0.02, left: W * 0.05, fontSize: W * 0.024, fontWeight: 800, letterSpacing: '.2em', ...rise(t, 0.2)}}>ISSUE 01 · DEC 2026</div>
    {items.map((it, i) => <div key={i} style={{position: 'absolute', left: W * 0.05, top: H * (0.5 + i * 0.09), width: W * 0.36, fontSize: W * 0.04, fontWeight: 800, lineHeight: 1.05,
      textShadow: '0 3px 12px rgba(0,0,0,.6)', borderTop: `${W * 0.006}px solid ${accent}`, paddingTop: W * 0.01, ...rise(t, 0.4 + i * 0.12)}}>{typeof it === 'string' ? it : it.text}</div>)}
    <div style={{position: 'absolute', right: W * 0.05, bottom: H * 0.04, width: W * 0.18, height: W * 0.09, background: '#fff', padding: W * 0.008, ...rise(t, 0.8)}}>
      <div style={{width: '100%', height: '100%', background: 'repeating-linear-gradient(90deg,#000 0 2px,#fff 2px 4px,#000 4px 7px,#fff 7px 8px)'}} /></div>
  </AbsoluteFill>;
};

const Comments: React.FC<FxProps> = ({items = [{name: 'maya.edits', text: 'this transition is insane 🔥'}, {name: 'rohan_k', text: 'how did you do the 3D text??'}, {name: 'studio.ny', text: 'saving this'}]}) => {
  const {f, fps, W, H} = useT();
  return <AbsoluteFill>{items.map((it, i) => {
    const c = typeof it === 'string' ? {name: 'viewer', text: it} : it;
    const s = spring({frame: f - i * fps * 0.45, fps, config: {damping: 13, stiffness: 180}});
    return <div key={i} style={{position: 'absolute', left: W * 0.06, top: H * (0.56 + i * 0.085), display: 'flex', gap: W * 0.02, alignItems: 'center', transform: `scale(${s}) translateY(${(1 - s) * 20}px)`, transformOrigin: '0% 50%', opacity: Math.min(1, s * 1.5),
      background: 'rgba(255,255,255,.95)', padding: `${W * 0.016}px ${W * 0.03}px ${W * 0.016}px ${W * 0.016}px`, borderRadius: W * 0.05, boxShadow: '0 12px 30px rgba(0,0,0,.25)', fontFamily: fontFor('sans')}}>
      <div style={{width: W * 0.065, height: W * 0.065, borderRadius: '50%', background: `hsl(${(i * 97) % 360} 70% 60%)`}} />
      <div><div style={{fontSize: W * 0.026, fontWeight: 800, color: '#111'}}>{c.name}</div><div style={{fontSize: W * 0.032, fontWeight: 600, color: '#222'}}>{c.text}</div></div>
    </div>;
  })}</AbsoluteFill>;
};

const Chips: React.FC<FxProps> = ({items = ['Remotion', 'React', 'Three.js', 'FFmpeg'], accent = '#7c5cff', y = 0.8}) => {
  const {f, fps, W, H} = useT();
  return <div style={{position: 'absolute', left: 0, right: 0, top: y * H, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: W * 0.018, padding: `0 ${W * 0.05}px`}}>
    {items.map((c, i) => { const s = spring({frame: f - i * 4, fps, config: {damping: 12, stiffness: 200}});
      return <div key={i} style={{transform: `scale(${s})`, padding: `${W * 0.014}px ${W * 0.032}px`, borderRadius: 999, background: i === 0 ? accent : 'rgba(20,20,26,.78)', color: '#fff',
        border: '1px solid rgba(255,255,255,.25)', fontFamily: fontFor('sans'), fontWeight: 800, fontSize: W * 0.036}}>{typeof c === 'string' ? c : c.text}</div>; })}
  </div>;
};

const PromptBox: React.FC<FxProps> = ({text = 'Make a cinematic reel from my podcast', accent = '#7c5cff', y = 0.78}) => {
  const {f, fps, W, H} = useT();
  const shown = Math.floor(interpolate(f, [fps * 0.3, fps * 0.3 + text.length * 1.4], [0, text.length], clamp));
  const sent = f > fps * 0.3 + text.length * 1.4 + 6;
  const e = interpolate(f, [0, 10], [0, 1], {...clamp, easing: out});
  return <div style={{position: 'absolute', left: W * 0.06, right: W * 0.06, top: y * H, transform: `translateY(${(1 - e) * 30}px)`, opacity: e, display: 'flex', alignItems: 'center', gap: W * 0.02,
    padding: W * 0.025, borderRadius: W * 0.04, background: 'rgba(22,22,28,.86)', border: '1px solid rgba(255,255,255,.18)', boxShadow: '0 20px 50px rgba(0,0,0,.4)', fontFamily: fontFor('sans')}}>
    <div style={{flex: 1, color: '#fff', fontSize: W * 0.037, fontWeight: 600, minHeight: W * 0.05}}>{text.slice(0, shown)}<span style={{opacity: Math.floor(f / 8) % 2 ? 1 : 0, color: accent}}>|</span></div>
    <div style={{width: W * 0.08, height: W * 0.08, borderRadius: '50%', background: sent ? accent : 'rgba(255,255,255,.15)', transform: `scale(${sent ? 1.08 : 1})`, display: 'grid', placeItems: 'center', color: '#fff', fontSize: W * 0.04}}>↑</div>
  </div>;
};

const Checklist: React.FC<FxProps> = ({items = ['Hook in 1 second', 'Cut on the beat', 'Captions that pop', 'Clear call to action'], accent = '#2ecc71', x = 0.06, y = 0.55}) => {
  const {f, fps, W, H} = useT();
  return <div style={{position: 'absolute', left: x * W, top: y * H, display: 'flex', flexDirection: 'column', gap: W * 0.02, fontFamily: fontFor('sans')}}>
    {items.map((it, i) => { const at = fps * (0.2 + i * 0.45); const r = rise(f / fps, at / fps);
      const tick = interpolate(f, [at + 6, at + 14], [0, 1], {...clamp, easing: out});
      return <div key={i} style={{...r, display: 'flex', alignItems: 'center', gap: W * 0.022, background: 'rgba(15,15,20,.7)', padding: `${W * 0.014}px ${W * 0.03}px ${W * 0.014}px ${W * 0.016}px`, borderRadius: W * 0.025}}>
        <svg width={W * 0.055} height={W * 0.055} viewBox="0 0 24 24"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill={tick > 0 ? accent : 'none'} stroke={tick > 0 ? accent : '#fff'} strokeWidth="2" />
          <path d="M6 12.5l4 4 8-9" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="20" strokeDashoffset={20 * (1 - tick)} /></svg>
        <span style={{color: '#fff', fontWeight: 700, fontSize: W * 0.037, textDecoration: tick > 0.99 ? 'none' : 'none'}}>{typeof it === 'string' ? it : it.text}</span></div>; })}
  </div>;
};

const Chart: React.FC<FxProps> = ({chart = 'bar', items = [{text: 'Jan', value: 12}, {text: 'Feb', value: 19}, {text: 'Mar', value: 31}, {text: 'Apr', value: 46}, {text: 'May', value: 72}], accent = '#ffd400', y = 0.6, label}) => {
  const {f, fps, W, H} = useT();
  const data = items.map((it, i) => (typeof it === 'string' ? {text: it, value: i + 1} : {text: it.text, value: it.value ?? i + 1}));
  const max = Math.max(...data.map((d) => d.value));
  const w = W * 0.84, h = H * 0.22, x0 = W * 0.08, y0 = y * H;
  const g = (i: number) => interpolate(f, [fps * (0.15 + i * 0.12), fps * (0.75 + i * 0.12)], [0, 1], {...clamp, easing: out});
  const pts = data.map((d, i) => [x0 + (i + 0.5) * (w / data.length), y0 + h - (d.value / max) * h] as const);
  const len = W * 3;
  return <div style={{position: 'absolute', inset: 0}}>
    <div style={{position: 'absolute', left: x0 - W * 0.02, top: y0 - H * 0.07, width: w + W * 0.04, height: h + H * 0.12, borderRadius: W * 0.03, background: 'rgba(12,12,16,.72)', ...rise(f / fps, 0)}} />
    {label ? <div style={{position: 'absolute', left: x0, top: y0 - H * 0.055, color: '#fff', fontFamily: fontFor('sans'), fontWeight: 800, fontSize: W * 0.035}}>{label}</div> : null}
    {chart === 'bar' ? data.map((d, i) => <div key={i} style={{position: 'absolute', left: x0 + i * (w / data.length) + w / data.length * 0.18, width: w / data.length * 0.64, top: y0 + h - (d.value / max) * h * g(i), height: (d.value / max) * h * g(i),
      background: i === data.length - 1 ? accent : 'rgba(255,255,255,.75)', borderRadius: `${W * 0.012}px ${W * 0.012}px 0 0`}} />)
      : <svg width={W} height={H} style={{position: 'absolute', inset: 0}}><polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={accent} strokeWidth={W * 0.01} strokeLinecap="round" strokeLinejoin="round"
        strokeDasharray={len} strokeDashoffset={len * (1 - g(0) ** 0.8)} /></svg>}
    {data.map((d, i) => <div key={`l${i}`} style={{position: 'absolute', left: x0 + i * (w / data.length), width: w / data.length, top: y0 + h + H * 0.008, textAlign: 'center', color: 'rgba(255,255,255,.8)', fontFamily: fontFor('sans'), fontWeight: 700, fontSize: W * 0.026}}>{d.text}</div>)}
  </div>;
};

const Solid: React.FC<FxProps> = ({color = '#f1ece3', image}) => image
  ? <AbsoluteFill><Img src={staticFile(image)} style={{width: '100%', height: '100%', objectFit: 'cover'}} /></AbsoluteFill>
  : <AbsoluteFill style={{background: color}} />;

/** Kraft paper backdrop with torn paper shapes drifting at different depths (paper-cut look). */
const Paper: React.FC<FxProps> = ({accent = '#e85d3f'}) => {
  const {f, W, H} = useT();
  const shapes = [{x: 0.06, y: 0.1, w: 0.55, h: 0.22, c: '#f4efe4', r: -4, d: 0.3}, {x: 0.45, y: 0.3, w: 0.5, h: 0.3, c: accent, r: 6, d: 0.6},
    {x: 0.02, y: 0.55, w: 0.6, h: 0.28, c: '#2d4a6b', r: -3, d: 0.45}, {x: 0.5, y: 0.7, w: 0.48, h: 0.25, c: '#f2c84b', r: 5, d: 0.8}];
  const torn = (i: number) => { const r = seeded(50 + i); const pts: string[] = [];
    for (let k = 0; k <= 12; k++) pts.push(`${(k / 12) * 100}% ${(r() * 6).toFixed(1)}%`);
    for (let k = 12; k >= 0; k--) pts.push(`${(k / 12) * 100}% ${(94 + r() * 6).toFixed(1)}%`);
    return `polygon(${pts.join(',')})`; };
  return <AbsoluteFill style={{background: '#c9a77c'}}>
    <AbsoluteFill style={{opacity: 0.35, backgroundImage: 'repeating-linear-gradient(17deg, rgba(0,0,0,.05) 0 2px, transparent 2px 7px)'}} />
    {shapes.map((s, i) => { const e = interpolate(f, [i * 3, i * 3 + 12], [0, 1], {...clamp, easing: out});
      return <div key={i} style={{position: 'absolute', left: s.x * W + Math.sin(f / 45 + i) * 10 * s.d, top: s.y * H + (1 - e) * 60, width: s.w * W, height: s.h * H,
        transform: `rotate(${s.r}deg)`, opacity: e, filter: `drop-shadow(0 ${8 * s.d}px ${10 * s.d}px rgba(0,0,0,.3))`}}>
        <div style={{width: '100%', height: '100%', background: s.c, clipPath: torn(i)}} /></div>; })}
  </AbsoluteFill>;
};

const FX: Record<FxKind, React.FC<FxProps>> = {
  paper: Paper,
  spotlight: Spotlight, bokeh: Bokeh, 'depth-scatter': DepthScatter, 'video-wall': VideoWall, 'ui-world': UiWorld, clone: Clone, shatter: Shatter,
  'before-after': BeforeAfter, 'freeze-sticker': FreezeSticker, 'headline-wall': HeadlineWall, sticky: Sticky, doodle: Doodle, 'glass-type': GlassType,
  stack: Stack, 'scene-text': SceneText, 'serif-flow': SerifFlow, 'cover-story': CoverStory, comments: Comments, chips: Chips, 'prompt-box': PromptBox,
  checklist: Checklist, chart: Chart, solid: Solid, 'green-screen-bg': Solid,
  ...(SKILL_FX as unknown as Record<SkillKind, React.FC<FxProps>>),
};

export const Fx: React.FC<FxProps> = (p) => {
  const C = FX[p.kind];
  return C ? <C {...p} /> : null;
};
