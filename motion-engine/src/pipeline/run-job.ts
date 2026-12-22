/**
 * npm run build-job -- --job=<id> [--ratios=9x16,1x1] [--force] [--rebuild] [--no-render] [--frames=0-90] [--preset=<id>]
 *
 * manifest.json -> analysis (cached in jobs/<id>/analysis) -> timeline.json -> MP4 per aspect ratio in jobs/<id>/out/.
 * Analyse: speech (Whisper or lyrics), beats/onsets/energy (librosa), subject matte + head anchor (MediaPipe),
 * scene cuts (ffmpeg scdet), tracked point (OpenCV), tone (keywords) and loud moments.
 * Then: pick a style (or use the manifest's), pull SFX from the asset library, build the scene graph, render.
 */
import {copyFile, mkdir, readdir, readFile, writeFile} from 'node:fs/promises';
import {existsSync, statSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {type AspectRatio, type SceneGraph, type Speaker, type WordStamp} from '../scene-graph/types';
import {PRESETS} from '../presets';
import type {PresetContext} from '../presets/types';
import {makeProxy, prepareAudio, preparePhoto, proxyClip} from './analyze/media';
import {cleanPlate, segment} from './analyze/segment';
import {parseLrc, parseTimedWords, transcribe} from './analyze/transcribe';
import {analyzeAudio, detectScenes, emphasisWords, guessTone, trackPoint, type BeatAnalysis} from './analyze/audio';
import {alignScript, buildSceneGraph, pickPreset, speakerTurns, type Manifest} from './build-scene-graph';
import {pickSfx, pickSprites, sfxTiming} from './library';
import {headTrack} from './analyze/head';
import {effectsNeedSubject} from '../scene-graph/effects';
import {renderTimeline} from './render';
import {ENGINE_ROOT, TOOLS, jobDir, log, run} from './util';

export type JobResult = {id: string; preset: string; timeline: SceneGraph; analysis: string; outputs: string[]};

export async function runJob(id: string, opts: {ratios?: string[]; force?: boolean; rebuild?: boolean; render?: boolean;
  frames?: [number, number]; preset?: string; concurrency?: number | null} = {}): Promise<JobResult> {
  const dir = jobDir(id);
  const manifest: Manifest = JSON.parse(await readFile(path.join(dir, 'manifest.json'), 'utf8'));
  const force = !!opts.force;
  const fps = manifest.fps ?? 30;
  const analysis = path.join(dir, 'analysis');
  await mkdir(analysis, {recursive: true});
  const abs = (p?: string) => (p ? (path.isAbsolute(p) ? p : path.join(dir, p)) : undefined);
  const must = (p?: string) => { const a = abs(p); if (!a || !existsSync(a)) throw new Error(`File not found: ${a}`); return a; };

  // ---- media
  let main: Awaited<ReturnType<typeof makeProxy>> | undefined;
  if (manifest.video) { main = await makeProxy(must(manifest.video), analysis, fps, force); log(`proxy ${main.info.width}x${main.info.height}, ${main.info.duration.toFixed(2)}s`); }
  const vo = manifest.audio ? await prepareAudio(must(manifest.audio), path.join(analysis, 'vo'), force) : undefined;
  // the product film brings its own original track (synthesised, 128.571 BPM, 92 beats) when none is given
  if ((opts.preset ?? manifest.preset) === 'app-promo') {
    if (!manifest.music) {
      const track = path.join(analysis, 'app-promo-track.wav');
      if (!existsSync(track) || force) await run(TOOLS.python, ['-I', path.join(ENGINE_ROOT, 'scripts/py/app_promo_track.py'), track], {quiet: true});
      manifest.music = track;
    }
    manifest.musicVolume ??= 0.8;
  }
  const music = manifest.music ? await prepareAudio(must(manifest.music), path.join(analysis, 'music'), force) : undefined;

  let photoFiles: string[] = [];
  if (typeof manifest.photos === 'string') {
    const d = must(manifest.photos);
    photoFiles = (await readdir(d)).filter((f) => /\.(jpe?g|png|webp|heic|tiff?)$/i.test(f)).sort().map((f) => path.join(d, f));
  } else photoFiles = (manifest.photos ?? []).map((p) => must(p));
  await mkdir(path.join(analysis, 'photos'), {recursive: true});
  const photos: string[] = [];
  for (const [i, p] of photoFiles.entries()) { await preparePhoto(p, path.join(analysis, 'photos', `${String(i).padStart(2, '0')}.jpg`), force); photos.push(`photos/${String(i).padStart(2, '0')}.jpg`); }

  // interface crops stay lossless: they are shown large and must be sharp
  const plates: Record<string, string> = {};
  for (const [name, p] of Object.entries(manifest.plates ?? {})) {
    if (!/^[\w-]+$/.test(name)) throw new Error(`Bad plate name "${name}"`);
    await mkdir(path.join(analysis, 'plates'), {recursive: true});
    plates[name] = `plates/${name}${path.extname(p).toLowerCase()}`;
    await copyFile(must(p), path.join(analysis, plates[name]));
  }

  const clips: {src: string; kind: 'video'}[] = [];
  if (manifest.clips?.length) {
    await mkdir(path.join(analysis, 'clips'), {recursive: true});
    for (const [i, c] of manifest.clips.entries()) { await proxyClip(must(c), path.join(analysis, 'clips', `${i}.mp4`), fps, force); clips.push({src: `clips/${i}.mp4`, kind: 'video'}); }
  }

  // ---- speakers (podcast): one proxy, matte, anchor and mic per speaker
  const speakers: Speaker[] = [];
  const speakerAudio: {speaker: string; wav: string; m4a: string}[] = [];
  for (const s of manifest.speakers ?? []) {
    const src = must(s.video);
    const sdir = path.join(analysis, `speaker-${s.id}`);
    await mkdir(sdir, {recursive: true});
    const pr = await makeProxy(src, sdir, fps, force);
    await segment(pr.proxy, path.join(sdir, 'subject.webm'), pr.info, fps, force);
    const anchor = JSON.parse(await readFile(path.join(sdir, 'subject.anchor.json'), 'utf8'));
    const ht = await headTrack(pr.proxy, path.join(sdir, 'head.json'), force).catch((e) => { log(`head track failed: ${e.message}`); return undefined; });
    speakers.push({id: s.id, name: s.name, video: `speaker-${s.id}/proxy.mp4`, subject: `speaker-${s.id}/subject.webm`, anchor: {top: anchor.top, cx: anchor.cx}, headTrack: ht});
    const a = s.audio ? await prepareAudio(must(s.audio), path.join(sdir, 'mic'), force) : {wav: pr.wav, m4a: pr.audio};
    speakerAudio.push({speaker: s.id, wav: a.wav, m4a: a.m4a});
    if (!main) main = pr; // first camera sets the frame size
  }

  // ---- duration
  const duration = manifest.duration ?? (speakers.length ? main!.info.duration : main?.info.duration ?? vo?.duration ?? music?.duration ?? 12);

  // ---- words: lyrics / timed words / Whisper on VO, video audio or each speaker
  let words: WordStamp[] = [];
  const timed = abs(manifest.timedWords), lyrics = abs(manifest.lyrics);
  if (lyrics) words = parseLrc(await readFile(must(manifest.lyrics), 'utf8'), duration);
  else if (timed) words = parseTimedWords(await readFile(must(manifest.timedWords), 'utf8'));
  else if (speakerAudio.length) {
    for (const s of speakerAudio) words.push(...await transcribe(s.wav, path.join(analysis, `transcript-${s.speaker}.json`), {model: manifest.whisperModel, language: manifest.language, force}));
    words.sort((a, b) => a.start - b.start);
  } else {
    const wav = vo?.wav ?? main?.wav;
    if (wav) words = await transcribe(wav, path.join(analysis, 'transcript.json'), {model: manifest.whisperModel, language: manifest.language, force});
  }
  const scriptFile = abs(manifest.script);
  const script = scriptFile && existsSync(scriptFile) ? await readFile(scriptFile, 'utf8') : undefined;
  words = alignScript(words, script).filter((w) => w.start < duration);
  log(`${words.length} timed words`);

  // ---- beats + energy
  const empty: BeatAnalysis = {tempo: 0, beats: [], onsets: [], downbeats: [], energy: []};
  const beatsA = music ? await analyzeAudio(music.wav, path.join(analysis, 'beats.json'), force) : empty;
  const speechWav = vo?.wav ?? main?.wav;
  const speechA = speechWav && words.length ? await analyzeAudio(speechWav, path.join(analysis, 'speech-energy.json'), force) : empty;
  const emphasis = emphasisWords(words, speechA.energy);
  const tone = guessTone(`${manifest.title ?? ''} ${script ?? ''} ${words.map((w) => w.word).join(' ')}`);
  log(`tone: ${tone.tone}${music ? `, ${beatsA.beats.length} beats @ ${beatsA.tempo.toFixed(0)} bpm` : ''}`);

  // ---- podcast turns
  let turns: PresetContext['turns'] = [];
  if (speakerAudio.length) {
    const energies = [];
    for (const s of speakerAudio) energies.push({speaker: s.speaker, energy: (await analyzeAudio(s.wav, path.join(analysis, `energy-${s.speaker}.json`), force)).energy});
    turns = speakerTurns(energies, duration);
    log(`speaker turns: ${turns.map((t) => `${t.speaker}@${t.start.toFixed(1)}`).join(' ')}`);
  }

  // ---- style choice
  const has = {photos: photos.length, clips: clips.length, music: !!music, speech: words.length > 0, speakers: speakers.length, track: !!manifest.trackPoint};
  const presetId = opts.preset ?? (manifest.preset === 'auto' ? pickPreset(manifest, has, tone.tone) : manifest.preset);
  const preset = PRESETS[presetId];
  if (!preset) throw new Error(`Unknown preset "${presetId}"`);
  if (manifest.preset === 'auto') log(`auto style -> ${presetId}`);
  const needsVideo = preset.needs.includes('video') || preset.needs.includes('subject');
  if (needsVideo && !main) throw new Error(`${presetId} needs "video" in the manifest`);
  if (preset.needs.includes('photos') && !photos.length) throw new Error(`${presetId} needs "photos"`);
  if (preset.needs.includes('clips') && !clips.length && !photos.length) throw new Error(`${presetId} needs "clips" (or photos)`);
  if (preset.needs.includes('speakers') && !speakers.length) throw new Error(`${presetId} needs "speakers"`);
  if (preset.needs.includes('track') && !manifest.trackPoint) throw new Error(`${presetId} needs "trackPoint" {x, y, t}`);

  // ---- subject matte, tracking, scene cuts (only when the style uses them)
  const wantsSubject = !!main && !speakers.length && (preset.needs.includes('subject') || ['ribbon-talking-head', 'ai-ad-reels-pro'].includes(presetId)
    || effectsNeedSubject(manifest.effects) || !!manifest.chromaKey || (manifest.effects ?? []).length > 0);
  let anchor: {top: number; cx: number} | undefined;
  if (wantsSubject && manifest.chromaKey) {
    // Green screen: key the colour out with ffmpeg (exact edges, no AI matte), then despill.
    const out = path.join(analysis, 'subject.webm');
    if (!existsSync(out) || force) await run(TOOLS.ffmpeg, ['-y', '-v', 'error', '-i', main!.proxy, '-an', '-vf',
      `chromakey=${manifest.chromaKey.replace('#', '0x')}:0.12:0.06,despill=type=${/^#?0*ff0*$/i.test(manifest.chromaKey) ? 'blue' : 'green'},format=yuva420p`,
      '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '30', '-row-mt', '1', out]);
    anchor = {top: 0.12, cx: 0.5};
  } else if (wantsSubject) {
    await segment(main!.proxy, path.join(analysis, 'subject.webm'), main!.info, fps, force);
    if ((manifest.effects ?? []).some((e) => ['orbit', 'vertigo', 'clone'].includes(e.effect)))
      await cleanPlate(main!.proxy, path.join(analysis, 'subject.webm'), path.join(analysis, 'cleanplate.jpg'), force);
    const a = JSON.parse(await readFile(path.join(analysis, 'subject.anchor.json'), 'utf8'));
    anchor = {top: a.top, cx: a.cx};
  }
  if (manifest.background) await preparePhoto(must(manifest.background), path.join(analysis, 'background.jpg'), force);
  const head = main && !speakers.length && (wantsSubject || presetId === 'elegant-flow')
    ? await headTrack(main.proxy, path.join(analysis, 'head.json'), force).catch((e) => { log(`head track failed: ${e.message}`); return undefined; })
    : undefined;
  if (manifest.chromaKey && head?.some(Boolean)) {
    const pts = head.filter(Boolean) as [number, number, number][];
    const mid = pts[Math.floor(pts.length / 2)];
    anchor = {top: Math.max(0, mid[1] - mid[2] * 0.75), cx: mid[0]};
  }
  const track = manifest.trackPoint && main ? await trackPoint(main.proxy, manifest.trackPoint, path.join(analysis, 'track.json'), force) : undefined;
  const sceneCuts = main && !speakers.length ? await detectScenes(main.proxy).catch(() => []) : [];

  // ---- audio for the render
  let audio: string | undefined = vo ? 'vo.m4a' : main && !speakers.length ? 'audio.m4a' : undefined;
  if (speakerAudio.length) {
    const mix = path.join(analysis, 'podcast-mix.m4a');
    if (!existsSync(mix) || force) await run(TOOLS.ffmpeg, ['-y', '-v', 'error', ...speakerAudio.flatMap((s) => ['-i', s.m4a]),
      '-filter_complex', `amix=inputs=${speakerAudio.length}:normalize=0`, '-c:a', 'aac', '-b:a', '192k', mix]);
    audio = 'podcast-mix.m4a';
  }
  if (main && !vo && !speakers.length && presetId === 'beat-cut-vlog-lyrics') audio = undefined; // music only

  // ---- library
  const sfx = manifest.sfx === false ? {} : await pickSfx(analysis, id);
  const sprites = await pickSprites(analysis);
  // the product film crops its clips around the speaker's face: a light 10-per-second face path per clip
  const clipHeads: [number, number, number][][] = [];
  if (presetId === 'app-promo') for (const [i, c] of clips.entries()) {
    const t = await headTrack(path.join(analysis, c.src), path.join(analysis, 'clips', `${i}.head.json`), force).catch((e) => { log(`head track failed: ${e.message}`); return []; });
    let lastFace = t.find(Boolean) ?? [0.5, 0.3, 0.12] as [number, number, number];
    clipHeads.push(t.filter((_, k) => k % Math.round(fps / 10) === 0).map((x) => { lastFace = x ?? lastFace; return lastFace.map((v) => +v.toFixed(4)) as [number, number, number]; }));
  }
  const timing = await sfxTiming(analysis, sfx).catch(() => ({}));

  const lines = (script ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  const ctx: Omit<PresetContext, 'durationInFrames'> = {
    words, beats: beatsA.beats, downbeats: beatsA.downbeats, fps, hasSubject: !!anchor || speakers.length > 0,
    photos, clips: clips.length ? clips : main && presetId === 'beat-cut-vlog-lyrics' ? [{src: 'proxy.mp4', kind: 'video'}] : [],
    speakers: speakers.map((s) => s.id), turns, lines, title: manifest.title, subtitle: manifest.subtitle, cta: manifest.cta,
    data: manifest.data ?? [], emphasis, tone: tone.tone, sfx, sfxTiming: timing, sprites, hasTrack: !!track, sceneCuts, clipHeads, plates,
  };
  const timeline = buildSceneGraph({
    manifest, preset: presetId, ctx, duration,
    media: {video: main && !speakers.length ? 'proxy.mp4' : undefined, subject: anchor ? 'subject.webm' : undefined, audio,
      music: music ? 'music.m4a' : undefined, musicVolume: manifest.musicVolume ?? (words.length && !lyrics ? 0.25 : 0.9), photos, clips: clips.map((c) => c.src)},
    sourceSize: main ? {width: main.info.width, height: main.info.height} : undefined, subjectAnchor: anchor, speakers: speakers.length ? speakers : undefined, track, headTrack: head,
  });

  // A hand-edited timeline wins unless --rebuild/--force (or the preset changed).
  const timelineFile = path.join(dir, 'timeline.json');
  let final = timeline;
  if (existsSync(timelineFile) && !opts.rebuild && !force) {
    const saved = JSON.parse(await readFile(timelineFile, 'utf8')) as SceneGraph;
    if (saved.preset === timeline.preset && statSync(timelineFile).mtimeMs > statSync(path.join(dir, 'manifest.json')).mtimeMs) final = saved;
  }
  if (final === timeline) await writeFile(timelineFile, JSON.stringify(timeline, null, 1));
  log(`timeline: ${final.preset}, ${final.scenes.length} scenes, ${final.durationInFrames} frames`);

  const outputs: string[] = [];
  if (opts.render !== false) {
    const ratios = (opts.ratios ?? manifest.aspectRatios ?? [preset.aspectRatios[0]]) as AspectRatio[];
    const out = path.join(dir, 'out');
    await mkdir(out, {recursive: true});
    for (const ratio of ratios) outputs.push(await renderTimeline({timeline: final, publicDir: analysis, ratio, out: path.join(out, `${id}-${ratio}.mp4`), frames: opts.frames, concurrency: opts.concurrency, fine: final.preset === 'app-promo'}));
  }
  return {id, preset: final.preset, timeline: final, analysis, outputs};
}

// ---- CLI
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
  const flag = (name: string) => process.argv.includes(`--${name}`);
  const id = arg('job');
  if (!id) { console.error('Usage: npm run build-job -- --job=<id> [--ratios=9x16,1x1] [--force] [--rebuild] [--no-render] [--frames=a-b] [--preset=id]'); process.exit(1); }
  runJob(id, {ratios: arg('ratios')?.split(','), force: flag('force'), rebuild: flag('rebuild'), render: !flag('no-render'),
    frames: arg('frames')?.split('-').map(Number) as [number, number] | undefined, preset: arg('preset')})
    .catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
}
