// Bridge to the Remotion motion engine (motion-engine/, branch claude/motion-engine).
// - Names: the editor's effect and film-grade ids mapped to the engine's ids (src/scene-graph/effects.ts, src/primitives/grades.tsx).
// - Jobs: a valid engine manifest from a built project, with every effect at its clip time and the grade.
// - Runner: on a machine that has the engine installed (ffmpeg, MediaPipe venv, Chrome), run plan → analyse → render → check.
//   The hosted MCP has none of that, so there it returns the job and the command to run it locally.
// - QA: the engine's measured sync (cuts and sound cues against beats, per frame) and loudness join our QA report.
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {FPS} from './qa.js';

// Editor clip effect id → engine effect id. All 32 creator effects; the engine also has "shake".
export const engineEffectIds = {
  orbit:'orbit', through:'zoom-through', zoom:'digital-zoom', vertigo:'vertigo', reveal:'pull-back', rack:'rack-focus', depth:'depth-scatter',
  blackout:'blackout', spotlight:'spotlight', green:'green-screen', break:'frame-break', phone:'phone', wall:'video-wall', ui:'ui-world',
  clone:'clone', shatter:'shatter', 'before-after':'before-after', sticker:'freeze-sticker', headlines:'headline-wall', sticky:'sticky',
  doodle:'doodle', paper:'paper-cut', glass:'glass-type', stack:'stack', scene:'scene-text', serif:'serif-flow', cover:'cover-story',
  comments:'comments', chips:'chips', prompt:'prompt-box', check:'checklist', chart:'chart-grow',
};

// Editor film-grade name → engine grade id.
export const engineGradeIds = {
  'Blade Runner 2049':'blade-runner-2049', 'La La Land':'la-la-land', 'The Godfather':'the-godfather', 'The Revenant':'the-revenant',
  'The Matrix':'the-matrix', 'Dune':'dune', 'Traffic':'traffic', 'Joker':'joker', 'Mad Max: Fury Road':'mad-max-fury-road', 'Amélie':'amelie',
  'Her':'her', 'Moonlight':'moonlight', 'Barbie':'barbie', 'The Grand Budapest Hotel':'grand-budapest-hotel', 'The Wizard of Oz':'wizard-of-oz',
  'Saving Private Ryan':'saving-private-ryan', 'Drive':'drive', 'The Lighthouse':'the-lighthouse', 'Sin City':'sin-city', 'Chungking Express':'chungking-express',
};

const round = value => Math.round(value * 100) / 100;

// Every placed clip effect, at its time on the timeline, in engine terms, and every effect skill (apply_skill, the "/" menu).
export function engineEffects(project) {
  const clipFx = [...(project.clips || [])].sort((a, b) => a.start - b.start).filter(clip => engineEffectIds[clip.effect]).map(clip => {
    const at = clip.start + (clip.effectStart || 0);
    const duration = Math.min(clip.effectDuration || clip.length, clip.start + clip.length - at);
    return {effect:engineEffectIds[clip.effect], at:round(at), duration:round(Math.max(1 / FPS, duration)), ...(clip.effectText ? {params:{text:clip.effectText}} : {})};
  });
  const skills = (project.effectSkills || []).filter(item => item && item.effect).map(item => ({effect:item.effect, at:round(item.at || 0), duration:round(item.duration || 2.5), ...(item.params ? {params:item.params} : {})}));
  return [...clipFx, ...skills].sort((a, b) => a.at - b.at);
}

// The engine grades the whole video with one look: the one on most of the timeline.
export function engineGrade(project) {
  const time = {};
  for (const clip of project.clips || []) { const id = engineGradeIds[clip.grade?.film]; if (id) time[id] = (time[id] || 0) + clip.length; }
  return Object.entries(time).sort((a, b) => b[1] - a[1])[0]?.[0];
}

export const engineSlug = name => String(name || 'prompt-video').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'prompt-video';

// Where the engine is: MOTION_ENGINE_DIR, or motion-engine/ next to this repo's mcp folder.
export function findEngine(dir = process.env.MOTION_ENGINE_DIR) {
  const candidates = [dir, path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../motion-engine')].filter(Boolean);
  for (const root of candidates) {
    const api = path.join(root, 'src/api.ts'), tsx = path.join(root, 'node_modules/.bin/tsx');
    if (existsSync(api) && existsSync(tsx)) return {root, api, tsx};
  }
  return null;
}

const runnerPath = fileURLToPath(new URL('./motion-engine-runner.mjs', import.meta.url));

// Call one engine API function in a child process (the engine is TypeScript and loads Remotion, so it stays out of this process).
export function callEngine(op, args = [], {engine = findEngine(), timeoutMs = 20 * 60e3} = {}) {
  if (!engine) return Promise.reject(new Error('The motion engine is not installed here. Set MOTION_ENGINE_DIR to its folder (with npm install done).'));
  return new Promise((resolve, reject) => {
    const child = spawn(engine.tsx, [runnerPath], {cwd:engine.root, env:{...process.env, MOTION_ENGINE_API:engine.api}, stdio:['pipe', 'pipe', 'pipe']});
    let out = '', err = '';
    const timer = setTimeout(() => { child.kill('SIGTERM'); reject(new Error(`motion engine ${op} took longer than ${Math.round(timeoutMs / 1000)} s`)); }, timeoutMs);
    child.stdout.on('data', chunk => { out += chunk; });
    child.stderr.on('data', chunk => { err += chunk; if (err.length > 2e5) err = err.slice(-1e5); });
    child.on('error', error => { clearTimeout(timer); reject(error); });
    child.on('close', code => {
      clearTimeout(timer);
      const line = out.trim().split('\n').reverse().find(text => text.startsWith('{"engineResult"'));
      if (!line) return reject(new Error(`motion engine ${op} failed (exit ${code}): ${err.trim().split('\n').slice(-6).join(' ').slice(0, 900)}`));
      const {engineResult, engineError} = JSON.parse(line);
      if (engineError) reject(new Error(`motion engine ${op}: ${engineError}`)); else resolve(engineResult);
    });
    child.stdin.end(JSON.stringify({op, args}));
  });
}

// Turn the engine's check (scripts/py/verify_sync.py + scripts/review.mjs) into QA checks like ours.
export function engineQaChecks(check, fps = FPS) {
  if (!check) return [];
  const frameMs = 1000 / fps, sync = check.sync || {}, loud = check.loudness || {};
  const lufs = Number(loud.lufs), peak = Number(loud.truePeak);
  const rows = [
    {id:'engine_cut_sync', label:'Rendered cuts land within one frame of the beat', passed:sync.picture_max_ms == null || sync.picture_max_ms <= frameMs,
      detail:sync.picture_max_ms == null ? 'no beat cuts in this style' : `worst cut ${sync.picture_max_ms} ms off (one frame = ${round(frameMs)} ms)`},
    {id:'engine_sfx_sync', label:'Rendered sound cues land within 25 ms of the beat', passed:sync.audio_max_ms == null || sync.audio_max_ms <= 25,
      detail:sync.audio_max_ms == null ? 'no beat sound cues' : `worst cue ${sync.audio_max_ms} ms off`},
    {id:'engine_loudness', label:'Rendered loudness is -14 LUFS ±1.5', passed:!Number.isFinite(lufs) || Math.abs(lufs + 14) <= 1.5, detail:Number.isFinite(lufs) ? `${lufs} LUFS` : 'not measured'},
    {id:'engine_true_peak', label:'Rendered true peak is at most -1 dBTP', passed:!Number.isFinite(peak) || peak <= -1, detail:Number.isFinite(peak) ? `${peak} dBTP` : 'not measured'},
  ];
  return rows;
}

// Add the rendered-video checks to a QA report from qaLoop/inspect.
export function mergeEngineCheck(report, check, {fps = FPS, output} = {}) {
  const rows = engineQaChecks(check, fps);
  const failed = rows.filter(row => !row.passed);
  const merged = {...report, checks:[...(report.checks || []), ...rows.map(row => ({id:row.id, label:row.label, passed:row.passed, count:row.passed ? 0 : 1}))],
    remaining:[...(report.remaining || []), ...failed.map(row => ({check:row.id, severity:'error', time:0, at:'render', message:`${row.label}: ${row.detail}.`}))],
    rendered:{output, sheet:check?.sheet, ok:Boolean(check?.ok), issues:check?.issues || [], rows}};
  merged.score = Math.max(0, (report.score ?? 100) - failed.length * 10);
  if (failed.length) merged.status = 'needs review';
  merged.pixelChecked = true;
  return merged;
}

// A manifest the engine's createJob accepts (src/pipeline/build-scene-graph.ts Manifest).
export function manifestFromProject(project, {preset = 'auto', media = [], script, title, cta, music, ratio, id, params} = {}) {
  const file = item => item.path || item.assetName;
  const videos = media.filter(item => (item.kind || 'video') === 'video' && file(item)), photos = media.filter(item => item.kind === 'image' && file(item));
  const audio = music || media.find(item => item.kind === 'audio' && file(item));
  const end = Math.max(0, ...(project.clips || []).map(clip => clip.start + clip.length));
  const effects = engineEffects(project), grade = engineGrade(project);
  const ar = String(ratio || project.ratio || '9:16').replace(':', 'x');
  return {
    id:engineSlug(id || project.name), preset,
    // the product film runs on its own length and uses the footage as clips
    ...(preset === 'app-promo' ? {clips:videos.slice(0, 4).map(file), duration:103 * 28 / 60} : videos[0] ? {video:file(videos[0])} : {duration:round(end || 15)}),
    ...(videos.length > 1 && preset === 'podcast-editorial-16x9' ? {speakers:videos.map((item, index) => ({id:`s${index + 1}`, name:item.speaker || `Speaker ${index + 1}`, video:file(item)}))} : {}),
    ...(videos.length > 1 && preset === 'beat-cut-vlog-lyrics' ? {clips:videos.map(file)} : {}),
    ...(photos.length ? {photos:photos.map(file)} : {}),
    ...(audio ? {music:typeof audio === 'string' ? audio : file(audio), musicVolume:.8} : {}),
    ...(script ? {script} : {}), ...(title ? {title} : {}), ...(cta ? {cta} : {}),
    ...(effects.length ? {effects} : {}), ...(grade ? {grade} : {}),
    aspectRatios:[ar], fps:FPS, sfx:(project.sounds || []).length > 0,
    ...(params ? {params} : {}),
  };
}

export const engineCommand = manifest => `cd motion-engine && mkdir -p jobs/${manifest.id} && save the manifest as jobs/${manifest.id}/manifest.json && npm run build-job -- --job=${manifest.id}`;

// Full local run: create → analyse (transcribe, beats, head track, matte) → render → check.
export async function renderWithEngine(manifest, {frames, ratios, engine = findEngine(), log = () => {}} = {}) {
  if (!engine) return {ran:false, reason:'The motion engine is not installed on this machine (it needs ffmpeg, the MediaPipe venv and Chrome). Run the job locally:', manifest, command:engineCommand(manifest)};
  for (const key of ['video', 'music', 'audio']) if (manifest[key] && !path.isAbsolute(manifest[key])) throw new Error(`${key} must be an absolute file path on this machine for the engine (got "${manifest[key]}").`);
  for (const key of ['video', 'music', 'audio']) if (manifest[key] && !existsSync(manifest[key])) throw new Error(`${key} file not found: ${manifest[key]}`);
  log('createJob'); await callEngine('createJob', [manifest], {engine});
  log('analyzeJob'); const timeline = await callEngine('analyzeJob', [manifest.id], {engine});
  log('renderJob'); const {outputs} = await callEngine('renderJob', [manifest.id, {ratios:ratios || manifest.aspectRatios, ...(frames ? {frames} : {})}], {engine});
  log('checkJob'); const check = await callEngine('checkJob', [manifest.id, (ratios || manifest.aspectRatios)[0]], {engine}).catch(error => ({ok:false, issues:[error.message]}));
  return {ran:true, engine:engine.root, manifest, timeline, outputs, check};
}
