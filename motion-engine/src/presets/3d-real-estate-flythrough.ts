import {merge, palette, scenes} from './helpers';
import type {Preset} from './types';

/** The camera flies through 3D words with the property photos as planes behind them, then a price/specs card. */
export const realEstateFlythrough: Preset = {
  id: '3d-real-estate-flythrough', label: '3D Real Estate (camera flies through words)',
  primitives: ['Text3D(flythrough)', 'Infographic(counter|icon-reveal)', 'ImageLayer'],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'], needs: ['photos'], status: 'ready',
  defaults: {specsSeconds: 3.5, sfx: true},
  build: (ctx, params) => {
    const p = merge(realEstateFlythrough.defaults, params);
    const pal = palette(ctx, {accent: '#e9c46a', ...params});
    const {out, f, end, add, sfx} = scenes('3d-real-estate-flythrough', ctx);
    const total = end / ctx.fps;
    const specsAt = Math.max(total * 0.55, total - p.specsSeconds);
    // Words: VO keywords if there is speech, else the script lines / title split into beats.
    let words = ctx.words.filter((w) => w.word.replace(/\W/g, '').length > 3);
    if (!words.length) {
      const src = (ctx.lines.length ? ctx.lines : [ctx.title ?? 'Your new home']).join(' ').split(/\s+/);
      const step = specsAt / Math.max(1, src.length);
      words = src.map((w, i) => ({word: w, start: i * step, end: (i + 1) * step}));
    }
    words = words.filter((w) => w.start < specsAt);
    add('background', 0, 0, end, {color: '#06070b'}, 'bg');
    add('text3d', 10, 0, f(specsAt) + 8, {mode: 'flythrough', words, photos: ctx.photos, color: pal.text, side: pal.side, size: 1.6}, 'fly');
    words.forEach((w) => sfx('whoosh', w.start - 0.05, 0.2));
    if (ctx.photos.length) add('background', 1, f(specsAt), end, {image: ctx.photos[ctx.photos.length - 1], dim: 0.45}, 'specs-bg');
    const data = ctx.data.length ? ctx.data : [{label: 'Beds', value: 3, icon: 'bed'}, {label: 'Baths', value: 2, icon: 'bath'}, {label: 'sq ft', value: 1850, icon: 'area'}];
    const price = data.find((d) => /price/i.test(d.label));
    const specs = data.filter((d) => d !== price);
    if (price) add('infographic', 20, f(specsAt), end, {type: 'counter', items: [price], x: 0.5, y: 0.32, width: 0.8, accent: pal.accent, panel: false}, 'price');
    add('infographic', 21, f(specsAt) + 10, end, {type: 'icon-reveal', items: specs, title: ctx.title, x: 0.5, y: 0.62, width: 0.88, accent: pal.accent}, 'specs');
    sfx('impact', specsAt, 0.4);
    return out;
  },
};
