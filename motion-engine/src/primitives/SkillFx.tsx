import React from 'react';
import {AbsoluteFill, Easing, interpolate, OffthreadVideo, Img, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {fontFor} from './fonts';
import {seeded} from './util';
import type {FxProps} from './Fx';

/**
 * One-prompt effect skills: glass widgets and graphs, iOS toggles, tier lists, split headlines, LED words,
 * text match cuts, a 3D carousel, stat cards, an episode timeline, dot and scan reveals, a slash-command
 * composer, two-line labels, a card frame and the end grid.
 *
 * Every timing an effect animates on lives in its TIMING entry, and the same entry lists the sound hits
 * (`HITS`), so a toggle's click, a keystroke's tap or a card's pop is placed on the exact frame its picture
 * changes. Nothing here guesses an offset.
 */
export type SkillKind = 'glass-widgets' | 'glass-graph' | 'toggles' | 'tier-list' | 'split-headline' | 'led-words' | 'match-cut'
  | 'carousel-ring' | 'stat-cards' | 'episode-timeline' | 'dot-reveal' | 'scan-reveal' | 'slash-command' | 'label-caption'
  | 'card-frame' | 'end-grid' | 'neon-word';
export const SKILL_KINDS: SkillKind[] = ['glass-widgets', 'glass-graph', 'toggles', 'tier-list', 'split-headline', 'led-words', 'match-cut',
  'carousel-ring', 'stat-cards', 'episode-timeline', 'dot-reveal', 'scan-reveal', 'slash-command', 'label-caption', 'card-frame', 'end-grid', 'neon-word'];

type P = FxProps & Record<string, unknown>;
const clampX = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const out = Easing.out(Easing.cubic);
const useT = () => { const f = useCurrentFrame(); const {fps, width, height, durationInFrames} = useVideoConfig(); return {f, fps, W: width, H: height, D: durationInFrames, t: f / fps}; };
const ramp = (t: number, at: number, len: number, ease = out) => interpolate(t, [at, at + Math.max(1e-3, len)], [0, 1], {...clampX, easing: ease});
/** Pop in: scale from .86 and fade, settled in POP s. The click/pop is heard on its first frame. */
const POP = 0.22;
const popIn = (t: number, at: number) => { const e = ramp(t, at, POP, Easing.out(Easing.back(1.6))); const o = ramp(t, at, 0.08, Easing.linear); return {opacity: o, transform: `scale(${0.86 + 0.14 * e})`}; };
const str = (v: unknown, d = '') => (v === undefined || v === null ? d : String(v));
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const list = <T,>(v: unknown, d: T[]): T[] => (Array.isArray(v) && v.length ? (v as T[]) : d);
const glass = (W: number, dark = true): React.CSSProperties => ({background: dark ? 'rgba(28,28,32,.42)' : 'rgba(255,255,255,.16)', border: '1px solid rgba(255,255,255,.22)',
  backdropFilter: `blur(${W * 0.018}px) saturate(1.4)`, WebkitBackdropFilter: `blur(${W * 0.018}px) saturate(1.4)`, borderRadius: W * 0.035,
  boxShadow: `0 ${W * 0.02}px ${W * 0.06}px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.25)`, color: '#fff', fontFamily: fontFor('sans')});
const Video: React.FC<{p: P; style?: React.CSSProperties; offset?: number}> = ({p, style, offset = 0}) => p.video
  ? <OffthreadVideo src={staticFile(str(p.video))} muted startFrom={Math.max(0, p.sceneStart + offset)} style={{width: '100%', height: '100%', objectFit: 'cover', objectPosition: p.objectPosition, ...style}} />
  : <AbsoluteFill style={{background: '#333', ...style}} />;

/* ------------------------------------------------------------------ timing, shared by picture and sound */

export type Hit = {at: number; role: 'pop' | 'click' | 'whoosh' | 'impact' | 'riser' | 'glitch' | 'shutter'; event: string; volume?: number};
const T = {
  // each card's pop (0.22 s) ends before the next one starts, so every pop sound has its own picture moment
  widgets: [0, 0.24, 0.48, 0.72],
  graph: {card: 0, count: 0.25, countLen: 1.4},
  toggles: (i: number) => 0.45 + i * 0.5,
  tier: (i: number) => 0.5 + i * 0.34,
  // the panel moves fastest half way through its slide: the whoosh peaks there
  split: {slide: 0.2, mark: 0.55},
  led: (i: number) => i * 0.5,
  match: (i: number) => i * 0.36,
  stat: (i: number) => 0.15 + i * 0.7,
  episode: {title: 0, rec: 0.3},
  reveal: 0.5,
  typing: (i: number) => 0.2 + i * 0.075,
  grid: (i: number) => 0.35 + i * 0.12,
};
const typed = (p: P) => str(p.text, '/glass-graph');
const toggleItems = (p: P) => list<string>(p.items, ['One prompt', 'Paste into Claude', 'Perfect result']);
const tierItems = (p: P) => list<{text: string; tier: string}>(p.items, [{text: 'A', tier: 'S'}, {text: 'B', tier: 'A'}, {text: 'C', tier: 'B'}, {text: 'D', tier: 'B'}, {text: 'E', tier: 'C'}, {text: 'F', tier: 'D'}]);
const ledWords = (p: P) => list<string>(p.words, str(p.text, 'All effects made in one prompt').split(/\s+/));
const matchCount = (p: P) => num(p.count, 6);
const statItems = (p: P) => list<{label?: string; text: string; sub?: string}>(p.items, [{label: 'BEFORE', text: '$3,200', sub: 'per month'}, {label: 'AFTER', text: '$32,000', sub: 'per month'}]);
const gridN = (p: P) => Math.min(9, list<string>(p.clips, []).length || list<string>(p.photos, []).length || num(p.count, 6));

/** Sound hits for each skill, in seconds from the effect's start. */
export const HITS: Record<SkillKind, (p: P, dur: number) => Hit[]> = {
  'glass-widgets': () => T.widgets.map((at, i) => ({at, role: 'pop', event: `widget ${i + 1} in`, volume: 0.32})),
  'glass-graph': () => [{at: T.graph.card, role: 'pop', event: 'glass card in', volume: 0.35}, {at: T.graph.count + T.graph.countLen, role: 'click', event: 'count lands', volume: 0.3}],
  toggles: (p) => [{at: 0, role: 'pop', event: 'card in', volume: 0.3}, ...toggleItems(p).map((_, i) => ({at: T.toggles(i), role: 'click' as const, event: `toggle ${i + 1} on`, volume: 0.42}))],
  'tier-list': (p) => [{at: 0, role: 'pop', event: 'board in', volume: 0.3}, ...tierItems(p).map((_, i) => ({at: T.tier(i), role: 'pop' as const, event: `item ${i + 1} drops`, volume: 0.32}))],
  'split-headline': () => [{at: T.split.slide, role: 'whoosh', event: 'panel slides in', volume: 0.4}, {at: T.split.mark, role: 'click', event: 'word highlighted', volume: 0.3}],
  'led-words': (p) => ledWords(p).map((_, i) => ({at: T.led(i), role: 'click', event: `word ${i + 1}`, volume: 0.3})),
  'match-cut': (p) => Array.from({length: matchCount(p)}, (_, i) => ({at: T.match(i), role: 'shutter' as const, event: `page ${i + 1}`, volume: 0.3})),
  'carousel-ring': () => [{at: 0.35, role: 'whoosh', event: 'ring spins up', volume: 0.4}],
  'stat-cards': (p) => statItems(p).map((_, i) => ({at: T.stat(i), role: 'pop' as const, event: `card ${i + 1} in`, volume: 0.35})),
  'episode-timeline': () => [{at: T.episode.title, role: 'impact', event: 'title slams in', volume: 0.4}, {at: T.episode.rec, role: 'click', event: 'REC on', volume: 0.25}],
  // over running footage the dots clear fastest mid-way; after a hard cut (cut: true, as in the effect reel) the cut is the moment
  'dot-reveal': (p) => [{at: p.cut ? 0 : T.reveal * 0.45, role: 'whoosh', event: 'dots clear', volume: 0.35}],
  'scan-reveal': (p) => [{at: p.cut ? 0 : T.reveal * 0.5, role: 'whoosh', event: 'scan line passes', volume: 0.35}],
  'slash-command': (p) => [{at: 0, role: 'pop', event: 'composer opens', volume: 0.2},
    ...[...typed(p)].map((_, i) => ({at: T.typing(i), role: 'click' as const, event: `key ${i + 1}`, volume: 0.22}))],
  'label-caption': () => [],
  'card-frame': () => [],
  'end-grid': (p) => [{at: 0, role: 'pop', event: 'headline in', volume: 0.3}, ...Array.from({length: gridN(p)}, (_, i) => ({at: T.grid(i), role: 'pop' as const, event: `tile ${i + 1}`, volume: 0.25}))],
  'neon-word': () => [{at: 0, role: 'impact', event: 'neon word on', volume: 0.3}],
};

/* ------------------------------------------------------------------ effects */

/** Frosted glass stat card, rendering progress card, profile card and an "Edited by" pill around the speaker. */
const GlassWidgets: React.FC<P> = (p) => {
  const {t, W, H} = useT();
  const prog = ramp(t, T.widgets[1] + 0.2, 1.8, Easing.inOut(Easing.cubic));
  const box = (i: number, x: number, y: number, w: number, children: React.ReactNode) =>
    <div style={{position: 'absolute', left: x * W, top: y * H, width: w * W, padding: W * 0.028, ...glass(W), ...popIn(t, T.widgets[i]), transformOrigin: 'center'}}>{children}</div>;
  return <AbsoluteFill>
    {box(0, 0.05, 0.18, 0.34, <>
      <div style={{fontSize: W * 0.022, opacity: 0.75, display: 'flex', alignItems: 'center', gap: W * 0.01}}><i style={{width: W * 0.014, height: W * 0.014, borderRadius: '50%', background: str(p.accent, '#ff6b4a')}} />{str(p.label, 'Studio')}</div>
      <div style={{fontSize: W * 0.12, fontWeight: 900, letterSpacing: '-0.04em', lineHeight: 1}}>{str(p.stat, '1M')}</div>
      <div style={{fontSize: W * 0.024, opacity: 0.8}}>{str(p.statLabel, 'effects · one clip')}</div></>)}
    {box(1, 0.6, 0.16, 0.35, <>
      <div style={{fontSize: W * 0.024, display: 'flex', alignItems: 'center', gap: W * 0.012}}><i style={{width: W * 0.014, height: W * 0.014, borderRadius: '50%', background: '#ff4d3d'}} />Rendering</div>
      <div style={{height: W * 0.012, borderRadius: 99, background: 'rgba(255,255,255,.2)', margin: `${W * 0.018}px 0`}}><div style={{width: `${prog * 100}%`, height: '100%', borderRadius: 99, background: '#fff'}} /></div>
      <div style={{fontSize: W * 0.02, opacity: 0.7}}>{str(p.progressLabel, 'glass UI')} · {Math.round(prog * 100)}%</div></>)}
    {box(2, 0.6, 0.32, 0.35, <div style={{display: 'flex', alignItems: 'center', gap: W * 0.02}}>
      <div style={{flex: 1}}><div style={{fontSize: W * 0.03, fontWeight: 800}}>{str(p.name, 'Your name')}</div><div style={{fontSize: W * 0.02, opacity: 0.7}}>{str(p.handle, '@yourhandle')}</div></div>
      <div style={{width: W * 0.08, height: W * 0.08, borderRadius: '50%', overflow: 'hidden', border: '2px solid rgba(255,255,255,.6)'}}><Video p={p} /></div></div>)}
    <div style={{position: 'absolute', left: '50%', top: num(p.pillY, 0.82) * H, transform: 'translateX(-50%)'}}>
      <div style={{padding: `${W * 0.018}px ${W * 0.045}px`, ...glass(W), borderRadius: 999, fontSize: W * 0.04, fontWeight: 600, whiteSpace: 'nowrap', ...popIn(t, T.widgets[3])}}>
        {str(p.pill, 'Edited by')} <span style={{color: str(p.accent, '#ff6b4a')}}>{str(p.pillAccent, 'Style My Video')}</span></div></div>
  </AbsoluteFill>;
};

/** Liquid-glass card: a label, a number counting up and a line (or bars) that climbs with it. */
const GlassGraph: React.FC<P> = (p) => {
  const {t, W, H} = useT();
  const value = num(p.value, 69), suffix = str(p.suffix, '%');
  const e = ramp(t, T.graph.count, T.graph.countLen, Easing.inOut(Easing.cubic));
  const shown = Math.round(value * e);
  const bars = list<{text: string; value: number}>(p.bars as unknown, []);
  const cw = W * 0.8, ch = W * 0.36;
  const pts = Array.from({length: 24}, (_, i) => { const x = i / 23; const y = Math.pow(x, 1.7) * 0.85 + Math.sin(x * 9) * 0.03; return [x * cw, ch * (1 - y)]; });
  const upto = Math.max(2, Math.ceil(pts.length * e));
  const d = pts.slice(0, upto).map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const last = pts[upto - 1];
  return <AbsoluteFill>
    {p.title ? <div style={{position: 'absolute', left: 0, right: 0, top: (num(p.y, 0.52) - 0.05) * H, textAlign: 'center', color: '#fff', fontFamily: fontFor('sans'), fontWeight: 700,
      fontSize: W * 0.05, textShadow: '0 2px 12px rgba(0,0,0,.6)', ...popIn(t, 0)}}>{str(p.title)}</div> : null}
    <div style={{position: 'absolute', left: W * 0.1, top: num(p.y, 0.52) * H, width: cw, padding: W * 0.035, ...glass(W, false), ...popIn(t, T.graph.card)}}>
      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'baseline'}}>
        <span style={{fontSize: W * 0.022, letterSpacing: '.22em', opacity: 0.75, textTransform: 'uppercase'}}>{str(p.label, 'Retention')}</span>
        <span style={{fontSize: W * 0.075, fontWeight: 800, letterSpacing: '-0.03em'}}>{shown.toLocaleString('en-US')}<small style={{fontSize: W * 0.032}}>{suffix}</small></span></div>
      {bars.length ? <div style={{display: 'flex', alignItems: 'flex-end', gap: W * 0.02, height: ch, marginTop: W * 0.02}}>{bars.map((b, i) => {
        const max = Math.max(...bars.map((x) => x.value)); const k = ramp(t, T.graph.count + i * 0.12, 0.6);
        return <div key={i} style={{flex: 1, textAlign: 'center'}}><div style={{height: (b.value / max) * ch * 0.8 * k, borderRadius: W * 0.012, background: 'rgba(255,255,255,.55)'}} />
          <div style={{fontSize: W * 0.018, opacity: 0.7, marginTop: W * 0.008}}>{b.text}</div></div>; })}</div>
        : <svg width={cw} height={ch} style={{display: 'block', marginTop: W * 0.02, overflow: 'visible'}}>
          <defs><linearGradient id="gg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={str(p.accent, '#2ee66b')} stopOpacity={0.45} /><stop offset="1" stopColor={str(p.accent, '#2ee66b')} stopOpacity={0} /></linearGradient></defs>
          <path d={`${d} L${last[0]},${ch} L0,${ch} Z`} fill="url(#gg)" />
          <path d={d} fill="none" stroke={str(p.accent, '#2ee66b')} strokeWidth={W * 0.008} strokeLinecap="round" />
          <circle cx={last[0]} cy={last[1]} r={W * 0.012} fill="#fff" />
        </svg>}
    </div>
  </AbsoluteFill>;
};

/** White iOS settings card whose switches flip on one by one. */
const Toggles: React.FC<P> = (p) => {
  const {t, W, H} = useT();
  const items = toggleItems(p);
  const sw = W * 0.1, sh = W * 0.058;
  return <div style={{position: 'absolute', left: num(p.x, 0.5) * W, top: num(p.y, 0.68) * H, transform: 'translate(-50%,-50%)'}}>
    <div style={{width: W * 0.62, background: '#fff', borderRadius: W * 0.04, padding: `${W * 0.02}px ${W * 0.04}px`, boxShadow: '0 20px 60px rgba(0,0,0,.35)', ...popIn(t, 0)}}>
      {items.map((it, i) => {
        const on = ramp(t, T.toggles(i), 0.16, Easing.inOut(Easing.cubic));
        return <div key={i} style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: `${W * 0.018}px 0`, borderTop: i ? '1px solid #eee' : 'none'}}>
          <span style={{fontFamily: fontFor('sans'), fontWeight: 600, fontSize: W * 0.042, color: '#111'}}>{it}</span>
          <div style={{width: sw, height: sh, borderRadius: 99, background: on > 0.5 ? str(p.accent, '#34c759') : '#e5e5ea', position: 'relative', transition: 'none'}}>
            <div style={{position: 'absolute', top: sh * 0.07, left: sh * 0.07 + on * (sw - sh), width: sh * 0.86, height: sh * 0.86, borderRadius: '50%', background: '#fff', boxShadow: '0 2px 6px rgba(0,0,0,.25)'}} />
          </div></div>;
      })}</div></div>;
};

/** S/A/B/C/D tier board; each item drops into its row with a pop, the status pill turns "Ranked". */
const TierList: React.FC<P> = (p) => {
  const {t, W, H} = useT();
  const items = tierItems(p);
  const tiers = list<string>(p.tiers, ['S', 'A', 'B', 'C', 'D']);
  const colors = ['#e8735a', '#f0b35a', '#e6d25a', '#6cc58c', '#6c8fe0'];
  const done = t > T.tier(items.length - 1) + 0.3;
  const rowH = W * 0.075;
  return <div style={{position: 'absolute', left: W * 0.08, top: num(p.y, 0.6) * H, width: W * 0.84, fontFamily: fontFor('sans'), ...popIn(t, 0)}}>
    <div style={{margin: `0 auto ${W * 0.015}px`, width: 'fit-content', padding: `${W * 0.008}px ${W * 0.025}px`, borderRadius: 99, background: 'rgba(20,20,24,.85)', color: '#fff', fontSize: W * 0.022}}>
      {done ? '● ' : '◌ '}{done ? str(p.doneLabel, 'Ranked') : str(p.label, 'Ranking…')}</div>
    <div style={{...glass(W), padding: W * 0.015, borderRadius: W * 0.03}}>{tiers.map((tier, r) =>
      <div key={tier} style={{display: 'flex', alignItems: 'center', gap: W * 0.015, height: rowH, borderTop: r ? '1px solid rgba(255,255,255,.12)' : 'none'}}>
        <div style={{width: rowH * 0.8, height: rowH * 0.8, borderRadius: W * 0.012, background: colors[r % colors.length], color: '#fff', fontWeight: 900, fontSize: W * 0.035, display: 'grid', placeItems: 'center'}}>{tier}</div>
        {items.map((it, i) => it.tier !== tier ? null : (() => {
          const e = ramp(t, T.tier(i), 0.25, Easing.out(Easing.back(1.4)));
          return <div key={i} style={{opacity: ramp(t, T.tier(i), 0.06, Easing.linear), transform: `translateY(${(1 - e) * -rowH}px) scale(${0.7 + 0.3 * e})`, minWidth: rowH * 0.7, height: rowH * 0.7,
            padding: `0 ${W * 0.012}px`, borderRadius: W * 0.012, background: '#fff', color: '#111', fontWeight: 800, fontSize: W * 0.026, display: 'grid', placeItems: 'center'}}>{it.text}</div>;
        })())}</div>)}</div></div>;
};

/** Cream headline panel slides over the left of the frame; one word gets a coloured marker box. */
const SplitHeadline: React.FC<P> = (p) => {
  const {t, W, H} = useT();
  const lines = list<string>(p.lines, ['Watch this', 'before you', 'scroll.']);
  const mark = str(p.mark, 'this');
  const slide = ramp(t, 0, T.split.slide * 2, Easing.inOut(Easing.cubic));
  const m = ramp(t, T.split.mark, 0.18);
  const w = num(p.width, 0.42);
  return <AbsoluteFill>
    <div style={{position: 'absolute', left: 0, top: 0, bottom: 0, width: w * W, transform: `translateX(${(slide - 1) * 100}%)`, background: str(p.color, '#f3f0e6'),
      borderRight: `${W * 0.006}px solid ${str(p.accent, '#2fbf5b')}`, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: `0 ${W * 0.035}px`}}>
      {lines.map((l, i) => <div key={i} style={{fontFamily: fontFor('sans'), fontWeight: 900, fontSize: W * 0.062, lineHeight: 1.05, color: '#111', letterSpacing: '-0.03em'}}>
        {l.split(' ').map((word, k) => word.replace(/[.,!]/g, '') === mark
          ? <span key={k} style={{background: `linear-gradient(${str(p.accent, '#2fbf5b')}, ${str(p.accent, '#2fbf5b')}) no-repeat 0 0 / ${m * 100}% 100%`, color: m > 0.5 ? '#fff' : '#111', padding: `0 ${W * 0.006}px`, borderRadius: W * 0.006}}>{word} </span>
          : <span key={k}>{word} </span>)}</div>)}
      {p.handle ? <div style={{marginTop: W * 0.02, width: 'fit-content', padding: `${W * 0.005}px ${W * 0.018}px`, borderRadius: 99, background: str(p.accent, '#2fbf5b'), color: '#fff', fontFamily: fontFor('sans'), fontWeight: 700, fontSize: W * 0.02}}>{str(p.handle)}</div> : null}
    </div></AbsoluteFill>;
};

/** LED dot-matrix screen: each word is pushed through the screen, big and blurred to sharp, then away. */
const LedWords: React.FC<P> = (p) => {
  const {t, W, H} = useT();
  const words = ledWords(p);
  const i = Math.min(words.length - 1, Math.floor(t / 0.5));
  const k = (t - T.led(i)) / 0.5;
  const s = interpolate(k, [0, 0.25, 0.85, 1], [2.4, 1, 0.92, 0.5], clampX);
  const o = interpolate(k, [0, 0.12, 0.85, 1], [0, 1, 1, 0], clampX);
  const dot = W * 0.012;
  return <AbsoluteFill style={{background: '#0a0b0c', overflow: 'hidden'}}>
    <AbsoluteFill style={{display: 'grid', placeItems: 'center'}}>
      <div style={{fontFamily: fontFor('sans'), fontWeight: 900, fontSize: W * 0.24, letterSpacing: '-0.04em', color: str(p.color, '#e8e3d6'), transform: `scale(${s})`, opacity: o,
        filter: `blur(${(Math.max(0, 1 - k * 4) * 8).toFixed(1)}px)`, whiteSpace: 'nowrap', textShadow: `0 0 ${W * 0.03}px ${str(p.color, '#e8e3d6')}55`}}>{words[i]}</div></AbsoluteFill>
    {/* the LED grid: dark gaps between round dots */}
    <AbsoluteFill style={{backgroundImage: `radial-gradient(circle, transparent ${dot * 0.32}px, #0a0b0c ${dot * 0.42}px)`, backgroundSize: `${dot}px ${dot}px`}} />
    <AbsoluteFill style={{background: 'radial-gradient(ellipse at 50% 50%, transparent 40%, rgba(0,0,0,.7))'}} />
  </AbsoluteFill>;
};

/** One keyword in a red box holds still while the page behind it cuts between articles (light and dark). */
const MatchCut: React.FC<P> = (p) => {
  const {t, W, H} = useT();
  const word = str(p.word, 'Style');
  const n = matchCount(p);
  const i = Math.min(n - 1, Math.floor(t / 0.36));
  const rnd = seeded(40 + i);
  const dark = i % 3 === 2;
  const fonts = [fontFor('serif'), fontFor('sans'), 'Courier New, monospace'];
  const filler = str(p.text, 'editors spent whole weekends handing over raw footage and waiting on the cut back before lunch, rethinking what the job even is while agencies quietly rebuild around it');
  const lineW = filler.split(' ');
  const rows = Array.from({length: 13}, (_, r) => Array.from({length: 7}, () => lineW[Math.floor(rnd() * lineW.length)]).join(' '));
  const zoom = 1.25 + i * 0.03 + ramp(t, T.match(i), 0.36, Easing.linear) * 0.05;
  return <AbsoluteFill style={{background: dark ? '#141414' : '#efede8', overflow: 'hidden'}}>
    <AbsoluteFill style={{transform: `scale(${zoom}) rotate(${(rnd() - 0.5) * 2}deg)`, padding: W * 0.06, fontFamily: fonts[i % fonts.length], fontSize: W * 0.055, lineHeight: 1.45,
      color: dark ? '#d9d9d9' : '#222', whiteSpace: 'nowrap', filter: 'blur(.6px)', opacity: 0.85}}>
      {rows.map((r, k) => <div key={k} style={{marginLeft: -(rnd() * W * 0.3)}}>{k === 6 ? <span style={{opacity: 0}}>{word}</span> : r}</div>)}</AbsoluteFill>
    <AbsoluteFill style={{display: 'grid', placeItems: 'center'}}>
      <div style={{background: str(p.accent, '#c62a2a'), color: '#fff', padding: `${W * 0.012}px ${W * 0.03}px`, borderRadius: W * 0.012, fontFamily: fonts[i % fonts.length],
        fontWeight: 700, fontSize: W * 0.11, boxShadow: '0 10px 30px rgba(0,0,0,.35)'}}>{word}</div></AbsoluteFill>
    <AbsoluteFill style={{background: 'radial-gradient(ellipse at 50% 50%, transparent 45%, rgba(0,0,0,.35))'}} />
  </AbsoluteFill>;
};

/** A ring of video tiles spinning in 3D around the frame centre. */
const CarouselRing: React.FC<P> = (p) => {
  const {f, fps, t, W, H} = useT();
  const clips = list<string>(p.clips, []), photos = list<string>(p.photos, []);
  const n = num(p.count, 10);
  const spin = interpolate(t, [0, 0.35, 99], [-70, 0, 99 * 22], {easing: Easing.out(Easing.cubic)}) + t * 18;
  const R = W * 0.62, tw = W * 0.3, th = tw * 16 / 9;
  return <AbsoluteFill style={{background: str(p.background, '#0b0b0d'), perspective: W * 1.6, perspectiveOrigin: '50% 45%'}}>
    <div style={{position: 'absolute', left: '50%', top: '48%', transformStyle: 'preserve-3d', transform: `rotateX(-8deg) rotateY(${spin}deg)`}}>
      {Array.from({length: n}, (_, i) => {
        const a = (i / n) * 360;
        const src = clips.length ? clips[i % clips.length] : photos.length ? photos[i % photos.length] : null;
        return <div key={i} style={{position: 'absolute', width: tw, height: th, left: -tw / 2, top: -th / 2, transform: `rotateY(${a}deg) translateZ(${R}px)`, borderRadius: W * 0.02, overflow: 'hidden',
          boxShadow: '0 10px 40px rgba(0,0,0,.6)', backfaceVisibility: 'hidden', opacity: ramp(t, i * 0.03, 0.2)}}>
          {src && /\.(mp4|mov|webm)$/i.test(src) ? <OffthreadVideo src={staticFile(src)} muted style={{width: '100%', height: '100%', objectFit: 'cover'}} />
            : src ? <Img src={staticFile(src)} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
              : <Video p={p} offset={-i * fps * 1.3 + f * 0} />}</div>;
      })}</div>
    <AbsoluteFill style={{background: 'radial-gradient(ellipse at 50% 50%, transparent 35%, rgba(0,0,0,.75))'}} />
  </AbsoluteFill>;
};

/** Small white proof cards next to the head ("BEFORE $3,200" then "AFTER $32,000"); behind = drawn behind the speaker. */
const StatCards: React.FC<P> = (p) => {
  const {f, t, W, H} = useT();
  const items = statItems(p);
  const hd = p.head?.(p.sceneStart + f) ?? {x: 0.5, y: 0.35, h: 0.12};
  const sides = [-1, 1];
  return <AbsoluteFill>{items.map((it, i) => {
    const side = sides[i % 2];
    const x = Math.min(0.86, Math.max(0.14, hd.x + side * (hd.h * 1.9 + 0.08)));
    const y = Math.max(0.12, hd.y - hd.h * (i ? 0.2 : 0.5));
    const dark = p.style === 'dark';
    return <div key={i} style={{position: 'absolute', left: x * W, top: y * H, transform: `translate(-50%,-50%) rotate(${side * 3}deg)`}}>
      <div style={{padding: `${W * 0.014}px ${W * 0.022}px`, borderRadius: W * 0.02, background: dark ? 'rgba(18,18,22,.78)' : '#fff', color: dark ? '#fff' : '#111', fontFamily: fontFor('sans'),
        boxShadow: '0 12px 30px rgba(0,0,0,.35)', border: dark ? '1px solid rgba(255,255,255,.2)' : 'none', ...popIn(t, T.stat(i))}}>
        {it.label ? <div style={{fontSize: W * 0.016, letterSpacing: '.15em', opacity: 0.6, fontWeight: 700}}>{it.label}</div> : null}
        <div style={{fontSize: W * 0.05, fontWeight: 900, letterSpacing: '-0.02em', color: dark ? '#fff' : i ? str(p.accent, '#c62a2a') : '#111'}}>{it.text}</div>
        {it.sub ? <div style={{fontSize: W * 0.016, opacity: 0.6}}>{it.sub}</div> : null}</div></div>;
  })}</AbsoluteFill>;
};

/** Red tint, a big "EP 1" title, a blinking REC timecode and an editor timeline with a moving playhead. */
const EpisodeTimeline: React.FC<P> = (p) => {
  const {f, fps, t, W, H} = useT();
  const red = str(p.color, '#d4241c');
  const e = ramp(t, T.episode.title, 0.18, Easing.out(Easing.back(1.8)));
  const tc = (s: number) => `00:${String(Math.floor(s)).padStart(2, '0')}`;
  const rnd = seeded(9);
  const clipsRow = (row: number) => Array.from({length: 6}, () => 0.08 + rnd() * 0.22);
  return <AbsoluteFill>
    <AbsoluteFill style={{background: red, mixBlendMode: 'color', opacity: 0.85 * ramp(t, 0, 0.12)}} />
    <AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 40%, transparent 30%, ${red}88 100%)`, mixBlendMode: 'multiply'}} />
    <div style={{position: 'absolute', left: W * 0.06, top: H * 0.12, fontFamily: fontFor('sans'), color: '#fff'}}>
      <div style={{fontSize: W * 0.022, letterSpacing: '.12em', opacity: (f % fps) < fps / 2 ? 1 : 0.35, display: t >= T.episode.rec ? 'block' : 'none'}}>● REC {tc(t)}</div>
      <div style={{fontSize: W * 0.17, fontWeight: 900, letterSpacing: '-0.04em', lineHeight: 1, transform: `scale(${0.6 + 0.4 * e})`, transformOrigin: 'left center', opacity: ramp(t, 0, 0.06, Easing.linear)}}>{str(p.text, 'EP 1')}</div>
      <div style={{fontSize: W * 0.03, color: '#ffb3ad', opacity: ramp(t, 0.25, 0.3)}}>{str(p.sub, 'a new series')}</div></div>
    <div style={{position: 'absolute', left: W * 0.05, right: W * 0.05, bottom: H * 0.06, height: W * 0.15, background: 'rgba(10,0,0,.55)', borderRadius: W * 0.015, padding: W * 0.012, opacity: ramp(t, 0.15, 0.25)}}>
      <div style={{display: 'flex', justifyContent: 'space-between', color: '#ffb3ad', fontFamily: 'monospace', fontSize: W * 0.016}}>{[0, 1, 2, 3].map((k) => <span key={k}>{tc(k)}</span>)}</div>
      {[0, 1, 2].map((row) => { let x = 0; return <div key={row} style={{position: 'relative', height: W * 0.026, marginTop: W * 0.008}}>{clipsRow(row).map((w, k) => {
        const el = <div key={k} style={{position: 'absolute', left: `${x * 100}%`, width: `${w * 100 - 1}%`, height: '100%', borderRadius: 4, background: row === 1 ? '#ff6b5e' : red, opacity: 0.9}} />; x += w; return x < 1 ? el : null; })}</div>; })}
      <div style={{position: 'absolute', top: 0, bottom: 0, left: `${(5 + (t * 12) % 90)}%`, width: 2, background: '#fff'}} />
    </div>
  </AbsoluteFill>;
};

/** Halftone dots cover the shot and shrink away, revealing it (the transition all three reels use). */
const DotReveal: React.FC<P> = (p) => {
  const {t, W} = useT();
  const e = ramp(t, 0, T.reveal, Easing.inOut(Easing.cubic));
  const cell = W * 0.022;
  const dot = cell * 0.5 * (1 - e) + 0.001;
  return <AbsoluteFill style={{opacity: 1 - ramp(t, T.reveal - 0.05, 0.08, Easing.linear)}}>
    <AbsoluteFill style={{background: str(p.color, '#141313'), WebkitMaskImage: `radial-gradient(circle, transparent ${dot}px, #000 ${dot + 0.6}px)`,
      maskImage: `radial-gradient(circle, transparent ${dot}px, #000 ${dot + 0.6}px)`, WebkitMaskSize: `${cell}px ${cell}px`, maskSize: `${cell}px ${cell}px`, opacity: 1 - e * 0.85}} />
    <AbsoluteFill style={{backgroundImage: `radial-gradient(circle, ${str(p.accent, '#ff7a45')} ${dot * 0.5}px, transparent ${dot * 0.5 + 0.6}px)`, backgroundSize: `${cell}px ${cell}px`, opacity: (1 - e) * 0.5}} />
  </AbsoluteFill>;
};

/** A bright line sweeps down the frame; above it the shot is sharp, below it still blurred and dim. */
const ScanReveal: React.FC<P> = (p) => {
  const {t, W, H} = useT();
  const e = ramp(t, 0, T.reveal, Easing.inOut(Easing.cubic));
  const y = e * 100;
  return <AbsoluteFill style={{opacity: 1 - ramp(t, T.reveal, 0.06, Easing.linear)}}>
    <AbsoluteFill style={{clipPath: `inset(${y}% 0 0 0)`, backdropFilter: 'blur(14px) brightness(.55)', WebkitBackdropFilter: 'blur(14px) brightness(.55)',
      backgroundImage: 'repeating-linear-gradient(0deg, rgba(0,0,0,.25) 0 2px, transparent 2px 5px)'}} />
    <div style={{position: 'absolute', left: 0, right: 0, top: `${y}%`, height: 3, background: str(p.accent, '#ffd2c2'), boxShadow: `0 0 ${W * 0.03}px ${str(p.accent, '#ff9b7a')}`}} />
  </AbsoluteFill>;
};

/** Chat composer at the bottom: the slash command types in key by key, keys light up, then "Editing with …". */
const SlashCommand: React.FC<P> = (p) => {
  const {t, W, H} = useT();
  const text = typed(p);
  const n = [...text].filter((_, i) => t >= T.typing(i)).length;
  const done = t >= T.typing(text.length - 1) + 0.35;
  const keys = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  const cur = n > 0 ? text[n - 1].toLowerCase() : '';
  const lit = n > 0 && t - T.typing(n - 1) < 0.12;
  const accent = str(p.accent, '#e0714f');
  return <AbsoluteFill style={{fontFamily: fontFor('sans')}}>
    {done ? <div style={{position: 'absolute', left: W * 0.06, top: H * 0.2, color: '#d8d8d8', fontSize: W * 0.03, opacity: ramp(t, T.typing(text.length - 1) + 0.35, 0.2)}}>
      <span style={{color: accent}}>✳</span> {str(p.status, 'Editing with')} {text}…</div> : null}
    <div style={{position: 'absolute', left: W * 0.05, right: W * 0.05, bottom: H * (done ? 0.05 : 0.33), padding: W * 0.03, borderRadius: W * 0.04, background: '#2a2827', border: '1px solid #3a3836', color: '#eee'}}>
      <div style={{fontSize: W * 0.04, minHeight: W * 0.06}}><span style={{color: text.startsWith('/') ? accent : '#eee'}}>{text.slice(0, n)}</span><span style={{opacity: Math.floor(t * 2) % 2 ? 0 : 1}}>|</span></div>
      <div style={{display: 'flex', justifyContent: 'space-between', marginTop: W * 0.02, fontSize: W * 0.03, opacity: 0.7}}><span>＋</span>
        <span style={{width: W * 0.065, height: W * 0.065, borderRadius: '50%', background: accent, display: 'grid', placeItems: 'center', color: '#fff'}}>↑</span></div></div>
    {!done ? <div style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: H * 0.3, background: '#1d1c1b', padding: `${W * 0.02}px ${W * 0.01}px`}}>
      {keys.map((row, r) => <div key={r} style={{display: 'flex', justifyContent: 'center', gap: W * 0.012, marginBottom: W * 0.018}}>{[...row].map((k) =>
        <div key={k} style={{width: W * 0.085, height: W * 0.11, borderRadius: W * 0.012, display: 'grid', placeItems: 'center', fontSize: W * 0.04, color: '#eee',
          background: lit && k === cur ? '#77736f' : '#3b3937', transform: lit && k === cur ? 'translateY(-4px) scale(1.12)' : 'none'}}>{k}</div>)}</div>)}
    </div> : null}
  </AbsoluteFill>;
};

/** Two-line label: a bold sans line and an italic serif line under it ("freeze frame sticker / with one prompt"). */
const LabelCaption: React.FC<P> = (p) => {
  const {t, W, H} = useT();
  const shadow = '0 2px 14px rgba(0,0,0,.65)';
  return <div style={{position: 'absolute', left: 0, right: 0, top: num(p.y, 0.8) * H, textAlign: 'center', color: '#fff'}}>
    <div style={{fontFamily: fontFor('sans'), fontWeight: 700, fontSize: W * 0.05, textShadow: shadow, opacity: ramp(t, 0, 0.25), filter: `blur(${(1 - ramp(t, 0, 0.25)) * 6}px)`}}>{str(p.text, 'freeze frame sticker')}</div>
    {p.sub !== '' ? <div style={{fontFamily: fontFor('serif'), fontStyle: 'italic', fontWeight: 500, fontSize: W * 0.048, textShadow: shadow, opacity: ramp(t, 0.18, 0.25), filter: `blur(${(1 - ramp(t, 0.18, 0.25)) * 6}px)`}}>{str(p.sub, 'with one prompt')}</div> : null}
  </div>;
};

/** The shot inside a rounded card over a blurred, darkened copy of itself. */
const CardFrame: React.FC<P> = (p) => {
  const {t, W, H} = useT();
  const s = num(p.scale, 0.66) + (1 - ramp(t, 0, 0.35)) * 0.08;
  return <AbsoluteFill style={{background: '#0c0c0c'}}>
    <AbsoluteFill style={{filter: 'blur(40px) brightness(.55) saturate(1.2)', transform: 'scale(1.2)'}}><Video p={p} /></AbsoluteFill>
    <AbsoluteFill style={{transform: `scale(${s})`, borderRadius: W * 0.05, overflow: 'hidden', boxShadow: '0 30px 90px rgba(0,0,0,.6)'}}><Video p={p} /></AbsoluteFill>
  </AbsoluteFill>;
};

/** Outlined, glowing word behind the speaker (pair with spotlight). */
const NeonWord: React.FC<P> = (p) => {
  const {t, W, H} = useT();
  const c = str(p.color, '#ff8a7a');
  const on = t < 0.12 ? (Math.floor(t * 50) % 2 ? 0.3 : 1) : 1;
  return <div style={{position: 'absolute', left: 0, right: 0, top: num(p.y, 0.22) * H, textAlign: 'center', fontFamily: fontFor('display'), fontSize: num(p.size, 0.28) * W, letterSpacing: '0.02em',
    color: 'transparent', WebkitTextStroke: `${W * 0.004}px ${c}`, textShadow: `0 0 ${W * 0.02}px ${c}, 0 0 ${W * 0.06}px ${c}aa`, opacity: on, transform: 'translateY(-50%) skewX(-6deg)'}}>
    {str(p.text, 'WATCH').toUpperCase()}</div>;
};

/** End card: "Comment WORD" headline, a pill, a grid of tiles popping in; then it dims behind a handle. */
const EndGrid: React.FC<P> = (p) => {
  const {fps, t, W, H} = useT();
  const clips = list<string>(p.clips, []), photos = list<string>(p.photos, []);
  const n = gridN(p);
  const cols = 3, tw = W * 0.27, th = tw * 0.62 * (n > 6 ? 1 : 1.25);
  const accent = str(p.accent, '#e0714f');
  const dim = p.handle ? ramp(t, num(p.dimAt, 1.6), 0.4) : 0;
  return <AbsoluteFill style={{background: str(p.background, '#141312'), fontFamily: fontFor('sans'), color: '#fff'}}>
    <div style={{position: 'absolute', left: 0, right: 0, top: H * 0.16, textAlign: 'center', ...popIn(t, 0)}}>
      <div style={{fontSize: W * 0.075, fontWeight: 800, letterSpacing: '-0.02em'}}>{str(p.text, 'Comment')} <span style={{color: accent}}>{str(p.word, '“STYLE”')}</span></div>
      <div style={{display: 'inline-block', marginTop: W * 0.015, padding: `${W * 0.008}px ${W * 0.03}px`, borderRadius: 99, background: accent, fontSize: W * 0.032, fontWeight: 600}}>{str(p.sub, 'for every prompt')}</div></div>
    <div style={{position: 'absolute', left: (W - cols * tw - (cols - 1) * W * 0.02) / 2, top: H * 0.3, display: 'grid', gridTemplateColumns: `repeat(${cols}, ${tw}px)`, gap: W * 0.02}}>
      {Array.from({length: n}, (_, i) => {
        const src = clips[i % Math.max(1, clips.length)] ?? photos[i % Math.max(1, photos.length)];
        return <div key={i} style={{width: tw, height: th, borderRadius: W * 0.02, overflow: 'hidden', boxShadow: '0 10px 30px rgba(0,0,0,.5)', ...popIn(t, T.grid(i))}}>
          {src && /\.(mp4|mov|webm)$/i.test(src) ? <OffthreadVideo src={staticFile(src)} muted style={{width: '100%', height: '100%', objectFit: 'cover'}} />
            : src ? <Img src={staticFile(src)} style={{width: '100%', height: '100%', objectFit: 'cover'}} /> : <Video p={p} offset={-(i + 1) * fps * 2} />}</div>;
      })}</div>
    <AbsoluteFill style={{background: `rgba(0,0,0,${0.7 * dim})`}} />
    {p.handle ? <div style={{position: 'absolute', left: 0, right: 0, top: H * 0.5, textAlign: 'center', opacity: dim, transform: `scale(${0.9 + 0.1 * dim})`}}>
      <div style={{width: W * 0.14, height: W * 0.14, margin: '0 auto', borderRadius: W * 0.04, border: `${W * 0.012}px solid #fff`, display: 'grid', placeItems: 'center'}}>
        <div style={{width: W * 0.05, height: W * 0.05, borderRadius: '50%', border: `${W * 0.01}px solid #fff`}} /></div>
      <div style={{marginTop: W * 0.02, fontWeight: 800, fontSize: W * 0.035, letterSpacing: '.04em'}}>{str(p.handle)}</div></div> : null}
  </AbsoluteFill>;
};

export const SKILL_FX: Record<SkillKind, React.FC<P>> = {
  'glass-widgets': GlassWidgets, 'glass-graph': GlassGraph, toggles: Toggles, 'tier-list': TierList, 'split-headline': SplitHeadline, 'led-words': LedWords,
  'match-cut': MatchCut, 'carousel-ring': CarouselRing, 'stat-cards': StatCards, 'episode-timeline': EpisodeTimeline, 'dot-reveal': DotReveal, 'scan-reveal': ScanReveal,
  'slash-command': SlashCommand, 'label-caption': LabelCaption, 'card-frame': CardFrame, 'end-grid': EndGrid, 'neon-word': NeonWord,
};
