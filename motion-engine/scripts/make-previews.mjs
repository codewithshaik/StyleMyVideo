#!/usr/bin/env node
// Preview images for the catalogue: waveform PNGs for audio, 320px thumbnails for images.
// Written to assets/_previews/<id>.png (source folders stay untouched) and recorded as "preview" in assets/catalog.json.
import {readFileSync, writeFileSync, existsSync, mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catFile = path.join(ROOT, 'assets/catalog.json');
const cat = JSON.parse(readFileSync(catFile, 'utf8'));
let made = 0;
mkdirSync(path.join(ROOT, 'assets/_previews'), {recursive: true});
for (const a of cat.assets) {
  if (!a.file || !existsSync(path.join(ROOT, a.file))) continue;
  const src = path.join(ROOT, a.file);
  const out = path.join(ROOT, 'assets/_previews', `${a.id.replace(/[^\w.-]/g, '_')}.png`);
  const isAudio = /\.(wav|mp3|ogg|flac|m4a)$/i.test(src), isImage = /\.(png|jpe?g|webp)$/i.test(src) && !src.endsWith('.preview.png');
  if (!isAudio && !isImage) continue;
  if (!existsSync(out)) {
    try {
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', src, ...(isAudio ? ['-filter_complex', 'showwavespic=s=480x96:colors=#ffb703', '-frames:v', '1'] : ['-vf', 'scale=320:-2', '-frames:v', '1']), out]);
      made++;
    } catch { continue; }
  }
  a.preview = path.relative(ROOT, out);
}
writeFileSync(catFile, JSON.stringify(cat, null, 1) + '\n');
console.log(`previews: ${made} new, ${cat.assets.filter((a) => a.preview).length} total`);
