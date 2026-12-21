import {merge, scenes} from './helpers';
import type {Preset} from './types';
import {EFFECTS, effectScenes} from '../scene-graph/effects';

/**
 * Effect reel: the format of the one-prompt effect reels. Each segment types a slash command into a chat
 * composer (a tap on every key), dot-reveals the speaker with that effect applied and a two-line label
 * ("Glass graph / with one prompt"), and the reel ends on a "Comment WORD" grid of every effect with your
 * handle. Any effect in the catalogue can be a segment; every sound sits on its own picture event.
 */
/** Themes of the Effect Reel template (templates/effect-skills/template.json): which skills and end word. */
export const EFFECT_REEL_THEMES: Record<string, {skills: string[]; word: string}> = {
  'glass-ui': {skills: ['glass-graph', 'toggles', 'stat-cards', 'tier-list', 'split-headline'], word: '“STYLE”'},
  'screens-type': {skills: ['glass-widgets', 'led-words', 'match-cut', 'episode-timeline', 'spotlight-word'], word: '“EDIT”'},
  'depth-3d': {skills: ['carousel-ring', 'freeze-frame', 'text-behind', 'proof-cards-behind', 'color-grade-wipe', 'over-the-shoulder-zoom'], word: '“PROMPT”'},
};

export const effectReel: Preset = {
  id: 'effect-reel', label: 'Effect Reel (one prompt per effect)',
  primitives: ['SkillFx', 'Fx', 'SubjectLayer'],
  aspectRatios: ['9x16', '1x1'], needs: ['video', 'subject'], status: 'ready',
  defaults: {skills: ['glass-graph', 'toggles', 'stat-cards', 'tier-list', 'split-headline'], typing: true, label: true, sub: 'with one prompt',
    endSec: 2.6, word: '“STYLE”', cta: 'Comment', ctaSub: 'for every prompt', handle: '', accent: '#e0714f', sfx: true},
  build: (ctx, params) => {
    const theme = EFFECT_REEL_THEMES[String(params.theme ?? '')];
    const p = merge(effectReel.defaults, {...(theme ?? {}), ...params});
    const {out, f, end, add} = scenes('effect-reel', ctx);
    const total = ctx.durationInFrames / ctx.fps;
    const skills = (p.skills as string[]).filter((id) => EFFECTS[id] && EFFECTS[id].group !== 'grade');
    const endSec = Math.min(p.endSec, total * 0.3);
    const seg = (total - endSec) / Math.max(1, skills.length);
    const typeSec = p.typing ? Math.min(0.95, seg * 0.35) : 0;
    add('background', 0, 0, end, {dim: 0}, 'bg');
    if (ctx.hasSubject) add('cutout', 20, 0, end, {}, 'subject');
    const reqs: {effect: string; at: number; duration: number; params?: Record<string, unknown>}[] = [];
    skills.forEach((id, i) => {
      const a = i * seg, show = a + typeSec, b = a + seg;
      if (p.typing) {
        add('fx', 58, f(a), f(show), {kind: 'solid', color: '#1f1e1d'}, `ui-bg-${i}`);
        reqs.push({effect: 'slash-command', at: a, duration: typeSec, params: {text: `/${id}`, accent: p.accent}});
      }
      reqs.push({effect: 'dot-reveal', at: show, duration: 0.55, params: p.typing ? {cut: true} : {}});
      reqs.push({effect: id, at: show, duration: b - show, params: (p.skillParams as Record<string, Record<string, unknown>> | undefined)?.[id]});
      if (p.label) reqs.push({effect: 'label-caption', at: show + 0.25, duration: b - show - 0.25, params: {text: EFFECTS[id].label.toLowerCase(), sub: p.sub, y: 0.84}});
    });
    reqs.push({effect: 'end-grid', at: total - endSec, duration: endSec, params: {text: p.cta, word: p.word, sub: p.ctaSub, accent: p.accent, handle: p.handle || undefined, count: Math.min(9, Math.max(6, skills.length))}});
    out.push(...effectScenes(reqs, {fps: ctx.fps, durationInFrames: ctx.durationInFrames, subjectZ: 20, preset: 'effect-reel', sound: p.sfx ? ctx : null}));
    return out;
  },
};
