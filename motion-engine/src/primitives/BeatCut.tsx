import React from 'react';
import {AbsoluteFill, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig, Img} from 'remotion';

export type Clip = {src: string; /** seconds into the source */ in?: number; kind?: 'video' | 'image'};
export type Shot = {clip: number; start: number; end: number; offset: number};

/**
 * Plan cut points on the beat grid: a cut lands on the beat nearest to each
 * desired cut, never closer than minShot. Pure, so the scene-graph builder and
 * tests share it. Times in seconds.
 */
export function planShots(beats: number[], duration: number, clips: Clip[], minShot = 0.9, maxShot = 3): Shot[] {
  const grid = beats.filter((b) => b > 0.05 && b < duration - 0.05);
  const cuts: number[] = [0];
  let last = 0;
  for (const b of grid) {
    if (b - last >= minShot) { cuts.push(b); last = b; }
  }
  // No usable beats: fall back to evenly spaced cuts.
  if (cuts.length === 1) for (let t = maxShot; t < duration - 0.3; t += maxShot) cuts.push(t);
  // Split shots longer than maxShot on the nearest beat inside them.
  const out: number[] = [];
  for (let i = 0; i < cuts.length; i++) {
    out.push(cuts[i]);
    const next = cuts[i + 1] ?? duration;
    if (next - cuts[i] > maxShot * 1.5) {
      const mid = grid.reduce((best, b) => (Math.abs(b - (cuts[i] + next) / 2) < Math.abs(best - (cuts[i] + next) / 2) ? b : best), (cuts[i] + next) / 2);
      if (mid - cuts[i] >= minShot && next - mid >= minShot) out.push(mid);
    }
  }
  const offsets = clips.map((c) => c.in ?? 0);
  return out.map((start, i) => {
    const clip = i % Math.max(1, clips.length);
    const end = out[i + 1] ?? duration;
    const offset = offsets[clip];
    offsets[clip] += end - start; // each revisit continues where that clip left off
    return {clip, start, end, offset};
  });
}

/** Punch-in on every beat: returns a scale multiplier for the current frame. */
export const beatPulse = (beats: number[], t: number, amount = 0.05, decay = 0.18) => {
  let prev = -1;
  for (const b of beats) { if (b <= t) prev = b; else break; }
  if (prev < 0) return 1;
  const k = Math.max(0, 1 - (t - prev) / decay);
  return 1 + amount * k * k;
};

export const BeatCut: React.FC<{clips: Clip[]; shots: Shot[]; beats?: number[]; pulse?: number; flash?: boolean}> = ({clips, shots, beats = [], pulse = 0.04, flash = true}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const scale = pulse ? beatPulse(beats, t, pulse) : 1;
  return (
    <AbsoluteFill style={{background: '#000'}}>
      {shots.map((s, i) => {
        const c = clips[s.clip];
        if (!c) return null;
        const from = Math.round(s.start * fps);
        const dur = Math.max(1, Math.round(s.end * fps) - from);
        const style: React.CSSProperties = {width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${scale})`};
        return (
          <Sequence key={i} from={from} durationInFrames={dur}>
            {c.kind === 'image' ? <Img src={staticFile(c.src)} style={style} />
              : <OffthreadVideo src={staticFile(c.src)} muted startFrom={Math.round(s.offset * fps)} style={style} />}
            {flash ? <FlashIn /> : null}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

const FlashIn: React.FC = () => {
  const f = useCurrentFrame();
  const o = Math.max(0, 0.55 - f * 0.18);
  return o > 0 ? <AbsoluteFill style={{background: '#fff', opacity: o, mixBlendMode: 'screen'}} /> : null;
};
