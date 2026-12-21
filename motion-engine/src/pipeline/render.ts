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
  const inputProps = {timeline: opts.timeline};
  // ANGLE gives WebGL (Text3D) a GPU context in headless Chrome.
  const chromiumOptions = {gl: 'angle' as const};
  const composition = await selectComposition({serveUrl, id: `Job-${opts.ratio}`, inputProps, browserExecutable, chromiumOptions});
  let last = -1;
  await renderMedia({composition, serveUrl, codec: 'h264', outputLocation: opts.out, inputProps, browserExecutable, chromiumOptions,
    frameRange: opts.frames, crf: 18, concurrency: opts.concurrency ?? null,
    onProgress: ({progress}) => { const p = Math.floor(progress * 4); if (!opts.quiet && p !== last) { last = p; log(`${opts.timeline.jobId} ${opts.ratio} ${p * 25}%`); } }});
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
