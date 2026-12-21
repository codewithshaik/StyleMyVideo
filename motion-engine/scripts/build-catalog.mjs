#!/usr/bin/env node
/**
 * Build the searchable catalogue from what is on disk:
 *   assets/catalog.json                      every downloaded asset + link-only sources
 *   assets/motion-components/registry.json   Remotion/React components (engine primitives,
 *                                            presets, and MIT vendor repos) the engine can mount
 * Run after scripts/fetch-assets.mjs.
 */
import {existsSync} from 'node:fs';
import {readdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(ROOT, 'assets');
const VENDOR = path.join(ASSETS, 'motion-components', '_vendor');
const rel = (p) => path.relative(ROOT, p);
const readJson = async (p) => JSON.parse(await readFile(p, 'utf8'));

async function walk(dir, pred, depth = 6) {
  if (!existsSync(dir) || depth < 0) return [];
  const out = [];
  for (const e of await readdir(dir, {withFileTypes: true})) {
    if (e.name === 'node_modules' || e.name === '_vendor' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p, pred, depth - 1)));
    else if (pred(e.name)) out.push(p);
  }
  return out;
}

// ------------------------------------------------------------------ assets
const assets = [];
for (const meta of await walk(ASSETS, (n) => n === 'metadata.json')) {
  const dir = path.dirname(meta);
  const m = await readJson(meta);
  const items = path.join(dir, 'items.json');
  if (existsSync(items)) {
    // Packs with per-file records (sound packs) are catalogued file by file.
    for (const it of await readJson(items)) assets.push({...it, file: rel(path.join(dir, it.file)), pack: m.id});
  } else {
    assets.push({...m, file: m.file === '.' ? rel(dir) : rel(path.join(dir, m.file)),
      files: m.files?.map((f) => rel(path.join(dir, f))), preview: m.preview ? rel(path.join(dir, m.preview)) : null});
  }
}
const {sources} = await readJson(path.join(ASSETS, 'sources.json'));
const links = sources.filter((s) => s.mode === 'link').map((s) => ({
  id: `link_${s.id}`, name: s.name, category: 'links', source: s.id, source_url: s.url, license: s.license,
  commercial_use: s.commercial_use, redistribution_allowed: s.redistribution_allowed, notes: s.notes,
  terms: s.terms ?? null, link_only: true, tags: ['link-only'],
}));

// ------------------------------------------------------------------ components
const components = [];
const add = (c) => components.push({link_only: false, ...c});
const CAT = (name) => /transition|wipe|swipe|whip|zoom-blur|glitch-trans/i.test(name) ? 'transitions'
  : /caption|subtitle|text|title|headline|type|word|letter|kinetic|quote/i.test(name) ? 'captions'
  : /chart|graph|counter|stat|bar|pie|data|number/i.test(name) ? 'infographics'
  : /3d|three|orbit|cube/i.test(name) ? '3d'
  : /intro|outro|logo|end-card|promo|cta/i.test(name) ? 'templates'
  : /particle|glow|light|bokeh|shake|grain|noise|fx/i.test(name) ? 'vfx' : 'motion';
const titleCase = (s) => s.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

// Engine primitives and presets (first-party).
for (const [id, file, desc] of [
  ['SubjectLayer', 'src/primitives/SubjectLayer.tsx', 'Matted speaker cutout at any depth'],
  ['WordTimeline', 'src/primitives/WordTimeline.tsx', 'Whisper word timestamps -> activeWord(frame)'],
  ['Caption', 'src/primitives/Caption.tsx', 'One caption component: bounce | glow | tracked | ribbon | ring'],
  ['SceneGraphPlayer', 'src/scene-graph/SceneGraphPlayer.tsx', 'Mounts the right primitive per scene of timeline.json'],
  ['Text3D', 'src/primitives/Text3D.tsx', 'React Three Fiber extruded text: static | orbit | flythrough | tracked'],
  ['GlassRibbon', 'src/primitives/GlassRibbon.tsx', 'Frosted-glass lower third / tag / CTA'],
  ['Infographic', 'src/primitives/Infographic.tsx', 'counter | bar | icon-reveal with spring()'],
  ['BeatCut', 'src/primitives/BeatCut.tsx', 'Clip sequence with cuts snapped to beats + beat pulse'],
  ['CollagePaper', 'src/primitives/CollagePaper.tsx', 'Paper grain, torn photo cutouts, marker captions; packs newsprint/kraft/christmas/night'],
  ['Overlay', 'src/primitives/Overlay.tsx', 'Procedural VFX: grain, light-leak, particles, snow, flash, vignette, glitch, sprites, lights'],
  ['ImageLayer', 'src/primitives/ImageLayer.tsx', 'Ken Burns photo background'],
  ['Sticker', 'src/primitives/Sticker.tsx', 'Meme/emoji sticker with pop, wiggle, spin, bounce, slam, float'],
]) add({id: `engine_${id}`, name: id, category: 'engine', source: 'motion-engine', license: 'proprietary (StyleMyVideo)', file, description: desc, tags: ['primitive']});
const presetsDir = path.join(ROOT, 'src/presets');
for (const f of (await readdir(presetsDir)).filter((f) => f.endsWith('.ts') && !['index.ts', 'types.ts', 'helpers.ts', 'subtitle-styles.ts'].includes(f))) {
  const src = await readFile(path.join(presetsDir, f), 'utf8');
  add({id: `preset_${f.replace(/\.ts$/, '')}`, name: src.match(/label: '([^']+)'/)?.[1] ?? f, category: 'presets', source: 'motion-engine',
    license: 'proprietary (StyleMyVideo)', file: rel(path.join(presetsDir, f)), status: src.match(/status: '(\w+)'/)?.[1],
    tags: ['preset', ...(JSON.parse((src.match(/primitives: (\[[^\]]*\])/)?.[1] ?? '[]').replace(/'/g, '"')))]});
}

// Opus Motion Library: its own catalog.json is rich, so map it 1:1.
const opus = path.join(VENDOR, 'opus-motion-library');
if (existsSync(path.join(opus, 'catalog.json'))) {
  for (const m of await readJson(path.join(opus, 'catalog.json'))) {
    const gallery = path.join(opus, 'gallery', `${m.id}.jpg`);
    add({id: `opus_${m.id}`, name: m.title, category: m.category === 'text' ? 'captions' : m.category === 'transition' ? 'transitions' : m.category === 'fx' ? 'vfx' : m.category,
      source: 'opus-motion-library', license: 'MIT', file: rel(path.join(opus, m.file)), description: m.description, use_for: m.useFor,
      tags: [...(m.tags ?? []), ...(m.mood ?? []), ...(m.roles ?? [])], formats: m.formats, duration_frames: m.durationInFrames,
      takes: {text: !!m.takesText, image: !!m.takesImage}, props: m.props ? Object.keys(m.props) : [], overlay: !!m.overlay,
      preview: existsSync(gallery) ? rel(gallery) : null});
  }
  const tr = await readJson(path.join(opus, 'transitions.json')).catch(() => ({}));
  for (const [name, frames] of Object.entries(tr)) {
    add({id: `opus_transition_${name.replace(':', '-')}`, name: `${titleCase(name.replace(':', ' '))} transition`, category: 'transitions',
      source: 'opus-motion-library', license: 'MIT', file: rel(path.join(opus, 'src')), duration_frames: frames, tags: ['transition', name.split(':')[0]]});
  }
}

// Directory-per-template repos.
const dirRepos = [
  ['free-remotion-templates', 'src/components', 'rendercomp-free', 'MIT'],
  ['remotion-video-templates', 'src/templates', 'remotion-video-templates', 'MIT'],
];
for (const [repo, sub, source, license] of dirRepos) {
  const base = path.join(VENDOR, repo, sub);
  if (!existsSync(base)) continue;
  for (const e of await readdir(base, {withFileTypes: true})) {
    if (!e.isDirectory()) continue;
    const thumb = ['png', 'gif', 'jpg'].map((x) => path.join(VENDOR, repo, 'docs', 'thumbs', `${e.name}.${x}`)).find(existsSync);
    add({id: `${source}_${e.name}`, name: titleCase(e.name), category: CAT(e.name), source, license, file: rel(path.join(base, e.name)),
      tags: e.name.split(/[-_]|(?=[A-Z])/).map((t) => t.toLowerCase()).filter(Boolean), preview: thumb ? rel(thumb) : null});
  }
}
// File-per-component repos.
const fileRepos = [
  ['clippkit', 'apps/docs/registry/default/components', 'clippkit', 'MIT'],
  ['motion', 'src/components', 'curvable-motion', 'MIT'],
  ['remotion-templates', 'templates', 'rve-remotion-templates', 'MIT (README only, no LICENSE file)'],
];
for (const [repo, sub, source, license] of fileRepos) {
  for (const f of await walk(path.join(VENDOR, repo, sub), (n) => /\.tsx$/.test(n), 2)) {
    const name = path.basename(f, '.tsx');
    add({id: `${source}_${name}`, name: titleCase(name), category: CAT(name), source, license, file: rel(f),
      tags: name.split(/[-_]/), caveat: license.includes('README only') ? 'Reference only until the repo adds a LICENSE file.' : undefined});
  }
}

const count = (arr, k) => arr.reduce((m, x) => ((m[x[k]] = (m[x[k]] ?? 0) + 1), m), {});
const catalog = {
  generated: new Date().toISOString(),
  schema: 'Each asset follows the library record: id, name, category, style, format, resolution, fps, alpha, source, license, commercial_use, redistribution_allowed, tags, preview, file (+ source_url, author, attribution).',
  counts: {assets: assets.length, by_category: count(assets, 'category'), by_source: count(assets, 'source'), link_only_sources: links.length},
  assets, links,
};
await writeFile(path.join(ASSETS, 'catalog.json'), JSON.stringify(catalog, null, 1) + '\n');
await writeFile(path.join(ASSETS, 'motion-components', 'registry.json'), JSON.stringify({
  generated: catalog.generated, counts: {components: components.length, by_source: count(components, 'source'), by_category: count(components, 'category')}, components,
}, null, 1) + '\n');
console.log(JSON.stringify({assets: catalog.counts, components: components.length, by_source: count(components, 'source')}, null, 1));
