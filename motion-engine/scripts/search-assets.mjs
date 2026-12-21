#!/usr/bin/env node
/**
 * Search the library (assets, components and link-only sources).
 *   npm run assets:search -- whoosh
 *   npm run assets:search -- "glitch text" --category=captions --limit=5
 *   npm run assets:search -- hdri --license=CC0 --redistributable --json
 * Also importable: `import {searchAssets} from './search-assets.mjs'`.
 */
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function loadLibrary() {
  const cat = JSON.parse(readFileSync(path.join(ROOT, 'assets/catalog.json'), 'utf8'));
  const reg = JSON.parse(readFileSync(path.join(ROOT, 'assets/motion-components/registry.json'), 'utf8'));
  return [...cat.assets.map((a) => ({kind: 'asset', ...a})), ...reg.components.map((c) => ({kind: 'component', ...c})),
    ...cat.links.map((l) => ({kind: 'link', ...l}))];
}

export function searchAssets(query, opts = {}, lib = loadLibrary()) {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const scored = [];
  for (const it of lib) {
    if (opts.category && it.category !== opts.category) continue;
    if (opts.kind && it.kind !== opts.kind) continue;
    if (opts.license && !String(it.license).toLowerCase().includes(opts.license.toLowerCase())) continue;
    if (opts.redistributable && it.redistribution_allowed === false) continue;
    if (opts.commercial && it.commercial_use === false) continue;
    const name = String(it.name ?? '').toLowerCase();
    const tags = (it.tags ?? []).join(' ').toLowerCase();
    const rest = [it.id, it.category, it.description, it.use_for, it.style?.join?.(' '), it.source].join(' ').toLowerCase();
    let score = 0;
    for (const t of terms) {
      if (name.includes(t)) score += 5;
      if (tags.includes(t)) score += 3;
      if (rest.includes(t)) score += 1;
    }
    if (!terms.length || score > 0) scored.push({score: terms.length ? score : 1, it});
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, opts.limit ?? 20).map((s) => s.it);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const argv = process.argv.slice(2);
  const opt = (k) => argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1];
  const q = argv.filter((a) => !a.startsWith('--')).join(' ');
  const res = searchAssets(q, {category: opt('category'), kind: opt('kind'), license: opt('license'), limit: Number(opt('limit') ?? 20),
    redistributable: argv.includes('--redistributable'), commercial: argv.includes('--commercial')});
  if (argv.includes('--json')) console.log(JSON.stringify(res, null, 1));
  else for (const r of res) console.log(`${r.kind.padEnd(9)} ${String(r.category).padEnd(12)} ${String(r.license).padEnd(10)} ${r.name}  →  ${r.file ?? r.source_url}`);
}
