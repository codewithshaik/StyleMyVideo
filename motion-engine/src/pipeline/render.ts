import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {bundle} from '@remotion/bundler';
import {renderMedia, selectComposition} from '@remotion/renderer';
import {ASPECT_RATIOS, type AspectRatio, type SceneGraph} from '../scene-graph/types';
import {browserExecutable} from '../browser';
import {rename, writeFile, unlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {ENGINE_ROOT, TOOLS, log, run} from './util';

const bundles = new Map<string, Promise<string>>();
/** One webpack bundle per public dir (job analysis folder), reused across ratios. */
export const bundleFor = (publicDir: string) => {
  if (!bundles.has(publicDir)) bundles.set(publicDir, bundle({entryPoint: path.join(ENGINE_ROOT, 'src/index.ts'), publicDir}));
  return bundles.get(publicDir)!;
};

export async function renderTimeline(opts: {timeline: SceneGraph; publicDir: string; ratio: AspectRatio; out: string;
  frames?: [number, number]; concurrency?: number | null; quiet?: boolean; loudness?: number | null; snapSfx?: boolean; fine?: boolean}) {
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
    // `fine`: for films made of small interface text, and with color tags so players show the footage unchanged.
    ...(opts.fine ? {crf: 14, jpegQuality: 96, colorSpace: 'bt709' as const, pixelFormat: 'yuv420p' as const} : {crf: 18}),
    frameRange: opts.frames, concurrency: opts.concurrency ?? null,
    // Scenes with many clips on screen fill the frame cache (by default half the memory) and can take the compositor down with it.
    offthreadVideoCacheSizeInBytes: 1.5 * 1024 ** 3, timeoutInMilliseconds: 120_000,
    onProgress: ({progress}) => { const p = Math.floor(progress * 4); if (!opts.quiet && p !== last) { last = p; log(`${opts.timeline.jobId} ${opts.ratio} ${p * 25}%`); } }});
  if (sfxScenes.length) {
    // Sound follows picture: find the frame each cue's visual event really lands on and move the sound there.
    if (opts.snapSfx !== false) await snapSfxToPicture(opts.out, sfxScenes, opts.timeline.fps, opts.frames?.[0] ?? 0, opts.frames?.[1]);
    await mixSfx(opts.out, sfxScenes, opts.publicDir, opts.timeline.fps, opts.frames?.[0] ?? 0, opts.frames?.[1]);
    // What was mixed, for the QA check (verify_sync.py reads it next to the video).
    await writeFile(opts.out.replace(/\.mp4$/, '.sfx.json'), JSON.stringify(sfxScenes.map((x) => ({id: x.id, startFrame: x.startFrame, params: x.params}))));
  }
  // Social platforms play back around -14 LUFS; normalise so voice, music and SFX land there (video stream copied).
  const target = opts.loudness === undefined ? -14 : opts.loudness;
  if (target !== null) {
    await normalizeLoudness(opts.out, target);
  }
  log(`wrote ${path.relative(ENGINE_ROOT, opts.out)}`);
  return opts.out;
}

/** Integrated loudness and true peak of a file's audio (EBU R128), or null if it has no audio. */
export function measureLoudness(file: string) {
  const r = spawnSync(TOOLS.ffmpeg, ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], {encoding: 'utf8'});
  const m = r.stderr?.match(/\{[^{}]*"input_i"[^{}]*\}/);
  if (!m) return null;
  const j = JSON.parse(m[0]);
  const i = Number(j.input_i), tp = Number(j.input_tp);
  return Number.isFinite(i) ? {i, tp} : null;
}

/**
 * Hit the loudness target exactly: measure, apply a static gain with a true-peak limiter at -1.5 dBTP,
 * measure again and correct once more (the limiter can take a little loudness off dense mixes).
 * Static gain keeps the mix's dynamics and the SFX hits intact, unlike single-pass dynamic loudnorm,
 * which undershoots on short clips.
 */
export async function normalizeLoudness(file: string, target: number) {
  for (let pass = 0; pass < 3; pass++) {
    const m = measureLoudness(file);
    if (!m) return; // no audio stream
    const gain = target - m.i;
    if (Math.abs(gain) <= 0.3 && m.tp <= -1) return;
    const tmp = file.replace(/\.mp4$/, '.norm.mp4');
    await run(TOOLS.ffmpeg, ['-y', '-v', 'error', '-i', file, '-map', '0:v', '-map', '0:a', '-c:v', 'copy',
      '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=${Math.pow(10, -1.7 / 20).toFixed(4)}:level=false:attack=1:release=60`,
      '-ar', '48000', '-c:a', 'aac', '-b:a', '256k', tmp], {quiet: true});
    await rename(tmp, file);
  }
}

const SWELL = new Set(['whoosh', 'riser']);
const roleOf = (s: SceneGraph['scenes'][number]) => String(s.params.role ?? (String(s.params.src).match(/sfx-(\w+)/)?.[1] ?? 'hit'));

/**
 * Look at the rendered picture around every SFX cue and move the cue so its transient (attack for hits,
 * peak for whooshes and risers) lands on the frame where its visual event happens: a caption landing,
 * a toggle flipping, a transition covering the frame. Cues whose event is weaker than the clip's own
 * motion keep their planned time. Each cue's search window stops halfway to its neighbours, so two
 * close events keep their own sounds. Mutates the scenes' params (exactSec, eventSec, snappedMs).
 */
async function snapSfxToPicture(file: string, scenes: SceneGraph['scenes'], fps: number, firstFrame: number, lastFrame?: number) {
  const t0 = firstFrame / fps, t1 = lastFrame === undefined ? Infinity : (lastFrame + 1) / fps;
  const cues = scenes.filter((s) => s.params.eventSec !== undefined && s.params.snap !== false)
    .map((s) => ({s, event: Number(s.params.eventSec)})).filter((c) => c.event >= t0 && c.event < t1);
  if (!cues.length) return;
  const evs = [...new Set(cues.map((c) => c.event))].sort((a, b) => a - b);
  const list = cues.map((c) => {
    // farthest a sound may move: a hit 0.22 s; a whoosh or riser only 0.1 s, since it is placed on a cut the preset knows and its
    // picture "peak" is broad (a later animation in the window must not pull it off its cut)
    const reach = SWELL.has(roleOf(c.s)) ? 0.1 : 0.22;
    const i = evs.indexOf(c.event);
    const lo = i > 0 ? Math.max(c.event - reach, (evs[i - 1] + c.event) / 2) : c.event - reach;
    const hi = i < evs.length - 1 ? Math.min(c.event + reach, (evs[i + 1] + c.event) / 2) : c.event + reach;
    return {id: c.s.id, event: c.event - t0, swell: SWELL.has(roleOf(c.s)), lo: lo - t0, hi: hi - t0};
  });
  const tmp = path.join(tmpdir(), `smv-cues-${process.pid}-${Date.now()}.json`);
  await writeFile(tmp, JSON.stringify(list));
  try {
    const seen = JSON.parse(await run(TOOLS.python, ['-I', path.join(ENGINE_ROOT, 'scripts/py/picture_events.py'), file, tmp], {quiet: true})) as Record<string, number | null>;
    for (const c of cues) {
      const at = seen[c.s.id];
      if (at === null || at === undefined) continue;
      const delta = at + t0 - c.event;
      if (Math.abs(delta) < 0.012) continue;
      const p = c.s.params;
      p.planSec = p.planSec ?? c.event;
      p.eventSec = +(c.event + delta).toFixed(4);
      p.snappedMs = Math.round(delta * 1000);
      // move the file start with the event; if it would start before 0, trim into the file instead
      const start = Number(p.exactSec ?? c.s.startFrame / fps) + delta;
      const rate = Number(p.rate ?? 1);
      if (start < 0) { p.trimSec = +(Number(p.trimSec ?? 0) + -start * rate).toFixed(4); p.exactSec = 0; }
      else p.exactSec = +start.toFixed(4);
      c.s.startFrame = Math.max(0, Math.round(Number(p.exactSec) * fps));
    }
  } finally { await unlink(tmp).catch(() => undefined); }
}

/** Mix SFX into a rendered MP4: each starts at its exact time (params.exactSec), with its pitch/rate and level. */
async function mixSfx(file: string, scenes: SceneGraph['scenes'], publicDir: string, fps: number, firstFrame: number, lastFrame?: number) {
  const t0 = firstFrame / fps, t1 = lastFrame === undefined ? Infinity : (lastFrame + 1) / fps;
  const cues = scenes.map((s) => ({src: path.join(publicDir, String(s.params.src)), at: Number(s.params.exactSec ?? s.startFrame / fps),
    rate: Number(s.params.rate ?? 1), vol: Number(s.params.volume ?? 0.6), trim: Number(s.params.trimSec ?? 0), end: s.params.endSec === undefined ? null : Number(s.params.endSec)}))
    .filter((c) => c.at < t1 && c.at + 3 > t0);
  if (!cues.length) return;
  const tmp = file.replace(/\.mp4$/, '.sfx.mp4');
  const inputs = cues.flatMap((c) => ['-i', c.src]);
  const chains = cues.map((c, i) => {
    let skip = c.trim, at = c.at - t0;
    if (at < 0) { skip += -at * c.rate; at = 0; }
    const ms = Math.round(at * 1000);
    // play only this cue's own sound: from `skip` to the file's end-of-sound (a fade of 15 ms so the cut never clicks)
    const end = c.end !== null && c.end > skip + 0.02 ? `:end=${c.end.toFixed(4)}` : '';
    const fade = end ? `afade=t=out:st=${Math.max(0, (c.end! - skip) - 0.015).toFixed(4)}:d=0.015,` : '';
    return `[${i + 1}:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=start=${skip.toFixed(4)}${end},asetpts=PTS-STARTPTS,${fade}` +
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
  // The SFX on their own (no speech or music), so the QA check can hear every cue exactly.
  const stemGraph = `${chains.join(';')};${cues.map((_, i) => `[s${i}]`).join('')}amix=inputs=${cues.length}:normalize=0:duration=longest:dropout_transition=0[a]`;
  await run(TOOLS.ffmpeg, ['-y', '-v', 'error', ...inputs, '-filter_complex', stemGraph.replace(/\[(\d+):a\]/g, (_, n) => `[${Number(n) - 1}:a]`), '-map', '[a]',
    '-ar', '48000', file.replace(/\.mp4$/, '.sfx.wav')], {quiet: true}).catch(() => undefined);
}
