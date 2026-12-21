/**
 * One prompt -> a job plan: style, effects (with times), film grade and options, from plain words.
 * Deterministic keyword matching so the same prompt always gives the same edit; an MCP client can
 * pass explicit style/effects/grade to override any of it.
 */
import {PRESETS} from './presets';
import {GRADES} from './primitives/grades';
import {EFFECTS, type EffectRequest} from './scene-graph/effects';

const STYLE_WORDS: [RegExp, string][] = [
  [/effects? reel|one prompt (per|each) effect|effect of the day|show(case)? (the|my|all) effects/i, 'effect-reel'],
  [/studio[- ]kinetic|(on a |designed |spotlight )stage|glow(ing)? words?|creator studio|reel style like/i, 'studio-kinetic'],
  [/word(s)? behind (the )?head|text behind|behind (the|my) head/i, 'word-behind-head'],
  [/3d (text|ring)? ?around|orbit(ing)? text|ring of text/i, '3d-text-around-speaker'],
  [/fly ?through|flythrough/i, '3d-real-estate-flythrough'],
  [/track(ed)? (3d )?(text|label)|pin(ned)? (text|label)/i, 'real-estate-tracked-3d-text'],
  [/lower third|name tag|ribbon/i, 'ribbon-talking-head'],
  [/\bad\b|advert|product|promo|launch/i, 'ai-ad-reels-pro'],
  [/glow(ing)? caption/i, 'real-estate-glow-caption'],
  [/dynamic caption|property|real estate|listing|house tour/i, 'real-estate-dynamic-caption'],
  [/elegant|calm|minimal|luxury/i, 'elegant-flow'],
  [/podcast|interview|two (people|speakers)/i, 'podcast-editorial-16x9'],
  [/beat ?(cut|sync)|vlog|music video|lyric/i, 'beat-cut-vlog-lyrics'],
  [/vox|documentary|archiv|history|explainer collage/i, 'vox-style-collage'],
  [/christmas|holiday|festive/i, 'christmas-paper-collage'],
];
// The one-prompt skills come first: a specific skill wins over the generic effect its words also name.
const SKILL_WORDS: [RegExp, string][] = [
  [/glass widgets?|stat widgets?|frosted cards?/i, 'glass-widgets'], [/(liquid )?glass graph|graph (that )?counts?|counting graph/i, 'glass-graph'],
  [/toggles?|switch(es)? flip/i, 'toggles'], [/tier ?list|rank(ing)? (tiers|list)|s tier/i, 'tier-list'],
  [/split headline|half[- ]screen headline|headline panel/i, 'split-headline'], [/led (screen|words|sign)|dot[- ]matrix|pixel words|screen push/i, 'led-words'],
  [/match[- ]cut/i, 'match-cut'], [/carousel|ring of (clips|reels|videos)|pov (spin|carousel)/i, 'carousel-ring'],
  [/over[- ]the[- ]shoulder/i, 'over-the-shoulder-zoom'], [/proof cards?|cards? behind (me|you|the speaker)/i, 'proof-cards-behind'], [/stat cards?|before and after cards?/i, 'stat-cards'],
  [/episode|timeline (bar|overlay)|rec|recording timecode/i, 'episode-timeline'], [/neon (word|outline)/i, 'neon-word'], [/spotlight (and|\+|with) (a )?(neon )?word/i, 'spotlight-word'],
  [/slash command|typing (the )?command/i, 'slash-command'], [/two[- ]line (label|caption)|with one prompt/i, 'label-caption'],
  [/card frame|video in a card|rounded card/i, 'card-frame'], [/end (grid|card)|comment ["'“]?\w+["'”]? (to|for)/i, 'end-grid'],
  [/freeze[- ]frame|name tag/i, 'freeze-frame'], [/text behind (me|you|the speaker)|number behind/i, 'text-behind'],
  [/colou?r grade (wipe|slider|before)|grade wipe/i, 'color-grade-wipe'], [/dot reveal|halftone (reveal|transition)/i, 'dot-reveal'], [/scan(line)? reveal|scan line/i, 'scan-reveal'],
];
/** Generic effects a skill already covers: when the skill is found, these are not added again. */
const COVERS: Record<string, string[]> = {'glass-graph': ['glass-type', 'chart-grow'], 'glass-widgets': ['glass-type'], 'spotlight-word': ['spotlight'],
  'freeze-frame': ['freeze-sticker'], 'text-behind': ['scene-text'], 'color-grade-wipe': ['before-after'], 'over-the-shoulder-zoom': ['digital-zoom', 'stack'],
  'stat-cards': ['stack', 'before-after'], 'proof-cards-behind': ['stack'], 'end-grid': ['comments'], 'carousel-ring': ['orbit'], 'dot-reveal': ['pull-back'], 'scan-reveal': ['pull-back']};
const EFFECT_WORDS: [RegExp, string][] = [
  [/\borbit/i, 'orbit'], [/zoom[- ]?through|push through/i, 'zoom-through'], [/digital zoom|punch[- ]?in/i, 'digital-zoom'],
  [/vertigo|dolly zoom/i, 'vertigo'], [/pull[- ]?back|reveal/i, 'pull-back'], [/rack focus|bokeh|depth of field/i, 'rack-focus'],
  [/depth scatter|floating (text|words)/i, 'depth-scatter'], [/blackout|black out/i, 'blackout'], [/spotlight/i, 'spotlight'],
  [/green ?screen|chroma|replace (the )?background/i, 'green-screen'], [/frame break|break(ing)? the frame|pop(s)? out/i, 'frame-break'],
  [/phone|mockup/i, 'phone'], [/video wall|couch wall|tv wall/i, 'video-wall'], [/ui world|dashboard/i, 'ui-world'], [/clone/i, 'clone'],
  [/shatter|shard/i, 'shatter'], [/before (and|&|\+) after|before\/after/i, 'before-after'], [/freeze|sticker/i, 'freeze-sticker'],
  [/headline wall|type wall/i, 'headline-wall'], [/sticky|label (on|next to)/i, 'sticky'], [/doodle|hand[- ]?drawn|scribble/i, 'doodle'],
  [/paper ?cut|collage/i, 'paper-cut'], [/glass/i, 'glass-type'], [/\bstack|cards/i, 'stack'], [/scene text|3d room text/i, 'scene-text'],
  [/serif|editorial/i, 'serif-flow'], [/cover story|magazine/i, 'cover-story'], [/comment/i, 'comments'], [/chips?|tags|badges/i, 'chips'],
  [/prompt box|ai prompt|chat box/i, 'prompt-box'], [/checklist|check ?list|ticks?/i, 'checklist'], [/chart|graph/i, 'chart-grow'],
  [/shake|impact/i, 'shake'],
];
const GRADE_WORDS: [RegExp, string][] = Object.entries(GRADES).map(([id, g]) =>
  [new RegExp(g.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/^The /, '(the )?').replace(/[:']/g, '.?').replace(/é/g, '[ée]'), 'i'), id]);

export type Plan = {preset: string; effects: EffectRequest[]; grade?: string; aspectRatios: string[]; reasons: string[]; params?: Record<string, unknown>};

export function planFromPrompt(prompt: string, has: {video?: boolean; photos?: boolean; clips?: boolean; music?: boolean; speakers?: boolean} = {}, seconds = 15): Plan {
  const reasons: string[] = [];
  let preset = STYLE_WORDS.find(([re]) => re.test(prompt))?.[1];
  if (preset) reasons.push(`style "${preset}" from the prompt`);
  const needs = preset ? PRESETS[preset].needs : [];
  if (!preset || (needs.includes('photos') && !has.photos) || (needs.includes('speakers') && !has.speakers) || (needs.includes('clips') && !has.clips && !has.photos)) {
    const fallback = has.speakers ? 'podcast-editorial-16x9' : has.clips && has.music ? 'beat-cut-vlog-lyrics' : has.photos ? 'real-estate-dynamic-caption' : 'word-behind-head';
    if (preset) reasons.push(`"${preset}" needs inputs that weren't given, using "${fallback}"`); else reasons.push(`style "${fallback}" from the inputs`);
    preset = fallback;
  }
  // "/glass-graph" or any effect id typed as a slash command picks that effect by name
  const slashed = [...prompt.matchAll(/(?:^|\s)\/([a-z][a-z0-9-]+)/gi)].map((m) => m[1].toLowerCase()).filter((id) => EFFECTS[id]);
  const skills = [...slashed, ...SKILL_WORDS.filter(([re]) => re.test(prompt)).map(([, id]) => id)];
  const covered = new Set(skills.flatMap((id) => COVERS[id] ?? []));
  const found = [...skills, ...EFFECT_WORDS.filter(([re]) => re.test(prompt)).map(([, id]) => id).filter((id) => !covered.has(id))]
    .filter((id, i, a) => a.indexOf(id) === i && EFFECTS[id]);
  // spread effects through the video: first at 0.8 s, each 2.5 s long, evenly spaced, no overlaps
  const slot = Math.max(2.6, (seconds - 1) / Math.max(1, found.length));
  const effects = found.map((effect, i) => ({effect, at: +(0.8 + i * slot).toFixed(2), duration: Math.min(2.5, slot - 0.1)}));
  if (found.length) reasons.push(`effects: ${found.join(', ')}`);
  const grade = GRADE_WORDS.find(([re]) => re.test(prompt))?.[1] ?? (/\b(cinematic|film look|moody)\b/i.test(prompt) ? 'blade-runner-2049' : undefined);
  if (grade) reasons.push(`grade: ${GRADES[grade].label}`);
  const ar = /(16[:x]9|landscape|youtube video|widescreen)/i.test(prompt) ? ['16x9'] : /(1[:x]1|square)/i.test(prompt) ? ['1x1'] : /(4[:x]3)/i.test(prompt) ? ['4x3'] : [PRESETS[preset].aspectRatios[0]];
  if (/all (formats|ratios|sizes)|every format/i.test(prompt)) ar.splice(0, ar.length, ...PRESETS[preset].aspectRatios);
  if (preset === 'studio-kinetic') {
    const theme = /\b(red|white)\b/i.test(prompt) ? 'studio-red' : /burgundy|maroon|wine|pink/i.test(prompt) ? 'burgundy' : 'neon-blue';
    reasons.push(`theme "${theme}"`);
    return {preset, effects, grade, aspectRatios: ar, reasons, params: {theme}};
  }
  return {preset, effects, grade, aspectRatios: ar, reasons};
}
