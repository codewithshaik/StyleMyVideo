#!/usr/bin/env node
/**
 * Creates one test job per preset (jobs/test-<preset>/manifest.json) from:
 *   - FOOTAGE_A / FOOTAGE_B: two talking-head clips (defaults: Shaik's raw footage folder)
 *   - jobs/_media/*: CC0 / public-domain photos and a synthesised beat (npm run test:media)
 *   - voice-overs made with macOS `say` (test only)
 * Then: npm run test:e2e  (renders every job, 9:16 unless the preset is 16:9-first)
 */
import {mkdir, writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(process.env.HOME, 'Documents/AI Video Editor/raw footage');
const A = process.env.FOOTAGE_A ?? path.join(RAW, 'C5949.MOV');
const B = process.env.FOOTAGE_B ?? path.join(RAW, 'C5951.MOV');
const M = (p) => path.join(ROOT, 'jobs/_media', p);
const say = async (dir, text) => {
  const f = path.join(dir, 'vo.aiff');
  if (!existsSync(f)) execFileSync('say', ['-r', '175', '-o', f, text]);
  return 'vo.aiff';
};
const VO_HOME = 'Welcome to this stunning three bedroom home. Sunlight fills the open living room. The kitchen is made for long dinners. Book your private viewing today.';
const VO_HISTORY = 'In the nineteen twenties, cities changed faster than ever. Streets filled with cars. Families moved into new apartment blocks. And the modern city was born.';
const VO_AD = 'Meet the headphones that change how you listen. Three times the battery. Twelve thousand happy users. Try them free today.';
const photos = (set, n = 6) => Array.from({length: n}, (_, i) => M(`${set}/${String(i).padStart(2, '0')}.jpg`)).filter(existsSync);
const jobs = {
  'word-behind-head': {video: A},
  'real-estate-bounce': {photos: photos('property'), vo: VO_HOME},
  '3d-text-around-speaker': {video: B},
  '3d-real-estate-flythrough': {photos: [...photos('exterior', 3), ...photos('property', 3)], vo: VO_HOME, title: 'Maple Street 12',
    data: [{label: 'Price', value: 485000, prefix: '$'}, {label: 'Beds', value: 3, icon: 'bed'}, {label: 'Baths', value: 2, icon: 'bath'}, {label: 'sq ft', value: 1850, icon: 'area'}]},
  'real-estate-tracked-3d-text': {video: B, trackPoint: {x: 0.5, y: 0.42, t: 1}, params: {labels: ['Elite Club', 'Gaming Chair', 'Studio Setup']}},
  'ribbon-talking-head': {video: A, title: 'Shaik', subtitle: 'Founder, StyleMyVideo', cta: 'Follow for more'},
  'ai-ad-reels-pro': {photos: photos('product', 3), vo: VO_AD, title: 'Hear More', cta: 'Try them free', subtitle: 'Link in bio',
    data: [{label: 'battery', value: 3, suffix: 'x'}, {label: 'happy users', value: 12000, suffix: '+'}, {label: 'rating', value: 4.9, decimals: 1}]},
  'real-estate-glow-caption': {photos: photos('property'), vo: VO_HOME},
  'real-estate-dynamic-caption': {photos: photos('exterior', 3), vo: VO_HOME},
  'elegant-flow': {video: B, data: [{label: 'Focus', value: 92, suffix: '%'}, {label: 'Calm', value: 78, suffix: '%'}], aspectRatios: ['9x16', '1x1', '16x9']},
  'podcast-editorial-16x9': {speakers: [{id: 'host', name: 'Host', video: A}, {id: 'guest', name: 'Guest', video: B}], params: {names: {host: 'Shaik · Host', guest: 'Shaik · Guest'}}, aspectRatios: ['16x9']},
  'beat-cut-vlog-lyrics': {clips: [A, B], music: M('music/beat-120.wav'), lyrics: true, duration: 14},
  'vox-style-collage': {photos: photos('archive'), vo: VO_HISTORY, title: 'How the modern city was born'},
  'christmas-paper-collage': {photos: photos('christmas', 4), music: M('music/beat-120.wav'), duration: 12, title: 'Merry Christmas',
    script: 'From our family to yours\nWarm lights, long nights\nSee you in the new year'},
  auto: {video: A},
};
for (const [preset, j] of Object.entries(jobs)) {
  const id = `test-${preset}`;
  const dir = path.join(ROOT, 'jobs', id);
  await mkdir(dir, {recursive: true});
  const m = {id, preset: preset === 'auto' ? 'auto' : preset, fps: 30, language: 'en', whisperModel: 'small', ...j};
  if (j.vo) { m.audio = await say(dir, j.vo); delete m.vo; }
  if (j.lyrics) { await writeFile(path.join(dir, 'lyrics.lrc'), '[00:00.50] Feel the beat\n[00:02.50] Every cut\n[00:04.50] Lands on time\n[00:06.50] Move with me\n[00:08.50] All night long\n[00:10.50] One more time\n'); m.lyrics = 'lyrics.lrc'; }
  if (j.script) { await writeFile(path.join(dir, 'script.txt'), j.script); m.script = 'script.txt'; }
  await writeFile(path.join(dir, 'manifest.json'), JSON.stringify(m, null, 2));
  console.log(id);
}
