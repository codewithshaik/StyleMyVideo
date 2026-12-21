import {heldPhrases, merge, palette, scenes} from './helpers';
import type {Preset} from './types';

/** 16:9 podcast clip: cuts to whoever is talking (per-speaker audio energy), editorial name tags, tracked captions. */
export const podcastEditorial: Preset = {
  id: 'podcast-editorial-16x9', label: 'Podcast Editorial Clips 16:9',
  primitives: ['SubjectLayer(multi-speaker)', 'Caption(tracked)', 'GlassRibbon'],
  aspectRatios: ['16x9', '9x16'], needs: ['speakers', 'speech'], status: 'ready',
  defaults: {names: {}, captionY: 0.86},
  build: (ctx, params) => {
    const p = merge(podcastEditorial.defaults, params);
    const pal = palette(ctx, {accent: '#ff5c39', ...params});
    const {out, f, end, add, sfx} = scenes('podcast-editorial-16x9', ctx);
    const turns = ctx.turns.length ? ctx.turns : [{speaker: ctx.speakers[0] ?? 'main', start: 0, end: end / ctx.fps}];
    turns.forEach((t, i) => {
      const s = f(t.start), e = i + 1 < turns.length ? f(turns[i + 1].start) : end;
      add('background', 0, s, e, {speaker: t.speaker, dim: 0.35}, `bg-${i}`);
      add('cutout', 20, s, e, {speaker: t.speaker}, `cut-${i}`);
      const name = (p.names as Record<string, string>)[t.speaker] ?? t.speaker;
      add('ribbon', 25, s + 4, Math.min(e, s + f(3)), {title: name, x: 0.05, y: 0.08, width: 0.32, accent: pal.accent, outAt: 10, kind: 'tag'}, `tag-${i}`);
      if (i) sfx('whoosh', t.start - 0.1, 0.2);
    });
    add('overlay', 22, 0, end, {kind: 'vignette', intensity: 0.7}, 'vig');
    for (const ph of heldPhrases(ctx, 5, f)) add('caption', 30, ph.startFrame, ph.endFrame, {variant: 'blur-rise', words: ph.words, x: 0.5,
      y: p.captionY, size: 0.06, color: '#fff', accent: pal.accent, font: 'sans', uppercase: false, maxWidth: 0.8, fit: false}, `cap-${ph.index}`);
    return out;
  },
};
