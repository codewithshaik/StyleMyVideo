import React from 'react';
import {AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import type {Scene} from './types';
import {gradeFilter} from '../primitives/grades';

/**
 * Camera moves and compositing modifiers. A `camera` scene does not draw footage itself: while it is
 * active it changes how footage layers are drawn, per role, so the background and the cut-out subject
 * can move differently (parallax, dolly zoom, rack focus) and stay in their z order.
 *   role 'bg'      background / beatcut / collage
 *   role 'subject' cutout and text anchored to the head
 */
export type CameraKind = 'digital-zoom' | 'pull-back' | 'zoom-through' | 'orbit' | 'vertigo' | 'rack-focus' | 'blackout'
  | 'frame-break' | 'phone' | 'hide-bg' | 'shake' | 'paper-cut';
export const CAMERA_KINDS: CameraKind[] = ['digital-zoom', 'pull-back', 'zoom-through', 'orbit', 'vertigo', 'rack-focus', 'blackout', 'frame-break', 'phone', 'hide-bg', 'shake', 'paper-cut'];
export type Role = 'bg' | 'subject';

type Look = {scale: number; tx: number; ty: number; rotY: number; rotX: number; blur: number; bright: number; opacity: number; clip?: string; outline?: number; origin?: [number, number]; persp?: number};
const base = (): Look => ({scale: 1, tx: 0, ty: 0, rotY: 0, rotX: 0, blur: 0, bright: 1, opacity: 1});
const io = Easing.inOut(Easing.cubic), out = Easing.out(Easing.cubic), expo = Easing.out(Easing.exp);
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

/** Phone screen rectangle (fractions of the frame), shared with the bezel drawn by PhoneBezel. */
export const PHONE = {s: 0.7, r: 0.06};
export const FRAME_BREAK = {inset: [0.16, 0.1, 0.22, 0.1] as [number, number, number, number]};

function apply(look: Look, cam: Scene, role: Role, f: number, fps: number, W: number, H: number) {
  const p = cam.params as Record<string, number | string | undefined>;
  const dur = Math.max(1, cam.endFrame - cam.startFrame);
  const t = f - cam.startFrame;
  const prog = t / dur;
  const k = (cam.params.kind as CameraKind);
  const fx = typeof p.x === 'number' ? p.x : 0.5, fy = typeof p.y === 'number' ? p.y : 0.4;
  switch (k) {
    case 'digital-zoom': {
      // punch in over 0.35 s, then a slow continuous push and pan (one curve, no reversal)
      const z = typeof p.zoom === 'number' ? p.zoom : 1.3;
      const punch = interpolate(t, [0, fps * 0.35], [0, 1], {...clamp, easing: out});
      look.scale *= 1 + (z - 1) * punch + 0.06 * prog;
      look.tx += (typeof p.pan === 'number' ? p.pan : 0.04) * W * prog;
      look.origin = [fx, fy];
      break;
    }
    case 'pull-back': {
      const z = typeof p.zoom === 'number' ? p.zoom : 2;
      look.scale *= interpolate(t, [0, dur * 0.85], [z, 1], {...clamp, easing: expo});
      look.origin = [fx, fy];
      break;
    }
    case 'zoom-through': {
      // in: arrive from a push (1.5 -> 1, blur 10 -> 0); out: push through (1 -> 3.2, blur up) into the next shot
      const inn = interpolate(t, [0, fps * 0.3], [1, 0], {...clamp, easing: out});
      const outp = interpolate(t, [dur - fps * 0.35, dur], [0, 1], {...clamp, easing: Easing.in(Easing.cubic)});
      look.scale *= (1 + 0.5 * inn) * (1 + 2.2 * outp);
      look.blur += 10 * inn + 14 * outp;
      look.origin = [fx, fy];
      break;
    }
    case 'orbit': {
      // continuous swing (one sine, never stops and turns back mid-shot); background moves more than the subject
      const deg = typeof p.degrees === 'number' ? p.degrees : 32;
      const a = Math.sin(prog * Math.PI * 2 - Math.PI / 2) * deg;
      const par = role === 'bg' ? 1 : 0.45;
      look.rotY += a * par;
      look.tx += -a / deg * W * 0.06 * par;
      look.scale *= role === 'bg' ? 1.22 : 1.04;
      look.persp = 1400;
      break;
    }
    case 'vertigo': {
      // dolly zoom: the background stretches, the subject holds its size
      const amt = typeof p.amount === 'number' ? p.amount : 0.55;
      const e = interpolate(prog, [0, 1], [0, 1], {...clamp, easing: io});
      if (role === 'bg') { look.scale *= 1 + amt * e; look.blur += 2 * e; } else look.scale *= 1 - 0.03 * e;
      look.origin = [fx, fy];
      break;
    }
    case 'rack-focus': {
      const toBack = p.to === 'background';
      const e = interpolate(t, [fps * 0.2, fps * 0.9], [0, 1], {...clamp, easing: io});
      const bgBlur = toBack ? 14 * (1 - e) : 14 * e, subBlur = toBack ? 6 * e : 0;
      if (role === 'bg') { look.blur += bgBlur; look.bright *= 1 + 0.12 * (bgBlur / 14); } else look.blur += subBlur;
      break;
    }
    case 'blackout': {
      const e = interpolate(t, [0, fps * 0.4], [0, 1], {...clamp, easing: out}) * interpolate(t, [dur - fps * 0.3, dur], [1, 0], clamp);
      if (role === 'bg') look.bright *= 1 - 0.94 * e;
      break;
    }
    case 'frame-break': {
      if (role === 'bg') {
        const [a, b, c, d] = FRAME_BREAK.inset;
        const e = interpolate(t, [0, fps * 0.45], [0, 1], {...clamp, easing: out});
        look.clip = `inset(${(a * e * 100).toFixed(2)}% ${(b * e * 100).toFixed(2)}% ${(c * e * 100).toFixed(2)}% ${(d * e * 100).toFixed(2)}% round ${Math.round(24 * e)}px)`;
      }
      break;
    }
    case 'phone': {
      const e = interpolate(t, [0, fps * 0.5], [0, 1], {...clamp, easing: out});
      const s = 1 - (1 - PHONE.s) * e;
      look.scale *= s;
      look.origin = [0.5, 0.5];
      look.ty += -0.02 * H * e;
      look.clip = `inset(0 round ${Math.round((PHONE.r * W * e) / s)}px)`;
      break;
    }
    case 'hide-bg':
      if (role === 'bg') look.opacity = 0;
      break;
    case 'paper-cut':
      // background hidden (paper fx shows instead); subject becomes a cut-out with a white paper edge, slightly tilted
      if (role === 'bg') look.opacity = 0;
      else { look.outline = Math.max(4, W * 0.009); look.rotY += 0; look.tx += Math.sin(f / 20) * 3; look.scale *= 0.94; look.origin = [0.5, 1]; }
      break;
    case 'shake': {
      const amp = (typeof p.amount === 'number' ? p.amount : 1) * interpolate(t, [0, fps * 0.5], [1, 0], clamp);
      look.tx += Math.sin(f * 1.9) * 14 * amp; look.ty += Math.cos(f * 2.3) * 10 * amp;
      break;
    }
  }
}

/** Wrap one footage scene: applies every camera scene active at this frame, and the active grade. */
export const CameraWrap: React.FC<{role: Role; cameras: Scene[]; grades: Scene[]; from: number; children: React.ReactNode}> = ({role, cameras, grades, from, children}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const f = from + frame;
  const active = cameras.filter((c) => f >= c.startFrame && f < c.endFrame);
  const grade = grades.find((g) => f >= g.startFrame && f < g.endFrame);
  if (!active.length && !grade) return <>{children}</>;
  const look = base();
  for (const c of active) apply(look, c, role, f, fps, W, H);
  const o = look.origin ?? [0.5, 0.5];
  const o2 = look.outline;
  const filters = [gradeFilter(grade?.params.id as string | undefined),
    o2 ? `drop-shadow(${o2}px 0 0 #fbf8f1) drop-shadow(-${o2}px 0 0 #fbf8f1) drop-shadow(0 ${o2}px 0 #fbf8f1) drop-shadow(0 -${o2}px 0 #fbf8f1) drop-shadow(${o2 * 2}px ${o2 * 3}px ${o2}px rgba(0,0,0,.35))` : '', look.blur > 0.05 ? `blur(${look.blur.toFixed(2)}px)` : '',
    look.bright !== 1 ? `brightness(${look.bright.toFixed(3)})` : ''].filter(Boolean).join(' ');
  const transform = `${look.persp ? `perspective(${look.persp}px) ` : ''}translate(${look.tx.toFixed(2)}px, ${look.ty.toFixed(2)}px) ` +
    `rotateY(${look.rotY.toFixed(3)}deg) rotateX(${look.rotX.toFixed(3)}deg) scale(${look.scale.toFixed(4)})`;
  return (
    <AbsoluteFill style={{transform, transformOrigin: `${o[0] * 100}% ${o[1] * 100}%`, filter: filters || undefined,
      opacity: look.opacity, clipPath: look.clip}}>
      {children}
    </AbsoluteFill>
  );
};

/** Drawn by camera scenes that need decoration: the frame-break border and the phone bezel. */
export const CameraDecor: React.FC<{scene: Scene}> = ({scene}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const e = interpolate(frame, [0, fps * 0.5], [0, 1], {...clamp, easing: out});
  const kind = scene.params.kind;
  const color = typeof scene.params.color === 'string' ? scene.params.color : '#ffffff';
  if (kind === 'frame-break') {
    const [a, b, c, d] = FRAME_BREAK.inset;
    return <div style={{position: 'absolute', left: `${d * 100}%`, right: `${b * 100}%`, top: `${a * 100}%`, bottom: `${c * 100}%`,
      border: `${Math.round(W * 0.014)}px solid ${color}`, borderRadius: 24, opacity: e, boxShadow: '0 30px 80px rgba(0,0,0,.45)'}} />;
  }
  if (kind === 'phone') {
    const w = PHONE.s * W, sh = PHONE.s * H; // screen in px
    const bez = W * 0.022;
    return (
      <div style={{position: 'absolute', left: (W - w) / 2 - bez, top: (H - sh) / 2 - 0.02 * H - bez, width: w + bez * 2, height: sh + bez * 2,
        borderRadius: PHONE.r * W + bez, border: `${bez}px solid #0c0c0e`, boxShadow: `0 0 0 ${W * 0.004}px #3b3d44, 0 40px 120px rgba(0,0,0,.55)`, opacity: e}}>
        <div style={{position: 'absolute', top: bez * 0.6, left: '50%', width: w * 0.3, height: bez * 1.3, transform: 'translateX(-50%)', borderRadius: bez, background: '#0c0c0e'}} />
        <div style={{position: 'absolute', inset: 0, borderRadius: PHONE.r * W, background: 'linear-gradient(125deg, rgba(255,255,255,.14), transparent 35%)'}} />
      </div>
    );
  }
  return null;
};
