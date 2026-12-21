import {groupPhrases} from '../primitives/WordTimeline';
import {keyword, merge, palette, photoBackgrounds, scenes} from './helpers';
import type {Preset} from './types';

/** Hook in 3D text, stats as infographics, a glass CTA. Three primitives at once. */
export const aiAdReelsPro: Preset = {
  id: 'ai-ad-reels-pro', label: 'AI Ad Reels Pro',
  primitives: ['Text3D(static)', 'Infographic', 'GlassRibbon', 'Caption', 'Overlay'],
  aspectRatios: ['9x16', '1x1', '16x9', '4x3'], needs: [], status: 'ready',
  defaults: {hookSeconds: 2.6, ctaSeconds: 3},
  build: (ctx, params) => {
    const p = merge(aiAdReelsPro.defaults, params);
    const pal = palette(ctx, {accent: '#7cf9ff', side: '#3a5bff', ...params});
    const {out, f, end, add, sfx} = scenes('ai-ad-reels-pro', ctx);
    const total = end / ctx.fps;
    photoBackgrounds(ctx, add, f, 0.35);
    if (!ctx.photos.length) add('background', 0, 0, end, {dim: ctx.hasSubject ? 0.2 : 0.35, color: '#0b0d18'}, 'bg');
    if (ctx.hasSubject) add('cutout', 15, 0, end, {}, 'subject');
    add('overlay', 2, 0, end, {kind: 'light-leak', color: pal.accent, intensity: 0.3}, 'leak');
    const hook = ctx.title ?? ctx.lines[0] ?? (ctx.words.length ? keyword(groupPhrases(ctx.words, 6, 0.6)[0]) : 'NEW');
    add('text3d', 20, 0, f(p.hookSeconds), {mode: 'static', text: hook.replace(/\s+/g, '\n'), x: 0.5, y: 0.3, size: 1.6, color: pal.text, side: pal.side}, 'hook');
    add('overlay', 40, 0, 12, {kind: 'flash', intensity: 0.8}, 'flash-in');
    sfx('impact', 0.05, 0.5);
    // Stats only from the manifest's data: never invent numbers for an ad.
    const data = ctx.data;
    const statsAt = p.hookSeconds, statsEnd = Math.max(statsAt + 2.5, total - p.ctaSeconds);
    if (data.length) add('infographic', 30, f(statsAt), f(statsEnd), {type: data.length > 3 ? 'bar' : 'counter', items: data, x: 0.5, y: 0.34, width: 0.88, accent: pal.accent}, 'stats');
    sfx('riser', statsAt - 0.2, 0.3);
    for (const s of groupPhrases(ctx.words, 3)) add('caption', 35, f(s.start), f(s.end + 0.25), {variant: 'bounce', words: s.words, x: 0.5, y: 0.8, size: 0.07, color: '#fff', accent: pal.accent, font: 'display'});
    add('ribbon', 45, f(statsEnd), end, {title: ctx.cta ?? 'Try it free today', subtitle: ctx.subtitle ?? 'Link in bio', kind: 'cta', side: 'center', y: 0.56, width: 0.84, accent: pal.accent}, 'cta');
    sfx('ding', statsEnd, 0.4);
    add('overlay', 50, 0, end, {kind: 'grain', intensity: 0.6}, 'grain');
    return out;
  },
};
