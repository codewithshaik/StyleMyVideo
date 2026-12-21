// The creator effect and film-grade checklist (Shaik, 2026-12-21), mapped to what the editor draws.
// Each entry: checklist name, the words a prompt may use, and the editor feature that makes it.
// kind: effect (clip effect id), grade (film grade name), transition (transition id),
// motion (motion graphic style), caption (subtitle preset), freeze (timeline freeze + sticker).
export const creatorEffects = [
  ['Orbit', ['orbit', '360'], 'effect', 'orbit'],
  ['Zoom-through cut', ['zoom-through', 'zoom through', 'push-in cut', 'push in cut'], 'effect', 'through'],
  ['Digital zoom', ['digital zoom', 'punch-in', 'punch in', 'punch-ins'], 'effect', 'zoom'],
  ['Vertigo (dolly zoom)', ['vertigo', 'dolly zoom', 'hitchcock'], 'effect', 'vertigo'],
  ['Pull-back reveal', ['pull-back', 'pull back', 'pullback reveal'], 'effect', 'reveal'],
  ['Rack focus', ['rack focus', 'focus pull', 'bokeh', 'depth of field'], 'effect', 'rack'],
  ['Depth scatter', ['depth scatter', '3d layers', 'z-depth', 'floating text'], 'effect', 'depth'],
  ['Blackout', ['blackout', 'black out'], 'effect', 'blackout'],
  ['Spotlight', ['spotlight'], 'effect', 'spotlight'],
  ['Green screen', ['green screen', 'chroma'], 'effect', 'green'],
  ['Frame break', ['frame break', 'pop out', 'fourth wall'], 'effect', 'break'],
  ['Phone mockup', ['phone mockup', 'phone frame', 'smartphone'], 'effect', 'phone'],
  ['Couch wall / video wall', ['couch wall', 'video wall', 'multi-screen', 'screen grid'], 'effect', 'wall'],
  ['UI world', ['ui world', 'dashboard', 'inside the app', 'software ui'], 'effect', 'ui'],
  ['Clone', ['clone', 'duplicate me', 'multiple of me'], 'effect', 'clone'],
  ['Shatter 3D', ['shatter', 'shards'], 'effect', 'shatter'],
  ['Before + After', ['before and after', 'before + after', 'before/after', 'comparison'], 'effect', 'before-after'],
  ['Freeze sticker / freeze + label', ['freeze', 'sticker', 'callout'], 'effect', 'sticker'],
  ['Headline wall / type wall', ['headline wall', 'type wall', 'headlines'], 'effect', 'headlines'],
  ['Sticky text', ['sticky text', 'pinned text', 'tracked text', 'text that follows'], 'effect', 'sticky'],
  ['Doodle boil', ['doodle', 'line boil', 'hand-drawn', 'hand drawn', 'sketch'], 'effect', 'doodle'],
  ['Paper cut', ['paper cut', 'cutout collage', 'paper shadow'], 'effect', 'paper'],
  ['Spatial glass / glass type', ['glass', 'glassmorphism', 'frosted'], 'effect', 'glass'],
  ['The stack', ['the stack', 'stacked cards', 'card stack', 'stack'], 'effect', 'stack'],
  ['Scene text', ['scene text', 'text in the room', 'perspective text'], 'effect', 'scene'],
  ['Serif flow', ['serif flow', 'serif', 'editorial type', 'cinematic serif'], 'effect', 'serif'],
  ['Cover story', ['cover story', 'magazine cover', 'magazine'], 'effect', 'cover'],
  ['Comment bubble', ['comment bubble', 'comments', 'comment'], 'effect', 'comments'],
  ['Chip row', ['chip row', 'chips', 'pill tags', 'badges'], 'effect', 'chips'],
  ['Prompt box', ['prompt box', 'ai prompt', 'chat box', 'typing box'], 'effect', 'prompt'],
  ['Checklist', ['checklist', 'check list', 'to-do', 'ticks'], 'effect', 'check'],
  ['Chart grow', ['chart', 'graph', 'bar chart', 'stats'], 'effect', 'chart'],
].map(([name, words, kind, id]) => ({name, words, kind, id}));

export const creatorGrades = [
  ['Blade Runner 2049', ['blade runner']], ['La La Land', ['la la land']], ['The Godfather', ['godfather']], ['The Revenant', ['revenant']],
  ['The Matrix', ['matrix']], ['Dune', ['dune']], ['Traffic', ['traffic']], ['Joker', ['joker']], ['Mad Max: Fury Road', ['mad max', 'fury road']],
  ['Amélie', ['amelie', 'amélie']], ['Her', [' her ', 'her grade', 'her look']], ['Moonlight', ['moonlight']], ['Barbie', ['barbie']],
  ['The Grand Budapest Hotel', ['grand budapest', 'budapest']], ['The Wizard of Oz', ['wizard of oz']], ['Saving Private Ryan', ['private ryan', 'saving private']],
  ['Drive', ['drive grade', 'drive look', 'like drive', 'neon noir']], ['The Lighthouse', ['lighthouse']], ['Sin City', ['sin city']], ['Chungking Express', ['chungking']],
].map(([name, words]) => ({name, words, kind:'grade', id:name}));

export const creatorTransitions = [
  ['whip-left', ['whip', 'whip pan']], ['zoom-blur', ['zoom blur', 'zoom transition']], ['glitch', ['glitch']], ['flash', ['flash transition', 'flash cut']],
  ['light-leak', ['light leak']], ['dip-black', ['dip to black', 'fade to black']], ['dip-white', ['dip to white']], ['rack-focus', ['focus transition']],
  ['spin', ['spin']], ['pixelate', ['pixelate', 'pixel']], ['strobe', ['strobe']], ['bar-wipe', ['wipe', 'bar wipe']],
].map(([id, words]) => ({id, words}));

// Effects that show the text the prompt gives them; the rest draw the footage only.
export const textEffects = new Set(['depth', 'sticky', 'scene', 'orbit', 'wall', 'ui', 'check', 'headlines', 'chart', 'doodle', 'cover', 'glass', 'zine', 'split',
  'stack', 'serif', 'comments', 'chips', 'prompt', 'before-after', 'sticker']);

const has = (text, words) => words.some(word => text.includes(word));
export function stylesFromPrompt(prompt) {
  const text = ` ${String(prompt || '').toLowerCase()} `;
  const all = /\b(every|all) (the )?(effects|styles)\b|showcase|show ?reel/.test(text);
  return {
    all,
    effects:all ? creatorEffects : creatorEffects.filter(item => has(text, item.words)).filter((item, i, list) => list.findIndex(other => other.id === item.id) === i),
    grades:/\b(every|all) (the )?(film |movie )?(grades?|looks|luts)\b/.test(text) ? creatorGrades : creatorGrades.filter(item => has(text, item.words)),
    transitions:creatorTransitions.filter(item => has(text, item.words)),
  };
}
