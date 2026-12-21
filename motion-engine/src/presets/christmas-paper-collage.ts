import {groupPhrases} from '../primitives/WordTimeline';
import {merge, scenes} from './helpers';
import type {Preset} from './types';
import type {CollageItem} from '../primitives/CollagePaper';

/** The collage style with the Christmas pack: warm paper, string lights, snow, a 3D (or ring) title. */
export const christmasPaperCollage: Preset = {
  id: 'christmas-paper-collage', label: 'Christmas Paper-Collage Film',
  primitives: ['CollagePaper(christmas)', 'Text3D|Caption(ring)', 'Overlay(snow, lights)'],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'], needs: ['photos'], status: 'ready',
  defaults: {title: 'Merry Christmas', titleMode: '3d', titleSeconds: 3},
  build: (ctx, params) => {
    const p = merge(christmasPaperCollage.defaults, params);
    const {out, f, end, add, sfx} = scenes('christmas-paper-collage', ctx);
    const title = (params.title as string) ?? ctx.title ?? p.title;
    const tEnd = f(p.titleSeconds);
    add('collage', 0, 0, tEnd, {pack: 'christmas', items: []}, 'title-paper');
    if (p.titleMode === '3d') add('text3d', 10, 0, tEnd, {mode: 'static', text: title.replace(/\s+/g, '\n'), x: 0.5, y: 0.45, size: 1.5, color: '#fff8e7', side: '#b3202b'}, 'title');
    else add('text', 10, 0, tEnd, {variant: 'ring', text: title, x: 0.5, y: 0.45, size: 0.18, color: '#b3202b'}, 'title');
    sfx('ding', 0.2, 0.4);
    const lines = ctx.lines.length ? ctx.lines : groupPhrases(ctx.words, 8, 0.6).map((s) => s.text);
    const n = Math.max(1, Math.ceil(ctx.photos.length / 2));
    const per = (end - tEnd) / n;
    for (let i = 0; i < n; i++) {
      const items: CollageItem[] = [ctx.photos[i * 2], ctx.photos[i * 2 + 1]].filter(Boolean).map((src, k) => ({src, x: k ? 0.66 : 0.34,
        y: k ? 0.4 : 0.22, w: 0.48, rot: k ? 5 : -5, at: k * 10, torn: true}));
      add('collage', 0, tEnd + Math.round(i * per), tEnd + Math.round((i + 1) * per), {pack: 'christmas', items, marker: lines[i] ?? undefined, markerY: 0.82}, `page-${i}`);
      sfx('whoosh', (tEnd + i * per) / ctx.fps, 0.25);
    }
    add('overlay', 40, 0, end, {kind: 'lights', intensity: 0.9}, 'lights');
    add('overlay', 41, 0, end, {kind: 'snow', count: 90, intensity: 0.9}, 'snow');
    add('overlay', 42, 0, end, {kind: 'grain', intensity: 0.6}, 'grain');
    return out;
  },
};
