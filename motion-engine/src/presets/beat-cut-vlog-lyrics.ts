import {planShots} from '../primitives/BeatCut';
import {heldPhrases, merge, palette, scenes} from './helpers';
import type {Preset} from './types';

/** Clips cut on the beat, captions synced to lyric timestamps (LRC / timed words) instead of Whisper. */
export const beatCutVlogLyrics: Preset = {
  id: 'beat-cut-vlog-lyrics', label: 'Beat Cut Vlog + Lyric Captions',
  primitives: ['BeatCut', 'Caption(bounce)', 'Overlay'],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'], needs: ['clips', 'music'], status: 'ready',
  defaults: {minShot: 0.9, maxShot: 2.6, pulse: 0.045, y: 0.5, size: 0.14, cutSfx: true},
  build: (ctx, params) => {
    const p = merge(beatCutVlogLyrics.defaults, params);
    const pal = palette(ctx, params);
    const {out, f, end, add, sfx} = scenes('beat-cut-vlog-lyrics', ctx);
    const clips = ctx.clips.length ? ctx.clips : ctx.photos.map((src) => ({src, kind: 'image' as const}));
    const grid = ctx.downbeats.length >= 4 && p.onDownbeats ? ctx.downbeats : ctx.beats;
    const shots = planShots(grid, end / ctx.fps, clips, p.minShot, p.maxShot);
    add('beatcut', 0, 0, end, {clips, shots, pulse: p.pulse}, 'cuts');
    // Sound on the cut, to the millisecond: a soft tick on each cut, a low hit on downbeat cuts, and
    // a riser that ends exactly on the first downbeat after 4 s (the "drop").
    if (p.cutSfx) {
      const down = new Set(ctx.downbeats.map((d) => d.toFixed(3)));
      for (const s of shots.slice(1)) sfx(down.has(s.start.toFixed(3)) ? 'impact' : 'pop', s.start, down.has(s.start.toFixed(3)) ? 0.3 : 0.16);
      const drop = ctx.downbeats.find((d) => d >= 4);
      if (drop) sfx('riser', drop, 0.22);
    }
    for (const ph of heldPhrases(ctx, 2, f)) add('caption', 30, ph.startFrame, ph.endFrame, {variant: 'bounce', words: ph.words, x: 0.5,
      y: p.y, size: p.size, color: '#fff', accent: pal.accent, font: 'display', uppercase: true, maxWidth: 0.9}, `lyric-${ph.index}`);
    add('overlay', 40, 0, end, {kind: 'grain', intensity: 0.5}, 'grain');
    return out;
  },
};
