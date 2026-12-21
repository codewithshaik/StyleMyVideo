import React from 'react';
import {interpolate, spring, useCurrentFrame, useVideoConfig, Easing} from 'remotion';
import type {WordStamp} from '../scene-graph/types';
import {useWordTimeline} from './WordTimeline';
import {fontFor} from './fonts';
import {fitText} from '@remotion/layout-utils';

export type CaptionVariant = 'bounce' | 'glow' | 'tracked' | 'ribbon' | 'ring' | 'blur-rise';

export type CaptionProps = {
  variant: CaptionVariant;
  /** Words of this caption, absolute seconds. If omitted, `text` is shown statically. */
  words?: WordStamp[];
  text?: string;
  /** Centre of the caption, normalised 0..1. */
  x?: number;
  y?: number;
  /** Font size as a fraction of the frame's shorter side. */
  size?: number;
  color?: string;
  accent?: string;
  font?: string;
  uppercase?: boolean;
  /** Max line width as a fraction of frame width. */
  maxWidth?: number;
  opacity?: number;
  /** Bounce stiffness; real-estate presets use a softer curve. */
  stiffness?: number;
  /** Shrink the size so the longest word fits (default true). */
  fit?: boolean;
  /** Pixel basis for `size` (default: the frame's shorter side). */
  basis?: number;
};

/** One caption component; `variant` only changes the motion curve and finish. */
export const Caption: React.FC<CaptionProps> = (p) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const {time} = useWordTimeline();
  const {variant, x = 0.5, y = 0.5, size = 0.12, color = '#ffffff', accent = '#ffd400',
    uppercase = true, maxWidth = 0.9, opacity = 1, stiffness = 220} = p;
  const words: WordStamp[] = p.words?.length ? p.words
    : (p.text ?? '').split(/\s+/).filter(Boolean).map((word) => ({word, start: -1, end: -1}));
  const fam = fontFor(p.font);
  let fontSize = (p.basis ?? Math.min(width, height)) * size;
  if (p.fit !== false && variant !== 'ring' && words.length) {
    // Keep the longest word on one line inside maxWidth.
    const longest = words.reduce((a, w) => (w.word.length > a.length ? w.word : a), '');
    const shown = uppercase ? longest.toUpperCase() : longest;
    const fitted = fitText({text: shown, withinWidth: width * maxWidth * 0.96, fontFamily: fam}).fontSize;
    fontSize = Math.min(fontSize, fitted);
  }
  const sceneIn = spring({frame, fps, config: {damping: 14, stiffness}});

  const base: React.CSSProperties = {
    position: 'absolute', left: `${x * 100}%`, top: `${y * 100}%`,
    transform: 'translate(-50%, -50%)', width: maxWidth * width, textAlign: 'center',
    fontFamily: fam, fontSize, lineHeight: 1.02, color, opacity,
    textTransform: uppercase ? 'uppercase' : 'none', display: 'flex', flexWrap: 'wrap',
    justifyContent: 'center', alignItems: 'center', columnGap: fontSize * (variant === 'bounce' ? 0.34 : 0.25),
  };

  if (variant === 'ring') {
    const r = Math.min(width, height) * 0.32;
    const label = words.map((w) => w.word).join(' • ') + ' • ';
    const rot = interpolate(frame, [0, fps * 10], [0, 360]);
    return (
      <svg width={width} height={height} style={{position: 'absolute', inset: 0, opacity: opacity * sceneIn}}>
        <defs><path id="ring" d={`M ${x * width - r},${y * height} a ${r},${r} 0 1,1 ${2 * r},0 a ${r},${r} 0 1,1 ${-2 * r},0`} /></defs>
        <g transform={`rotate(${rot} ${x * width} ${y * height})`}>
          <text fill={color} fontFamily={fam} fontSize={fontSize * 0.45} letterSpacing={fontSize * 0.08}
            style={{textTransform: uppercase ? 'uppercase' : 'none'}}>
            <textPath href="#ring">{label.repeat(2)}</textPath>
          </text>
        </g>
      </svg>
    );
  }

  const wordEls = words.map((w, i) => {
    const timed = w.start >= 0;
    const local = timed ? Math.max(0, (time - w.start) * fps) : frame - i * (variant === 'blur-rise' ? Math.round(fps * 0.07) : 2);
    const shown = !timed || time >= w.start - 0.03;
    const active = timed && time >= w.start && time < w.end + 0.12;
    const s = spring({frame: local, fps, config: {damping: variant === 'bounce' ? 9 : 16, stiffness}});
    const style: React.CSSProperties = {display: 'inline-block', opacity: shown ? 1 : 0,
      color: active ? accent : color, whiteSpace: 'nowrap'};
    if (variant === 'bounce') {
      style.transform = `translateY(${(1 - s) * fontSize * 0.45}px) scale(${0.55 + 0.45 * Math.min(s, 1.08)})`;
      style.transformOrigin = '50% 80%';
    } else if (variant === 'glow') {
      const g = active ? fontSize * 0.35 : fontSize * 0.12;
      style.textShadow = `0 0 ${g}px ${accent}, 0 0 ${g * 2}px ${accent}`;
      style.color = color;
      style.opacity = shown ? interpolate(s, [0, 1], [0.2, 1]) : 0;
    } else if (variant === 'blur-rise') {
      // Motion Design rules: each word fades up from blurred to sharp with a small rise, no bounce or scale pop,
      // ~0.07 s stagger, and a soft gradient on the lower half of the letters.
      const t = interpolate(local, [0, fps * 0.45], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
      style.opacity = shown ? t : 0;
      style.filter = `blur(${(1 - t) * fontSize * 0.12}px)`;
      style.transform = `translateY(${(1 - t) * fontSize * 0.22}px)`;
      style.backgroundImage = `linear-gradient(180deg, ${active ? accent : color} 52%, ${active ? accent : color}99 100%)`;
      style.WebkitBackgroundClip = 'text'; style.backgroundClip = 'text'; style.color = 'transparent';
    } else if (variant === 'tracked') {
      style.letterSpacing = interpolate(s, [0, 1], [-0.08, 0.04]) * fontSize;
      style.opacity = shown ? s : 0;
      style.filter = `blur(${(1 - s) * 8}px)`;
    }
    return <span key={i} style={style}>{w.word}</span>;
  });

  if (variant === 'ribbon') {
    const wipe = interpolate(sceneIn, [0, 1], [0, 100]);
    return (
      <div style={{...base, width: 'auto', maxWidth: maxWidth * width, padding: `${fontSize * 0.18}px ${fontSize * 0.45}px`,
        background: accent, color: '#111', clipPath: `inset(0 ${100 - wipe}% 0 0)`}}>
        {wordEls.map((el) => React.cloneElement(el, {style: {...el.props.style, color: '#111'}}))}
      </div>
    );
  }
  const scale = variant === 'bounce' || variant === 'blur-rise' ? 1 : interpolate(sceneIn, [0, 1], [0.94, 1]);
  return <div style={{...base, transform: `translate(-50%, -50%) scale(${scale})`}}>{wordEls}</div>;
};
