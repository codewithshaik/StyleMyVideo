import {copyFile, mkdir} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {loadLibrary, searchAssets} from '../../scripts/search-assets.mjs';
import type {SfxKit} from '../presets/types';
import {ENGINE_ROOT, TOOLS, log, run} from './util';

const SFX_QUERIES: Record<keyof SfxKit, string> = {
  whoosh: 'whoosh swoosh', impact: 'impact boom', pop: 'pop', riser: 'riser', click: 'click',
  ding: 'ding notification', glitch: 'glitch', shutter: 'camera shutter',
};

/**
 * The "search the asset library" step: pick a CC0, redistributable SFX per role and copy it
 * into the job's public dir so the renderer can reach it. Deterministic per job id.
 */
export async function pickSfx(analysisDir: string, jobId: string): Promise<SfxKit> {
  const lib = (() => { try { return loadLibrary(); } catch { return []; } })();
  if (!lib.length) { log('no asset catalog (run npm run assets:catalog); skipping SFX'); return {}; }
  const kit: SfxKit = {};
  await mkdir(path.join(analysisDir, 'lib'), {recursive: true});
  const seed = [...jobId].reduce((h, c) => h + c.charCodeAt(0), 0);
  for (const [role, q] of Object.entries(SFX_QUERIES) as [keyof SfxKit, string][]) {
    const hits = searchAssets(q, {category: 'sfx', kind: 'asset', redistributable: true, commercial: true, limit: 6}, lib)
      .filter((h) => h.file && (h.duration ?? 1) <= 6 && existsSync(path.join(ENGINE_ROOT, h.file)));
    // Hits should be short and tight; whooshes/risers can be longer.
    const short = role === 'whoosh' || role === 'riser' ? hits : [...hits].sort((a, b) => (a.duration ?? 9) - (b.duration ?? 9)).filter((h, i) => i < 3 || (h.duration ?? 9) <= 1.2);
    const hit = short[seed % Math.max(1, Math.min(short.length, 3))];
    if (!hit?.file) continue;
    const dest = `lib/sfx-${role}${path.extname(hit.file)}`;
    await copyFile(path.join(ENGINE_ROOT, hit.file), path.join(analysisDir, dest));
    kit[role] = dest;
  }
  log(`sfx kit: ${Object.keys(kit).join(', ') || 'none'}`);
  return kit;
}

/** Peak offset and length of each kit sound, so hits land their loudest moment on the beat. */
export async function sfxTiming(analysisDir: string, kit: SfxKit) {
  const entries = Object.entries(kit) as [keyof SfxKit, string][];
  if (!entries.length) return {};
  const files = entries.map(([, f]) => path.join(analysisDir, f));
  const res = JSON.parse(await run(TOOLS.python, ['-I', path.join(ENGINE_ROOT, 'scripts/py/sfx_timing.py'), ...files], {quiet: true}));
  return Object.fromEntries(entries.map(([k], i) => [k, res[files[i]]]));
}

/** A few Kenney particle sprites (CC0) for sprite overlays. */
export async function pickSprites(analysisDir: string, n = 4): Promise<string[]> {
  const dir = path.join(ENGINE_ROOT, 'assets/vfx/kenney/particle-pack');
  if (!existsSync(dir)) return [];
  const {readdir} = await import('node:fs/promises');
  const walk = async (d: string): Promise<string[]> => (await Promise.all((await readdir(d, {withFileTypes: true}))
    .map((e) => e.isDirectory() ? walk(path.join(d, e.name)) : Promise.resolve([path.join(d, e.name)])))).flat();
  const pngs = (await walk(dir)).filter((f) => /star|spark|flare|light/i.test(path.basename(f)) && f.endsWith('.png')).slice(0, n);
  const out: string[] = [];
  for (const [i, f] of pngs.entries()) { const dest = `lib/sprite-${i}.png`; await copyFile(f, path.join(analysisDir, dest)); out.push(dest); }
  return out;
}
