/**
 * npm run build-job -- --job=<id> [--ratios=9x16,1x1] [--force] [--no-render] [--frames=0-90]
 * manifest.json -> analysis (cached) -> timeline.json -> MP4 per aspect ratio in jobs/<id>/out/.
 */
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {bundle} from '@remotion/bundler';
import {renderMedia, selectComposition} from '@remotion/renderer';
import {ASPECT_RATIOS, type AspectRatio, type SceneGraph} from '../scene-graph/types';
import {browserExecutable} from '../browser';
import {makeProxy} from './analyze/media';
import {segment} from './analyze/segment';
import {parseTimedWords, transcribe} from './analyze/transcribe';
import {beats as loadBeats} from './analyze/beats';
import {buildSceneGraph, type Manifest} from './build-scene-graph';
import {ENGINE_ROOT, jobDir, log} from './util';

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const flag = (name: string) => process.argv.includes(`--${name}`);

async function main() {
  const id = arg('job');
  if (!id) throw new Error('Usage: npm run build-job -- --job=<id>');
  const dir = jobDir(id);
  const manifest: Manifest = JSON.parse(await readFile(path.join(dir, 'manifest.json'), 'utf8'));
  const force = flag('force');
  const fps = manifest.fps ?? 30;
  const analysis = path.join(dir, 'analysis');
  await mkdir(analysis, {recursive: true});
  const abs = (p?: string) => (p ? (path.isAbsolute(p) ? p : path.join(dir, p)) : undefined);

  const video = abs(manifest.video);
  if (!video || !existsSync(video)) throw new Error(`Video not found: ${video}`);
  const {proxy, wav, info} = await makeProxy(video, analysis, fps, force);
  log(`proxy ${info.width}x${info.height}, ${info.duration.toFixed(2)}s`);

  const timed = abs(manifest.timedWords);
  const words = timed ? parseTimedWords(await readFile(timed, 'utf8'))
    : await transcribe(wav, path.join(analysis, 'transcript.json'), {model: manifest.whisperModel, language: manifest.language, force});
  log(`${words.length} timed words`);

  const needsSubject = manifest.preset !== 'real-estate-glow-caption';
  if (needsSubject) await segment(proxy, path.join(analysis, 'subject.webm'), info, fps, force);
  const beatTimes = await loadBeats(path.join(analysis, 'beats.json'));
  const script = abs(manifest.script);

  const anchorFile = path.join(analysis, 'subject.anchor.json');
  const anchor = needsSubject && existsSync(anchorFile) ? JSON.parse(await readFile(anchorFile, 'utf8')) : undefined;
  const timeline: SceneGraph = buildSceneGraph({
    manifest, words, beats: beatTimes, fps, duration: info.duration,
    media: {video: 'proxy.mp4', subject: needsSubject ? 'subject.webm' : undefined, audio: 'audio.m4a'},
    sourceSize: {width: info.width, height: info.height},
    subjectAnchor: anchor ? {top: anchor.top, cx: anchor.cx} : undefined,
    script: script && existsSync(script) ? await readFile(script, 'utf8') : undefined,
  });
  // A hand-edited timeline wins unless --rebuild is passed.
  const timelineFile = path.join(dir, 'timeline.json');
  const final: SceneGraph = existsSync(timelineFile) && !flag('rebuild') && !force
    ? JSON.parse(await readFile(timelineFile, 'utf8')) : timeline;
  if (final === timeline) await writeFile(timelineFile, JSON.stringify(timeline, null, 1));
  log(`timeline: ${final.scenes.length} scenes, ${final.durationInFrames} frames`);
  if (flag('no-render')) return;

  const ratios = (arg('ratios')?.split(',') ?? manifest.aspectRatios ?? ['9x16']) as AspectRatio[];
  log('bundling');
  const serveUrl = await bundle({entryPoint: path.join(ENGINE_ROOT, 'src/index.ts'), publicDir: analysis});
  const out = path.join(dir, 'out');
  await mkdir(out, {recursive: true});
  const frames = arg('frames')?.split('-').map(Number) as [number, number] | undefined;
  for (const ratio of ratios) {
    if (!(ratio in ASPECT_RATIOS)) throw new Error(`Unknown aspect ratio ${ratio}`);
    const inputProps = {timeline: final};
    const composition = await selectComposition({serveUrl, id: `Job-${ratio}`, inputProps, browserExecutable});
    const outputLocation = path.join(out, `${id}-${ratio}.mp4`);
    let last = -1;
    await renderMedia({composition, serveUrl, codec: 'h264', outputLocation, inputProps, browserExecutable,
      frameRange: frames, crf: 18,
      onProgress: ({progress}) => { const p = Math.floor(progress * 10); if (p !== last) { last = p; log(`${ratio} ${p * 10}%`); } }});
    log(`wrote ${path.relative(ENGINE_ROOT, outputLocation)}`);
  }
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
