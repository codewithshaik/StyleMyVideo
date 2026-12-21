import React from 'react';
import {interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {fontFor} from './fonts';

export type GlassRibbonProps = {
  title: string; subtitle?: string;
  /** Anchor point (normalised). The ribbon's left edge sits at x for side=left. */
  x?: number; y?: number; width?: number;
  side?: 'left' | 'right' | 'center';
  accent?: string; tint?: string; blur?: number;
  /** Frames before the scene ends to slide out (0 = stays). */
  outAt?: number;
  kind?: 'lower-third' | 'cta' | 'tag';
};

/** Frosted-glass bar (CSS backdrop-filter) used for lower thirds, tags and CTAs. */
export const GlassRibbon: React.FC<GlassRibbonProps> = ({title, subtitle, x = 0.06, y = 0.72, width = 0.7, side = 'left',
  accent = '#ffd400', tint = 'rgba(255,255,255,.14)', blur = 22, outAt = 0, kind = 'lower-third'}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H, durationInFrames} = useVideoConfig();
  const min = Math.min(W, H);
  const inS = spring({frame, fps, config: {damping: 16, stiffness: 170}});
  const outS = outAt ? spring({frame: frame - (durationInFrames - outAt), fps, config: {damping: 20}}) : 0;
  const reveal = inS - outS;
  const w = width * W;
  const left = side === 'left' ? x * W : side === 'right' ? W - x * W - w : (W - w) / 2;
  const sheen = interpolate(frame, [0, fps * 1.2], [-40, 140], {extrapolateRight: 'clamp'});
  const big = kind === 'cta';
  return (
    <div style={{position: 'absolute', left, top: y * H, width: w, transform: `translateX(${(1 - inS) * (side === 'right' ? 60 : -60)}px)`,
      opacity: reveal, clipPath: `inset(0 ${(1 - reveal) * 100}% 0 0 round ${min * 0.025}px)`}}>
      <div style={{position: 'relative', overflow: 'hidden', borderRadius: min * 0.025, background: `linear-gradient(135deg, ${tint}, rgba(255,255,255,.05))`,
        backdropFilter: `blur(${blur}px) saturate(1.4)`, WebkitBackdropFilter: `blur(${blur}px) saturate(1.4)`,
        border: '1.5px solid rgba(255,255,255,.35)', boxShadow: '0 18px 40px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.5)',
        padding: `${min * (big ? 0.035 : 0.022)}px ${min * 0.04}px`, display: 'flex', alignItems: 'center', gap: min * 0.03,
        justifyContent: big ? 'center' : 'flex-start'}}>
        {!big ? <div style={{width: min * 0.012, alignSelf: 'stretch', borderRadius: 99, background: accent}} /> : null}
        <div style={{textAlign: big ? 'center' : 'left'}}>
          <div style={{fontFamily: fontFor('sans'), fontWeight: 800, fontSize: min * (big ? 0.07 : 0.05), color: '#fff', lineHeight: 1.1,
            textShadow: '0 2px 12px rgba(0,0,0,.35)'}}>{title}</div>
          {subtitle ? <div style={{fontFamily: fontFor('sans'), fontWeight: 600, fontSize: min * 0.032, color: big ? accent : 'rgba(255,255,255,.82)', marginTop: min * 0.008}}>{subtitle}</div> : null}
        </div>
        <div style={{position: 'absolute', inset: 0, background: `linear-gradient(105deg, transparent ${sheen - 20}%, rgba(255,255,255,.35) ${sheen}%, transparent ${sheen + 20}%)`, mixBlendMode: 'overlay'}} />
      </div>
    </div>
  );
};
