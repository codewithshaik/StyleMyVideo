import {test} from 'node:test';
import assert from 'node:assert/strict';
import {activeWordAt, groupPhrases} from '../src/primitives/WordTimeline';
import {parseLrc, parseTimedWords, parseWhisper} from '../src/pipeline/analyze/transcribe';
import {emphasisWords, guessTone} from '../src/pipeline/analyze/audio';
import {alignScript, buildSceneGraph, pickPreset, speakerTurns} from '../src/pipeline/build-scene-graph';
import {framing} from '../src/scene-graph/framing';
import {beatPulse, planShots} from '../src/primitives/BeatCut';
import {PRESETS} from '../src/presets';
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

test('all 14 presets are ready and build valid scene graphs', () => {
  assert.equal(Object.keys(PRESETS).length, 14);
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
