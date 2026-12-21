#!/usr/bin/env node
/**
 * The brief's first-library checklist (section 9), filled from the catalogue + registry:
 * writes assets/collections.json with the chosen ids per target and whether the target is met.
 */
import {readFileSync, writeFileSync, existsSync, readdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cat = JSON.parse(readFileSync(path.join(ROOT, 'assets/catalog.json'), 'utf8'));
const reg = JSON.parse(readFileSync(path.join(ROOT, 'assets/motion-components/registry.json'), 'utf8'));
const usable = (x) => x.license && !/none|README only/i.test(x.license) && x.redistribution_allowed !== false;
const comps = reg.components.filter(usable);
const assets = cat.assets.filter(usable);
const text = (c) => `${c.id} ${c.name} ${(c.tags ?? []).join(' ')} ${c.description ?? ''}`;
const by = (list, fn) => list.filter(fn).map((c) => c.id);
const uniq = (a) => [...new Set(a)];
const emotes = (() => {
  const d = path.join(ROOT, 'assets/vfx/kenney/emotes-pack');
  if (!existsSync(d)) return [];
  const out = [];
  const walk = (p) => readdirSync(p, {withFileTypes: true}).forEach((e) => e.isDirectory() ? walk(path.join(p, e.name)) : e.name.endsWith('.png') && out.push(path.relative(ROOT, path.join(p, e.name))));
  walk(d);
  return out.filter((f) => /emote_/.test(f) && !/outline/i.test(f)).slice(0, 20);
})();
const motions = ['pop', 'wiggle', 'spin', 'bounce', 'slam', 'float'];
const subtitleLooks = ['hormozi-yellow', 'mrbeast-pop', 'clean-white', 'neon-pink', 'lime-gamer', 'luxury-gold', 'podcast-red', 'calm-mint', 'news-blue', 'bold-orange'];
const subtitleStyles = subtitleLooks.flatMap((l) => ['bounce', 'glow', 'tracked', 'ribbon', 'ring', 'blur-rise'].map((v) => `subtitle-style:${l}-${v}`));

const targets = [
  {id: 'kinetic-typography', label: 'Kinetic typography and caption animations', target: 100,
    items: uniq([...by(comps, (c) => c.category === 'captions'), 'engine_Caption'])},
  {id: 'subtitle-styles', label: 'Animated subtitle styles', target: 50, items: subtitleStyles,
    note: 'src/presets/subtitle-styles.ts: 10 looks x 6 Caption variants, all driven by WordTimeline'},
  {id: 'transitions', label: 'Transitions (zoom, glitch, whip, flash)', target: 50, items: by(comps, (c) => c.category === 'transitions')},
  {id: 'sfx', label: 'Sound effects (whoosh, impact, risers, clicks)', target: 50,
    items: [...by(assets.filter((a) => a.source === 'freesound'), () => true), ...by(assets.filter((a) => a.category === 'sfx' && a.source === 'kenney'), (a) => /impact|click|glitch|switch|confirm|error|laser|zap|pop/i.test(text(a)))].slice(0, 120)},
  {id: 'vfx-overlays', label: 'VFX overlays (smoke, particles, light leaks)', target: 30,
    items: [...['grain', 'light-leak', 'particles', 'snow', 'flash', 'vignette', 'glitch', 'sprites', 'lights'].map((k) => `overlay:${k}`),
      ...by(comps, (c) => c.category === 'vfx'), ...by(assets, (a) => a.category === 'vfx')]},
  {id: '3d-elements', label: '3D motion elements', target: 25,
    items: [...by(comps, (c) => c.category === '3d'), 'engine_Text3D', ...by(assets, (a) => a.category === '3d' && /model|glb|gltf/i.test(`${a.format} ${a.id}`))]},
  {id: 'intros-outros', label: 'Social intro and outro templates', target: 25,
    items: by(comps, (c) => /intro|outro|end-card|endcard|logo|opener|subscribe|cta/i.test(text(c)))},
  {id: 'storytelling', label: 'Storytelling and documentary graphics', target: 20,
    items: [...by(comps, (c) => ['document', 'map'].includes(c.category) || /newspaper|archive|timeline|quote|documentary|story/i.test(text(c))), 'preset_vox-style-collage', 'preset_christmas-paper-collage']},
  {id: 'meme-emoji', label: 'Meme and emoji animations', target: 20,
    items: [...by(comps, (c) => /meme|emoji|sticker|reaction/i.test(text(c))), ...emotes.map((e, i) => `sticker:${motions[i % motions.length]}:${e}`)]},
  {id: 'product-promo', label: 'Product promotion templates', target: 20,
    items: [...by(comps, (c) => c.category === 'product' || /promo|launch|price|sale|shop|product/i.test(text(c))), 'preset_ai-ad-reels-pro']},
];
for (const t of targets) { t.count = t.items.length; t.met = t.count >= t.target; }
writeFileSync(path.join(ROOT, 'assets/collections.json'), JSON.stringify({generated: new Date().toISOString(), targets}, null, 1) + '\n');
for (const t of targets) console.log(`${t.met ? '✓' : '✗'} ${t.label}: ${t.count}/${t.target}`);
