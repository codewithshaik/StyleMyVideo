import {test} from 'node:test';
import assert from 'node:assert/strict';
import {activeWordAt, groupPhrases} from '../src/primitives/WordTimeline';
import {parseLrc, parseTimedWords, parseWhisper} from '../src/pipeline/analyze/transcribe';
import {emphasisWords, guessTone} from '../src/pipeline/analyze/audio';
import {alignScript, buildSceneGraph, pickPreset, speakerTurns} from '../src/pipeline/build-scene-graph';
import {framing} from '../src/scene-graph/framing';
import {beatPulse, planShots} from '../src/primitives/BeatCut';
import {PRESETS} from '../src/presets';
import {APP_PROMO_PARTS} from '../src/presets/app-promo';
import type {PresetContext} from '../src/presets/types';

const words = [
  {word: 'Hello', start: 0, end: 0.4}, {word: 'world.', start: 0.45, end: 0.9},
  {word: 'This', start: 1.6, end: 1.8}, {word: 'is', start: 1.8, end: 1.9}, {word: 'fine', start: 1.9, end: 2.3},
];
const ctx = (over: Partial<PresetContext> = {}): Omit<PresetContext, 'durationInFrames'> => ({words, beats: [0.5, 1, 1.5, 2, 2.5], downbeats: [0.5, 2.5],
  fps: 30, hasSubject: true, photos: ['photos/00.jpg', 'photos/01.jpg', 'photos/02.jpg'], clips: [{src: 'clips/0.mp4'}, {src: 'clips/1.mp4'}],
  speakers: ['a', 'b'], turns: [{speaker: 'a', start: 0, end: 1.5}, {speaker: 'b', start: 1.5, end: 3}], lines: ['Line one', 'Line two'],
  data: [{label: 'Price', value: 450000, prefix: '$'}, {label: 'Beds', value: 3, icon: 'bed'}], emphasis: [4], tone: 'neutral',
  sfx: {whoosh: 'lib/sfx-whoosh.mp3', pop: 'lib/sfx-pop.mp3'}, sprites: [], hasTrack: true, sceneCuts: [], title: 'Title', cta: 'Buy', ...over});

test('activeWordAt finds the word being spoken and nothing in long gaps', () => {
  assert.equal(activeWordAt(words, 0.2), 0);
  assert.equal(activeWordAt(words, 0.5), 1);
  assert.equal(activeWordAt(words, 1.3), -1);
  assert.equal(activeWordAt(words, -1), -1);
});

test('groupPhrases breaks on punctuation, gaps and max words', () => {
  assert.deepEqual(groupPhrases(words, 2).map((x) => x.text), ['Hello world.', 'This is', 'fine']);
});

test('transcript parsers: Whisper JSON, timed words, LRC lyrics', () => {
  assert.deepEqual(parseWhisper({segments: [{words: [{word: ' hi', start: 0.1, end: 0.1}, {word: ' ', start: 0.2, end: 0.3}]}]}), [{word: 'hi', start: 0.1, end: 0.15}]);
  assert.deepEqual(parseTimedWords('0.5 1.0 la la\nbad line'), [{word: 'la la', start: 0.5, end: 1}]);
  const lrc = parseLrc('[00:01.00] one two\n[00:03.50] three', 6);
  assert.deepEqual(lrc.map((w) => w.word), ['one', 'two', 'three']);
  assert.equal(lrc[1].start, 1.6);
  assert.equal(lrc[2].start, 3.5);
});

test('alignScript uses script spelling only when word counts match', () => {
  assert.equal(alignScript(words, 'Hallo world. This is fine')[0].word, 'Hallo');
  assert.equal(alignScript(words, 'completely different length script here now ok yes')[0].word, 'Hello');
});

test('planShots cuts on beats with a minimum shot length and cycles clips', () => {
  const beats = Array.from({length: 20}, (_, i) => i * 0.5);
  const shots = planShots(beats, 10, [{src: 'a'}, {src: 'b'}], 0.9, 3);
  for (const s of shots.slice(1)) assert.ok(beats.includes(s.start), `cut ${s.start} on a beat`);
  for (const s of shots.slice(0, -1)) assert.ok(s.end - s.start >= 0.9);
  assert.deepEqual(shots.slice(0, 3).map((s) => s.clip), [0, 1, 0]);
  assert.ok(shots[2].offset > 0, 'revisited clip continues');
  assert.ok(planShots([], 9, [{src: 'a'}]).length >= 3, 'no beats: even cuts');
  assert.ok(beatPulse([1], 1.0) > 1 && beatPulse([1], 1.5) === 1);
});

test('speakerTurns follows the louder mic and ignores blips', () => {
  const e = (fn: (t: number) => number) => Array.from({length: 60}, (_, i) => [i / 10, fn(i / 10)] as [number, number]);
  const turns = speakerTurns([{speaker: 'a', energy: e((t) => (t < 3 ? 1 : 0.1))}, {speaker: 'b', energy: e((t) => (t >= 3 || (t > 1 && t < 1.2) ? 1 : 0.1))}], 6);
  assert.deepEqual(turns.map((t) => t.speaker), ['a', 'b']);
});

test('tone, emphasis and auto style pick', () => {
  assert.equal(guessTone('a stunning luxury villa with a pool').tone, 'luxury');
  assert.equal(guessTone('merry christmas and a snow day').tone, 'festive');
  assert.deepEqual(emphasisWords(words, Array.from({length: 30}, (_, i) => [i / 10, i > 18 ? 1 : 0.1])), [4]);
  const has = {photos: 0, clips: 0, music: false, speech: true, speakers: 0, track: false};
  assert.equal(pickPreset({id: 'x', preset: 'auto', video: 'v'}, has, 'neutral'), 'word-behind-head');
  assert.equal(pickPreset({id: 'x', preset: 'auto'}, {...has, speakers: 2}, 'neutral'), 'podcast-editorial-16x9');
  assert.equal(pickPreset({id: 'x', preset: 'auto'}, {...has, clips: 3, music: true}, 'neutral'), 'beat-cut-vlog-lyrics');
  assert.equal(pickPreset({id: 'x', preset: 'auto'}, {...has, photos: 5}, 'festive'), 'christmas-paper-collage');
});

test('all 17 presets are ready and build valid scene graphs', () => {
  assert.equal(Object.keys(PRESETS).length, 17);
  for (const p of Object.values(PRESETS)) {
    assert.equal(p.status, 'ready', p.id);
    const g = buildSceneGraph({manifest: {id: 't', preset: p.id}, preset: p.id, ctx: ctx(), duration: 6, media: {video: 'v.mp4', subject: 's.webm'}});
    assert.ok(g.scenes.length > 1, `${p.id} has scenes`);
    const ids = new Set<string>();
    for (const s of g.scenes) {
      assert.ok(s.startFrame >= 0 && s.endFrame > s.startFrame && s.endFrame <= g.durationInFrames, `${p.id}/${s.id} frames ${s.startFrame}-${s.endFrame}`);
      assert.ok(!ids.has(s.id), `${p.id} duplicate id ${s.id}`); ids.add(s.id);
    }
  }
});

test('word-behind-head puts text between background and subject', () => {
  const g = buildSceneGraph({manifest: {id: 't', preset: 'word-behind-head'}, preset: 'word-behind-head', ctx: ctx(), duration: 3, media: {video: 'v.mp4', subject: 's.webm'}});
  const z = (layer: string) => g.scenes.find((s) => s.layer === layer)!.z;
  assert.ok(z('background') < z('text') && z('text') < z('cutout') && z('cutout') < z('caption'));
  assert.equal(g.durationInFrames, 90);
});

test('3d text around speaker draws its ring on both sides of the cutout', () => {
  const g = buildSceneGraph({manifest: {id: 't', preset: '3d-text-around-speaker'}, preset: '3d-text-around-speaker', ctx: ctx(), duration: 3, media: {}});
  const cut = g.scenes.find((s) => s.layer === 'cutout')!.z;
  const back = g.scenes.find((s) => s.params.half === 'back')!.z, front = g.scenes.find((s) => s.params.half === 'front')!.z;
  assert.ok(back < cut && cut < front);
});

test('framing keeps the head in a landscape crop of portrait footage', () => {
  const g = {sourceSize: {width: 1080, height: 1920}, subjectAnchor: {top: 0.15, cx: 0.5}};
  const headY = framing(g, 1920, 1080).toFrameY(0.15);
  assert.ok(headY > 0 && headY < 0.15, `head at ${headY}`);
});

test('smoothTrack removes jitter without lag', async () => {
  const {smoothTrack} = await import('../src/pipeline/analyze/audio');
  const line = Array.from({length: 40}, (_, i) => [i / 100 + (i % 2 ? 0.004 : -0.004), 0.5] as [number, number]);
  const s = smoothTrack(line);
  const jitter = (a: ([number, number] | null)[]) => Math.max(...a.slice(8, 32).map((p, i) => Math.abs(p![0] - (i + 8) / 100)));
  assert.ok(jitter(s) < 0.0015, `jitter ${jitter(s)}`);
  assert.ok(Math.abs(s[20]![0] - 0.2) < 0.002, 'no lag in the middle');
});

test('sfx land their peak on the beat (risers end on it)', () => {
  const g = buildSceneGraph({manifest: {id: 't', preset: 'beat-cut-vlog-lyrics'}, preset: 'beat-cut-vlog-lyrics',
    ctx: ctx({sfx: {whoosh: 'w.wav', riser: 'r.wav', impact: 'i.wav', pop: 'p.wav'},
      sfxTiming: {whoosh: {peak: 0.2, dur: 0.6}, riser: {peak: 2, dur: 2}, impact: {peak: 0.01, dur: 1}, pop: {peak: 0.005, dur: 0.2}}}),
    duration: 6, media: {}});
  const cues = g.scenes.filter((s) => s.layer === 'sfx');
  assert.ok(cues.length > 0);
  for (const c of cues) {
    const kind = String(c.params.src)[0];
    const lead = {w: 0.2, r: 2, i: 0.01, p: 0.005}[kind as 'w'] ?? 0;
    const hit = Number(c.params.exactSec) + lead / Number(c.params.rate) - Number(c.params.trimSec) / Number(c.params.rate);
    // every hit lands on a beat (0.5 s grid in the test ctx) or the start, to the millisecond
    const nearest = Math.min(...[0, 0.5, 1, 1.5, 2, 2.5].map((b) => Math.abs(hit - b)));
    assert.ok(nearest < 0.001 || hit > 2.6, `${c.id} hit at ${hit.toFixed(4)}`);
  }
});

test('one prompt -> style, effects in order without overlap, grade, ratio', async () => {
  const {planFromPrompt} = await import('../src/prompt');
  const p = planFromPrompt('Text behind my head with a vertigo zoom, a shatter transition and a Blade Runner 2049 grade, square', {video: true}, 12);
  assert.equal(p.preset, 'word-behind-head');
  assert.deepEqual(p.effects.map((e) => e.effect), ['vertigo', 'shatter']);
  assert.ok(p.effects[1].at! >= p.effects[0].at! + p.effects[0].duration!);
  assert.equal(p.grade, 'blade-runner-2049');
  assert.deepEqual(p.aspectRatios, ['1x1']);
  assert.equal(planFromPrompt('podcast clip in the style of the matrix', {video: true}).preset, 'word-behind-head', 'falls back when speakers are missing');
  assert.equal(planFromPrompt('the godfather look').grade, 'the-godfather');
  assert.equal(planFromPrompt('amelie colours').grade, 'amelie');
});

test('every effect and grade builds valid scenes', async () => {
  const {EFFECTS, effectScenes} = await import('../src/scene-graph/effects');
  for (const id of Object.keys(EFFECTS)) {
    const sc = effectScenes([{effect: id, at: 1, duration: 2}], {fps: 30, durationInFrames: 150, subjectZ: 20, preset: 'x'});
    assert.ok(sc.length >= 1, id);
    for (const s of sc) assert.ok(s.startFrame === 30 && s.endFrame === 90 || id.startsWith('grade:'), `${id} timing ${s.startFrame}-${s.endFrame}`);
  }
  assert.equal(Object.keys(EFFECTS).filter((k) => k.startsWith('grade:')).length, 20);
});

test('every effect skill plays its sounds on its own picture events, from the frame it starts', async () => {
  const {EFFECTS, effectScenes, effectHits} = await import('../src/scene-graph/effects');
  const sound = {sfx: {whoosh: 'lib/sfx-whoosh.mp3', pop: 'lib/sfx-pop.mp3', click: 'lib/sfx-click.mp3', impact: 'lib/sfx-impact.mp3', shutter: 'lib/sfx-shutter.mp3', riser: 'lib/sfx-riser.mp3'},
    sfxTiming: {whoosh: {peak: 0.3, attack: 0.2, start: 0.1, end: 0.7, dur: 1}, pop: {peak: 0.05, attack: 0.04, start: 0.03, end: 0.15, dur: 1},
      click: {peak: 0.01, attack: 0.008, start: 0.005, end: 0.05, dur: 1}, impact: {peak: 0.05, attack: 0.02, start: 0, end: 1, dur: 2},
      shutter: {peak: 0.1, attack: 0.07, start: 0.03, end: 0.3, dur: 1}}};
  const skills = Object.entries(EFFECTS).filter(([, d]) => d.group === 'skill' || d.group === 'transition').map(([id]) => id);
  assert.ok(skills.length >= 23, `${skills.length} skills`);
  for (const id of skills) {
    const hits = effectHits(id);
    // a caption label and a frame sit under other effects' sounds; everything else makes its own
    if (!['label-caption', 'card-frame'].includes(id)) assert.ok(hits.length >= 1, `${id} has sounds`);
    const sc = effectScenes([{effect: id, at: 1.01}], {fps: 30, durationInFrames: 300, subjectZ: 20, preset: 'x', sound});
    const sfx = sc.filter((s) => s.layer === 'sfx');
    const d = EFFECTS[id].duration ?? 2.5;
    assert.equal(sfx.length, hits.filter((h) => h.at <= d).length, id);
    for (const s of sfx) {
      // the sound is heard on the frame the effect's clock says (the effect starts on frame 30, not at 1.01 s)
      const want = 30 / 30 + hits.find((h) => `${id}: ${h.event}` === s.params.event)!.at;
      assert.ok(Math.abs(Number(s.params.eventSec) - want) < 1e-6, `${id} ${s.params.event}`);
    }
  }
  // the reel format: a composer per skill, a reveal, the skill, its label, then the end grid
  const g = buildSceneGraph({manifest: {id: 't', preset: 'effect-reel', params: {skills: ['toggles', 'tier-list']}}, preset: 'effect-reel', ctx: ctx(), duration: 10, media: {video: 'v.mp4', subject: 's.webm'}});
  const kinds = g.scenes.filter((s) => s.layer === 'fx').map((s) => s.params.kind);
  for (const k of ['slash-command', 'dot-reveal', 'toggles', 'tier-list', 'label-caption', 'end-grid']) assert.ok(kinds.includes(k), k);
  assert.ok(g.scenes.some((s) => s.layer === 'sfx' && String(s.params.event).startsWith('toggles:')));
});

test('effect-reel themes match the template', async () => {
  const {EFFECT_REEL_THEMES} = await import('../src/presets/effect-reel');
  const {readFileSync} = await import('node:fs');
  const t = JSON.parse(readFileSync(new URL('../templates/effect-skills/template.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.fromEntries(t.themes.map((x: {id: string; skills: string[]; word: string}) => [x.id, {skills: x.skills, word: x.word}])), EFFECT_REEL_THEMES);
  const {EFFECTS} = await import('../src/scene-graph/effects');
  for (const th of Object.values(EFFECT_REEL_THEMES)) for (const id of th.skills) assert.ok(EFFECTS[id], id);
});

test('the MCP skill catalog is in step with the engine (npm run skills)', async () => {
  const {skillCatalog} = await import('../src/scene-graph/effects');
  const {readFileSync} = await import('node:fs');
  const file = JSON.parse(readFileSync(new URL('../../mcp/engine-effects.json', import.meta.url), 'utf8'));
  assert.deepEqual(file, JSON.parse(JSON.stringify(skillCatalog())));
});

test('studio-kinetic: hook first, speaker over the big word, a transition at every section, end card last', () => {
  for (const theme of ['neon-blue', 'studio-red', 'burgundy']) {
    const g = buildSceneGraph({manifest: {id: 't', preset: 'studio-kinetic', params: {theme}}, preset: 'studio-kinetic', ctx: ctx(), duration: 10, media: {video: 'v.mp4', subject: 's.webm'}});
    const k = (kind: string) => g.scenes.filter((s) => s.layer === 'studio' && s.params.kind === kind);
    assert.equal(k('hook')[0].startFrame, 0, theme);
    assert.ok(k('endcard')[0].endFrame === g.durationInFrames, theme);
    const subj = k('subject')[0], big = k('big').find((s) => s.params.style !== 'outline');
    if (big) assert.ok(big.z < subj.z, `${theme}: big word behind the speaker`);
    assert.ok(k('drain').length + k('halftone').length + k('pixelcut').length + k('streak').length >= 2, theme);
    assert.ok(g.scenes.every((s) => s.params.theme === undefined || s.params.theme === theme));
  }
});

test('app-promo cuts and sounds sit on whole beats and whole frames', () => {
  const total = APP_PROMO_PARTS.reduce((n, p) => n + p.beats, 0);
  for (const [fps, perBeat] of [[30, 14], [60, 28]] as const) {
    const g = buildSceneGraph({manifest: {id: 't', preset: 'app-promo'}, preset: 'app-promo', ctx: ctx({fps}), duration: (total * perBeat) / fps, media: {}});
    const parts = g.scenes.filter((s) => s.layer === 'promo' && s.id !== 'stage');
    assert.equal(parts.length, APP_PROMO_PARTS.length);
    for (const [i, s] of parts.entries()) {
      assert.equal(s.startFrame % perBeat, 0, `${s.id} starts on a beat`);
      if (i) assert.equal(s.startFrame, parts[i - 1].endFrame, `${s.id} starts where the last scene ends`);
    }
    assert.equal(parts.at(-1)!.endFrame, g.durationInFrames);
    for (const s of g.scenes.filter((x) => x.layer === 'sfx')) {
      const quarter = (Number(s.params.eventSec) * fps) / (perBeat / 4);
      assert.ok(Math.abs(quarter - Math.round(quarter)) < 0.01, `${s.id} is on the grid`);
      assert.equal(s.params.snap, false);
    }
  }
});
