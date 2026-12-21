/**
 * Render every effect and every film grade on real footage, one labelled segment each, for review.
 *   npx tsx scripts/effects-gallery.ts [--source=test-word-behind-head] [--only=fx|grades] [--seconds=2]
 * Needs a job whose analysis has proxy.mp4, subject.webm and head.json (any talking-head job).
 */
import {mkdir, readFile, rm, symlink, writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {EFFECTS, effectScenes} from '../src/scene-graph/effects';
import type {Scene, SceneGraph} from '../src/scene-graph/types';
import {renderTimeline} from '../src/pipeline/render';
import {jobDir} from '../src/pipeline/util';

const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1];
const source = arg('source') ?? 'test-word-behind-head';
const only = arg('only');
const fps = 30;

async function gallery(name: string, ids: string[], seconds: number) {
  const src = await readFile(path.join(jobDir(source), 'timeline.json'), 'utf8').then((t) => JSON.parse(t) as SceneGraph);
  const dir = jobDir(name);
  await mkdir(path.join(dir, 'out'), {recursive: true});
  const analysis = path.join(dir, 'analysis');
  if (existsSync(analysis)) await rm(analysis, {recursive: true});
  await symlink(path.join(jobDir(source), 'analysis'), analysis);
  const seg = Math.round(seconds * fps);
  const srcFrames = Math.round((src.durationInFrames / fps) * fps);
  const scenes: Scene[] = [];
  const labels: {id: string; label: string; at: number}[] = [];
  ids.forEach((id, i) => {
    const s = i * seg, e = s + seg;
    // restart the footage each segment (cycle through the clip) so the subject is always on screen
    const off = ((i * 37) % Math.max(1, srcFrames - seg)) - s;
    scenes.push({id: `bg-${i}`, layer: 'background', z: 0, preset: 'gallery', startFrame: s, endFrame: e, params: {offsetFrames: off}});
    scenes.push({id: `cut-${i}`, layer: 'cutout', z: 20, preset: 'gallery', startFrame: s, endFrame: e, params: {offsetFrames: off}});
    for (const x of effectScenes([{effect: id, at: 0, duration: seconds}], {fps, durationInFrames: seg, subjectZ: 20, preset: 'gallery'})) {
      scenes.push({...x, id: `${x.id}-${i}`, startFrame: x.startFrame + s, endFrame: x.endFrame + s, params: {...x.params, offsetFrames: off}});
    }
    scenes.push({id: `label-${i}`, layer: 'caption', z: 95, preset: 'gallery', startFrame: s, endFrame: e,
      params: {variant: 'tracked', text: `${i + 1}. ${EFFECTS[id].label}`, x: 0.5, y: 0.955, size: 0.034, color: '#fff', font: 'sans', uppercase: false, maxWidth: 0.9}});
    labels.push({id, label: EFFECTS[id].label, at: s / fps});
  });
  const g: SceneGraph = {...src, jobId: name, preset: 'gallery', durationInFrames: ids.length * seg, words: [], beats: [], downbeats: [], scenes,
    media: {...src.media, audio: undefined, music: undefined}};
  await writeFile(path.join(dir, 'timeline.json'), JSON.stringify(g, null, 1));
  await writeFile(path.join(dir, 'labels.json'), JSON.stringify(labels, null, 1));
  const out = path.join(dir, 'out', `${name}-9x16.mp4`);
  await renderTimeline({timeline: g, publicDir: analysis, ratio: '9x16', out, loudness: null});
  return out;
}

const pick = arg('ids')?.split(',');
const fx = pick ?? Object.keys(EFFECTS).filter((k) => !k.startsWith('grade:'));
const grades = Object.keys(EFFECTS).filter((k) => k.startsWith('grade:'));
if (only !== 'grades') console.log(await gallery(pick ? 'effects-fixcheck' : 'effects-gallery', fx, Number(arg('seconds') ?? 2)));
if (only !== 'fx' && !pick) console.log(await gallery('grades-gallery', grades, 1.5));
