import path from 'node:path';
import {bundle} from '@remotion/bundler';
import {renderMedia, selectComposition} from '@remotion/renderer';
import {ASPECT_RATIOS, type AspectRatio, type SceneGraph} from '../scene-graph/types';
import {browserExecutable} from '../browser';
import {rename} from 'node:fs/promises';
import {ENGINE_ROOT, TOOLS, log, run} from './util';

const bundles = new Map<string, Promise<string>>();
/** One webpack bundle per public dir (job analysis folder), reused across ratios. */
export const bundleFor = (publicDir: string) => {
  if (!bundles.has(publicDir)) bundles.set(publicDir, bundle({entryPoint: path.join(ENGINE_ROOT, 'src/index.ts'), publicDir}));
  return bundles.get(publicDir)!;
};

export async function renderTimeline(opts: {timeline: SceneGraph; publicDir: string; ratio: AspectRatio; out: string;
  frames?: [number, number]; concurrency?: number | null; quiet?: boolean; loudness?: number | null}) {
  if (!(opts.ratio in ASPECT_RATIOS)) throw new Error(`Unknown aspect ratio ${opts.ratio}`);
  const serveUrl = await bundleFor(opts.publicDir);
  // SFX are mixed after the render with ffmpeg at millisecond precision (Remotion places audio on whole
  // frames, up to 16 ms off at 30 fps). Studio previews still play them through the player.
  const sfxScenes = opts.timeline.scenes.filter((s) => s.layer === 'sfx');
  const inputProps = {timeline: {...opts.timeline, scenes: opts.timeline.scenes.filter((s) => s.layer !== 'sfx')}};
  // ANGLE gives WebGL (Text3D) a GPU context in headless Chrome.
  const chromiumOptions = {gl: 'angle' as const};
  const composition = await selectComposition({serveUrl, id: `Job-${opts.ratio}`, inputProps, browserExecutable, chromiumOptions});
  let last = -1;
  await renderMedia({composition, serveUrl, codec: 'h264', outputLocation: opts.out, inputProps, browserExecutable, chromiumOptions,
    frameRange: opts.frames, crf: 18, concurrency: opts.concurrency ?? null,
    onProgress: ({progress}) => { const p = Math.floor(progress * 4); if (!opts.quiet && p !== last) { last = p; log(`${opts.timeline.jobId} ${opts.ratio} ${p * 25}%`); } }});
  if (sfxScenes.length) await mixSfx(opts.out, sfxScenes, opts.publicDir, opts.timeline.fps, opts.frames?.[0] ?? 0, opts.frames?.[1]);
  // Social platforms play back around -14 LUFS; normalise so voice, music and SFX land there (video stream copied).
  const target = opts.loudness === undefined ? -14 : opts.loudness;
  if (target !== null) {
    const tmp = opts.out.replace(/\.mp4$/, '.norm.mp4');
    try {
      await run(TOOLS.ffmpeg, ['-y', '-v', 'error', '-i', opts.out, '-map', '0:v', '-map', '0:a', '-c:v', 'copy',
        '-af', `loudnorm=I=${target}:TP=-1.5:LRA=11`, '-ar', '48000', '-c:a', 'aac', '-b:a', '256k', tmp], {quiet: true});
      await rename(tmp, opts.out);
    } catch { /* no audio stream: keep as rendered */ }
  }
  log(`wrote ${path.relative(ENGINE_ROOT, opts.out)}`);
  return opts.out;
}

/** Mix SFX into a rendered MP4: each starts at its exact time (params.exactSec), with its pitch/rate and level. */
async function mixSfx(file: string, scenes: SceneGraph['scenes'], publicDir: string, fps: number, firstFrame: number, lastFrame?: number) {
  const t0 = firstFrame / fps, t1 = lastFrame === undefined ? Infinity : (lastFrame + 1) / fps;
  const cues = scenes.map((s) => ({src: path.join(publicDir, String(s.params.src)), at: Number(s.params.exactSec ?? s.startFrame / fps),
    rate: Number(s.params.rate ?? 1), vol: Number(s.params.volume ?? 0.6), trim: Number(s.params.trimSec ?? 0)}))
    .filter((c) => c.at < t1 && c.at + 3 > t0);
  if (!cues.length) return;
  const tmp = file.replace(/\.mp4$/, '.sfx.mp4');
  const inputs = cues.flatMap((c) => ['-i', c.src]);
  const chains = cues.map((c, i) => {
    let skip = c.trim, at = c.at - t0;
    if (at < 0) { skip += -at * c.rate; at = 0; }
    const ms = Math.round(at * 1000);
    return `[${i + 1}:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=start=${skip.toFixed(4)},asetpts=PTS-STARTPTS,` +
      `asetrate=${Math.round(48000 * c.rate)},aresample=48000,volume=${c.vol.toFixed(3)},adelay=${ms}|${ms}[s${i}]`;
  });
  const hasAudio = await run(TOOLS.ffprobe, ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', file], {quiet: true})
    .then((o) => String(o ?? '').trim().length > 0).catch(() => false);
  const base = hasAudio ? '[0:a]aformat=sample_rates=48000:channel_layouts=stereo[m];' : '';
  const mixIn = (hasAudio ? '[m]' : '') + cues.map((_, i) => `[s${i}]`).join('');
  const n = cues.length + (hasAudio ? 1 : 0);
  const graph = `${chains.join(';')};${base}${mixIn}amix=inputs=${n}:normalize=0:duration=longest:dropout_transition=0[a]`;
  // No audio track in the render: add silence so the mix spans the whole video (-shortest stops it at the video end).
  const pad = hasAudio ? [] : ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo'];
  const g = hasAudio ? graph : graph.replace(mixIn, `[${cues.length + 1}:a]${mixIn}`).replace(`inputs=${n}`, `inputs=${n + 1}`);
  await run(TOOLS.ffmpeg, ['-y', '-v', 'error', '-i', file, ...inputs, ...pad, '-filter_complex', g, '-map', '0:v', '-map', '[a]',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-shortest', tmp], {quiet: true});
  await rename(tmp, file);
}
