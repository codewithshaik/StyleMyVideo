import React from 'react';
import {AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {C, CAPS, CAP_IDS, ClipView, Cursor, Foot, Game, LAYOUTS, LAYOUT_IDS, Mark, MONO, Phone, SANS, back, cl, io, kick, mix, out,
  type CapId, type LayoutId, type Shot} from './PromoUi';
import {PROMO_STEPS} from '../presets/app-promo-steps';

/**
 * App promo scenes (preset app-promo): a dark product film where every scene change, card and click sits on a beat.
 * The interface on screen is the app itself: `plates` are full-resolution crops of its screens, and the film adds the live parts
 * (selection, switches, typed text, the footage inside the preview). All timing inside a scene is in beats (`b`).
 * Nothing is ever blurred and footage is never graded: scenes swap on a hard frame while both sides move the same way.
 */
export type PromoKind = 'stage' | 'intro' | 'logo' | 'wall' | 'moments' | 'styles' | 'carousel' | 'colors' | 'layouts' | 'gallery' | 'polish' | 'create' | 'library' | 'post' | 'views' | 'earn' | 'cta';
export type PromoProps = {kind: PromoKind; fpb: number; beats: number; clips?: string[]; heads?: [number, number, number][][]; shots?: string[]; plates?: Record<string, string>; text?: Record<string, string>; items?: string[]; brand?: [string, string]; url?: string; exit?: Move; enter?: Move};
export type Move = 'none' | 'push' | 'left' | 'up';

type S = Required<Pick<PromoProps, 'text' | 'items' | 'clips' | 'shots' | 'plates' | 'brand' | 'url'>> & {heads: [number, number, number][][]; b: number; n: number; spb: number; W: number; H: number; P: boolean; fps: number};

/** Words slide up out of their own line, one after another, starting on beat `at`. */
const Rise: React.FC<{b: number; at: number; text: string; size: number; color?: string; weight?: number; gap?: number; style?: React.CSSProperties}> = ({b, at, text, size, color = C.text, weight = 700, gap = 0.12, style}) => (
  <div style={{fontFamily: SANS, fontWeight: weight, fontSize: size, lineHeight: 1.06, letterSpacing: weight >= 700 ? '-0.045em' : '-0.015em', color, ...style}}>
    {text.split(' ').map((w, i) => <span key={i} style={{display: 'inline-block', overflow: 'hidden', verticalAlign: 'top', padding: '0.06em 0.06em 0.16em', margin: '-0.06em 0.14em -0.16em -0.06em'}}>
      <span style={{display: 'inline-block', transform: `translateY(${(1 - out((b - at - i * gap) / 0.8, 5)) * 125}%)`}}>{w}</span></span>)}
  </div>
);
const Eyebrow: React.FC<{b: number; at: number; text: string; size?: number; center?: boolean}> = ({b, at, text, size = 25, center}) => {
  const p = out((b - at) / 0.7);
  return <div style={{fontFamily: MONO, fontSize: size, letterSpacing: '0.2em', color: C.accent, textTransform: 'uppercase', opacity: p, display: 'flex', gap: size * 0.7, alignItems: 'center', justifyContent: center ? 'center' : undefined}}>
    <span style={{width: size * 2 * p, height: 3, background: C.accent}} />{text}</div>;
};
const at = (x: number, y: number, w?: number, extra: React.CSSProperties = {}): React.CSSProperties => ({position: 'absolute', left: x, top: y, width: w, ...extra});
/** Move along keyframes [beat, x, y] with eased travel. */
const path = (b: number, k: [number, number, number][]) => {
  let i = 0; while (i < k.length - 1 && b >= k[i + 1][0]) i++;
  const a = k[i], z = k[Math.min(k.length - 1, i + 1)];
  const t = z === a ? 0 : io((b - a[0]) / (z[0] - a[0]));
  return {x: mix(a[1], z[1], t), y: mix(a[2], z[2], t)};
};
const shot = (s: S, i: number, sec: number): Shot => ({src: s.clips[i % Math.max(1, s.clips.length)] ?? '', from: sec * s.fps, heads: s.heads[i % Math.max(1, s.clips.length)]});
/** Good moments of the footage (clip, second); item `i` starts at its moment on beat `t0`. */
const TAKES: [number, number][] = [[0, 8.1], [1, 8.3], [0, 9.0], [1, 13.6], [0, 2.2], [1, 3.3], [0, 4.4], [1, 9.6]];
const take = (s: S, i: number, t0 = 0) => { const [c, sec] = TAKES[i % TAKES.length]; return shot(s, c, Math.max(0, sec - t0 * s.spb)); };
/** Which clip plays where, so no scene repeats its neighbour. With one or two clips every place falls back to a different moment of those. */
const CAST: Record<string, number[]> = {
  wall: [0, 1, 0, 1, 0, 1, 2, 3], moments: [0, 1, 2], styles: [1, 0, 3, 0], carousel: [0, 1, 0, 1, 0, 1, 2, 3], colors: [0, 3, 1], layouts: [2, 0, 1, 0], gallery: [3, 0, 0, 1, 2, 1],
  polish: [0, 1, 2, 1], library: [0, 1, 0, 1, 2], views: [1, 0, 3, 2],
};
const cast = (s: S, scene: string, i: number, t0 = 0) => { const list = CAST[scene], c = list[i % list.length]; return c < 2 || c >= s.clips.length ? take(s, c === 1 ? 1 + 2 * (i % 3) : c === 0 ? 2 * (i % 3) : i, t0) : shot(s, c, 0.6); };
/** Which step of a list is showing: steps start on the given beats. */
const stepAt = (b: number, beats: number[]) => { let k = 0; while (k < beats.length - 1 && b >= beats[k + 1]) k++; return k; };

// ---- the app's own screens. Sizes are in the page's CSS pixels (the files hold twice that).
const PLATE: Record<string, [number, number]> = {home: [1480, 760], subs: [666, 703], layouts: [666, 561], color: [666, 463], polish: [666, 502], detect: [666, 350], preview: [356, 726], post: [392, 78]};
/** A crop of a screen, `w` px wide. Children are placed in the screen's own pixels; layout zoom (not a transform) keeps text and lines sharp. */
const Plate: React.FC<{s: S; id: string; w: number; crop?: [number, number, number, number]; r?: number; style?: React.CSSProperties; children?: React.ReactNode}> = ({s, id, w, crop, r = 18, style, children}) => {
  const [pw, ph] = PLATE[id], [cx, cy, cw, ch] = crop ?? [0, 0, pw, ph], k = w / cw;
  return <div style={{position: 'absolute', width: w, height: ch * k, borderRadius: r * k, overflow: 'hidden', background: '#181414', boxShadow: '0 0 0 2px rgba(233,91,86,.22), 0 60px 90px -20px rgba(0,0,0,.75)', ...style}}>
    <div style={{position: 'absolute', left: 0, top: 0, width: pw, height: ph, zoom: k}}><div style={{position: 'absolute', left: -cx, top: -cy, width: pw, height: ph}}>
      {s.plates[id] ? <Img src={staticFile(s.plates[id])} style={{position: 'absolute', left: 0, top: 0, width: pw, height: ph}} /> : null}{children}</div></div>
  </div>;
};
/** The app's selected-cell look. */
const Sel: React.FC<{x: number; y: number; w: number; h: number; p: number; pulse: number; r?: number}> = ({x, y, w, h, p, pulse, r = 12}) => (
  <div style={{position: 'absolute', left: x, top: y, width: w, height: h, borderRadius: r, border: '2px solid #eb534e', background: 'linear-gradient(160deg,rgba(252,33,25,.26),rgba(240,31,24,.10))', transform: `scale(${mix(1.18, 1, p)})`, boxShadow: `0 0 0 ${8 * pulse}px rgba(242,59,52,${0.35 * pulse})`}} />
);
const Pill: React.FC<{x: number; y: number; h?: number; min?: number; text: string}> = ({x, y, h = 25, min, text}) => <div style={{position: 'absolute', right: 666 - x, top: y, height: h, minWidth: min, padding: '0 13px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 20, background: '#472321', boxShadow: 'inset 0 0 0 1px rgba(235,83,78,.35)', fontFamily: SANS, fontWeight: 600, fontSize: 11.5, color: '#f4f1f1', whiteSpace: 'nowrap', letterSpacing: '0.01em'}}>{text}</div>;
/** Tilted in space at first, settling almost flat, and never quite still. */
const tilt = (b: number, n: number, side = 1) => { const e = out((b + 0.35) / 2.2, 3), d = b / n; return `rotateX(${mix(26, 5 - 3 * d, e).toFixed(3)}deg) rotateY(${(side * mix(-24, -7 + 5 * d, e)).toFixed(3)}deg) rotateZ(${(side * mix(5, 0.8 - 0.8 * d, e)).toFixed(3)}deg)`; };

// ---- continuous background
const Stage: React.FC<{f: number; W: number; H: number}> = ({f, W, H}) => {
  const m = Math.max(W, H), blob = (x: number, y: number, r: number, c: string) => <div style={{position: 'absolute', left: x - r, top: y - r, width: r * 2, height: r * 2, background: `radial-gradient(circle, ${c} 0%, transparent 70%)`}} />;
  return <AbsoluteFill style={{background: '#070606'}}>
    {blob(W * 0.1 + Math.sin(f / 170) * W * 0.1, H * 0.1 + Math.cos(f / 210) * H * 0.04, m * 0.46, 'rgba(199,26,20,.34)')}
    {blob(W * 0.98 + Math.cos(f / 190) * W * 0.08, H * 0.94 + Math.sin(f / 160) * H * 0.04, m * 0.42, 'rgba(169,30,25,.30)')}
  </AbsoluteFill>;
};
/** Thin orbit lines behind the mark. */
const Orbits: React.FC<{b: number; W: number; H: number; hit?: number}> = ({b, W, H, hit = 0}) => <svg width={W} height={H} style={{position: 'absolute', inset: 0}}>
  {[0.3, 0.42, 0.56, 0.72].map((r, i) => { const R = r * Math.max(W, H) * (mix(0.6, 1, out((b + 0.3 - i * 0.1) / 1.1)) + 0.03 * hit), L = 2 * Math.PI * R; return <g key={i} transform={`rotate(${b * (i % 2 ? -5 : 6) + i * 70} ${W / 2} ${H / 2})`}>
    <circle cx={W / 2} cy={H / 2} r={R} fill="none" stroke="rgba(236,80,75,.13)" strokeWidth="2" /><circle cx={W / 2} cy={H / 2} r={R} fill="none" stroke="#f0423c" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${L * 0.09} ${L}`} opacity={0.9 - i * 0.18} /></g>; })}
</svg>;

const Head: React.FC<{s: S; at0?: number; eyebrow: string; l1: string; l2: string; sub?: string; x: number; y: number; w: number; size: number; center?: boolean; c2?: string}> = ({s, at0 = 0, eyebrow, l1, l2, sub, x, y, w, size, center, c2 = C.accent}) => (
  <div style={at(x, y, w, {textAlign: center ? 'center' : 'left', zIndex: 5})}>
    <Eyebrow b={s.b} at={at0 - 0.3} text={eyebrow} center={center} size={s.P ? 26 : 22} />
    <Rise b={s.b} at={at0 - 0.3} text={l1} size={size} weight={800} style={{marginTop: 24}} /><Rise b={s.b} at={at0} text={l2} size={size} weight={800} color={c2} />
    {sub ? <Rise b={s.b} at={at0 + 0.7} text={sub} size={size * 0.33} weight={500} color={C.dim} gap={0.04} style={{marginTop: 20, lineHeight: 1.3}} /> : null}
  </div>
);
/** Where title, app panel, clip and label sit in the walkthrough scenes. */
const G = (P: boolean) => P
  ? {tx: 60, ty: 128, tw: 980, ts: 124, ux: 40, uy: 500, uw: 1000, px: 580, py: 1070, pw: 440, nx: 60, ny: 1400, nw: 480, ns: 92}
  : {tx: 90, ty: 170, tw: 540, ts: 76, ux: 610, uy: 150, uw: 790, px: 1420, py: 130, pw: 420, nx: 90, ny: 640, nw: 480, ns: 72};
/** Step counter and name of what is selected, swapping on the beat. */
const Name: React.FC<{s: S; k: number; n: number; lb: number; name: string; sub?: string}> = ({s, k, n, lb, name, sub}) => { const g = G(s.P); return <div style={at(g.nx, g.ny, g.nw)}>
  <div style={{display: 'flex', gap: 10, marginBottom: 30}}>{Array.from({length: n}, (_, i) => <div key={i} style={{height: 6, width: i === k ? 72 : 26, borderRadius: 6, background: i === k ? C.accent : 'rgba(201,95,91,.25)'}} />)}</div>
  <div key={k}><Rise b={lb} at={-0.25} text={name} size={g.ns} weight={800} gap={0.08} />{sub ? <Rise b={lb} at={0} text={sub} size={g.ns * 0.42} weight={500} color={C.dim} gap={0.05} style={{marginTop: 16}} /> : null}</div></div>; };
/** The clip that floats in front of the panel. */
const Front: React.FC<{s: S; pulse?: number; children: (w: number, h: number) => React.ReactNode}> = ({s, pulse = 0, children}) => {
  const g = G(s.P), h = g.pw * 16 / 9, e = out((s.b + 0.2) / 1.3, 4);
  return <div style={{position: 'absolute', left: g.px, top: g.py, width: g.pw, height: h, transform: `translate3d(${(1 - e) * 260}px,${(1 - e) * 200 - s.b * 2}px,0) rotate(${(1 - e) * 9}deg) scale(${1 + 0.025 * pulse})`}}><Phone w={g.pw} h={h}>{children(g.pw, h)}</Phone></div>;
};

// ---- 1. a long video is dropped on the home page, the headline swaps on the beat, Continue is clicked
const Intro: React.FC<S> = (s) => {
  const {b, n, W, H, P, text} = s, drop = 3, got = out((b - drop) / 0.5);
  const crop: [number, number, number, number] = P ? [48, 0, 690, 730] : [0, 0, 1480, 760], w = P ? 1010 : 1560, k = w / crop[2], h = crop[3] * k;
  const x0 = (W - w) / 2, y0 = P ? 640 : (H - h) / 2, U = (x: number, y: number): [number, number] => [(x - crop[0]) * k, (y - crop[1]) * k];
  const p = io((b + 0.4) / 3.4), push = io((b - 5.2) / 3.2), [fx, fy] = U(P ? 330 : 330, 500);
  const words = (text.swap ?? 'podcast highlights|captioned shorts|vertical Reels|stream highlights').split('|'), wi = Math.max(0, Math.min(words.length - 1, Math.floor(b) - 4)), wp = wi ? out((b - 4 - wi) / 0.45, 5) : 1;
  const fld = U(80, 631), slot = U(90, 638), cont = U(531, 653), hold: [number, number] = [w * (P ? 0.56 : 0.5), P ? 60 : 120];
  const drag = path(b, [[0, hold[0], hold[1]], [drop - 0.15, U(150, 0)[0], fld[1] - 60]]);
  const cw = mix(mix(P ? 430 : 400, 300, cl(b / drop)), 50 * k, got), ch = mix(mix(P ? 262 : 240, 180, cl(b / drop)), 30 * k, got), cx = mix(drag.x, slot[0], got), cy = mix(drag.y, slot[1], got);
  const cur = path(b, [[0, hold[0] + 230, hold[1] + 150], [drop - 0.15, U(150, 0)[0] + 180, fld[1] + 50], [drop + 0.8, U(420, 0)[0], fld[1] + 120], [6, U(470, 0)[0], fld[1] + 110], [7.7, cont[0], cont[1]]]);
  const press = kick(b, 8, 0.35), click = kick(b, 8, 0.8), hot = Math.max(kick(b, drop, 1.2), cl((b - 1.6) / 0.5) * (b < drop ? 1 : 0));
  return <AbsoluteFill style={{perspective: 2400}}>
    {P ? <div style={at(60, 220, 960, {transform: `translateY(${-push * 620}px)`})}><Eyebrow b={b + 1} at={0} text={text.eyebrow ?? 'autoaiclipper.com'} size={26} /><Rise b={b} at={-0.1} text={text.l1 ?? 'Drop in one'} size={128} weight={800} style={{marginTop: 24}} /><Rise b={b} at={0.3} text={text.l2 ?? 'long video'} size={128} weight={800} color={C.accent} /></div> : null}
    <div style={{position: 'absolute', left: x0, top: y0, width: w, height: h, transformStyle: 'preserve-3d', transformOrigin: `${fx}px ${fy}px`,
      transform: `translate(${mix(0, W / 2 - x0 - fx, push * (P ? 0.4 : 0.5))}px, ${mix(0, H / 2 - y0 - fy, push * (P ? 0.55 : 0.6))}px) scale(${mix(mix(0.9, 1, p), P ? 1.36 : 1.45, push)}) rotateX(${mix(30, 0, p)}deg) rotateY(${mix(-26, 0, p)}deg) rotateZ(${mix(7, 0, p)}deg)`}}>
      <Plate s={s} id="home" w={w} crop={crop} r={20}>
        <div style={at(774, 223, 627, {height: 396, borderRadius: 24, overflow: 'hidden'})}><Foot shot={shot(s, 0, 7.4)} w={627} h={396} zoom={1.05} ty={0.4} /></div>
        <div style={at(274, 388, undefined, {height: 36, borderRadius: 18, background: '#080707', boxShadow: `inset 0 0 0 1px rgba(235,83,78,${0.35 + 0.6 * (wi ? kick(b, 4 + wi, 0.8) : 0)})`, padding: '0 13px', minWidth: 195, display: 'flex', alignItems: 'center', overflow: 'hidden', fontFamily: SANS, fontWeight: 700, fontSize: 21, letterSpacing: '-0.03em', color: '#fff', whiteSpace: 'nowrap'})}><span style={{transform: `translateY(${(1 - wp) * 36}px)`}}>{words[wi]}</span></div>
        <div style={at(80, 631, 398, {height: 43, borderRadius: 22, boxShadow: `inset 0 0 0 2px rgba(235,83,78,${hot})`})} />
        {got > 0 ? <div style={at(82, 633, 394, {height: 39, borderRadius: 20, background: '#110e0e'})}><div style={at(68, 6, undefined, {fontFamily: SANS, fontWeight: 600, fontSize: 14, color: '#fff', whiteSpace: 'nowrap'})}>{text.file ?? 'podcast_full.mp4'}</div><div style={at(68, 23, undefined, {fontFamily: MONO, fontSize: 9, color: C.dim})}>{text.length ?? '1:42:08'}</div></div> : null}
        <div style={at(484, 631, 94, {height: 43, borderRadius: 22, background: `rgba(240,66,60,${0.5 * press})`, boxShadow: `0 0 0 ${10 * click}px rgba(233,91,86,${0.4 * click})`})} />
      </Plate>
      <div style={{position: 'absolute', left: cx, top: cy, width: cw, height: ch, borderRadius: mix(24, 7 * k, got), overflow: 'hidden', transform: `translateZ(${70 * (1 - got)}px) rotate(${mix(7, 0, Math.max(got, cl(b / drop)))}deg)`, boxShadow: `0 0 0 2px rgba(255,255,255,.35), 0 40px 60px rgba(0,0,0,${0.6 * (1 - got)})`}}><Foot shot={shot(s, 0, 8.3)} w={cw} h={ch} zoom={1.1} />
        <div style={{position: 'absolute', right: 10, bottom: 10, fontFamily: MONO, fontSize: 22, background: 'rgba(0,0,0,.8)', padding: '3px 10px', borderRadius: 8, color: '#fff', opacity: 1 - cl(got * 3)}}>{text.length ?? '1:42:08'}</div></div>
      <div style={{position: 'absolute', inset: 0, transform: 'translateZ(72px)'}}><Cursor x={cur.x} y={cur.y} s={1.2} click={click} /></div>
    </div>
  </AbsoluteFill>;
};

// ---- 2. logo on the drop
const Logo: React.FC<S> = ({b, W, H, P, text, brand}) => {
  const fs = P ? 146 : 156;
  return <AbsoluteFill><Orbits b={b} W={W} H={H} hit={kick(b, 0, 1.4)} />
    <div style={{position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', transform: `scale(${mix(1.14, 1, out(b / 0.9)) + b * 0.01})`}}>
      <div style={{display: 'flex', flexDirection: P ? 'column' : 'row', alignItems: 'center', gap: P ? 60 : 48}}><Mark size={P ? 200 : 140} b={b + 0.45} />
        <div style={{display: 'flex'}}><Rise b={b} at={-0.35} text={brand[0]} size={fs} weight={800} /><Rise b={b} at={-0.2} text={brand[1]} size={fs} weight={800} color={C.accent} /></div></div>
      <div style={{marginTop: 40, display: 'flex', flexDirection: P ? 'column' : 'row', alignItems: 'center', gap: P ? 8 : 14}}><Rise b={b} at={0.7} text={text.sub1 ?? 'Long videos in.'} size={P ? 56 : 46} weight={500} color={C.dim} gap={0.06} /><Rise b={b} at={1.4} text={text.sub2 ?? 'Captioned shorts out.'} size={P ? 56 : 46} weight={700} gap={0.06} /></div>
    </div></AbsoluteFill>;
};

// ---- 3. a tilted wall of the real app and its clips, flying past
const Wall: React.FC<S> = (s) => {
  const {b, n, W, H, P} = s, ids = ['subs', 'layouts', 'polish', 'detect', 'color'];
  const caps: CapId[] = ['neon3d', 'comic', 'creator', 'marker', 'terminal', 'serif'], cols = 5, cw = P ? 500 : 520, g = 34, e = out((b + 0.4) / 1.6);
  return <AbsoluteFill style={{perspective: 2200, overflow: 'hidden'}}><div style={{position: 'absolute', left: W / 2, top: H / 2, transformStyle: 'preserve-3d', transform: `translate3d(${mix(260, -b * 34, e)}px, ${mix(500, 0, e)}px, ${mix(-500, 90 + b * 30, e)}px) rotateX(48deg) rotateZ(${-26 + b * 0.8}deg)`}}>
    {Array.from({length: cols}, (_, c) => { let y = -1500 + (c % 2) * -190 + (c % 2 ? 1 : -1) * b * 70; return Array.from({length: 5}, (_, r) => {
      const clip = (c + r) % 2 === 1, id = ids[(c * 2 + r) % ids.length], h = clip ? cw * 1.25 : cw * PLATE[id][1] / PLATE[id][0], top = y; y += h + g; const x = (c - cols / 2) * (cw + g);
      if (!clip) return <Plate key={`${c}${r}`} s={s} id={id} w={cw} style={{left: x, top}} />;
      const m = c * 5 + r; return <div key={`${c}${r}`} style={{position: 'absolute', left: x, top, width: cw, height: h, borderRadius: 26, overflow: 'hidden', boxShadow: '0 0 0 2px rgba(233,91,86,.24)'}}><ClipView w={cw} h={h} a={cast(s, 'wall', m)} cap={caps[m % caps.length]} capSize={0.15} capY={0.82} beat={b} capB={b - 0.2 - (m % 4) * 0.25} zoom={1.1} /></div>; }); })}
  </div></AbsoluteFill>;
};

// ---- 4. highlight detection: the real settings, then three moments light up and lift out as clips
const Moments: React.FC<S> = (s) => {
  const {b, n, P, text} = s, g = G(P), hits = [2, 3, 4], lift = 5, segs = [0.07, 0.41, 0.75], sw = 0.18, scan = cl((b - 0.5) / 3.8);
  const uw = P ? 1000 : 800, ux = P ? 40 : 1010, uy = P ? 520 : 60, tx = P ? 40 : 90, ty = P ? 1118 : 510, tw = P ? 1000 : 1740, bh = P ? 210 : 150, bars = P ? 84 : 140;
  const five = b >= 1, pw = P ? 306 : 206, ph = pw * 16 / 9;
  return <AbsoluteFill style={{perspective: 2200}}>
    <Head s={s} eyebrow={text.eyebrow ?? 'Highlight detection'} l1={text.l1 ?? 'Finds your'} l2={text.l2 ?? 'best moments'} x={g.tx} y={P ? g.ty : 130} w={P ? g.tw : 860} size={P ? g.ts : 116} />
    <div style={{position: 'absolute', left: ux, top: uy, width: uw, height: uw * 350 / 666, transform: `translateY(${io((b - lift + 0.3) / 0.8) * -30}px) ${tilt(b, n, P ? 1 : -1)}`}}><Plate s={s} id="detect" w={uw}>
      <div style={at(24, 100, 90, {height: 33, background: '#100d0d', display: 'flex', alignItems: 'center', paddingLeft: 9, fontFamily: SANS, fontWeight: 600, fontSize: 14, color: '#fff', overflow: 'hidden'})}><span key={five ? 1 : 0} style={{transform: `translateY(${five ? (1 - out((b - 1) / 0.4)) * 24 : 0}px)`}}>{five ? 5 : 3}</span></div>
      <div style={at(21, 97, 197, {height: 40, borderRadius: 11, boxShadow: `inset 0 0 0 2px rgba(235,83,78,${five ? 0.25 + 0.75 * kick(b, 1, 1.5) : 0})`})} /></Plate></div>
    <div style={{position: 'absolute', left: tx, top: ty, width: tw, height: bh, borderRadius: 26, background: '#141010', boxShadow: '0 0 0 2px rgba(233,91,86,.2), 0 50px 80px -20px rgba(0,0,0,.7)'}}>
      {Array.from({length: bars}, (_, i) => { const u = i / bars, q = segs.findIndex((a) => u >= a && u < a + sw), hot = q >= 0 && b >= hits[q], v = 0.16 + 0.84 * Math.abs(Math.sin(i * 1.93) * Math.cos(i * 0.71 + 1)) * (q >= 0 ? 1 : 0.5);
        return <div key={i} style={{position: 'absolute', left: 16 + u * (tw - 32), top: bh / 2, width: (tw - 32) / bars - 5, height: v * bh * 0.68 * (hot ? 1 + 0.35 * kick(b, hits[q], 0.8) : 1), transform: 'translateY(-50%)', borderRadius: 5, background: hot ? C.gold : u < scan ? '#f0423c' : '#612b29'}} />; })}
      {segs.map((q, i) => b < hits[i] ? null : <div key={i} style={{position: 'absolute', left: 16 + q * (tw - 32) - 8, top: 10, width: sw * (tw - 32) + 10, height: bh - 20, border: `4px solid ${C.gold}`, borderRadius: 18, transform: `scale(${mix(1.3, 1, out((b - hits[i]) / 0.35))})`}}><div style={{position: 'absolute', left: -4, top: -50, fontFamily: SANS, fontSize: 25, fontWeight: 800, background: C.gold, color: '#1b1403', borderRadius: 10, padding: '5px 14px', letterSpacing: '-0.02em'}}>{['9.4', '9.4', '9.3'][i]}/10</div></div>)}
      {b < 4.6 ? <div style={{position: 'absolute', left: 16 + scan * (tw - 32), top: -14, width: 5, height: bh + 28, background: '#fff', borderRadius: 4}} /> : null}
    </div>
    {segs.map((q, i) => { const t = lift + i * 0.5; if (b < t) return null; const p = back((b - t) / 0.8), cx = tx + 16 + (q + sw / 2) * (tw - 32), x1 = P ? 40 + i * ((1000 - pw) / 2) : cx - pw / 2, y1 = P ? 1346 : 688;
      return <Phone key={i} w={pw} h={ph} style={{left: mix(cx - pw / 2, x1, p), top: mix(ty - ph * 0.35, y1, p), transform: `scale(${mix(0.2, 1, p)}) rotate(${(1 - p) * 10}deg)`}}><ClipView w={pw} h={ph} a={cast(s, 'moments', i, t)} cap={(['bold', 'creator', 'marker'] as CapId[])[i]} capB={b - t - 0.3} beat={b} capSize={0.15} capY={0.78} zoom={1.2} /></Phone>; })}
  </AbsoluteFill>;
};

// ---- 5. caption styles: click a style in the app, the clip follows
const Styles: React.FC<S> = (s) => {
  const {b, n, P, text, items} = s, g = G(P), list = (items.length ? items : ['neon3d', 'comic', 'terminal', 'creator']) as CapId[];
  const T = PROMO_STEPS.styles, k = stepAt(b, T.slice(0, list.length)), lb = b - T[k], id = list[k], pulse = kick(lb, 0, 0.7);
  const cell = (c: CapId) => { const i = CAP_IDS.indexOf(c), r = Math.floor(i / 4); return {x: [23, 179.5, 336, 493][i % 4], y: [141, 248, 355][r], w: 148.5, h: [98, 99, 65][r]}; }, c = cell(id);
  const cur = path(b, [[-1, 600, 660], ...list.flatMap((x, i) => { const q = cell(x), X = q.x + q.w * 0.66, Y = q.y + q.h * 0.62; return [[T[i], X, Y], [T[i] + 0.9, X, Y]] as [number, number, number][]; })]), u = g.uw / 666;
  return <AbsoluteFill style={{perspective: 2200}}>
    <Head s={s} eyebrow={text.eyebrow ?? 'Subtitles & language'} l1={text.l1 ?? 'Pick a style.'} l2={text.l2 ?? 'See it live.'} x={g.tx} y={g.ty} w={g.tw} size={g.ts} />
    <div style={{position: 'absolute', left: g.ux, top: g.uy, width: g.uw, height: (P ? 424 : 703) * u, transform: tilt(b, n)}}><Plate s={s} id="subs" w={g.uw} crop={P ? [0, 0, 666, 424] : undefined}><Pill x={616} y={16} text={CAPS[id].name} /><Sel {...c} p={out(lb / 0.3)} pulse={pulse} /></Plate><Cursor x={cur.x * u} y={cur.y * u} s={1.15} click={pulse} /></div>
    <Front s={s} pulse={pulse}>{(w, h) => <ClipView w={w} h={h} a={cast(s, 'styles', k, T[k])} cap={id} capB={lb} beat={b} capSize={0.155} capY={0.74} zoom={[1.1, 1.3, 1.25, 1.3][k % 4]} />}</Front>
    <Name s={s} k={k} n={list.length} lb={lb} name={CAPS[id].name} />
  </AbsoluteFill>;
};

// ---- 6. ring of captioned clips under the line
const Carousel: React.FC<S> = (s) => {
  const {b, W, H, P, text} = s, ids: CapId[] = ['creator', 'neon3d', 'serif', 'comic', 'bold', 'terminal', 'snake', 'marker'];
  const w = P ? 560 : 400, h = w * 16 / 9, R = P ? 790 : 860, ring = P ? ids : [...ids, ...ids.slice(0, 4)], e = out((b + 0.35) / 1.6), turn = -b * 14 + (1 - e) * 90 + 20;
  return <AbsoluteFill><AbsoluteFill style={{perspective: 1900}}><div style={{position: 'absolute', left: W / 2, top: P ? 1200 : 660, transformStyle: 'preserve-3d', transform: `translateZ(${-R * 0.92}px) rotateX(-4deg) rotateY(${turn}deg)`}}>
    {ring.map((id, i) => { const a = (i * 360) / ring.length, facing = Math.cos(((a + turn) * Math.PI) / 180); return facing < 0.05 ? null : <div key={i} style={{position: 'absolute', left: -w / 2, top: -h / 2, width: w, height: h, transform: `rotateY(${a}deg) translateZ(${R}px)`}}><Phone w={w} h={h}><ClipView w={w} h={h} a={cast(s, 'carousel', i)} cap={id} capB={b - 0.2 * (i % 3)} beat={b} capSize={0.16} capY={0.8} zoom={1.15} /></Phone></div>; })}
  </div></AbsoluteFill><Head s={s} eyebrow={text.eyebrow ?? 'Caption styles'} l1={text.l1 ?? 'Captions with'} l2={text.l2 ?? 'real style'} x={0} w={W} y={P ? 170 : 60} size={P ? 138 : 104} center /></AbsoluteFill>;
};

// ---- 7. brand colors: the app's own picker, the caption follows
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const Colors: React.FC<S> = (s) => {
  const {b, n, P, text, items} = s, g = G(P), list = (items.length ? items : ['#E60A0A|Red|0', '#F5CD65|Gold|43', '#39E6E0|Aqua|178']).map((x) => x.split('|'));
  const k = stepAt(b, PROMO_STEPS.colors.slice(0, list.length)), lb = b - PROMO_STEPS.colors[k], [col, name, hue] = list[k], pulse = kick(lb, 0, 0.6), rgb = hex(col), u = g.uw / 666;
  const spot = list.map((x) => { const [r, gg, bl] = hex(x[0]), mx = Math.max(r, gg, bl), mn = Math.min(r, gg, bl); return [36 + 210 * (1 - mn / mx) * 0.97, 204 + 124 * (1 - mx / 255) + 8]; });
  const m = path(b, spot.flatMap((q, i) => [[PROMO_STEPS.colors[i] - (i ? 0 : 1), q[0], q[1]], [PROMO_STEPS.colors[i] + 0.5, q[0], q[1]]] as [number, number, number][])), num = (x: number, v: number) => <div style={at(x, 371, 44, {height: 26, background: '#3b3b3b', display: 'grid', placeItems: 'center', fontFamily: SANS, fontWeight: 600, fontSize: 13, color: '#fff'})}>{v}</div>;
  return <AbsoluteFill style={{perspective: 2200}}>
    <Head s={s} eyebrow={text.eyebrow ?? 'Custom text color'} l1={text.l1 ?? 'Captions in'} l2={text.l2 ?? 'your colors'} x={g.tx} y={g.ty} w={g.tw} size={g.ts} />
    <div style={{position: 'absolute', left: g.ux, top: g.uy, width: g.uw, height: 463 * u, transform: tilt(b, n, -1)}}><Plate s={s} id="color" w={g.uw}>
      <div style={at(40, 185, 37, {height: 14, background: col})} /><div style={at(36, 204, 210, {height: 124, background: `linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,hsl(${hue} 100% 50%))`})} />
      <div style={at(m.x - 8, m.y - 8, 16, {height: 16, borderRadius: 16, border: '3px solid #fff', background: col})} /><div style={at(73, 334, 30, {height: 30, borderRadius: 30, background: col})} />
      <div style={at(106, 340, 128, {height: 18, background: '#292929'})}><div style={at(8, 3, 112, {height: 12, background: 'linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)'})} /><div style={at(8 + (Number(hue) / 360) * 112 - 8, 1, 16, {height: 16, borderRadius: 16, border: '3px solid #fff', background: `hsl(${hue} 100% 50%)`})} /></div>
      {num(59, rgb[0])}{num(112, rgb[1])}{num(165, rgb[2])}</Plate><Cursor x={(m.x + 6) * u} y={(m.y + 6) * u} s={1.15} click={pulse} /></div>
    <Front s={s} pulse={pulse}>{(w, h) => <ClipView w={w} h={h} a={cast(s, 'colors', k, PROMO_STEPS.colors[k])} cap="neon3d" capColor={col} capB={lb + 1} beat={b} capSize={0.2} capY={0.74} zoom={1.15} />}</Front>
    <Name s={s} k={k} n={list.length} lb={lb} name={name} sub={col} />
  </AbsoluteFill>;
};

// ---- 8. frame layouts: click one in the app, then draw a split by hand
const Layouts: React.FC<S> = (s) => {
  const {b, n, W, P, text, items} = s, g = G(P), list = (items.length ? items : ['smart', 'streamer', 'podcast', 'custom']) as LayoutId[], T = PROMO_STEPS.layouts;
  const k = stepAt(b, T.slice(0, list.length)), lb = b - T[k], id = list[k], pulse = kick(lb, 0, 0.8), u = g.uw / 666;
  const cell = (l: LayoutId) => { const i = LAYOUT_IDS.indexOf(l), r = Math.floor(i / 5); return {x: [21, 148, 275, 401, 528][i % 5], y: [100, 242, 412][r], w: 117, h: [130, 158, 146][r]}; }, c = cell(id);
  const draw = id === 'custom' && n - T[k] >= 4, open = draw ? io((lb - 0.4) / 0.5) : 0, fx = 21, fy = P ? 92 : 100, fw = 624, fh = P ? 268 : 300;
  const box = [{x: 0.06, y: 0.08, w: 0.36, h: 0.84, c: '#eb534e', at: 1, n: 'Top'}, {x: 0.55, y: 0.1, w: 0.4, h: 0.8, c: C.gold, at: 2, n: 'Bottom'}];
  const cur = path(b, [[-1, 640, 540], ...list.flatMap((l, i) => { const q = cell(l), X = q.x + q.w * 0.62, Y = q.y + q.h * 0.55; return [[T[i], X, Y], [T[i] + (l === 'custom' && draw ? 0.3 : 0.9), X, Y]] as [number, number, number][]; }), ...(draw ? box.flatMap((q) => [[T[k] + q.at, fx + q.x * fw, fy + q.y * fh], [T[k] + q.at + 0.8, fx + (q.x + q.w) * fw, fy + (q.y + q.h) * fh]] as [number, number, number][]) : [])]);
  return <AbsoluteFill style={{perspective: 2200}}>
    <Head s={s} eyebrow={text.eyebrow ?? 'Reframe & layout'} l1={text.l1 ?? '11 layouts for'} l2={text.l2 ?? 'any video'} x={g.tx} y={g.ty} w={g.tw} size={g.ts} />
    <div style={{position: 'absolute', left: g.ux, top: g.uy, width: g.uw, height: 561 * u, transform: tilt(b, n)}}><Plate s={s} id="layouts" w={g.uw}><Pill x={616} y={17} min={196} text={LAYOUTS[id].sub ? `${LAYOUTS[id].name} · ${LAYOUTS[id].sub}` : LAYOUTS[id].name} /><Sel {...c} p={out(lb / 0.3)} pulse={pulse} />
      {open > 0 ? <div style={at(fx, fy, fw, {height: fh, borderRadius: 10, overflow: 'hidden', transform: `translateY(${(1 - open) * 560}px)`, boxShadow: '0 0 0 1px rgba(233,91,86,.4)'})}><div style={{display: 'flex'}}><Foot shot={cast(s, 'layouts', k, T[k])} w={fw / 2} h={fh} zoom={1.05} ty={0.42} /><Game w={fw / 2} h={fh} b={b} /></div>
        {box.map((q) => { const p = io((lb - q.at) / 0.8); return p > 0 ? <div key={q.n} style={{position: 'absolute', left: q.x * fw, top: q.y * fh, width: q.w * fw * p, height: q.h * fh * p, border: `2.5px solid ${q.c}`, borderRadius: 4, background: `${q.c}22`}}><span style={{position: 'absolute', left: 0, top: 0, background: q.c, color: '#161313', fontFamily: SANS, fontWeight: 700, fontSize: 14, padding: '2px 9px', borderRadius: '0 0 4px 0'}}>{q.n}</span></div> : null; })}</div> : null}</Plate>
      <Cursor x={cur.x * u} y={cur.y * u} s={1.15} click={Math.max(pulse, draw ? kick(lb, 1, 0.5) + kick(lb, 2, 0.5) : 0)} /></div>
    <Front s={s} pulse={pulse}>{(w, h) => <ClipView w={w} h={h} a={cast(s, 'layouts', k, T[k])} b2={id === 'podcast' ? cast(s, 'styles', 3, T[k]) : cast(s, 'layouts', k, T[k])} layout={draw && lb < 2.8 ? 'fill' : id} cap={(['bold', 'creator', 'marker', 'neon3d'] as CapId[])[k % 4]} capB={draw && lb >= 2.8 ? lb - 2.8 : lb - 0.15} beat={lb}
      capY={id === 'podcast' ? 0.5 : id === 'streamer' ? 0.46 : id === 'custom' && lb >= 2.8 ? 0.6 : 0.76} zoom={id === 'smart' ? 1.75 : 1.1} capSize={0.15} />}</Front>
    <Name s={s} k={k} n={list.length} lb={lb} name={LAYOUTS[id].name} sub={LAYOUTS[id].sub} />
  </AbsoluteFill>;
};

// ---- 9. the layouts fan out of one stack
const Gallery: React.FC<S> = (s) => {
  const {b, W, H, P, text} = s;
  const ids: LayoutId[] = ['fill', 'smart', 'streamer', 'podcast', 'square', 'custom'], cols = P ? 3 : 6;
  const w = P ? 296 : 268, h = w * 1.7778, gx = P ? 32 : 30, gy = 92, tw = cols * w + (cols - 1) * gx, x0 = (W - tw) / 2, y0 = P ? 560 : 370;
  const hot = Math.floor(b);
  return <AbsoluteFill>
    <div style={at(0, P ? 210 : 120, W, {textAlign: 'center'})}><div style={{display: P ? 'block' : 'inline-flex', gap: 26}}><Rise b={b} at={-0.2} text={text.l1 ?? 'Any video.'} size={P ? 128 : 112} weight={800} /><Rise b={b} at={0.5} text={text.l2 ?? 'Every format.'} size={P ? 128 : 112} weight={800} color={C.accent} /></div></div>
    {ids.map((id, i) => {
      const p = back((b + 0.25 - i * 0.12) / 0.9), x1 = x0 + (i % cols) * (w + gx), y1 = y0 + Math.floor(i / cols) * (h + gy), xc = W / 2 - w / 2, yc = y0 + (P ? h * 0.55 : 0);
      const on = i % 4 === hot % 4 && b >= 1, k = on ? kick(b, hot, 1) : 0;
      return <React.Fragment key={id}><Phone w={w} h={h} style={{left: mix(xc, x1, p), top: mix(yc, y1, p), zIndex: 10 - i, transform: `rotate(${(1 - p) * (i - 2.5) * 7}deg) translateY(${-18 * k}px) scale(${1 + 0.04 * k})`}} >
        <ClipView w={w} h={h} a={cast(s, 'gallery', i)} b2={id === 'podcast' ? cast(s, 'styles', 1) : cast(s, 'gallery', i)} layout={id} beat={b + 2} cap={(['neon3d', 'bold', 'creator', 'marker', 'comic', 'terminal'] as CapId[])[i]} capY={id === 'square' ? 0.86 : id === 'podcast' ? 0.5 : id === 'streamer' ? 0.44 : id === 'custom' ? 0.6 : 0.75} zoom={id === 'smart' ? 1.75 : 1.1} capSize={0.145} /></Phone>
        <div style={at(x1, y1 + h + 22, w, {textAlign: 'center', fontFamily: SANS, fontWeight: 700, fontSize: 30, letterSpacing: '-0.02em', color: on ? '#fff' : C.dim, opacity: out((b - 0.7 - i * 0.1) / 0.6)})}>{LAYOUTS[id].name}</div></React.Fragment>;
    })}
  </AbsoluteFill>;
};

// ---- 10. picture and sound: one switch at a time, each with the change it makes
const POLISH_ROWS: Record<string, number> = {'Balance color': 92, 'Auto zoom': 154, 'Fade in and out': 215, 'Shorten pauses': 276, 'Cut fillers': 337, 'Clean audio': 398, 'Auto SFX': 460};
const Polish: React.FC<S> = (s) => {
  const {b, n, P, text, items} = s, g = G(P), u = g.uw / 666, list = items.length ? items : ['Auto zoom', 'Cut fillers', 'Clean audio', 'Auto SFX'], T = PROMO_STEPS.polish;
  const k = stepAt(b, T.slice(0, list.length)), lb = b - T[k], pulse = kick(lb, 0, 0.7), name = list[k], zoomAt = T[Math.max(0, list.indexOf('Auto zoom'))];
  const cur = path(b, [[-1, 420, 540], ...list.flatMap((x, i) => [[T[i], 630, POLISH_ROWS[x] ?? 92], [T[i] + 0.9, 630, POLISH_ROWS[x] ?? 92]] as [number, number, number][])]);
  return <AbsoluteFill style={{perspective: 2200}}>
    <Head s={s} eyebrow={text.eyebrow ?? 'Picture & sound'} l1={text.l1 ?? 'Polished'} l2={text.l2 ?? 'automatically'} x={g.tx} y={g.ty} w={g.tw} size={g.ts} />
    <div style={{position: 'absolute', left: g.ux, top: g.uy, width: g.uw, height: (P ? 380 : 502) * u, transform: tilt(b, n, -1)}}><Plate s={s} id="polish" w={g.uw} crop={P ? [0, 122, 666, 380] : undefined}>{list.map((x, i) => { const y = POLISH_ROWS[x] ?? 92, p = out((b - T[i]) / 0.35); return b < T[i] ? null : <React.Fragment key={x}>
      <div style={at(12, y - 27, 642, {height: 54, borderRadius: 12, background: `rgba(245,48,41,${i === k ? 0.12 + 0.12 * pulse : 0.05})`})} /><div style={at(609, y - 11, 36, {height: 22, borderRadius: 20, background: `rgb(${mix(30, 232, p)},${mix(24, 52, p)},${mix(24, 42, p)})`})}><div style={at(mix(3, 17, p), 3, 16, {height: 16, borderRadius: 16, background: '#fff'})} /></div></React.Fragment>; })}</Plate><Cursor x={cur.x * u} y={(cur.y - (P ? 122 : 0)) * u} s={1.15} click={pulse} /></div>
    <Front s={s} pulse={pulse}>{(w, h) => <ClipView w={w} h={h} a={cast(s, 'polish', k, T[k])} cap="bold" capB={b + 1} beat={b} zoom={mix(1.08, 1.75, out((b - zoomAt) / 0.9))} capSize={0.15} capY={0.66}>
      {name !== 'Auto zoom' ? <div style={{position: 'absolute', left: w * 0.06, right: w * 0.06, bottom: h * 0.06, height: h * 0.15, borderRadius: 22, background: '#141010', boxShadow: '0 0 0 2px rgba(233,91,86,.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4}}>{Array.from({length: 36}, (_, i) => {
        const um = (i > 8 && i < 14) || (i > 23 && i < 28), gone = um ? (name === 'Cut fillers' ? io((lb - 0.4) / 0.5) : 1) : 0, clean = name === 'Clean audio' ? io((lb - 0.1) / 0.7) : name === 'Auto SFX' ? 1 : 0, hit = name === 'Auto SFX' && (i === 6 || i === 19 || i === 31);
        const v = 0.25 + 0.75 * Math.abs(Math.sin(i * 1.3 + 0.6) * Math.cos(i * 0.47)), noise = 0.35 * Math.abs(Math.sin(i * 7.7 + b * 14));
        return <div key={i} style={{width: 6 * (1 - gone), marginRight: -4 * gone, height: `${hit ? 88 : Math.min(90, v * 58 + noise * 70 * (1 - clean))}%`, borderRadius: 4, background: um ? C.red : hit ? C.gold : clean > 0.5 ? C.green : '#efe9e7', opacity: 1 - gone}} />; })}</div> : null}</ClipView>}</Front>
    <Name s={s} k={k} n={list.length} lb={lb} name={name} />
  </AbsoluteFill>;
};

// ---- 11. Create clips is clicked and the queue runs, one step per beat
const Create: React.FC<S> = (s) => {
  const {b, W, H, P, text, items} = s, list = items.length ? items : ['Get video', 'Find moments', 'Render clips'], w = P ? 610 : 460, h = w * 721 / 352, go = io((b - 1.05) / 0.7);
  const x = P ? (W - w) / 2 : 1130, y = P ? 520 : 70, click = kick(b, 1, 0.8), press = kick(b, 1, 0.3), k = w / 356, qw = P ? 980 : 940, qx = P ? 50 : 90, qy = P ? 1360 : 560;
  const cur = path(b, [[-0.6, x + w * 1.1, y + h], [0.9, x + 250 * k, y + 645 * k], [1.6, x + 250 * k, y + 645 * k], [2.6, W * 0.94, H * 0.97]]), prog = cl((b - 1.6) / 2.4), ready = b >= 4;
  return <AbsoluteFill style={{perspective: 2200}}>
    <Head s={s} eyebrow={text.eyebrow ?? 'One click'} l1={text.l1 ?? 'Create clips.'} l2={text.l2 ?? 'That\u2019s it.'} x={P ? 60 : 90} y={P ? 128 : 170} w={P ? 960 : 900} size={P ? 124 : 128} />
    <div style={{position: 'absolute', left: x, top: y, width: w, height: h, transform: `translateY(${-go * (P ? 40 : 0)}px) ${tilt(b, 5, -1)} scale(${1 - press * 0.012})`}}><Plate s={s} id="preview" w={w} r={15} crop={[2, 2.5, 352, 721]}><div style={at(94, 72, 167, {height: 297, borderRadius: 14, overflow: 'hidden'})}><ClipView w={167} h={297} a={shot(s, 0, 8.2)} cap="neon3d" capB={b + 1} beat={b} capSize={0.17} capY={0.76} zoom={1.15} /></div>
      <div style={at(14, 466, 130, {height: 24, background: '#161313', fontFamily: SANS, fontWeight: 700, fontSize: 14.5, lineHeight: '24px', paddingLeft: 3, color: '#f8f5f5'})}>Up to 5 clips</div>
      <div style={at(17, 620, 321, {height: 47, borderRadius: 24, background: `rgba(245,48,41,${0.45 * press})`, boxShadow: `0 0 0 ${9 * click}px rgba(233,91,86,${0.45 * click})`})} /></Plate></div>
    <div style={at(qx, mix(H + 60, qy, back((b - 1.45) / 0.6)), qw, {height: 370, borderRadius: 34, background: '#191515', boxShadow: '0 0 0 2px rgba(233,91,86,.26), 0 60px 120px 10px rgba(0,0,0,.85)', fontFamily: SANS, color: '#fff'})}>
      <div style={at(36, 34, 176, {height: 104, borderRadius: 16, overflow: 'hidden'})}><Foot shot={shot(s, 0, 8.4)} w={176} h={104} zoom={1.05} /></div>
      <div style={at(240, 40, qw - 280)}><div style={{fontWeight: 700, fontSize: 38, letterSpacing: '-0.03em'}}>{text.file ?? 'podcast_full.mp4'}</div><div style={{fontFamily: MONO, fontSize: 25, marginTop: 12, color: ready ? C.green : C.dim}}>{ready ? '5 of 5 clips · Ready' : `${Math.floor(cl((b - 3) / 1) * 5)} of 5 clips · Working`}</div></div>
      <div style={at(36, 170, qw - 72, {height: 14, borderRadius: 12, background: '#3f2626', overflow: 'hidden'})}><div style={{width: `${prog * 100}%`, height: '100%', borderRadius: 12, background: 'linear-gradient(90deg,#ff7a55,#e5261f)'}} /></div>
      <div style={at(36, 216, qw - 72, {display: 'flex', gap: 16})}>{list.map((t, i) => { const on = b >= i + 2, p = kick(b, i + 2, 0.7); return <div key={t} style={{flex: 1, height: 112, borderRadius: 22, boxShadow: `inset 0 0 0 2px ${on ? 'rgba(89,217,140,.65)' : 'rgba(233,91,86,.18)'}`, background: on ? 'rgba(60,190,115,.14)' : '#100d0d', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, fontWeight: 700, fontSize: 30, letterSpacing: '-0.02em', color: on ? '#fff' : C.dim, transform: `scale(${1 + 0.05 * p})`}}>{on ? <svg width="30" height="30" viewBox="0 0 32 32"><path d="M5 17 L13 25 L28 7" fill="none" stroke={C.green} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></svg> : null}{t}</div>; })}</div>
    </div>
    <Cursor x={cur.x} y={cur.y} s={1.3} click={click} />
  </AbsoluteFill>;
};

// ---- 12. the result: the clip library, ranked, ready to download and post
const LIB = ['Stop scrolling and watch this first|9.4|21:38 - 22:30|51.3 S', 'The one habit that changed my edits|9.4|28:06 - 28:35|28.3 S', 'Nobody tells you this about hooks|9.3|12:27 - 13:23|55.3 S', 'Do this before you hit record|9.3|57:51 - 58:30|38.3 S', 'Why short clips beat long videos|9.0|11:45 - 12:10|24.3 S'];
const Library: React.FC<S> = (s) => {
  const {b, n, W, P, text, items} = s, list = (items.length ? items : LIB).map((x) => x.split('|')), sel = b < 3 ? 0 : 1, lb = b - (sel ? 3 : 0), caps: CapId[] = ['neon3d', 'creator', 'marker', 'comic', 'terminal'];
  const card: React.CSSProperties = {borderRadius: 34, background: '#0d0c0c', boxShadow: '0 0 0 2px rgba(233,91,86,.2), 0 60px 100px -20px rgba(0,0,0,.8)', fontFamily: SANS, color: '#fff'};
  const px = P ? 40 : 90, py = P ? 420 : 60, pw = P ? 500 : 520, vh = pw * 16 / 9, lx = P ? 566 : 660, lw = P ? 474 : 580, ly = py, rh = P ? 167 : 180;
  const bx = P ? 40 : 1290, by = P ? 1412 : 420, bw = P ? 1000 : 560, u = (bw - 72) / 392, dl = kick(b, 5, 0.8), e = out((b + 0.3) / 1.2), src = (i: number) => cast(s, 'library', i, i === 1 ? 3 : 0);
  const dlBtn: [number, number] = [bx + 36 + 60 * u, by + (P ? 218 : 300) + 18 * u], row = (i: number) => ly + 74 + i * (rh + 10);
  const cur = path(b, [[0.5, W * 0.96, 1700], [2.7, lx + lw * 0.7, row(1) + rh * 0.6], [3.7, lx + lw * 0.7, row(1) + rh * 0.6], [4.8, ...dlBtn], [5.6, ...dlBtn], [7, dlBtn[0] + 260, dlBtn[1] + 130]]);
  return <AbsoluteFill>
    <Head s={s} eyebrow={text.eyebrow ?? 'Clip library'} l1={text.l1 ?? 'Your clips,'} l2={text.l2 ?? 'ranked and ready'} x={P ? 60 : 1290} y={P ? 90 : 90} w={P ? 980 : 560} size={P ? 116 : 78} />
    <div style={at(px, py, pw, {...card, height: vh + 62, overflow: 'hidden', transform: `translateX(${(1 - e) * -340}px)`})}>
      <div style={{height: 62, padding: '0 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontFamily: MONO, fontSize: 20}}><span>Clip 0{sel + 1}</span><span style={{color: '#c89593'}}>Viral {list[sel][1]}/10</span></div>
      <ClipView w={pw} h={vh} a={src(sel)} cap={caps[sel]} capB={lb - 0.1} beat={b} capSize={0.155} capY={0.72} zoom={1.12}><div style={at(28, vh - 44, pw - 56, {height: 6, borderRadius: 6, background: 'rgba(255,255,255,.35)'})}><div style={{width: `${cl(0.08 + lb * 0.05) * 100}%`, height: '100%', borderRadius: 6, background: '#fff'}} /></div></ClipView></div>
    <div style={at(lx, ly, lw, {...card, height: 74 + 5 * (rh + 10) + 8, transform: `translateX(${(1 - e) * 340}px)`})}><div style={at(26, 22, undefined, {fontWeight: 700, fontSize: 27, letterSpacing: '-0.02em'})}>Ranked clips</div>
      {list.map(([t, score, time, len], i) => { const p = out((b - 0.1 - i * 0.25) / 0.6), on = i === sel, th = rh - 28; return <div key={t} style={at(14, 74 + i * (rh + 10), lw - 28, {height: rh, borderRadius: 22, background: on ? 'linear-gradient(160deg,#6b1c19,#2e1d1d)' : '#191616', boxShadow: `inset 0 0 0 2px ${on ? '#eb534e' : 'rgba(233,91,86,.12)'}`, transform: `translateY(${(1 - p) * 240}px) scale(${on ? 1 + 0.02 * kick(lb, 0, 0.6) : 1})`, opacity: cl(p * 3)})}>
        <div style={at(14, 14, th * 9 / 16, {height: th, borderRadius: 10, overflow: 'hidden'})}><Foot shot={src(i)} w={th * 9 / 16} h={th} zoom={1.2} /></div>
        <div style={at(14 + th * 9 / 16 + 18, 16, lw - 28 - th * 9 / 16 - 50)}><div style={{display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 19, color: '#c89593'}}><span>0{i + 1}</span><span style={{color: C.gold, fontWeight: 600}}>★ {score}/10</span></div><div style={{fontWeight: 600, fontSize: P ? 27 : 28, lineHeight: 1.18, letterSpacing: '-0.025em', marginTop: 8}}>{t}</div><div style={{fontFamily: MONO, fontSize: 17, color: C.dim, marginTop: 10}}>{P ? time : `${time} / ${len}`}</div></div></div>; })}</div>
    <div style={at(bx, by, bw, {...card, height: P ? 218 + 78 * u + 34 : 300 + 78 * u + 34, transform: `translateY(${(1 - out((b - 0.6) / 0.9)) * 700}px)`})}>
      <div style={at(36, 30, bw - 72, {display: 'flex', flexDirection: P ? 'row' : 'column', gap: 6, justifyContent: 'space-between', fontSize: 25, color: '#dbcfce'})}><span>Clip rating</span><span style={{color: '#fff', fontWeight: 600}}>Hook 10 · Flow 9.9 · Payoff 9.2</span></div>
      <div style={at(36, P ? 82 : 122, bw - 72, {fontWeight: 700, fontSize: P ? 46 : 40, lineHeight: 1.12, letterSpacing: '-0.04em'})}><Rise b={lb} at={-0.2} text={list[sel][0]} size={P ? 46 : 40} weight={700} gap={0.04} /></div>
      <div style={at(36, P ? 158 : 240, bw - 72, {fontSize: 24, color: C.green})}>Export checks passed</div>
      <div style={at(36, P ? 218 : 300, 392 * u, {height: 78 * u})}><Plate s={s} id="post" w={392 * u} r={0} style={{boxShadow: 'none', background: 'none'}}><div style={at(0, 0, 122, {height: 33, borderRadius: 17, boxShadow: `inset 0 0 0 ${2 + 2 * dl}px rgba(240,66,60,${dl})`})} />
        {[[38, 84], [128, 73], [207, 31], [244, 31], [281, 30], [317, 31], [356, 31]].map(([x, wd], i) => <div key={i} style={at(x, 42, wd, {height: 32, borderRadius: 8, boxShadow: `inset 0 0 0 1.5px rgba(235,83,78,${kick(b, 6 + i * 0.25, 1)})`, background: `rgba(240,66,60,${0.35 * kick(b, 6 + i * 0.25, 1)})`})} />)}</Plate></div></div>
    <Cursor x={cur.x} y={cur.y} s={1.25} click={Math.max(kick(b, 3, 0.7), dl)} />
  </AbsoluteFill>;
};

// ---- 13. the clip goes out to every platform, one per half beat
const NET: [string, React.ReactNode][] = [
  ['YouTube', <><rect x="2" y="5" width="20" height="14" rx="4" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M10 9l5 3-5 3z" fill="currentColor" /></>],
  ['Instagram', <><rect x="2.5" y="2.5" width="19" height="19" rx="5.5" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="12" r="4.3" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="17.4" cy="6.6" r="1.3" fill="currentColor" /></>],
  ['TikTok', <path d="M13 3v12.2a3.9 3.9 0 1 1-3.9-3.9M13 3c.3 3 2.4 5.2 5.6 5.4" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />],
  ['Facebook', <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />],
  ['X', <path d="M18.9 1.2h3.7l-8 9.1L24 22.8h-7.4l-5.8-7.5-6.6 7.5H.5l8.6-9.8L0 1.2h7.6l5.2 6.9zM17.6 20.6h2L6.5 3.2H4.3z" fill="currentColor" />],
  ['Twitch', <path d="M21 2H3v16h5v4l4-4h5l4-4V2zM11 11V7M16 11V7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />],
];
const Post: React.FC<S> = (s) => {
  const {b, W, P, text} = s, pw = P ? 420 : 440, ph = pw * 16 / 9, px = P ? (W - pw) / 2 : 1100, py = P ? 600 : 149, tw = P ? 250 : 236, th = P ? 214 : 232, gap = (ph - th * 3) / 2, e = out((b + 0.3) / 1.1);
  const done = NET.filter((_, i) => b >= 1 + i * 0.5).length, all = kick(b, 3.5, 0.9);
  const tile = (i: number) => ({x: i % 2 ? px + pw + (P ? 55 : 64) : px - tw - (P ? 55 : 64), y: py + Math.floor(i / 2) * (th + gap)});
  return <AbsoluteFill>
    <Head s={s} eyebrow={text.eyebrow ?? 'Post'} l1={text.l1 ?? 'Post it on'} l2={text.l2 ?? 'every platform'} x={P ? 60 : 90} y={P ? 128 : 300} w={P ? 980 : 720} size={P ? 124 : 94} />
    {NET.map(([name, icon], i) => { const t = tile(i), at0 = 1 + i * 0.5, on = b >= at0, p = back((b + 0.2 - i * 0.08) / 0.8), k = kick(b, at0, 0.9), fly = out((b - at0 + 0.45) / 0.45, 3), right = i % 2 === 1, lx = right ? px + pw : px - (P ? 55 : 64), lw = P ? 55 : 64;
      return <React.Fragment key={name}>
        <div style={at(lx, t.y + th / 2 - 2, lw, {height: 4, background: 'rgba(233,91,86,.2)'})}><div style={{position: 'absolute', height: 4, width: lw * fly, [right ? 'left' : 'right']: 0, background: C.accent}} /></div>
        <div style={at(t.x, t.y, tw, {height: th, borderRadius: 34, background: on ? 'linear-gradient(160deg,#911b17,#411c1b)' : '#191515', boxShadow: `inset 0 0 0 ${on ? 3 : 2}px ${on ? '#eb534e' : 'rgba(233,91,86,.2)'}, 0 0 0 ${14 * k}px rgba(240,66,60,${0.35 * k})`, color: on ? '#fff' : '#ad716f', transform: `translateX(${(1 - p) * (right ? 420 : -420)}px) scale(${1 + 0.07 * k})`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 20, fontFamily: SANS, fontWeight: 700, fontSize: 32, letterSpacing: '-0.02em'})}>
          <svg width="78" height="78" viewBox="0 0 24 24">{icon}</svg>{name}
          {on ? <div style={at(tw - 50, 14, 36, {height: 36, borderRadius: 36, background: C.green, transform: `scale(${back((b - at0) / 0.4)})`, display: 'flex', alignItems: 'center', justifyContent: 'center'})}><svg width="22" height="22" viewBox="0 0 32 32"><path d="M5 17 L13 25 L28 7" fill="none" stroke="#06210f" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" /></svg></div> : null}</div></React.Fragment>; })}
    <Phone w={pw} h={ph} style={{left: px, top: py, transform: `translateY(${(1 - e) * 300}px) scale(${1 + 0.03 * all})`}}><ClipView w={pw} h={ph} a={cast(s, 'library', 1)} cap="creator" capB={b - 0.1} beat={b} capSize={0.155} capY={0.72} zoom={1.12} /></Phone>
    <div style={at(P ? 0 : 90, P ? py + ph + 90 : 640, P ? W : 600, {textAlign: P ? 'center' : 'left', fontFamily: SANS, fontWeight: 700, fontSize: P ? 50 : 42, letterSpacing: '-0.03em', color: done === NET.length ? C.green : C.dim, opacity: out((b - 0.3) / 0.5)})}>{done === NET.length ? 'Posted everywhere' : `Posting ${done} of ${NET.length}`}</div>
  </AbsoluteFill>;
};

// ---- 14. the clips climb, one step higher on every beat
const Eye: React.FC<{size: number; color?: string}> = ({size, color = 'currentColor'}) => <svg width={size} height={size} viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" /><circle cx="12" cy="12" r="3.2" fill={color} /></svg>;
const Views: React.FC<S> = (s) => {
  const {b, W, H, P, text} = s, n = 4, cw = P ? 224 : 232, ch = cw * 1.5, g = P ? 26 : 30, x0 = P ? (W - n * cw - (n - 1) * g) / 2 : 830, y0 = P ? 1390 : 640, dy = P ? 190 : 165;
  const caps: CapId[] = ['marker', 'comic', 'creator', 'neon3d'], top = (i: number) => y0 - i * dy, cx = (i: number) => x0 + i * (cw + g) + cw / 2;
  const pts = [[x0 - 20, top(0) - 30], ...Array.from({length: n}, (_, i) => [cx(i), top(i) - 74])] as [number, number][];
  const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), len = seg.reduce((a, v) => a + v, 0), grown = seg.reduce((a, v, i) => a + v * io((b - (i + 0.35)) / 0.65), 0), tip = pts[n], hot = kick(b, 4, 1);
  const ang = Math.atan2(pts[n][1] - pts[n - 1][1], pts[n][0] - pts[n - 1][0]) * 180 / Math.PI;
  return <AbsoluteFill>
    <Head s={s} eyebrow={text.eyebrow ?? 'Go viral'} l1={text.l1 ?? 'Viral clips'} l2={text.l2 ?? 'get the views'} x={P ? 60 : 90} y={P ? 128 : 300} w={P ? 980 : 720} size={P ? 124 : 104} />
    {Array.from({length: n}, (_, i) => { const p = back((b - (i + 0.35)) / 0.65), k = kick(b, i + 1, 0.9), y = mix(H + 80, top(i), p); return <React.Fragment key={i}>
      <div style={at(x0 + i * (cw + g), y + ch - 40, cw, {height: H, background: `linear-gradient(180deg,rgba(245,48,41,${0.42 + 0.3 * k}),rgba(240,31,24,.06) ${P ? 640 : 480}px)`, boxShadow: 'inset 2px 0 0 rgba(233,91,86,.3), inset -2px 0 0 rgba(233,91,86,.3)'})} />
      <div style={at(x0 + i * (cw + g), y, cw, {height: ch, borderRadius: 30, overflow: 'hidden', boxShadow: `0 0 0 ${2 + 3 * k}px rgba(233,91,86,${0.35 + 0.6 * k})`})}><ClipView w={cw} h={ch} a={cast(s, 'views', i, i + 1)} cap={caps[i]} capB={b - i - 0.6} beat={b} capSize={0.15} capY={0.74} zoom={1.15} /></div>
      <div style={at(x0 + i * (cw + g), y + ch + 26, cw, {display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, color: '#fff', fontFamily: SANS, fontWeight: 700, fontSize: 32, letterSpacing: '-0.02em', transform: `scale(${1 + 0.12 * k})`})}><Eye size={38} color="#fff" />Views</div></React.Fragment>; })}
    <svg width={W} height={H} style={{position: 'absolute', inset: 0}}><polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={C.gold} strokeWidth={10 + 4 * hot} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={`${grown} ${len * 2}`} opacity={grown > 1 ? 1 : 0} />
      {b >= 4 ? <g transform={`translate(${tip[0]} ${tip[1]}) rotate(${ang}) scale(${back((b - 3.95) / 0.4)})`}><path d="M-6 -34 L48 0 L-6 34 Z" fill={C.gold} stroke={C.gold} strokeWidth="10" strokeLinejoin="round" /></g> : null}</svg>
  </AbsoluteFill>;
};

// ---- 15. views become money: the app's campaigns panel, and coins on the beat
const Coin: React.FC<{x: number; y: number; r: number; turn: number; sign: string}> = ({x, y, r, turn, sign}) => <div style={{position: 'absolute', left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: r, background: 'linear-gradient(145deg,#ffe9a6,#f1bf4d 48%,#c98d22)', boxShadow: `inset 0 0 0 ${r * 0.09}px #ffe08a, inset 0 0 0 ${r * 0.14}px #b97d1c, 0 ${r * 0.25}px ${r * 0.5}px rgba(0,0,0,.5)`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: SANS, fontWeight: 800, fontSize: r * 1.05, color: '#5a3605', transform: `perspective(1200px) rotateY(${turn}deg)`}}>{sign}</div>;
const Earn: React.FC<S> = (s) => {
  const {b, n, W, H, P, text, items} = s, signs = items.length ? items : ['$', '₹', '$'], x = P ? 40 : 830, y = P ? 560 : 130, w = P ? 1000 : 1000, h = 600, press = kick(b, 3, 0.35), click = kick(b, 3, 0.8), bx = 64, by = h - 144, bw = 400;
  const cur = path(b, [[0.6, x + w * 0.95, y + h * 1.25], [2.8, x + bx + bw * 0.72, y + by + 64]]), R = P ? 138 : 100, cy = P ? 1450 : 890, mid = P ? W / 2 : x + w / 2, step = P ? 325 : 300;
  return <AbsoluteFill style={{perspective: 2200}}>
    <Head s={s} eyebrow={text.eyebrow ?? 'Campaigns'} l1={text.l1 ?? 'Turn views'} l2={text.l2 ?? 'into money'} c2={C.gold} x={P ? 60 : 90} y={P ? 128 : 300} w={P ? 980 : 720} size={P ? 132 : 108} />
    <div style={at(x, y, w, {height: h, borderRadius: 44, background: 'linear-gradient(150deg,#0e0c0c,#070606 60%,#0d0b08)', boxShadow: '0 0 0 2px rgba(233,91,86,.24), 0 60px 90px -20px rgba(0,0,0,.75)', transform: tilt(b, n, -1), fontFamily: SANS})}>
      <div style={at(bx, 60, w - 128)}><div style={{fontFamily: MONO, fontSize: 21, letterSpacing: '0.16em', color: '#c89593'}}>CREATOR CAMPAIGN MARKETPLACE</div>
        <Rise b={b} at={0.2} text="Make clips." size={104} weight={800} style={{marginTop: 26}} /><Rise b={b} at={0.7} text="Earn per view." size={104} weight={800} color={C.gold} />
        <div style={{fontSize: 27, lineHeight: 1.4, color: C.dim, marginTop: 20, width: 760, opacity: out((b - 1) / 0.6)}}>Submit eligible clips for the listed payout.<br />Payouts depend on each campaign.</div></div>
      <div style={at(bx, by, bw, {height: 92, borderRadius: 50, background: '#f8f5f5', color: '#161313', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16, fontWeight: 700, fontSize: 34, letterSpacing: '-0.02em', transform: `scale(${1 - 0.05 * press})`, boxShadow: `0 0 0 ${16 * click}px rgba(245,205,101,${0.45 * click})`})}>Explore campaigns <svg width="26" height="26" viewBox="0 0 24 24"><path d="M5 19L19 5M8 5h11v11" fill="none" stroke="#161313" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg></div>
    </div>
    {Array.from({length: 14}, (_, i) => { const t = (b - 3 - (i % 3) * 0.12) * s.spb, a = -1.57 + ((i * 37) % 14 - 6.5) * 0.13, v = 1500 + ((i * 53) % 7) * 130; return t <= 0 ? null : <Coin key={i} x={x + bx + bw / 2 + Math.cos(a) * v * t * 0.9} y={y + by + 46 + Math.sin(a) * v * t + 1500 * t * t} r={26 + (i % 4) * 7} turn={t * 500 + i * 40} sign={signs[i % signs.length]} />; })}
    {[0, 1, 2].map((i) => { const a0 = 3 + i, p = back((b - a0 + 0.3) / 0.55), k = kick(b, a0, 0.8); return b < a0 - 0.3 ? null : <Coin key={`c${i}`} x={mid + (i - 1) * step} y={mix(H + R * 2, cy, p) - 14 * Math.sin(Math.max(0, b - a0) * 1.4)} r={R * (1 + 0.1 * k)} turn={mix(-540, 0, out((b - a0 + 0.3) / 1.1)) + 12 * Math.sin(b * 1.2 + i)} sign={signs[i % signs.length]} />; })}
    <Cursor x={cur.x} y={cur.y} s={1.3} click={click} />
  </AbsoluteFill>;
};

// ---- 16. call to action, then the mark on the last hit
const Cta: React.FC<S> = ({b, n, W, H, P, text, brand, url}) => {
  const end = n - 3, last = b >= end, lb = b - end, click = kick(b, 4.5, 0.8), p = back((b - 3) / 0.5), cur = path(b, [[2.4, W * 0.95, H * 0.95], [4.2, W * 0.5 + (P ? 240 : 220), H * 0.5 + (P ? 260 : 205)]]);
  return <AbsoluteFill><Orbits b={last ? lb + 0.2 : b} W={W} H={H} hit={last ? kick(lb, 0, 2) : 0} />
    {last ? <div style={{position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 54, transform: `scale(${1.2 - 0.2 * out(lb / 1.2) + lb * 0.01})`}}><Mark size={P ? 250 : 200} b={lb + 0.6} /><Rise b={lb} at={-0.4} text={url} size={P ? 96 : 84} weight={800} color="#fff" /></div>
      : <div style={{position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', transform: `scale(${1 + b * 0.008})`}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 22, fontFamily: SANS, fontWeight: 700, fontSize: P ? 54 : 46, letterSpacing: '-0.04em', color: '#fff'}}><Mark size={P ? 52 : 44} b={b + 0.5} />{brand.join(' ')}</div>
        <div style={{textAlign: 'center', margin: `${P ? 56 : 34}px 0 ${P ? 74 : 50}px`}}><Rise b={b} at={-0.2} text={text.l1 ?? 'Clip your next'} size={P ? 152 : 142} weight={800} /><Rise b={b} at={0.8} text={text.l2 ?? 'video free'} size={P ? 152 : 142} weight={800} color={C.accent} /></div>
        <div style={{padding: P ? '34px 62px' : '28px 54px', borderRadius: 90, background: '#faf8f8', color: '#161313', fontFamily: SANS, fontWeight: 800, fontSize: P ? 62 : 54, letterSpacing: '-0.04em', visibility: b >= 3 ? 'visible' : 'hidden', transform: `scale(${mix(0.6, 1, p) - 0.06 * kick(b, 4.5, 0.35)})`, boxShadow: `0 0 0 ${18 * click}px rgba(233,91,86,${0.4 * click})`}}>{url}</div></div>}
    {!last && b > 2.4 ? <Cursor x={cur.x} y={cur.y} s={1.3} click={click} /> : null}
  </AbsoluteFill>;
};

const SCENES: Record<Exclude<PromoKind, 'stage'>, React.FC<S>> = {intro: Intro, logo: Logo, wall: Wall, moments: Moments, styles: Styles, carousel: Carousel, colors: Colors, layouts: Layouts, gallery: Gallery, polish: Polish, create: Create, library: Library, post: Post, views: Views, earn: Earn, cta: Cta};

export const Promo: React.FC<PromoProps> = ({kind, fpb, beats, clips = [], heads = [], shots = [], plates = {}, text = {}, items = [], brand = ['Auto', 'Clipper'], url = 'autoaiclipper.com', exit = 'push', enter = 'push'}) => {
  const f = useCurrentFrame(), {width: W, height: H, fps} = useVideoConfig(), b = f / fpb;
  if (kind === 'stage') return <Stage f={(f * 30) / fps} W={W} H={H} />;
  const Body = SCENES[kind], i = enter === 'none' ? 0 : 1 - out(b / 0.75, 4), o = exit === 'none' ? 0 : Math.pow(cl((b - (beats - 0.36)) / 0.36), 3);
  // both sides of a cut travel the same way, so the eye is carried across it
  const go = (m: Move, v: number, out_: boolean) => m === 'left' ? `translateX(${(out_ ? -1 : 1) * v * W * 0.3}px)` : m === 'up' ? `translateY(${(out_ ? -1 : 1) * v * H * 0.22}px)` : `scale(${out_ ? 1 + v * 0.5 : 1 - v * 0.24})`;
  return <AbsoluteFill style={{transform: o > 0 ? go(exit, o, true) : i > 0.0005 ? go(enter, i, false) : undefined}}>
    <Body {...{b, n: beats, spb: fpb / fps, W, H, P: H > W, fps, text, items, clips, heads, shots, plates, brand, url}} />
  </AbsoluteFill>;
};
