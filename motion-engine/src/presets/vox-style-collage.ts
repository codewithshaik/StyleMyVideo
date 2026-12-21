import {groupPhrases} from '../primitives/WordTimeline';
import {merge, scenes} from './helpers';
import type {Preset} from './types';
import type {CollageItem} from '../primitives/CollagePaper';

/** Archival photos land on paper as torn cutouts, one per beat of the script, with marker-highlight captions. */
export const voxStyleCollage: Preset = {
  id: 'vox-style-collage', label: 'Vox Style Collage Documentary',
  primitives: ['CollagePaper', 'MarkerText', 'Caption'],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'], needs: ['photos'], status: 'ready',
  defaults: {pack: 'newsprint', perSection: 2},
  build: (ctx, params) => {
    const p = merge(voxStyleCollage.defaults, params);
    const {out, f, end, add, sfx} = scenes('vox-style-collage', ctx);
    // Sections: sentences of the VO, or script lines spread evenly.
    let sections = groupPhrases(ctx.words, 9, 0.6).map((s) => ({text: s.text, start: s.start, end: s.end}));
    if (!sections.length) {
      const lines = ctx.lines.length ? ctx.lines : [ctx.title ?? ''];
      const per = end / ctx.fps / lines.length;
      sections = lines.map((t, i) => ({text: t, start: i * per, end: (i + 1) * per}));
    }
    const layouts = [[0.4, 0.3, 0.7, -5], [0.6, 0.52, 0.64, 4], [0.45, 0.26, 0.66, 3], [0.58, 0.5, 0.7, -4]];
    let photo = 0;
    sections.forEach((s, i) => {
      const start = f(s.start), stop = sections[i + 1] ? f(sections[i + 1].start) : end;
      const items: CollageItem[] = [];
      for (let k = 0; k < p.perSection && ctx.photos.length; k++) {
        const [x, y, w, rot] = layouts[(i * 2 + k) % layouts.length];
        items.push({src: ctx.photos[photo++ % ctx.photos.length], x, y, w, rot, at: k * 10, torn: true});
        sfx(k ? 'shutter' : 'whoosh', s.start + k * 0.33, 0.25);
      }
      add('collage', 0, start, stop, {pack: p.pack, items, marker: s.text, markerY: 0.8, markerSize: 0.065}, `section-${i}`);
    });
    add('overlay', 50, 0, end, {kind: 'grain', intensity: 0.8}, 'grain');
    return out;
  },
};
