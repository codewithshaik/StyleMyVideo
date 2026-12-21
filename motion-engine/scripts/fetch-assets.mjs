#!/usr/bin/env node
/**
 * Fetch the license-cleared asset collections into assets/<category>/<id>/ and
 * write one metadata.json per asset. Only sources with mode "download" or
 * "vendor" in assets/sources.json are touched; link-only sources never are.
 *
 *   node scripts/fetch-assets.mjs [--only=polyhaven,kenney,khronos,freesound,vendor] [--force]
 *
 * Files are cached: an asset whose metadata.json exists is skipped.
 * Binaries are git-ignored; metadata.json files and catalog.json are versioned,
 * so this script can rebuild the library on any machine.
 */
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync} from 'node:fs';
import {mkdir, readdir, readFile, rm, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(ROOT, 'assets');
const UA = 'StyleMyVideo-MotionEngine/0.1 (motion asset catalogue; local tool)';
const args = process.argv.slice(2);
const only = args.find((a) => a.startsWith('--only='))?.split('=')[1]?.split(',');
const force = args.includes('--force');
const want = (k) => !only || only.includes(k);
const today = new Date().toISOString().slice(0, 10);
const log = (m) => process.stderr.write(`[assets] ${m}\n`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, {json = false, headers = {}} = {}) {
  for (let i = 0; i < 4; i++) {
    const res = await fetch(url, {headers: {'User-Agent': UA, ...headers}});
    if (res.ok) return json ? res.json() : Buffer.from(await res.arrayBuffer());
    if (res.status < 500 && res.status !== 429) throw new Error(`${res.status} ${url}`);
    await sleep(1000 * 2 ** i);
  }
  throw new Error(`gave up on ${url}`);
}

async function save(file, buf, md5) {
  if (md5 && createHash('md5').update(buf).digest('hex') !== md5) throw new Error(`md5 mismatch ${file}`);
  await mkdir(path.dirname(file), {recursive: true});
  await writeFile(file, buf);
}

function probe(file) {
  try {
    const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', file]).toString());
    const v = j.streams.find((s) => s.codec_type === 'video');
    const fr = v?.avg_frame_rate?.split('/').map(Number);
    return {
      resolution: v ? `${v.width}x${v.height}` : null,
      fps: fr && fr[1] ? Math.round(fr[0] / fr[1]) : null,
      alpha: v ? /yuva|rgba|argb|bgra|ya8|pal8/.test(v.pix_fmt ?? '') : false,
      duration: j.format?.duration ? Number(Number(j.format.duration).toFixed(3)) : null,
    };
  } catch { return {resolution: null, fps: null, alpha: false, duration: null}; }
}

/** The record shape from the library spec, plus provenance fields. */
function record(r) {
  return {
    id: r.id, name: r.name, category: r.category, style: r.style ?? [], format: r.format,
    resolution: r.resolution ?? null, fps: r.fps ?? null, alpha: r.alpha ?? false, duration: r.duration ?? null,
    source: r.source, source_url: r.source_url, author: r.author ?? null,
    license: r.license, license_url: r.license_url ?? null, attribution: r.attribution ?? null,
    commercial_use: r.commercial_use ?? true, redistribution_allowed: r.redistribution_allowed ?? true,
    tags: r.tags ?? [], preview: r.preview ?? null, file: r.file, files: r.files ?? undefined,
    fetched: today,
  };
}

async function writeMeta(dir, rec) {
  await mkdir(dir, {recursive: true});
  await writeFile(path.join(dir, 'metadata.json'), JSON.stringify(record(rec), null, 2) + '\n');
}
const done = (dir) => !force && existsSync(path.join(dir, 'metadata.json'));
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

// ---------------------------------------------------------------- Poly Haven (CC0)
async function polyhaven() {
  const pick = async (type, cats, n) => {
    const all = await get(`https://api.polyhaven.com/assets?t=${type}`, {json: true});
    return Object.entries(all)
      .filter(([, a]) => !cats || a.categories?.some((c) => cats.includes(c)))
      .sort((a, b) => b[1].download_count - a[1].download_count).slice(0, n);
  };
  const plan = [
    ...(await pick('hdris', ['studio'], 4)), ...(await pick('hdris', ['night'], 2)), ...(await pick('hdris', ['skies'], 2)),
    ...(await pick('models', ['props', 'decorative', 'food'], 12)),
    ...(await pick('textures', ['fabric', 'plaster-concrete', 'wood'], 4)),
  ];
  const seen = new Set();
  for (const [id, a] of plan) {
    if (seen.has(id)) continue; seen.add(id);
    const kind = a.type === 0 ? 'hdri' : a.type === 1 ? 'texture' : 'model';
    const dir = path.join(ASSETS, '3d', 'polyhaven', id);
    if (done(dir)) continue;
    const files = await get(`https://api.polyhaven.com/files/${id}`, {json: true});
    const saved = [];
    if (kind === 'hdri') {
      const f = files.hdri['1k'].hdr;
      await save(path.join(dir, `${id}_1k.hdr`), await get(f.url), f.md5); saved.push(`${id}_1k.hdr`);
    } else {
      const g = files.gltf?.['1k']?.gltf;
      if (!g) continue;
      const main = path.basename(g.url);
      await save(path.join(dir, main), await get(g.url), g.md5); saved.push(main);
      for (const [rel, f] of Object.entries(g.include ?? {})) {
        await save(path.join(dir, rel), await get(f.url), f.md5); saved.push(rel);
      }
    }
    let preview = null;
    try { await save(path.join(dir, 'preview.webp'), await get(`https://cdn.polyhaven.com/asset_img/thumbs/${id}.png?width=256`)); preview = 'preview.webp'; } catch {}
    await writeMeta(dir, {id: `polyhaven_${kind}_${slug(id)}`, name: a.name, category: '3d', style: a.categories ?? [],
      format: kind === 'hdri' ? 'hdr' : 'gltf', resolution: '1k', source: 'polyhaven', source_url: `https://polyhaven.com/a/${id}`,
      author: Object.keys(a.authors ?? {}).join(', ') || null, license: 'CC0', license_url: 'https://creativecommons.org/publicdomain/zero/1.0/',
      tags: [kind, ...(a.tags ?? [])], preview, file: saved[0], files: saved});
    log(`polyhaven ${kind} ${id}`);
  }
}

// ---------------------------------------------------------------- Kenney (CC0)
const KENNEY = [
  {pack: 'particle-pack', category: 'vfx', tags: ['particles', 'sparks', 'smoke', 'flare', 'overlay']},
  {pack: 'emotes-pack', category: 'vfx', tags: ['emoji', 'meme', 'reaction', 'sticker']},
  {pack: 'interface-sounds', category: 'sfx', tags: ['ui', 'click', 'notification'], perFile: true},
  {pack: 'impact-sounds', category: 'sfx', tags: ['impact', 'hit', 'thud'], perFile: true},
  {pack: 'ui-audio', category: 'sfx', tags: ['ui', 'click', 'switch'], perFile: true},
  {pack: 'digital-audio', category: 'sfx', tags: ['digital', 'laser', 'glitch', 'zap'], perFile: true},
  {pack: 'food-kit', category: '3d', tags: ['food', 'low-poly', 'props']},
];

async function kenney() {
  for (const k of KENNEY) {
    const dir = path.join(ASSETS, k.category, 'kenney', k.pack);
    if (done(dir)) continue;
    // Same flow as the site's "Continue without donating" link: page (session cookie) -> download-link -> zip.
    const page = await fetch(`https://kenney.nl/assets/${k.pack}`, {headers: {'User-Agent': UA}});
    const cookie = (page.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
    await page.text();
    const hex = Buffer.from(`assets/${k.pack}`).toString('hex');
    const link = await get(`https://kenney.nl/download-link/${hex}`, {json: true, headers: {cookie, Referer: `https://kenney.nl/assets/${k.pack}`}});
    const zip = await get(link.url, {headers: {cookie, Referer: `https://kenney.nl/assets/${k.pack}`}});
    await mkdir(dir, {recursive: true});
    const zipFile = path.join(dir, `${k.pack}.zip`);
    await writeFile(zipFile, zip);
    execFileSync('unzip', ['-q', '-o', zipFile, '-d', dir]);
    await rm(zipFile);
    const files = (await walk(dir)).map((f) => path.relative(dir, f));
    const licenseFile = files.find((f) => /license/i.test(path.basename(f))) ?? null;
    const media = files.filter((f) => /\.(png|ogg|wav|mp3|glb|gltf|fbx|obj|svg)$/i.test(f) && !/__MACOSX/.test(f));
    const base = {source: 'kenney', source_url: `https://kenney.nl/assets/${k.pack}`, author: 'Kenney (kenney.nl)',
      license: 'CC0', license_url: 'https://creativecommons.org/publicdomain/zero/1.0/', attribution: licenseFile ? `see ${licenseFile}` : null};
    if (k.perFile) {
      const sounds = media.filter((f) => /\.(ogg|wav|mp3)$/i.test(f));
      const recs = [];
      for (const f of sounds) {
        const p = probe(path.join(dir, f));
        const name = path.basename(f).replace(/\.[^.]+$/, '');
        recs.push(record({...base, id: `kenney_${slug(k.pack)}_${slug(name)}`, name: `${name} (${k.pack})`, category: 'sfx',
          format: path.extname(f).slice(1), duration: p.duration, tags: [...k.tags, ...name.split(/[_\d]+/).filter(Boolean)], file: f}));
      }
      await writeFile(path.join(dir, 'items.json'), JSON.stringify(recs, null, 1));
    }
    await writeMeta(dir, {...base, id: `kenney_pack_${slug(k.pack)}`, name: `Kenney ${k.pack}`, category: k.category,
      format: [...new Set(media.map((f) => path.extname(f).slice(1).toLowerCase()))].join(','), tags: k.tags,
      preview: files.find((f) => /preview|sample/i.test(f) && /\.png$/i.test(f)) ?? null,
      file: '.', files: media.length > 400 ? undefined : media, style: [`${media.length} files`]});
    log(`kenney ${k.pack} (${media.length} files)`);
  }
}

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, {withFileTypes: true})) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p))); else out.push(p);
  }
  return out;
}

// ---------------------------------------------------------------- Khronos glTF samples (CC0 / CC-BY-4.0 only)
const KHRONOS = ['Avocado', 'BoomBox', 'Lantern', 'WaterBottle', 'DamagedHelmet', 'Fox', 'Duck', 'ToyCar',
  'SheenChair', 'GlassVaseFlowers', 'IridescenceLamp', 'ChronographWatch', 'SunglassesKhronos', 'CarConcept', 'AnimatedMorphCube'];
async function khronos() {
  const raw = 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models';
  for (const name of KHRONOS) {
    const dir = path.join(ASSETS, '3d', 'khronos', name);
    if (done(dir)) continue;
    let readme;
    try { readme = (await get(`${raw}/${name}/README.md`)).toString(); } catch { log(`khronos ${name}: no README, skipped`); continue; }
    // Every credit line in the Legal section must be CC0 or CC BY 4.0; one NC/SA/EULA line rules the model out.
    const legal = readme.slice(readme.indexOf('## Legal'));
    const credits = [...legal.matchAll(/(?:&copy;|©)\s*([^\[\n]+?)\s*\[([^\]]+)\]/g)].map((m) => ({who: m[1].replace(/\.$/, ''), lic: m[2]}));
    const kind = (l) => /^Creative Commons Zero/i.test(l) ? 'CC0' : /^Creative Commons Attribution 4\.0 International$/i.test(l.trim()) ? 'CC-BY-4.0' : 'other';
    const kinds = credits.map((c) => kind(c.lic));
    const lic = !credits.length || kinds.includes('other') ? null : kinds.includes('CC-BY-4.0') ? 'CC-BY-4.0' : 'CC0';
    if (!lic) { log(`khronos ${name}: ${credits.map((c) => c.lic).join(' + ') || 'no license'} -> skipped`); await rm(dir, {recursive: true, force: true}); continue; }
    const credit = credits.map((c) => `© ${c.who} (${kind(c.lic)})`).join('; ');
    let glb;
    try { glb = await get(`${raw}/${name}/glTF-Binary/${name}.glb`); } catch { log(`khronos ${name}: no GLB, skipped`); continue; }
    await save(path.join(dir, `${name}.glb`), glb);
    let preview = null;
    try { await save(path.join(dir, 'preview.jpg'), await get(`${raw}/${name}/screenshot/screenshot.jpg`)); preview = 'preview.jpg'; } catch {
      try { await save(path.join(dir, 'preview.png'), await get(`${raw}/${name}/screenshot/screenshot.png`)); preview = 'preview.png'; } catch {}
    }
    await writeFile(path.join(dir, 'README.source.md'), readme);
    await writeMeta(dir, {id: `khronos_${slug(name)}`, name, category: '3d', format: 'glb', source: 'khronos-gltf',
      source_url: `https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/${name}`, author: credit || null,
      license: lic, license_url: lic === 'CC0' ? 'https://creativecommons.org/publicdomain/zero/1.0/' : 'https://creativecommons.org/licenses/by/4.0/',
      attribution: lic === 'CC-BY-4.0' ? `${name}: ${credit} (CC BY 4.0)` : null,
      tags: ['glb', 'pbr', ...(/Animated|Fox|CesiumMan/.test(name) ? ['animated'] : [])], preview, file: `${name}.glb`});
    log(`khronos ${name} (${lic})`);
  }
}

// ---------------------------------------------------------------- Freesound CC0 via Openverse
const SFX_QUERIES = [
  ['whoosh', ['whoosh', 'transition']], ['swoosh', ['whoosh', 'transition']], ['impact', ['impact', 'hit']],
  ['cinematic boom', ['impact', 'boom', 'cinematic']], ['riser', ['riser', 'build-up']], ['camera shutter', ['click', 'camera']],
  ['mouse click', ['click', 'ui']], ['pop', ['pop', 'bubble']], ['glitch', ['glitch', 'digital']], ['notification ding', ['ding', 'notification']],
  ['typing keyboard', ['typing', 'keyboard']], ['cash register', ['money', 'cha-ching']], ['record scratch', ['meme', 'scratch']],
];
async function freesound() {
  for (const [q, tags] of SFX_QUERIES) {
    const url = `https://api.openverse.org/v1/audio/?q=${encodeURIComponent(q)}&license=cc0&source=freesound&page_size=8&mature=false`;
    const res = await get(url, {json: true});
    let n = 0;
    for (const r of res.results ?? []) {
      if (n >= 4) break;
      if (r.license !== 'cc0' || !r.url || (r.duration && r.duration > 20000)) continue;
      const fsId = r.foreign_landing_url?.match(/sounds\/(\d+)/)?.[1] ?? r.id.slice(0, 8);
      const dir = path.join(ASSETS, 'sfx', 'freesound', `${slug(r.title)}-${fsId}`);
      n++;
      if (done(dir)) continue;
      const file = `${slug(r.title) || 'sound'}.mp3`;
      await save(path.join(dir, file), await get(r.url));
      const p = probe(path.join(dir, file));
      await writeMeta(dir, {id: `freesound_${fsId}`, name: r.title, category: 'sfx', format: 'mp3', duration: p.duration,
        source: 'freesound', source_url: r.foreign_landing_url, author: r.creator, license: 'CC0', license_url: r.license_url,
        attribution: null, tags: [...tags, ...(r.tags ?? []).map((t) => t.name).slice(0, 8)], style: [q], file});
      log(`freesound ${fsId} ${r.title}`);
      await sleep(300);
    }
  }
}

// ---------------------------------------------------------------- Vendored component repos (MIT)
const VENDOR = [
  ['opus-motion-library', 'https://github.com/GovinduSasanka/opus-motion-library.git'],
  ['free-remotion-templates', 'https://github.com/RenderComp/free-remotion-templates.git'],
  ['clippkit', 'https://github.com/reactvideoeditor/clippkit.git'],
  ['motion', 'https://github.com/Curvable/motion.git'],
  ['remotion-video-templates', 'https://github.com/AleBrito124356/remotion-video-templates.git'],
  ['remotion-templates', 'https://github.com/reactvideoeditor/remotion-templates.git'],
];
async function vendor() {
  const dir = path.join(ASSETS, 'motion-components', '_vendor');
  await mkdir(dir, {recursive: true});
  const lock = JSON.parse(await readFile(path.join(ASSETS, 'motion-components', 'vendor.lock.json'), 'utf8').catch(() => '{}'));
  for (const [name, url] of VENDOR) {
    const target = path.join(dir, name);
    if (!existsSync(target)) execFileSync('git', ['clone', '-q', '--depth', '1', url, target]);
    if (lock[name]?.commit) {
      try { execFileSync('git', ['-C', target, 'fetch', '-q', '--depth', '1', 'origin', lock[name].commit]); execFileSync('git', ['-C', target, 'checkout', '-q', lock[name].commit]); } catch {}
    }
    lock[name] = {url, commit: execFileSync('git', ['-C', target, 'rev-parse', 'HEAD']).toString().trim()};
    log(`vendor ${name} @ ${lock[name].commit.slice(0, 7)}`);
  }
  await writeFile(path.join(ASSETS, 'motion-components', 'vendor.lock.json'), JSON.stringify(lock, null, 2) + '\n');
}

const steps = [['vendor', vendor], ['polyhaven', polyhaven], ['kenney', kenney], ['khronos', khronos], ['freesound', freesound]];
for (const [k, fn] of steps) {
  if (!want(k)) continue;
  try { await fn(); } catch (e) { log(`${k} failed: ${e.message}`); process.exitCode = 1; }
}
log('done; run `npm run assets:catalog` to rebuild catalog.json');
