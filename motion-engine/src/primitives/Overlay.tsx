import React from 'react';
import {AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {PaperGrain} from './CollagePaper';
import {seeded} from './util';

export type OverlayKind = 'grain' | 'light-leak' | 'particles' | 'snow' | 'flash' | 'vignette' | 'glitch' | 'sprites' | 'lights';

/** Procedural VFX overlays: generated per frame, so they need no stock files. */
export const Overlay: React.FC<{kind: OverlayKind; color?: string; intensity?: number; count?: number; sprites?: string[]; seed?: number}> = ({kind, color = '#ffb347', intensity = 1, count = 60, sprites = [], seed = 3}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const t = frame / fps;
  if (kind === 'grain') return <PaperGrain seed={frame % 6} opacity={0.18 * intensity} />;
  if (kind === 'vignette') return <AbsoluteFill style={{background: `radial-gradient(ellipse at center, transparent 50%, rgba(0,0,0,${0.55 * intensity}))`}} />;
  if (kind === 'flash') {
    const o = interpolate(frame, [0, 3, 10], [0, intensity, 0], {extrapolateRight: 'clamp'});
    return <AbsoluteFill style={{background: '#fff', opacity: o, mixBlendMode: 'screen'}} />;
  }
  if (kind === 'light-leak') {
    const a = Math.sin(t * 0.9) * 0.5 + 0.5, b = Math.cos(t * 0.6) * 0.5 + 0.5;
    return (
      <AbsoluteFill style={{mixBlendMode: 'screen', opacity: 0.75 * intensity,
        background: `radial-gradient(circle at ${10 + a * 80}% ${20 + b * 30}%, ${color}cc, transparent 45%),
                     radial-gradient(circle at ${90 - b * 60}% ${80 - a * 30}%, #ff4d6daa, transparent 40%)`}} />
    );
  }
  if (kind === 'glitch') {
    const r = seeded(Math.floor(frame / 2) + seed);
    const on = r() < 0.35 * intensity;
    if (!on) return null;
    return (
      <AbsoluteFill>
        {Array.from({length: 6}, (_, i) => (
          <div key={i} style={{position: 'absolute', left: 0, right: 0, top: `${r() * 100}%`, height: `${r() * 4 + 0.5}%`,
            background: i % 2 ? 'rgba(255,0,80,.35)' : 'rgba(0,220,255,.35)', transform: `translateX(${(r() - 0.5) * 80}px)`, mixBlendMode: 'screen'}} />
        ))}
      </AbsoluteFill>
    );
  }
  if (kind === 'lights') {
    // Warm string lights along the top edge (Christmas pack).
    return (
      <AbsoluteFill>
        {Array.from({length: 14}, (_, i) => {
          const x = (i + 0.5) / 14, y = 0.03 + Math.sin(x * Math.PI) * 0.05;
          const tw = 0.6 + 0.4 * Math.sin(t * 3 + i * 1.7);
          const c = ['#ff5a5a', '#ffd25a', '#6cff9a', '#5ab4ff'][i % 4];
          return <div key={i} style={{position: 'absolute', left: x * W, top: y * H, width: 18, height: 26, borderRadius: '50%',
            background: c, opacity: tw * intensity, boxShadow: `0 0 ${30 * tw}px ${12 * tw}px ${c}88`}} />;
        })}
      </AbsoluteFill>
    );
  }
  // particles | snow | sprites: seeded drifting points, deterministic per frame
  const r = seeded(seed);
  return (
    <AbsoluteFill style={{mixBlendMode: kind === 'snow' ? 'normal' : 'screen'}}>
      {Array.from({length: count}, (_, i) => {
        const x0 = r(), y0 = r(), sp = 0.04 + r() * 0.12, sz = (kind === 'snow' ? 4 : 2) + r() * (kind === 'sprites' ? 40 : 8);
        const life = (t * sp + y0) % 1;
        const y = kind === 'snow' ? life : 1 - life;
        const x = x0 + Math.sin(t * (0.5 + r()) + i) * 0.02;
        const o = Math.sin(life * Math.PI) * intensity;
        const style: React.CSSProperties = {position: 'absolute', left: x * W, top: y * H, width: sz, height: sz, opacity: o};
        if (kind === 'sprites' && sprites.length) return <Img key={i} src={staticFile(sprites[i % sprites.length])} style={{...style, width: sz * 2, height: 'auto', transform: `rotate(${(frame + i * 40) % 360}deg)`}} />;
        return <div key={i} style={{...style, borderRadius: '50%', background: kind === 'snow' ? '#fff' : color,
          boxShadow: kind === 'snow' ? undefined : `0 0 ${sz * 3}px ${color}`}} />;
      })}
    </AbsoluteFill>
  );
};
