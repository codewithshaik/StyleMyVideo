/**
 * Programmatic interface to the motion engine, for the MCP server and the prompt-to-video / QA loop.
 * Everything runs on this machine; nothing is uploaded.
 *
 *   listStyles()                       -> the 14 styles with what each needs
 *   createJob(manifest)                -> writes jobs/<id>/manifest.json
 *   analyzeJob(id)                     -> runs analysis + builds timeline.json (no render)
 *   getTimeline(id) / patchTimeline()  -> read or edit the scene graph (the QA loop's edit surface)
 *   renderJob(id, {ratios, frames})    -> MP4s
 *   checkJob(id, ratio)                -> objective QA: cut/SFX sync vs beats, loudness, contact sheet
 */
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {existsSync, readdirSync} from 'node:fs';
import path from 'node:path';
import {PRESETS} from './presets';
import {SUBTITLE_STYLES} from './presets/subtitle-styles';
import type {Scene, SceneGraph} from './scene-graph/types';
import {runJob} from './pipeline/run-job';
import {renderTimeline} from './pipeline/render';
import {ENGINE_ROOT, TOOLS, jobDir, run} from './pipeline/util';
import type {Manifest} from './pipeline/build-scene-graph';
import type {SfxKit} from './presets/types';
import {sfxTiming} from './pipeline/library';
import {effectScenes, listEffects, type EffectRequest} from './scene-graph/effects';
import {planFromPrompt} from './prompt';

export {listEffects, planFromPrompt};

export const listStyles = () => Object.values(PRESETS).map((p) => ({id: p.id, label: p.label, needs: p.needs,
  aspectRatios: p.aspectRatios, primitives: p.primitives, defaults: p.defaults, status: p.status}));
export const listSubtitleStyles = () => Object.keys(SUBTITLE_STYLES);

const safeId = (id: string) => { if (!/^[\w-]{1,64}$/.test(id)) throw new Error('job id: letters, digits, _ and - only'); return id; };

export async function createJob(m: Manifest & {preset: string}) {
  safeId(m.id);
  if (m.preset !== 'auto' && !PRESETS[m.preset]) throw new Error(`unknown style ${m.preset}; see listStyles()`);
  const dir = jobDir(m.id);
  await mkdir(dir, {recursive: true});
  await writeFile(path.join(dir, 'manifest.json'), JSON.stringify(m, null, 2));
  return {id: m.id, dir};
}

export async function analyzeJob(id: string, opts: {force?: boolean; preset?: string} = {}) {
  const r = await runJob(safeId(id), {render: false, rebuild: true, force: opts.force, preset: opts.preset});
  return summarize(r.timeline);
}

export async function getTimeline(id: string): Promise<SceneGraph> {
  return JSON.parse(await readFile(path.join(jobDir(safeId(id)), 'timeline.json'), 'utf8'));
}

export type TimelinePatch =
  | {op: 'update'; id: string; params?: Record<string, unknown>; startFrame?: number; endFrame?: number; z?: number}
  | {op: 'remove'; id: string}
  | {op: 'add'; scene: Scene}
  | {op: 'shift'; id: string; frames: number};

/** Apply edits to timeline.json (kept on later runs, since a hand-edited timeline wins). */
export async function patchTimeline(id: string, patches: TimelinePatch[]) {
  const g = await getTimeline(id);
  const find = (sid: string) => { const s = g.scenes.find((x) => x.id === sid); if (!s) throw new Error(`no scene ${sid}`); return s; };
  for (const p of patches) {
    if (p.op === 'remove') g.scenes = g.scenes.filter((s) => s.id !== p.id);
    else if (p.op === 'add') { if (g.scenes.some((s) => s.id === p.scene.id)) throw new Error(`duplicate scene ${p.scene.id}`); g.scenes.push(p.scene); }
    else if (p.op === 'shift') { const s = find(p.id); s.startFrame += p.frames; s.endFrame += p.frames; }
    else { const s = find(p.id); Object.assign(s, {...(p.startFrame !== undefined && {startFrame: p.startFrame}), ...(p.endFrame !== undefined && {endFrame: p.endFrame}), ...(p.z !== undefined && {z: p.z})}); if (p.params) s.params = {...s.params, ...p.params}; }
  }
  for (const s of g.scenes) {
    s.startFrame = Math.max(0, Math.round(s.startFrame));
    s.endFrame = Math.min(g.durationInFrames, Math.max(s.startFrame + 1, Math.round(s.endFrame)));
  }
  await writeFile(path.join(jobDir(id), 'timeline.json'), JSON.stringify(g, null, 1));
  return summarize(g);
}

export async function renderJob(id: string, opts: {ratios?: string[]; frames?: [number, number]} = {}) {
  const g = await getTimeline(safeId(id));
  const ratios = opts.ratios ?? [PRESETS[g.preset]?.aspectRatios[0] ?? '9x16'];
  const outputs: string[] = [];
  await mkdir(path.join(jobDir(id), 'out'), {recursive: true});
  for (const ratio of ratios) outputs.push(await renderTimeline({timeline: g, publicDir: path.join(jobDir(id), 'analysis'), ratio: ratio as never,
    out: path.join(jobDir(id), 'out', `${id}-${ratio}.mp4`), frames: opts.frames, quiet: true}));
  return {outputs};
}

/** Objective checks for the QA loop. Each failing check names what to change. */
export async function checkJob(id: string, ratio?: string) {
  const g = await getTimeline(safeId(id));
  const r = ratio ?? PRESETS[g.preset]?.aspectRatios[0] ?? '9x16';
  const video = path.join(jobDir(id), 'out', `${id}-${r}.mp4`);
  if (!existsSync(video)) throw new Error(`render ${r} first`);
  const sync = JSON.parse(await run(TOOLS.python, ['-I', path.join(ENGINE_ROOT, 'scripts/py/verify_sync.py'), video, path.join(jobDir(id), 'timeline.json'), video.replace(/\.mp4$/, '.sfx.wav')], {quiet: true}));
  const sheet = video.replace(/\.mp4$/, '.sheet.jpg');
  const review = JSON.parse(await run('node', [path.join(ENGINE_ROOT, 'scripts/review.mjs'), video, sheet], {quiet: true}));
  const frameMs = 1000 / g.fps;
  const issues: string[] = [];
  if (sync.picture_max_ms !== null && sync.picture_max_ms > frameMs) issues.push(`a cut is ${sync.picture_max_ms} ms off its beat (more than one frame)`);
  if (sync.audio_max_ms !== null && sync.audio_max_ms > 25) issues.push(`a sound cue is ${sync.audio_max_ms} ms off its beat`);
  // Every SFX against its own event: heard where it was placed, and on the frame its picture event lands.
  const heardOff = (sync.cue_heard_off ?? []) as string[];
  if (heardOff.length) issues.push(`${heardOff.length} sound effect${heardOff.length === 1 ? ' is' : 's are'} heard off their placement (over 25 ms for a hit, 40 ms for a whoosh or riser): ${heardOff.slice(0, 5).join(', ')}`);
  // a picture event is only known to the frame (33 ms at 30 fps), so one frame plus 5 ms of measuring slack
  const tol = frameMs + 5;
  if (sync.cue_vs_picture_max_ms !== null && sync.cue_vs_picture_max_ms > tol) {
    const worst = (sync.cue_rows as {id: string; sound_vs_picture_ms: number | null}[]).filter((r) => r.sound_vs_picture_ms !== null && Math.abs(r.sound_vs_picture_ms) > tol);
    issues.push(`${worst.length} sound effect${worst.length === 1 ? '' : 's'} more than one frame from ${worst.length === 1 ? 'its' : 'their'} picture event (worst ${sync.cue_vs_picture_max_ms} ms: ${worst.slice(0, 3).map((r) => r.id).join(', ')})`);
  }
  const lufs = Number(review.lufs);
  if (Number.isFinite(lufs) && Math.abs(lufs + 14) > 1.5) issues.push(`loudness ${lufs} LUFS (target -14)`);
  if (Number(review.truePeak) > -1) issues.push(`true peak ${review.truePeak} dBTP (limit -1)`);
  return {ok: issues.length === 0, issues, sync: {...sync, rows: undefined, cue_rows: undefined}, cues: sync.cue_rows, loudness: {lufs: review.lufs, truePeak: review.truePeak}, sheet};
}

/** Add effects / a grade to an existing timeline (times in seconds). */
export async function addEffects(id: string, effects: EffectRequest[]) {
  const g = await getTimeline(id);
  const subjectZ = g.scenes.find((x) => x.layer === 'cutout')?.z ?? 20;
  // the job's SFX kit (copied into analysis/lib when it ran) so each effect's hits are heard on its frames
  const analysis = path.join(jobDir(id), 'analysis');
  const files = existsSync(path.join(analysis, 'lib')) ? readdirSync(path.join(analysis, 'lib')).sort() : [];
  const kit = {...Object.fromEntries(files.map((f) => [f.match(/^sfx-(\w+)\./)?.[1], `lib/${f}`]).filter(([k]) => k)),
    // the files this job already plays win over stale copies with another extension
    ...Object.fromEntries(g.scenes.filter((x) => x.layer === 'sfx' && x.params.role).map((x) => [String(x.params.role), String(x.params.src)]))} as SfxKit;
  const sfxTimingNow = await sfxTiming(analysis, kit).catch(() => ({}));
  const extra = effectScenes(effects, {fps: g.fps, durationInFrames: g.durationInFrames, subjectZ, preset: g.preset, sound: {sfx: kit, sfxTiming: sfxTimingNow}});
  const taken = new Set(g.scenes.map((x) => x.id));
  for (const x of extra) { let n = 0, sid = x.id; while (taken.has(sid)) sid = `${x.id}-${++n}`; taken.add(sid); x.id = sid; }
  if (extra.some((x) => x.z < subjectZ) && !g.scenes.some((x) => x.layer === 'cutout') && g.media.subject)
    extra.push({id: 'fx-subject', layer: 'cutout', z: subjectZ, preset: g.preset, startFrame: 0, endFrame: g.durationInFrames, params: {}});
  return patchTimeline(id, extra.map((scene) => ({op: 'add' as const, scene})));
}

/**
 * One prompt to a finished, checked video: plan (style, effects, grade, ratio) -> job -> analysis
 * -> render -> QA. Returns the plan, files, QA result and the editable timeline summary.
 */
export async function makeVideo(input: {id: string; prompt: string; video?: string; photos?: string[] | string; clips?: string[]; music?: string;
  audio?: string; speakers?: Manifest['speakers']; title?: string; cta?: string; data?: Manifest['data']; background?: string; chromaKey?: string; seconds?: number}) {
  const plan = planFromPrompt(input.prompt, {video: !!input.video, photos: !!input.photos, clips: !!input.clips?.length, music: !!input.music, speakers: !!input.speakers?.length}, input.seconds ?? 15);
  const {prompt, seconds, ...media} = input;
  await createJob({...media, preset: plan.preset, effects: plan.effects, grade: plan.grade, aspectRatios: plan.aspectRatios, params: {prompt, ...plan.params}} as never);
  const summary = await analyzeJob(input.id);
  // effect times were planned for an assumed length: re-space them over the real duration
  if (plan.effects.length && Math.abs(summary.seconds - (seconds ?? 15)) > 1) {
    const g = await getTimeline(input.id);
    g.scenes = g.scenes.filter((x) => !x.id.startsWith('fx-') || x.layer === 'grade' || x.id === 'fx-subject');
    await writeFile(path.join(jobDir(input.id), 'timeline.json'), JSON.stringify(g, null, 1));
    const again = planFromPrompt(prompt, {video: !!input.video, photos: !!input.photos, clips: !!input.clips?.length, music: !!input.music, speakers: !!input.speakers?.length}, summary.seconds);
    await addEffects(input.id, again.effects);
    plan.effects = again.effects;
  }
  const {outputs} = await renderJob(input.id, {ratios: plan.aspectRatios});
  const check = await checkJob(input.id, plan.aspectRatios[0]).catch((e) => ({ok: false, issues: [String(e.message ?? e)]}));
  return {plan, outputs, check, timeline: await getTimeline(input.id).then(summarize)};
}

function summarize(g: SceneGraph) {
  const layers: Record<string, number> = {};
  for (const s of g.scenes) layers[s.layer] = (layers[s.layer] ?? 0) + 1;
  return {jobId: g.jobId, preset: g.preset, fps: g.fps, durationInFrames: g.durationInFrames, seconds: +(g.durationInFrames / g.fps).toFixed(2),
    words: g.words.length, beats: g.beats.length, headTracked: !!(g.headTrack?.some(Boolean) || g.speakers?.some((s) => s.headTrack)),
    layers, scenes: g.scenes.map((s) => ({id: s.id, layer: s.layer, from: s.startFrame, to: s.endFrame}))};
}

export {ENGINE_ROOT};
