import React from 'react';
import {interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {fontFor} from './fonts';
import {Icon} from './icons';

export type InfoItem = {label: string; value?: number; icon?: string; prefix?: string; suffix?: string; decimals?: number};
export type InfographicProps = {
  type: 'counter' | 'bar' | 'icon-reveal';
  items: InfoItem[];
  title?: string;
  x?: number; y?: number; width?: number;
  color?: string; accent?: string; panel?: boolean;
  /** frames between items */
  stagger?: number;
};

const fmt = (v: number, d = 0) => v.toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d});

/** Number / bar / icon animations keyed to the frame with spring() and interpolate(). */
export const Infographic: React.FC<InfographicProps> = ({type, items, title, x = 0.5, y = 0.5, width = 0.84, color = '#fff', accent = '#ffd400', panel = true, stagger = 6}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const min = Math.min(W, H);
  const w = width * W;
  const pop = (i: number) => spring({frame: frame - i * stagger, fps, config: {damping: 15, stiffness: 160}});
  const box: React.CSSProperties = {position: 'absolute', left: x * W - w / 2, top: y * H, transform: 'translateY(-50%)', width: w,
    fontFamily: fontFor('sans'), color, padding: panel ? min * 0.04 : 0, borderRadius: min * 0.03,
    background: panel ? 'rgba(10,12,18,.55)' : 'transparent', backdropFilter: panel ? 'blur(16px)' : undefined,
    border: panel ? '1px solid rgba(255,255,255,.18)' : undefined, opacity: pop(0)};
  const head = title ? <div style={{fontWeight: 800, fontSize: min * 0.045, marginBottom: min * 0.025, letterSpacing: '.02em'}}>{title}</div> : null;

  if (type === 'counter') {
    return (
      <div style={{...box, display: 'grid', gridTemplateColumns: `repeat(${Math.min(items.length, 3)}, 1fr)`, gap: min * 0.03, textAlign: 'center'}}>
        {head ? <div style={{gridColumn: '1 / -1'}}>{head}</div> : null}
        {items.map((it, i) => {
          const s = pop(i);
          const v = interpolate(frame - i * stagger, [0, fps * 1.4], [0, it.value ?? 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: (t) => 1 - Math.pow(1 - t, 3)});
          return (
            <div key={i} style={{transform: `translateY(${(1 - s) * 30}px)`, opacity: s}}>
              <div style={{fontFamily: fontFor('display'), fontSize: min * (items.length > 2 ? 0.085 : 0.12), color: accent, lineHeight: 1}}>
                {it.prefix ?? ''}{fmt(v, it.decimals)}{it.suffix ?? ''}
              </div>
              <div style={{fontWeight: 600, fontSize: min * 0.032, opacity: 0.85, marginTop: min * 0.01}}>{it.label}</div>
            </div>
          );
        })}
      </div>
    );
  }
  if (type === 'bar') {
    const max = Math.max(...items.map((i) => i.value ?? 0), 1);
    return (
      <div style={box}>
        {head}
        {items.map((it, i) => {
          const s = pop(i);
          return (
            <div key={i} style={{marginBottom: min * 0.022}}>
              <div style={{display: 'flex', justifyContent: 'space-between', fontWeight: 600, fontSize: min * 0.032, marginBottom: min * 0.008}}>
                <span>{it.label}</span><span style={{color: accent}}>{it.prefix ?? ''}{fmt((it.value ?? 0) * s, it.decimals)}{it.suffix ?? ''}</span>
              </div>
              <div style={{height: min * 0.028, borderRadius: 99, background: 'rgba(255,255,255,.14)', overflow: 'hidden'}}>
                <div style={{height: '100%', width: `${((it.value ?? 0) / max) * 100 * s}%`, borderRadius: 99, background: `linear-gradient(90deg, ${accent}, #fff6)`}} />
              </div>
            </div>
          );
        })}
      </div>
    );
  }
  return (
    <div style={{...box, display: 'grid', gridTemplateColumns: `repeat(${Math.min(items.length, 4)}, 1fr)`, gap: min * 0.025, textAlign: 'center'}}>
      {head ? <div style={{gridColumn: '1 / -1'}}>{head}</div> : null}
      {items.map((it, i) => {
        const s = pop(i);
        return (
          <div key={i} style={{transform: `scale(${0.6 + 0.4 * s})`, opacity: s}}>
            <div style={{display: 'inline-flex', padding: min * 0.02, borderRadius: '50%', background: 'rgba(255,255,255,.1)', color: accent}}>
              <Icon name={it.icon ?? 'star'} size={min * 0.075} draw={s} />
            </div>
            <div style={{fontWeight: 700, fontSize: min * 0.034, marginTop: min * 0.012}}>{it.value !== undefined ? `${it.prefix ?? ''}${fmt(it.value, it.decimals)}${it.suffix ?? ''} ` : ''}{it.label}</div>
          </div>
        );
      })}
    </div>
  );
};
