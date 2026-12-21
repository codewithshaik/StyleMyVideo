import {heldPhrases, merge, palette, scenes} from './helpers';
import type {Preset} from './types';

/** Talking head with a frosted-glass lower third anchored to the chest and tracked captions. */
export const ribbonTalkingHead: Preset = {
  id: 'ribbon-talking-head', label: 'Ribbon Talking Head',
  primitives: ['SubjectLayer', 'GlassRibbon', 'Caption(tracked)'],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'], needs: ['video', 'speech'], status: 'ready',
  defaults: {name: null, role: null, nameSeconds: 4, captionY: 0.84},
  build: (ctx, params) => {
    const p = merge(ribbonTalkingHead.defaults, params);
    const pal = palette(ctx, params);
    const {out, f, end, add, sfx} = scenes('ribbon-talking-head', ctx);
    add('background', 0, 0, end, {dim: 0.05}, 'bg');
    if (ctx.hasSubject) add('cutout', 20, 0, end, {shadow: false}, 'subject');
    const name = (p.name as string) ?? ctx.title ?? 'Your Name';
    const role = (p.role as string) ?? ctx.subtitle ?? '';
    add('ribbon', 25, f(0.4), f(0.4 + p.nameSeconds), {title: name, subtitle: role, anchor: 'chest', chestOffset: 0.3, x: 0.06, width: 0.72, accent: pal.accent, outAt: 12}, 'name');
    sfx('whoosh', 0.35, 0.3);
    for (const ph of heldPhrases(ctx, 4, f)) {
      add('caption', 30, ph.startFrame, ph.endFrame, {variant: 'blur-rise', words: ph.words, x: 0.5, y: p.captionY, size: 0.058, color: '#fff',
        accent: pal.accent, font: 'sans', uppercase: false, maxWidth: 0.86, fit: false}, `cap-${ph.index}`);
    }
    if (ctx.cta) { add('ribbon', 26, end - f(3), end, {title: ctx.cta, kind: 'cta', side: 'center', y: 0.62, width: 0.8, accent: pal.accent}, 'cta'); sfx('ding', end / ctx.fps - 3, 0.4); }
    return out;
  },
};
