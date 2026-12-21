import React from 'react';
import {Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';

export type StickerMotion = 'pop' | 'wiggle' | 'spin' | 'bounce' | 'slam' | 'float';
export const STICKER_MOTIONS: StickerMotion[] = ['pop', 'wiggle', 'spin', 'bounce', 'slam', 'float'];

/** Meme / emoji sticker: any PNG (e.g. Kenney emotes, CC0) or an emoji character, with a reaction motion. */
export const Sticker: React.FC<{src?: string; emoji?: string; motion?: StickerMotion; x?: number; y?: number; size?: number}> = ({src, emoji, motion = 'pop', x = 0.75, y = 0.3, size = 0.22}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const px = Math.min(width, height) * size;
  const s = spring({frame, fps, config: motion === 'slam' ? {damping: 8, stiffness: 300, mass: 0.6} : {damping: 10, stiffness: 180}});
  let transform = '';
  if (motion === 'pop') transform = `scale(${s})`;
  else if (motion === 'wiggle') transform = `scale(${s}) rotate(${Math.sin(frame / 2.5) * 12}deg)`;
  else if (motion === 'spin') transform = `scale(${s}) rotate(${interpolate(s, [0, 1], [-360, 0])}deg)`;
  else if (motion === 'bounce') transform = `translateY(${-Math.abs(Math.sin(frame / 5)) * px * 0.25}px) scale(${s})`;
  else if (motion === 'slam') transform = `scale(${interpolate(s, [0, 1], [3, 1])})`;
  else transform = `translateY(${Math.sin(frame / 12) * px * 0.08}px) scale(${s})`;
  const style: React.CSSProperties = {position: 'absolute', left: x * width - px / 2, top: y * height - px / 2, width: px, height: px,
    transform, filter: 'drop-shadow(0 8px 16px rgba(0,0,0,.35))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: px * 0.85,
    opacity: motion === 'slam' ? Math.min(1, frame / 3) : 1};
  return src ? <Img src={staticFile(src)} style={{...style, objectFit: 'contain'}} /> : <div style={style}>{emoji ?? '🔥'}</div>;
};
