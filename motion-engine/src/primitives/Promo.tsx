import React from 'react';
import {AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {C, CAPS, CAP_IDS, Cap, ClipView, Cursor, Foot, LAYOUTS, LAYOUT_IDS, LayoutIcon, Mark, MONO, Panel, Phone, SANS, back, cl, io, kick, mix, out,
  Game, type CapId, type LayoutId, type Shot} from './PromoUi';

/**
 * App promo scenes (preset app-promo): a dark product film where every scene change, card and click sits on a beat.
 * All timing inside a scene is in beats (`b`), so the film follows the track: change fpb and everything moves with it.
 * Scenes swap on a hard frame; the outgoing one rushes at the camera and blurs, the incoming one settles from a blur.
 */
export type PromoKind = 'stage' | 'intro' | 'logo' | 'wall' | 'styles' | 'carousel' | 'moments' | 'layouts' | 'gallery' | 'colors' | 'polish' | 'exports' | 'works' | 'cta';
export type PromoProps = {kind: PromoKind; fpb: number; beats: number; clips?: string[]; heads?: [number, number, number][][]; shots?: string[]; text?: Record<string, string>; items?: string[]; brand?: [string, string]; url?: string; exit?: 'zoom' | 'none'; enter?: 'zoom' | 'none'};

type S = Required<Pick<PromoProps, 'text' | 'items' | 'clips' | 'shots' | 'brand' | 'url'>> & {heads: [number, number, number][][]; b: number; n: number; W: number; H: number; P: boolean; fps: number};

/** Words rise from a blur one after another, starting on beat `at`. */
const Rise: React.FC<{b: number; at: number; text: string; size: number; color?: string; weight?: number; gap?: number; style?: React.CSSProperties}> = ({b, at, text, size, color = C.text, weight = 700, gap = 0.12, style}) => (
  <div style={{fontFamily: SANS, fontWeight: weight, fontSize: size, lineHeight: 1.04, letterSpacing: weight >= 700 ? '-0.04em' : '-0.01em', color, ...style}}>
    {text.split(' ').map((w, i) => {
      const p = out((b - at - i * gap) / 0.8);
      return <span key={i} style={{display: 'inline-block', marginRight: '0.24em', opacity: p, transform: `translateY(${(1 - p) * size * 0.5}px)`, filter: p < 0.98 ? `blur(${((1 - p) * size * 0.14).toFixed(1)}px)` : undefined}}>{w}</span>;
    })}
  </div>
);
const Eyebrow: React.FC<{b: number; at: number; text: string; size?: number; center?: boolean}> = ({b, at, text, size = 25, center}) => {
  const p = out((b - at) / 0.7);
  return <div style={{fontFamily: MONO, fontSize: size, letterSpacing: '0.2em', color: C.blue, textTransform: 'uppercase', opacity: p, display: 'flex', gap: size * 0.7, alignItems: 'center', justifyContent: center ? 'center' : undefined}}>
    <span style={{width: size * 2 * p, height: 3, background: C.blue}} />{text}</div>;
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

// ---- continuous background
const Stage: React.FC<{f: number; W: number; H: number; b: number}> = ({f, W, H, b}) => {
  const m = Math.max(W, H), blob = (x: number, y: number, r: number, c: string) => <div style={{position: 'absolute', left: x - r, top: y - r, width: r * 2, height: r * 2, background: `radial-gradient(circle, ${c} 0%, transparent 68%)`}} />;
  return <AbsoluteFill style={{background: C.ink}}>
    {blob(W * 0.15 + Math.sin(f / 170) * W * 0.12, H * 0.14 + Math.cos(f / 210) * H * 0.05, m * 0.42, 'rgba(38,72,190,.40)')}
    {blob(W * 0.95 + Math.cos(f / 190) * W * 0.1, H * 0.9 + Math.sin(f / 160) * H * 0.05, m * 0.4, 'rgba(48,54,150,.34)')}
    {blob(W * 0.6 + Math.sin(f / 230) * W * 0.2, H * 0.52, m * 0.3, `rgba(40,80,220,${0.1 + 0.05 * (1 - (b % 1))})`)}
    <div style={{position: 'absolute', inset: 0, backgroundImage: 'radial-gradient(rgba(150,175,255,.13) 1.2px, transparent 1.6px)', backgroundSize: '26px 26px', maskImage: 'radial-gradient(circle at 50% 50%, #000 10%, transparent 75%)'}} />
  </AbsoluteFill>;
};
const Ring: React.FC<{size: number; p: number; pulse?: number}> = ({size, p, pulse = 0}) => (
  <>{[[0.075, 0.05, 'rgba(58,92,225,.55)'], [0.034, 0.018, 'rgba(98,138,255,.9)'], [0.008, 0.003, 'rgba(176,198,255,.95)']].map(([bw, bl, c], i) => { const d = size * (0.78 + (bw as number)) * (mix(0.55, 1, p) + pulse * 0.05);
    return <div key={i} style={{position: 'absolute', left: '50%', top: '50%', width: d, height: d, marginLeft: -d / 2, marginTop: -d / 2, borderRadius: '50%', opacity: p * (0.75 + pulse * 0.25), border: `${size * (bw as number)}px solid ${c}`, filter: `blur(${size * (bl as number)}px)`}} />; })}</>
);

// ---- 1. a long video is dropped on the home page, the line types itself, Continue is clicked
const Intro: React.FC<S> = (s) => {
  const {b, W, H, P, text, brand} = s;
  const w = P ? 1000 : 1180, h = P ? 1330 : 810;
  const p = io(b / 6.5), push = io((b - 3) / 4.5);
  const drop = 2, got = out((b - drop) / 0.7);
  const typed = text.typed ?? 'Turn long videos into captioned shorts', key = text.key ?? 'captioned shorts';
  // like the real page, the last words then swap: one on each beat
  const words = [key, ...(text.swap ?? 'vertical Reels|stream highlights').split('|').filter(Boolean)], wi = b < 6 ? 0 : Math.min(words.length - 1, Math.floor(b) - 5), wp = wi ? out((b - 5 - wi) / 0.4) : 1;
  const n = Math.floor(cl((b - 2.75) / 2.5) * typed.length), lit = out((b - 5.5) / 0.4);
  const cut = typed.indexOf(key), fs = P ? 112 : 78;
  const field = P ? 790 : 478;
  const drag = path(b, [[0, w * (P ? 0.5 : 0.62), P ? 190 : 60], [drop, P ? 210 : 230, field + 20]]);
  const card = 1 - got;
  const cur = path(b, [[0, w * (P ? 0.5 : 0.62) + 240, P ? 350 : 210], [drop, (P ? 210 : 230) + 150, field + 110], [2.7, w * 0.62, field + 190], [5.4, w * 0.8, h * 1.02], [6.6, w - (P ? 170 : 190), field + 84]]);
  const click = kick(b, 7, 0.7), press = kick(b, 7, 0.3);
  return <AbsoluteFill style={{perspective: 2200}}>
    <div style={{position: 'absolute', left: (W - w) / 2, top: (H - h) / 2, width: w, height: h, transformStyle: 'preserve-3d',
      transform: `scale(${mix(P ? 0.94 : 0.95, P ? 1.02 : 1.16, p)}) translateY(${mix(0, P ? -10 : -40, push)}px) rotateX(${mix(24, 0, p)}deg) rotateY(${mix(-22, 0, p)}deg) rotateZ(${mix(5, 0, p)}deg)`}}>
      <Panel style={{inset: 0, borderRadius: 44}}>
        <div style={{position: 'absolute', right: -w * 0.42, top: -h * 0.12, width: w * 1.05, height: w * 1.05}}><Ring size={w * 1.05} p={0.6} /></div>
        <div style={at(56, 48, undefined, {display: 'flex', alignItems: 'center', gap: 18, fontWeight: 700, fontSize: 36, letterSpacing: '-0.03em'})}><Mark size={34} />{brand.join(' ')}</div>
        <div style={at(56, P ? 230 : 150, w - 112)}>
          <Eyebrow b={9} at={0} text={text.eyebrow ?? 'Free AI video clipper'} size={22} />
          <div style={{marginTop: 26, fontWeight: 800, fontSize: fs, lineHeight: 1.04, letterSpacing: '-0.04em', wordSpacing: '0.07em', minHeight: fs * 2.1}}>
            <span style={P ? {display: 'block', maxWidth: 640} : undefined}>{typed.slice(0, Math.min(n, cut < 0 ? n : cut))}</span><span style={{color: `rgb(${mix(243, 127, lit)},${mix(246, 157, lit)},255)`, textShadow: lit ? `0 0 ${30 * lit + 30 * kick(b, 5.5)}px rgba(100,140,255,.8)` : undefined, display: 'inline-block', whiteSpace: 'nowrap', opacity: wp, transform: `translateY(${(1 - wp) * fs * 0.4}px)`, transformOrigin: 'left', filter: wp < 0.98 ? `blur(${(1 - wp) * 14}px)` : undefined, fontSize: wi ? fs * Math.min(1, key.length / words[wi].length) : undefined}}>{cut >= 0 ? (wi ? words[wi] : typed.slice(cut, n)) : ''}</span>
            <span style={{display: 'inline-block', width: 6, height: fs * 0.86, marginLeft: 6, verticalAlign: '-12%', background: C.blue, opacity: b < 6 && (b * 2) % 1 < 0.6 ? 1 : 0}} />
          </div>
        </div>
        <div style={at(56, field - 44, undefined, {fontFamily: MONO, fontSize: 20, letterSpacing: '0.14em', color: C.dim})}>SOURCE LINK OR LOCAL VIDEO</div>
        <div style={at(56, field, w - 112, {height: mix(110, 168, got), borderRadius: 34, background: '#060a18', border: `3px solid rgba(127,157,255,${0.22 + 0.7 * Math.max(kick(b, drop, 1.4), cl((b - 1.2) / 0.4) * (1 - got))})`, boxShadow: `0 0 ${70 * kick(b, drop, 1.4)}px rgba(110,145,255,.7)`})}>
          <div style={at(40, 34, undefined, {color: C.dim, fontSize: 31, whiteSpace: 'nowrap', opacity: card})}>{P ? 'YouTube, Twitch or TikTok link' : 'YouTube, Twitch, Instagram, TikTok or Pinterest link'}</div>
          <div style={{position: 'absolute', left: 170, top: 42, opacity: got}}><div style={{fontWeight: 700, fontSize: 32, letterSpacing: '-0.02em'}}>{text.file ?? 'podcast_full.mp4'}</div><div style={{fontFamily: MONO, fontSize: 21, color: C.dim, marginTop: 10}}>{text.length ?? '1:42:08'}</div></div>
          <div style={{position: 'absolute', right: 24, top: mix(17, 44, got), height: 78, padding: '0 34px', display: 'grid', placeItems: 'center', borderRadius: 40, background: '#f2f5ff', color: '#0a1024', fontWeight: 700, fontSize: 30, transform: `scale(${1 - press * 0.1})`, boxShadow: `0 0 ${80 * click}px rgba(170,195,255,.95)`}}>Continue →</div>
        </div>
        <div style={at(56, field + 210, w - 112, {display: 'flex', gap: 16, color: C.dim, fontSize: 25, fontWeight: 600})}>{['Clip a video', 'Recipes', 'Upload video'].map((x, i) => <div key={x} style={{padding: '15px 28px', borderRadius: 30, border: `2px solid ${C.line}`, background: i ? 'transparent' : 'rgba(110,145,255,.2)', color: i ? C.dim : C.text}}>{x}</div>)}</div>
      </Panel>
      {(() => { const k = got, x = mix(drag.x, 82, k), y = mix(drag.y, field + 26, k), cw = mix(mix(470, 330, cl(b / drop)), 112, k), ch = mix(mix(290, 204, cl(b / drop)), 116, k); return (
        <div style={{position: 'absolute', left: x, top: y, width: cw, height: ch, borderRadius: mix(26, 18, k), overflow: 'hidden', transform: `translateZ(${60 * (1 - k)}px) rotate(${mix(7, 0, Math.max(k, cl(b / drop)))}deg)`, boxShadow: `0 30px 60px rgba(0,0,0,${0.7 * (1 - k)}), 0 0 0 2px rgba(255,255,255,.3)`}}>
          <Foot shot={shot(s, 0, 8.3)} w={cw} h={ch} zoom={1.15} />
          <div style={{position: 'absolute', right: 10, bottom: 8, fontFamily: MONO, fontSize: 20, background: 'rgba(0,0,0,.75)', padding: '2px 9px', borderRadius: 8, color: '#fff', opacity: 1 - k}}>{text.length ?? '1:42:08'}</div>
        </div>); })()}
      <div style={{position: 'absolute', inset: 0, transform: 'translateZ(70px)'}}><Cursor x={cur.x} y={cur.y} s={1.25} click={click} /></div>
    </div>
  </AbsoluteFill>;
};

// ---- 2. logo on the drop
const Logo: React.FC<S> = ({b, W, H, P, text, brand}) => {
  const fs = P ? 142 : 150;
  return <AbsoluteFill>
    <Ring size={P ? 1500 : 1960} p={out((b + 0.35) / 1.2)} pulse={kick(b % 1, 0, 1)} />
    <div style={{position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', transform: `scale(${1 + b * 0.012})`}}>
      <div style={{display: 'flex', flexDirection: P ? 'column' : 'row', alignItems: 'center', gap: P ? 56 : 44}}>
        <Mark size={P ? 190 : 140} b={b + 0.4} />
        <div style={{display: 'flex'}}><Rise b={b} at={-0.3} text={brand[0]} size={fs} weight={800} /><Rise b={b} at={-0.12} text={brand[1]} size={fs} weight={800} color={C.blue} /></div>
      </div>
      <div style={{marginTop: P ? 44 : 34, display: 'flex', flexDirection: P ? 'column' : 'row', alignItems: 'center', gap: P ? 6 : 14}}>
        <Rise b={b} at={1} text={text.sub1 ?? 'Long videos in.'} size={P ? 54 : 44} weight={500} color={C.dim} /><Rise b={b} at={2} text={text.sub2 ?? 'Captioned shorts out.'} size={P ? 54 : 44} weight={700} />
      </div>
    </div>
  </AbsoluteFill>;
};

// ---- 3. a tilted wall of the real app, then a dive into it
const Wall: React.FC<S> = (s) => {
  const {b, n, W, H, P, shots} = s;
  const cw = 480, ch = 530, g = 34, cols = 4, rows = 4, gw = cols * (cw + g), gh = rows * (ch + g);
  const dive = io((b - (n - 1.15)) / 1.2), e = out((b + 0.3) / 1.6);
  const caps: CapId[] = ['neon3d', 'comic', 'creator', 'marker', 'terminal', 'serif'];
  // the dive ends flat on cell (1,1)
  const tx = gw / 2 - (cw + g) * 1.5, ty = gh / 2 - (ch + g) * 1.5;
  return <AbsoluteFill style={{perspective: 1900, overflow: 'hidden'}}>
    <div style={{position: 'absolute', left: (W - gw) / 2, top: (H - gh) / 2, width: gw, height: gh, transformStyle: 'preserve-3d',
      transform: `translate3d(${mix(120 - b * 46, 0, dive)}px, ${mix(mix(320, P ? -90 : 20, e) - b * 34, 0, dive)}px, 0) scale(${mix(P ? 1.16 : 0.9, P ? 2.3 : 2.6, dive)}) rotateX(${mix(50, 0, dive)}deg) rotateZ(${mix(-27, 0, dive)}deg) translate(${tx * dive}px, ${ty * dive}px)`}}>
      {Array.from({length: cols * rows}, (_, i) => {
        const x = i % cols, y = Math.floor(i / cols), isClip = (x + y) % 2 === 1, p = back((b + 0.75 - (x + y) * 0.1) / 0.8);
        return <div key={i} style={{position: 'absolute', left: x * (cw + g), top: y * (ch + g), width: cw, height: ch, borderRadius: 26, overflow: 'hidden', background: C.panel, opacity: cl(p * 1.4),
          transform: `translateZ(${(1 - p) * 420}px)`, boxShadow: `0 0 0 2px rgba(150,175,255,.24), 0 40px 70px rgba(0,0,0,.55)`}}>
          {isClip ? <ClipView w={cw} h={ch} a={shot(s, i % 4 < 2 ? 0 : 1, 2 + (i % 5) * 1.6)} cap={caps[i % caps.length]} capSize={0.15} capY={0.8} beat={b} capB={b - 0.4 - (i % 4) * 0.25} zoom={1.1} />
            : shots.length ? <Img src={staticFile(shots[(x + y * 2) % shots.length])} style={{width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top'}} /> : null}
        </div>;
      })}
    </div>
    <AbsoluteFill style={{background: 'radial-gradient(circle at 50% 50%, transparent 45%, rgba(4,6,13,.85) 100%)', opacity: 1 - dive}} />
  </AbsoluteFill>;
};

const StyleGrid: React.FC<{w: number; h: number; cols: number; sel: number; b: number; ids?: CapId[]; pulse: number}> = ({w, h, cols, sel, b, ids = CAP_IDS, pulse}) => {
  const g = 14, rows = Math.ceil(ids.length / cols), cw = (w - g * (cols - 1)) / cols, ch = (h - g * (rows - 1)) / rows;
  return <>{ids.map((id, i) => { const on = i === sel; return (
    <div key={id} style={{position: 'absolute', left: (i % cols) * (cw + g), top: Math.floor(i / cols) * (ch + g), width: cw, height: ch, borderRadius: 20, background: on ? 'linear-gradient(160deg,#2b3f86,#17224d)' : '#060a18', border: `${on ? 3 : 2}px solid ${on ? '#9db4ff' : C.line}`, boxShadow: on ? `0 0 ${24 + 50 * pulse}px rgba(110,145,255,.6)` : undefined, transform: on ? `scale(${1 + 0.07 * pulse})` : undefined, zIndex: on ? 2 : 1}}>
      <div style={{position: 'absolute', inset: '0 0 26px 0', display: 'grid', placeItems: 'center'}}><Cap id={id} size={Math.min(cw * 0.138, ch * (id === 'stack' ? 0.17 : id === 'steps' || id === 'orbit' ? 0.2 : 0.3))} b={on ? 9 + b : 9} /></div>
      <div style={{position: 'absolute', left: 0, right: 0, bottom: 11, textAlign: 'center', fontSize: Math.max(16, cw * 0.082), fontWeight: 500, color: on ? '#fff' : C.dim}}>{CAPS[id].name}</div>
    </div>); })}</>;
};

// ---- 4. caption styles: a new one on every beat
const Styles: React.FC<S> = (s) => {
  const {b, W, H, P, items} = s;
  const list = (items.length ? items : ['neon3d', 'comic', 'terminal', 'marker']) as CapId[];
  const k = Math.min(list.length - 1, Math.floor(b)), lb = b - k, id = list[k], pulse = kick(lb, 0, 0.6);
  const ph = P ? 1090 : 940, pw = ph * 0.5625, px = P ? 70 : 150, py = P ? 150 : 70;
  const gx = P ? 60 : 1130, gy = P ? 1330 : 300, gw = P ? 960 : 700, gh = P ? 440 : 610, cols = P ? 4 : 3;
  const cell = (i: number): [number, number] => { const rows = Math.ceil(12 / cols); return [gx + 30 + ((i % cols) + 0.62) * ((gw - 60) / cols), gy + 30 + (Math.floor(i / cols) + 0.62) * ((gh - 60) / rows)]; };
  const keys = list.map((c, i) => [i + 0.0, ...cell(CAP_IDS.indexOf(c))] as [number, number, number]);
  const cur = path(b + 0.55 * 0 + 0.0, [[-1, W * 0.9, H * 0.98], ...keys.flatMap((q, i) => i < keys.length - 1 ? [q, [q[0] + 0.35, q[1], q[2]] as [number, number, number]] : [q])]);
  return <AbsoluteFill>
    <Phone w={pw} h={ph} style={{left: px, top: py, transform: `scale(${1 + 0.025 * pulse})`}} glow={0.4 + 0.3 * pulse}>
      <ClipView w={pw} h={ph} a={shot(s, k, [8.6, 4.4, 10.2, 6.6][k % 4])} cap={id} capB={lb} beat={b} capSize={0.15} capY={0.7} zoom={[1.1, 1.3, 1.35, 1.2][k % 4]} />
    </Phone>
    <div style={at(P ? 730 : 760, P ? 470 : 380, P ? 330 : 340)}>
      <Eyebrow b={b} at={-0.5} text="Style" size={22} />
      <div key={k} style={{marginTop: 22}}><Rise b={lb} at={-0.25} text={CAPS[id].name} size={P ? 82 : 92} weight={800} gap={0.06} /></div>
      <div style={{marginTop: 34, display: 'flex', gap: 12}}>{list.map((_, i) => <div key={i} style={{height: 8, width: i === k ? 74 : 26, borderRadius: 9, background: i === k ? C.blue : 'rgba(150,170,230,.25)'}} />)}</div>
    </div>
    <Panel style={{left: gx, top: gy, width: gw, height: gh}}><div style={{position: 'absolute', left: 30, top: 30}}><StyleGrid w={gw - 64} h={gh - 64} cols={cols} sel={CAP_IDS.indexOf(id)} b={lb} pulse={pulse} /></div></Panel>
    <Cursor x={cur.x} y={cur.y} s={1.1} click={pulse} />
  </AbsoluteFill>;
};

const Head: React.FC<{s: S; at0?: number; eyebrow: string; l1: string; l2: string; sub?: string; x: number; y: number; w: number; size: number; center?: boolean}> = ({s, at0 = 0, eyebrow, l1, l2, sub, x, y, w, size, center}) => (
  <div style={at(x, y, w, {textAlign: center ? 'center' : 'left', zIndex: 5})}>
    <Eyebrow b={s.b} at={at0 - 0.3} text={eyebrow} center={center} />
    <Rise b={s.b} at={at0 - 0.2} text={l1} size={size} weight={800} style={{marginTop: 22}} /><Rise b={s.b} at={at0 + 0.35} text={l2} size={size} weight={800} color={C.blue} />
    {sub ? <Rise b={s.b} at={at0 + 1} text={sub} size={size * 0.34} weight={500} color={C.dim} gap={0.05} style={{marginTop: 20, lineHeight: 1.3}} /> : null}
  </div>
);

// ---- 5. ring of captioned clips turning behind the line
const Carousel: React.FC<S> = (s) => {
  const {b, W, H, P, text} = s;
  const ids: CapId[] = ['creator', 'neon3d', 'serif', 'comic', 'bold', 'terminal', 'snake', 'marker'];
  const ring = P ? ids : [...ids, ...ids.slice(0, 4)];
  const w = P ? 520 : 372, h = w * 1.7778, R = P ? 735 : 790, e = out((b + 0.35) / 1.4), dim = cl((b - 0.6) / 0.8);
  const turn = -b * 9 + (1 - e) * 70;
  return <AbsoluteFill>
    <AbsoluteFill style={{perspective: 1700}}>
      <div style={{position: 'absolute', left: W / 2, top: H * (P ? 0.47 : 0.5), transformStyle: 'preserve-3d', transform: `translateZ(${-R * 0.72}px) rotateX(${P ? -7 : -4}deg) rotateY(${turn}deg)`}}>
        {ring.map((id, i) => {
          const a = (i * 360) / ring.length, facing = Math.cos(((a + turn) * Math.PI) / 180);
          return facing < -0.1 ? null : <div key={i} style={{position: 'absolute', left: -w / 2, top: -h / 2, width: w, height: h, transform: `rotateY(${a}deg) translateZ(${R}px)`, filter: `brightness(${(0.45 + 0.6 * cl(facing)) * mix(1.05, 0.88, dim)})`}}>
            <Phone w={w} h={h} glow={0.2}><ClipView w={w} h={h} a={shot(s, i, 1 + ((i * 1.7) % 8))} cap={id} capB={b - 0.2 * (i % 3)} beat={b} capSize={0.16} capY={0.8} zoom={1.15} /></Phone></div>;
        })}
      </div>
    </AbsoluteFill>
    <AbsoluteFill style={{background: 'radial-gradient(ellipse 70% 30% at 50% 47%, rgba(4,6,13,.6), transparent 100%)', opacity: dim}} />
    <Head s={s} at0={1} eyebrow={text.eyebrow ?? 'Caption styles'} l1={text.l1 ?? 'Captions with'} l2={text.l2 ?? 'real style'} x={0} w={W} y={P ? 740 : 370} size={P ? 138 : 140} center />
  </AbsoluteFill>;
};

// ---- 6. highlight detection: scan the long video, three moments light up, three clips lift out
const Moments: React.FC<S> = (s) => {
  const {b, W, H, P, text} = s;
  const w = P ? 960 : 1010, x = P ? 60 : 820, y = P ? 770 : 90, vh = (w - 60) * 0.5625, h = vh + 330;
  const segs = [0.1, 0.42, 0.74], hits = [2, 3, 4], tw = w - 60, sy = vh + 84;
  const scan = cl((b - 0.6) / 3.9), lift = 5;
  const bars = 96;
  const pw = P ? 292 : 300, ph = pw * 1.7778;
  const cam = io((b + 0.4) / 5.5);
  return <AbsoluteFill style={{perspective: 2000}}>
    <Head s={s} eyebrow={text.eyebrow ?? 'Highlight detection'} l1={text.l1 ?? 'Finds your'} l2={text.l2 ?? 'best moments'} sub={text.sub ?? 'You set the clip count, length and genre.'} x={P ? 64 : 110} y={P ? 280 : 330} w={P ? 960 : 700} size={P ? 132 : 96} />
    <div style={{position: 'absolute', left: x, top: y, width: w, height: h, transform: `rotateY(${mix(P ? -14 : -20, 0, cam)}deg) rotateX(${mix(P ? 14 : 4, 0, cam)}deg) scale(${mix(0.93, 1.02, cam)})`, transformStyle: 'preserve-3d'}}>
      <Panel style={{inset: 0}}>
        <div style={{position: 'absolute', left: 30, top: 30, width: tw, height: vh, borderRadius: 22, overflow: 'hidden'}}><Foot shot={shot(s, 0, 7.6)} w={tw} h={vh} zoom={1.02} />
          <div style={{position: 'absolute', left: 22, top: 20, fontFamily: MONO, fontSize: 22, color: '#fff', background: 'rgba(5,8,20,.7)', padding: '8px 16px', borderRadius: 12}}>{text.file ?? 'podcast_full.mp4'} · {text.length ?? '1:42:08'}</div></div>
        <div style={{position: 'absolute', left: 30, top: sy, width: tw, height: 170, borderRadius: 18, background: '#050817', border: `2px solid ${C.line}`}}>
          {Array.from({length: bars}, (_, i) => {
            const u = i / bars, seg = segs.findIndex((q) => u >= q && u < q + 0.16), hot = seg >= 0 && b >= hits[seg];
            const v = 0.2 + 0.8 * Math.abs(Math.sin(i * 1.93) * Math.cos(i * 0.71 + 1)) * (seg >= 0 ? 1 : 0.55), up = hot ? 1 + 0.5 * kick(b, hits[seg], 0.8) : 1;
            return <div key={i} style={{position: 'absolute', left: 8 + u * (tw - 16), top: 85, width: (tw - 16) / bars - 3.5, height: v * 116 * up, transform: 'translateY(-50%)', borderRadius: 5, background: hot ? C.gold : u < scan ? '#6f8cf0' : '#2a376b'}} />;
          })}
          {segs.map((q, i) => { const p = back((b - hits[i]) / 0.45); return b < hits[i] ? null : <div key={i} style={{position: 'absolute', left: 8 + q * (tw - 16) - 8, top: 6, width: 0.16 * (tw - 16) + 12, height: 158, border: `4px solid ${C.gold}`, borderRadius: 16, transform: `scale(${mix(1.5, 1, p)})`, opacity: cl(p), boxShadow: `0 0 ${20 + 60 * kick(b, hits[i], 1)}px rgba(245,205,101,.55)`}}>
            <div style={{position: 'absolute', left: -4, top: -46, fontSize: 23, fontWeight: 800, background: C.gold, color: '#1b1403', borderRadius: 10, padding: '4px 12px', whiteSpace: 'nowrap'}}>Clip {i + 1}</div></div>; })}
          {b < 4.7 ? <div style={{position: 'absolute', left: 8 + scan * (tw - 16), top: -12, width: 5, height: 194, background: '#fff', borderRadius: 4, boxShadow: '0 0 26px 6px rgba(140,170,255,.9)'}} /> : null}
        </div>
        <div style={{position: 'absolute', left: 34, right: 34, top: sy + 184, display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 19, color: C.dim}}><span>0:00</span><span>34:00</span><span>1:08:00</span><span>1:42:08</span></div>
      </Panel>
      {segs.map((q, i) => { const p = back((b - lift - i * 0.5) / 0.75); if (b < lift + i * 0.5) return null;
        const x0 = 30 + (q + 0.08) * tw - pw / 2, y0 = sy, x1 = 30 + i * ((tw - pw) / 2), y1 = P ? 22 : 46;
        return <Phone key={i} w={pw} h={ph} style={{left: mix(x0, x1, p), top: mix(y0, y1, p), transform: `translateZ(${40 + i}px) scale(${mix(0.25, 1, p)}) rotate(${(1 - p) * 12}deg)`, opacity: cl(p * 3)}} glow={0.4 + 0.4 * kick(b, lift + i * 0.5, 1.2)}>
          <ClipView w={pw} h={ph} a={shot(s, i, [8.4, 3.6, 9.0][i])} cap={(['bold', 'creator', 'marker'] as CapId[])[i]} capB={b - lift - i * 0.5 - 0.4} beat={b} capSize={0.15} capY={0.76} zoom={1.2} /></Phone>; })}
    </div>
  </AbsoluteFill>;
};

/** Left title, clip in the middle, controls on the right (stacked in 9:16), as in a product walkthrough. */
const tri = (P: boolean) => P
  ? {tx: 64, ty: 170, tw: 960, ts: 116, px: 64, py: 500, ph: 860, sx: 606, sy: 640, sw: 420, qx: 60, qy: 1410, qw: 960, qh: 360}
  : {tx: 100, ty: 190, tw: 580, ts: 84, px: 700, py: 70, ph: 940, sx: 100, sy: 560, sw: 560, qx: 1290, qy: 200, qw: 540, qh: 680};

// ---- 7. frame layouts: a new one every two beats
const Layouts: React.FC<S> = (s) => {
  const {b, W, H, P, text, items} = s, g = tri(P), pw = g.ph * 0.5625;
  const list = (items.length ? items : ['fill', 'smart', 'streamer', 'podcast', 'custom']) as LayoutId[];
  const k = Math.min(list.length - 1, Math.floor(b / 2)), lb = b - k * 2, id = list[k], pulse = kick(lb, 0, 0.8);
  const cols = P ? 6 : 3, ids = LAYOUT_IDS, rows = Math.ceil(ids.length / cols), cw = (g.qw - 56) / cols, ch = (g.qh - 56) / rows;
  const pos = (l: LayoutId): [number, number] => { const i = ids.indexOf(l); return [g.qx + 28 + ((i % cols) + 0.66) * cw, g.qy + 28 + (Math.floor(i / cols) + 0.6) * ch]; };
  // custom split, held for 4 beats: drag a box on the wide source for the top part, then one for the bottom part
  const draw = id === 'custom' && s.n - k * 2 >= 4, open = draw ? io((lb - 0.45) / 0.45) : 0, t0 = k * 2;
  const ratio = P ? 2.9 : 16 / 9, fw = Math.min(g.qw - 56, (g.qh - 130) * ratio), fh = fw / ratio, fx = g.qx + (g.qw - fw) / 2, fy = g.qy + (g.qh - fh) / 2 + 34;
  const crops = [{x: 0.05, y: 0.1, w: 0.4, h: 0.8, c: '#8fc0ff', at: 1, n: 'Top'}, {x: 0.53, y: 0.14, w: 0.42, h: 0.72, c: C.gold, at: 2, n: 'Bottom'}];
  const drags = draw ? crops.flatMap((c) => [[t0 + c.at, fx + c.x * fw, fy + c.y * fh], [t0 + c.at + 0.85, fx + (c.x + c.w) * fw, fy + (c.y + c.h) * fh]] as [number, number, number][]) : [];
  const cur = path(b, [[-1, W * 0.95, H * 0.95], ...list.flatMap((l, i) => [[i * 2, ...pos(l)], [i * 2 + (l === 'custom' && draw ? 0.4 : 1.2), ...pos(l)]] as [number, number, number][]), ...drags]);
  return <AbsoluteFill>
    <Head s={s} eyebrow={text.eyebrow ?? 'Reframe & layout'} l1={text.l1 ?? '11 layouts'} l2={text.l2 ?? 'for any video'} x={g.tx} y={g.ty} w={g.tw} size={g.ts} />
    <Phone w={pw} h={g.ph} style={{left: g.px, top: g.py, transform: `scale(${1 + 0.03 * pulse})`}} glow={0.35 + 0.35 * pulse}>
      <ClipView w={pw} h={g.ph} a={shot(s, k, [8.4, 9.4, 4.2, 8.8, 6.2, 9.8][k % 6])} b2={shot(s, k + 1, 4.4)} layout={id} cap={(['neon3d', 'bold', 'creator', 'marker', 'comic', 'terminal'] as CapId[])[k % 6]} capB={lb - 0.25} beat={lb}
        capY={id === 'square' ? 0.86 : id === 'podcast' ? 0.5 : id === 'streamer' ? 0.44 : id === 'custom' ? 0.6 : 0.75} zoom={id === 'smart' ? 1.75 : 1.1} capSize={0.145} />
    </Phone>
    <div style={at(g.sx, g.sy, g.sw)}>
      <div style={{fontFamily: MONO, fontSize: 24, letterSpacing: '0.16em', color: C.dim}}>LAYOUT {k + 1}/{list.length}</div>
      <div key={k}><div style={{transform: `scale(${mix(0.6, 1, back((lb + 0.15) / 0.5))})`, transformOrigin: 'left', margin: '24px 0 22px', display: 'inline-block'}}><LayoutIcon id={id} h={P ? 170 : 130} /></div>
        <Rise b={lb} at={-0.25} text={LAYOUTS[id].name} size={P ? 82 : 70} weight={800} /><Rise b={lb} at={0.1} text={LAYOUTS[id].sub} size={P ? 38 : 34} weight={500} color={C.dim} style={{marginTop: 14}} /></div>
    </div>
    <Panel style={{left: g.qx, top: g.qy, width: g.qw, height: g.qh}}>{ids.map((l, i) => { const on = l === id; return <div key={l} style={{position: 'absolute', left: 28 + (i % cols) * cw + 6, top: 28 + Math.floor(i / cols) * ch + 6, width: cw - 12, height: ch - 12, borderRadius: 18, display: 'grid', placeItems: 'center', background: on ? 'linear-gradient(160deg,#2b3f86,#17224d)' : '#060a18', border: `${on ? 3 : 2}px solid ${on ? '#9db4ff' : C.line}`, boxShadow: on ? `0 0 ${20 + 50 * pulse}px rgba(110,145,255,.6)` : undefined, transform: on ? `scale(${1 + 0.07 * pulse})` : undefined}}><LayoutIcon id={l} h={ch * 0.62} /></div>; })}
      {open > 0 ? <div style={{position: 'absolute', inset: 0, background: '#0b1230', opacity: open}}>
        <div style={at(fx - g.qx, fy - g.qy - 74, fw, {display: 'flex', gap: 14})}>{crops.map((c) => { const on = lb >= c.at; return <div key={c.n} style={{display: 'flex', alignItems: 'center', gap: 12, padding: '10px 24px', borderRadius: 40, border: `2px solid ${on ? c.c : C.line}`, fontFamily: SANS, fontWeight: 700, fontSize: 26, color: on ? '#fff' : C.dim}}><span style={{width: 16, height: 16, borderRadius: 4, background: c.c}} />{c.n}</div>; })}</div>
        <div style={at(fx - g.qx, fy - g.qy, fw, {height: fh, borderRadius: 14, overflow: 'hidden', transform: `scale(${mix(0.92, 1, open)})`})}>
          <div style={{display: 'flex'}}><Foot shot={shot(s, k + 1, 4.4)} w={fw / 2} h={fh} zoom={1.05} ty={0.42} /><Game w={fw / 2} h={fh} b={b} /></div>
          {crops.map((c) => { const p = cl((lb - c.at) / 0.85), e = io(p); return p > 0 ? <div key={c.n} style={{position: 'absolute', left: c.x * fw, top: c.y * fh, width: c.w * fw * e, height: c.h * fh * e, border: `5px solid ${c.c}`, borderRadius: 6, background: `${c.c}22`, boxShadow: `0 0 ${20 + 50 * kick(lb, c.at + 0.85, 0.7)}px ${c.c}`}} /> : null; })}
        </div></div> : null}</Panel>
    <Cursor x={cur.x} y={cur.y} s={1.1} click={pulse} />
  </AbsoluteFill>;
};

// ---- 8. the layouts fan out of one stack
const Gallery: React.FC<S> = (s) => {
  const {b, W, H, P, text} = s;
  const ids: LayoutId[] = ['fill', 'smart', 'streamer', 'podcast', 'square', 'custom'], cols = P ? 3 : 6;
  const w = P ? 296 : 268, h = w * 1.7778, gx = P ? 32 : 30, gy = 92, tw = cols * w + (cols - 1) * gx, x0 = (W - tw) / 2, y0 = P ? 560 : 370;
  const hot = Math.floor(b);
  return <AbsoluteFill>
    <div style={at(0, P ? 210 : 120, W, {textAlign: 'center'})}><div style={{display: P ? 'block' : 'inline-flex', gap: 26}}><Rise b={b} at={-0.2} text={text.l1 ?? 'One video.'} size={P ? 128 : 112} weight={800} /><Rise b={b} at={0.5} text={text.l2 ?? 'Every format.'} size={P ? 128 : 112} weight={800} color={C.blue} /></div></div>
    {ids.map((id, i) => {
      const p = back((b + 0.25 - i * 0.12) / 0.9), x1 = x0 + (i % cols) * (w + gx), y1 = y0 + Math.floor(i / cols) * (h + gy), xc = W / 2 - w / 2, yc = y0 + (P ? h * 0.55 : 0);
      const on = i % 4 === hot % 4 && b >= 1, k = on ? kick(b, hot, 1) : 0;
      return <React.Fragment key={id}><Phone w={w} h={h} style={{left: mix(xc, x1, p), top: mix(yc, y1, p), zIndex: 10 - i, transform: `rotate(${(1 - p) * (i - 2.5) * 7}deg) translateY(${-18 * k}px) scale(${1 + 0.04 * k})`}} glow={0.15 + 0.7 * k}>
        <ClipView w={w} h={h} a={shot(s, i, [8.4, 9.4, 4.2, 8.8, 6.2, 9.8][i])} b2={shot(s, i + 1, 4.4)} layout={id} beat={b + 2} cap={(['neon3d', 'bold', 'creator', 'marker', 'comic', 'terminal'] as CapId[])[i]} capY={id === 'square' ? 0.86 : id === 'podcast' ? 0.5 : id === 'streamer' ? 0.44 : id === 'custom' ? 0.6 : 0.75} zoom={id === 'smart' ? 1.75 : 1.1} capSize={0.145} /></Phone>
        <div style={at(x1, y1 + h + 22, w, {textAlign: 'center', fontFamily: SANS, fontWeight: 700, fontSize: 30, letterSpacing: '-0.02em', color: on ? '#fff' : C.dim, opacity: out((b - 0.7 - i * 0.1) / 0.6)})}>{LAYOUTS[id].name}</div></React.Fragment>;
    })}
  </AbsoluteFill>;
};

// ---- 9. brand colours: the picker moves, the caption follows
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const Colors: React.FC<S> = (s) => {
  const {b, P, text, items} = s, g = tri(P), pw = g.ph * 0.5625;
  const cols = items.length ? items : ['#F5CD65', '#E60A0A', '#36E0FF', '#8DFB6E', '#FF5AC8', '#FFFFFF'];
  const k = Math.min(cols.length - 1, Math.floor(b)), lb = b - k, pulse = kick(lb, 0, 0.7), col = cols[k], [r, gg, bb] = hex(col);
  const hue = (c: string) => { const [x, y, z] = hex(c).map((v) => v / 255), mx = Math.max(x, y, z), d = mx - Math.min(x, y, z); if (!d) return 0; const q = mx === x ? ((y - z) / d + 6) % 6 : mx === y ? (z - x) / d + 2 : (x - y) / d + 4; return q / 6; };
  const sat = (c: string) => { const v = hex(c); const mx = Math.max(...v); return mx ? (mx - Math.min(...v)) / mx : 0; };
  const px = P ? 1080 - g.px - pw : g.px, sx = P ? 64 : g.sx;
  const sw = P ? 400 : g.qw - 60, sh = g.qh - (P ? 60 : 250);
  const pos = (c: string): [number, number] => [30 + sat(c) * sw * 0.94 + 8, 30 + sh * 0.1 + (1 - Math.max(...hex(c)) / 255) * sh * 0.8];
  const cur = path(b, [[-1, ...pos(cols[0])], ...cols.flatMap((c, i) => [[i, ...pos(c)], [i + 0.4, ...pos(c)]] as [number, number, number][])]);
  const h = hue(col) * 360, bar = P ? {x: 480, y: 56, w: 420} : {x: 30, y: sh + 66, w: sw};
  return <AbsoluteFill>
    <Head s={s} eyebrow={text.eyebrow ?? 'Custom colors'} l1={text.l1 ?? 'Your colors,'} l2={text.l2 ?? 'your brand'} x={g.tx} y={g.ty} w={g.tw} size={g.ts} />
    <Phone w={pw} h={g.ph} style={{left: px, top: g.py, transform: `scale(${1 + 0.025 * pulse})`, boxShadow: `0 0 0 3px rgba(190,205,255,.28), 0 60px 110px rgba(0,0,0,.7), 0 0 ${120 + 90 * pulse}px rgba(${r},${gg},${bb},.38)`}}>
      <ClipView w={pw} h={g.ph} a={shot(s, 1, 4.1)} cap="creator" capWords={(text.words ?? 'TURN IT UP').split(' ')} capColor={col} capB={k === 0 ? b : 9} beat={b} capSize={0.2} capY={0.72} zoom={1.2} /></Phone>
    <div style={at(sx, g.sy + (P ? 60 : 0), g.sw)}>
      <div style={{fontFamily: MONO, fontSize: 24, letterSpacing: '0.16em', color: C.dim}}>TEXT COLOR</div>
      <div style={{width: P ? 190 : 150, height: P ? 190 : 150, borderRadius: 44, background: col, margin: '28px 0', transform: `scale(${1 + 0.12 * pulse}) rotate(${-8 * pulse}deg)`, boxShadow: `0 0 90px rgba(${r},${gg},${bb},.5)`}} />
      <div key={k}><Rise b={lb} at={-0.3} text={col.toUpperCase()} size={P ? 74 : 72} weight={800} /></div>
    </div>
    <Panel style={{left: g.qx, top: g.qy, width: g.qw, height: g.qh}}>
      <div style={{position: 'absolute', left: 30, top: 30, width: sw, height: sh, borderRadius: 20, background: `linear-gradient(transparent, #000), linear-gradient(90deg, #fff, hsl(${h},100%,50%))`}} />
      <div style={{position: 'absolute', left: cur.x - 26, top: cur.y - 26, width: 52, height: 52, borderRadius: '50%', border: '7px solid #fff', background: col, boxShadow: '0 6px 18px rgba(0,0,0,.6)', transform: `scale(${1 + 0.3 * pulse})`}} />
      <div style={{position: 'absolute', left: bar.x, top: bar.y, width: bar.w, height: 30, borderRadius: 20, background: 'linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)'}}><div style={{position: 'absolute', left: hue(col) * bar.w - 22, top: -8, width: 46, height: 46, borderRadius: '50%', background: `hsl(${h},100%,50%)`, border: '6px solid #fff'}} /></div>
      <div style={{position: 'absolute', left: bar.x, top: bar.y + 76, width: bar.w, display: 'flex', gap: 14}}>{[['R', r], ['G', gg], ['B', bb]].map(([n, v]) => <div key={n} style={{flex: 1, textAlign: 'center', padding: '20px 0 16px', borderRadius: 16, background: '#050817', border: `2px solid ${C.line}`, fontFamily: MONO, fontWeight: 600, fontSize: 32}}>{v}<div style={{fontSize: 18, color: C.dim, marginTop: 6}}>{n}</div></div>)}</div>
      {P ? <div style={{position: 'absolute', left: bar.x, top: bar.y + 206, display: 'flex', gap: 12}}>{cols.map((c, i) => <div key={c} style={{width: 58, height: 58, borderRadius: 16, background: c, boxShadow: i === k ? `0 0 0 4px ${C.panel}, 0 0 0 8px #fff` : undefined}} />)}</div> : null}
    </Panel>
  </AbsoluteFill>;
};

// ---- 10. automatic polish: a switch flips on every second beat and the clip shows what it does
const Spark: React.FC<{s: number; c: string}> = ({s, c}) => <svg width={s} height={s} viewBox="0 0 100 100"><path d="M50 2 C54 34 66 46 98 50 C66 54 54 66 50 98 C46 66 34 54 2 50 C34 46 46 34 50 2Z" fill={c} /></svg>;
const Flame: React.FC<{s: number}> = ({s}) => <svg width={s} height={s} viewBox="0 0 100 100"><path d="M52 4 C58 26 84 36 82 64 C80 86 64 97 49 97 C31 97 17 83 18 64 C19 50 29 45 31 31 C39 36 42 42 42 49 C52 38 54 22 52 4Z" fill="#ff7a2f" /><path d="M51 48 C55 60 67 64 66 77 C65 88 58 93 50 93 C41 93 34 87 35 77 C36 69 42 67 43 60 C47 62 49 65 49 68 C52 62 53 56 51 48Z" fill="#ffd84a" /></svg>;
const Polish: React.FC<S> = (s) => {
  const {b, W, H, P, text, items} = s, g = tri(P), pw = g.ph * 0.5625;
  const list = items.length ? items : ['AI emojis', 'Auto zoom', 'Cut fillers', 'Clean audio'];
  const k = Math.min(list.length - 1, Math.floor(b / 2)), lb = b - 2 * k, pulse = kick(lb, 0, 0.7);
  const rh = (g.qh - 48) / list.length;
  const tog = (i: number): [number, number] => [g.qx + g.qw - 96, g.qy + 24 + rh * (i + 0.55)];
  const cur = path(b, [[-1, W * 0.95, H * 0.97], ...list.flatMap((_, i) => [[i * 2, ...tog(i)], [i * 2 + 1.2, ...tog(i)]] as [number, number, number][])]);
  const wave = (clean: number, cutAt: number) => <div style={{position: 'absolute', left: pw * 0.06, right: pw * 0.06, bottom: g.ph * 0.07, height: g.ph * 0.13, borderRadius: 22, background: 'rgba(5,8,22,.82)', border: `2px solid ${C.line}`, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, padding: '0 14px'}}>
    {Array.from({length: 38}, (_, i) => { const um = (i > 9 && i < 15) || (i > 24 && i < 29), voice = 0.25 + 0.75 * Math.abs(Math.sin(i * 1.3 + 0.6) * Math.cos(i * 0.47)), noise = 0.35 * Math.abs(Math.sin(i * 7.7 + b * 14)); const gone = um ? cutAt : 0;
      return <div key={i} style={{width: 6 * (1 - gone), marginRight: -4 * gone, height: `${Math.min(92, (voice * 62 + noise * 70 * (1 - clean)))}%`, borderRadius: 4, background: um && cutAt < 1 ? C.red : clean > 0.5 ? C.green : '#8aa4ff', opacity: 1 - gone}} />; })}</div>;
  return <AbsoluteFill>
    <Head s={s} eyebrow={text.eyebrow ?? 'Auto polish'} l1={text.l1 ?? 'Polished'} l2={text.l2 ?? 'automatically'} x={g.tx} y={g.ty} w={g.tw} size={g.ts} />
    <Phone w={pw} h={g.ph} style={{left: g.px, top: g.py, transform: `scale(${1 + 0.02 * pulse})`}} glow={0.35 + 0.3 * pulse}>
      <ClipView w={pw} h={g.ph} a={shot(s, k, [8.2, 9.2, 5.6, 7.2][k])} cap={k < 2 ? 'bold' : null} capB={lb} beat={lb} zoom={k === 1 ? mix(1.1, 1.8, out((lb - 0.02) / 0.9)) : 1.15} capSize={0.15} capY={0.74}>
        {k === 0 ? <><div style={{position: 'absolute', left: pw * 0.1, top: g.ph * 0.52, transform: `scale(${back(lb / 0.5)}) rotate(${-12 + Math.sin(b * 3) * 5}deg)`}}><Flame s={pw * 0.25} /></div><div style={{position: 'absolute', right: pw * 0.1, top: g.ph * 0.56, transform: `scale(${back((lb - 0.5) / 0.5)}) rotate(${Math.sin(b * 2.4) * 12}deg)`}}><Spark s={pw * 0.2} c={C.gold} /></div></> : null}
        {k === 2 ? wave(0.6, io((lb - 0.5) / 0.5)) : null}{k === 3 ? wave(io((lb - 0.1) / 0.8), 1) : null}
      </ClipView></Phone>
    <div style={at(g.sx, g.sy + (P ? 40 : 0), g.sw)}><div style={{fontFamily: MONO, fontSize: 24, letterSpacing: '0.16em', color: C.dim}}>{k + 1}/{list.length}</div>
      <div key={k} style={{marginTop: 24}}>{list[k].split(' ').map((w, i) => <Rise key={i} b={lb} at={-0.25 + i * 0.12} text={w} size={P ? 122 : 100} weight={800} color={i ? C.blue : C.text} />)}</div></div>
    <Panel style={{left: g.qx, top: g.qy, width: g.qw, height: g.qh}}>{list.map((name, i) => { const p = out((b - i * 2) / 0.35), on = b >= i * 2; return <div key={name} style={{position: 'absolute', left: 24, right: 24, top: 24 + i * rh, height: rh, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 16px', borderTop: i ? `2px solid ${C.line}` : undefined, fontWeight: 700, fontSize: P ? 36 : 38, letterSpacing: '-0.02em', color: on ? '#fff' : C.dim}}>{name}
      <div style={{width: 104, height: 58, borderRadius: 40, background: `rgb(${mix(30, 88, on ? p : 0)},${mix(38, 124, on ? p : 0)},${mix(70, 255, on ? p : 0)})`, position: 'relative', boxShadow: k === i ? `0 0 ${60 * pulse}px rgba(110,145,255,.9)` : undefined}}><div style={{position: 'absolute', top: 7, left: mix(7, 53, on ? p : 0), width: 44, height: 44, borderRadius: '50%', background: '#fff'}} /></div></div>; })}</Panel>
    <Cursor x={cur.x} y={cur.y} s={1.1} click={pulse} />
  </AbsoluteFill>;
};

// ---- 11. the export queue finishes, one step per beat
const Exports: React.FC<S> = (s) => {
  const {b, W, P, text, items} = s, list = items.length ? items : ['Get video', 'Find moments', 'Render clips'];
  const w = P ? 960 : 900, x = P ? 60 : 110, y = P ? 540 : 400, pw = P ? 300 : 280, ph = pw * 1.7778, done = cl(b - 0) / 1;
  const prog = b < 1 ? io(b) / 3 : b < 2 ? (1 + io(b - 1)) / 3 : (2 + io(b - 2)) / 3, ready = b >= 3;
  return <AbsoluteFill>
    <div style={at(x + 4, P ? 270 : 150, w)}><Eyebrow b={b} at={-0.3} text={text.eyebrow ?? 'Render queue'} /><Rise b={b} at={-0.2} text={text.l1 ?? 'Clips, ready to post'} size={P ? 100 : 92} weight={800} style={{marginTop: 20}} /></div>
    <Panel style={{left: x, top: y, width: w, height: 400}}>
      <div style={at(34, 34, 190, {height: 116, borderRadius: 18, overflow: 'hidden'})}><Foot shot={shot(s, 0, 8.4)} w={190} h={116} zoom={1.05} /></div>
      <div style={at(250, 40, w - 290)}><div style={{fontWeight: 700, fontSize: 36, letterSpacing: '-0.03em'}}>{text.file ?? 'podcast_full.mp4'}</div><div style={{fontFamily: MONO, fontSize: 25, marginTop: 14, color: ready ? C.green : C.dim}}>{ready ? '3 of 3 clips · Ready' : `${Math.max(0, Math.floor(b - 1))} of 3 clips · Working`}</div></div>
      <div style={at(34, 186, w - 68, {height: 18, borderRadius: 12, background: '#1a2450', overflow: 'hidden'})}><div style={{width: `${prog * 100}%`, height: '100%', borderRadius: 12, background: ready ? C.green : 'linear-gradient(90deg,#6fa8ff,#a45cff)', boxShadow: '0 0 30px rgba(120,150,255,.9)'}} /></div>
      <div style={at(34, 240, w - 68, {display: 'flex', gap: 18})}>{list.map((n, i) => { const on = b >= i + 1, p = kick(b, i + 1, 0.7); return <div key={n} style={{flex: 1, height: 118, borderRadius: 22, border: `2px solid ${on ? 'rgba(89,217,140,.6)' : C.line}`, background: on ? 'rgba(60,190,115,.14)' : '#060a18', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14, fontWeight: 700, fontSize: 29, letterSpacing: '-0.02em', color: on ? '#fff' : C.dim, transform: `scale(${1 + 0.06 * p})`, boxShadow: `0 0 ${60 * p}px rgba(89,217,140,.6)`}}>
        {on ? <svg width="32" height="32" viewBox="0 0 32 32"><path d="M5 17 L13 25 L28 7" fill="none" stroke={C.green} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="40" strokeDashoffset={40 * (1 - out((b - i - 1) / 0.4))} /></svg> : null}{n}</div>; })}</div>
    </Panel>
    {[0, 1, 2].map((i) => { const p = back((b - 2.88 - i * 0.25) / 0.7); if (b < 3 + i * 0.25) return null; const bx = P ? 60 + i * ((w - pw) / 2) : 1090 + i * 250, by = P ? 1030 : 180 + i * 70;
      return <Phone key={i} w={pw} h={ph} style={{left: bx, top: by, transform: `translateY(${(1 - p) * 320}px) rotate(${(1 - p) * 10 + (i - 1) * 3}deg)`, zIndex: i}} glow={0.5}><ClipView w={pw} h={ph} a={shot(s, i, [8.4, 3.6, 9.0][i])} cap={(['bold', 'creator', 'marker'] as CapId[])[i]} capB={b - 3.3 - i * 0.25} beat={b} capSize={0.15} capY={0.76} zoom={1.2} /></Phone>; })}
  </AbsoluteFill>;
};

// ---- 12. sources, one pill per beat
/** Four sources a beat apart, the fifth on the half beat, so the upload pill still lands on beat 5. */
const SOURCE_BEATS = [1, 2, 3, 3.5, 4];
const Works: React.FC<S> = ({b, W, H, P, text, items}) => {
  const list = items.length ? items : ['YouTube|#ff3d3d', 'Twitch|#a46bff', 'Instagram|#ff5fa2', 'TikTok|#39e6e0', 'Pinterest|#ff4a55'], u = P ? 1.25 : 1.1;
  return <AbsoluteFill style={{display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', transform: `scale(${1 + b * 0.008})`}}>
    <Rise b={b} at={-0.25} text={text.l1 ?? 'Works with'} size={P ? 118 : 104} weight={800} color="#d6dcf2" />
    <div style={{display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 26 * u, width: P ? 860 : 1500, marginTop: 64}}>{list.map((x, i) => { const [n, c] = x.split('|'), t = SOURCE_BEATS[i] ?? 1 + i, p = back((b - t) / 0.5); return (
      <div key={n} style={{display: 'flex', alignItems: 'center', gap: 20 * u, padding: `${24 * u}px ${40 * u}px`, borderRadius: 90, background: 'linear-gradient(#1b2244,#0f1530)', border: `2px solid ${C.line}`, fontFamily: SANS, fontWeight: 700, fontSize: 48 * u, letterSpacing: '-0.03em', color: '#fff', opacity: cl((b - t) / 0.12 + (b >= t ? 0.3 : 0)), transform: `translateY(${(1 - p) * 60}px) scale(${mix(0.8, 1, p)})`, boxShadow: `0 0 ${70 * kick(b, t, 1)}px ${c}`}}><span style={{width: 22 * u, height: 22 * u, borderRadius: '50%', background: c}} />{n}</div>); })}</div>
    {(() => { const p = back((b - 5) / 0.5); return <div style={{marginTop: 56, padding: `${24 * u}px ${46 * u}px`, borderRadius: 90, background: 'linear-gradient(90deg,#3f67ff,#7f9dff)', fontFamily: SANS, fontWeight: 700, fontSize: 44 * u, letterSpacing: '-0.03em', color: '#fff', opacity: b >= 5 ? cl((b - 5) / 0.12 + 0.3) : 0, transform: `scale(${mix(0.7, 1, p)})`, boxShadow: `0 20px 90px rgba(70,110,255,${0.55 + 0.4 * kick(b, 5, 1)})`}}>{text.l2 ?? 'or upload your own video'}</div>; })()}
  </AbsoluteFill>;
};

// ---- 13. call to action, then the mark on the last hit
const Cta: React.FC<S> = ({b, n, W, H, P, text, brand, url}) => {
  const end = n - 4, last = b >= end, lb = b - end, click = kick(b, 6, 0.8), dim = last ? 1 : 0;
  const cur = path(b, [[2.5, W * 0.95, H * 0.95], [5.4, W * 0.5 + (P ? 240 : 220), H * 0.5 + (P ? 250 : 215)]]);
  return <AbsoluteFill>
    <Ring size={P ? 1560 : 1350} p={out((b + 0.3) / 1.4)} pulse={last ? kick(lb, 0, 2) : kick(b % 1, 0, 1) * 0.6} />
    <div style={{position: 'absolute', inset: 0, display: dim ? 'none' : 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', transform: `scale(${1 + b * 0.007})`}}>
      <div style={{display: 'flex', alignItems: 'center', gap: 22, fontFamily: SANS, fontWeight: 700, fontSize: P ? 54 : 46, letterSpacing: '-0.04em', color: '#fff', opacity: out((b + 0.3) / 0.6)}}><Mark size={P ? 52 : 44} b={b + 0.4} />{brand.join(' ')}</div>
      <div style={{textAlign: 'center', margin: `${P ? 56 : 34}px 0 ${P ? 70 : 48}px`}}><Rise b={b} at={0} text={text.l1 ?? 'Clip your next'} size={P ? 150 : 138} weight={800} /><Rise b={b} at={1} text={text.l2 ?? 'video free'} size={P ? 150 : 138} weight={800} color={C.blue} /></div>
      {(() => { const p = back((b - 2) / 0.6); return <div style={{padding: P ? '34px 62px' : '28px 54px', borderRadius: 90, background: '#f3f6ff', color: '#0a1024', fontFamily: SANS, fontWeight: 800, fontSize: P ? 60 : 52, letterSpacing: '-0.04em', opacity: b >= 2 ? cl((b - 2) / 0.12 + 0.3) : 0, transform: `scale(${mix(0.7, 1, p) - 0.07 * kick(b, 6, 0.35)})`, boxShadow: `0 0 ${60 + 130 * click}px rgba(130,165,255,.85)`}}>{url}</div>; })()}
    </div>
    {last ? <div style={{position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 50, transform: `scale(${1.12 - 0.12 * out((lb + 0.1) / 1.4) + lb * 0.01})`}}>
      <Mark size={P ? 240 : 200} b={lb + 0.55} /><div style={{fontFamily: SANS, fontWeight: 800, fontSize: P ? 84 : 76, letterSpacing: '-0.045em', color: '#fff', opacity: out((lb + 0.2) / 0.5)}}>{url}</div></div> : null}
    {!last && b > 2.5 ? <Cursor x={cur.x} y={cur.y} s={1.3} click={click} /> : null}
  </AbsoluteFill>;
};

const SCENES: Record<Exclude<PromoKind, 'stage'>, React.FC<S>> = {intro: Intro, logo: Logo, wall: Wall, styles: Styles, carousel: Carousel, moments: Moments, layouts: Layouts, gallery: Gallery, colors: Colors, polish: Polish, exports: Exports, works: Works, cta: Cta};

export const Promo: React.FC<PromoProps> = ({kind, fpb, beats, clips = [], heads = [], shots = [], text = {}, items = [], brand = ['Auto', 'Clipper'], url = 'autoaiclipper.com', exit = 'zoom', enter = 'zoom'}) => {
  const f = useCurrentFrame(), {width: W, height: H, fps} = useVideoConfig(), b = f / fpb;
  if (kind === 'stage') return <Stage f={(f * 30) / fps} W={W} H={H} b={b} />;
  const Body = SCENES[kind];
  const i = enter === 'none' ? 1 : out((b + 0.06) / 0.62, 3), o = exit === 'none' ? 0 : Math.pow(cl((b - (beats - 0.42)) / 0.42), 2.4);
  const scale = mix(0.86, 1, i) * (1 + o * 0.75), blur = (1 - i) * 22 + o * 26;
  return <AbsoluteFill style={{transform: scale === 1 ? undefined : `scale(${scale})`, filter: blur > 0.3 ? `blur(${blur.toFixed(1)}px)` : undefined, opacity: mix(0.55, 1, i) * (1 - o * 0.35)}}>
    <Body {...{b, n: beats, W, H, P: H > W, fps, text, items, clips, heads, shots, brand, url}} />
  </AbsoluteFill>;
};
