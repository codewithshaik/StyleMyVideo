import {test} from 'node:test';
import assert from 'node:assert/strict';
import {activeWordAt, groupPhrases} from '../src/primitives/WordTimeline';
import {parseTimedWords, parseWhisper} from '../src/pipeline/analyze/transcribe';
import {alignScript, buildSceneGraph} from '../src/pipeline/build-scene-graph';
import {framing} from '../src/scene-graph/framing';

const words = [
  {word: 'Hello', start: 0, end: 0.4}, {word: 'world.', start: 0.45, end: 0.9},
  {word: 'This', start: 1.6, end: 1.8}, {word: 'is', start: 1.8, end: 1.9}, {word: 'fine', start: 1.9, end: 2.3},
];

test('activeWordAt finds the word being spoken and nothing in long gaps', () => {
  assert.equal(activeWordAt(words, 0.2), 0);
  assert.equal(activeWordAt(words, 0.5), 1);
  assert.equal(activeWordAt(words, 1.3), -1);
  assert.equal(activeWordAt(words, -1), -1);
});

test('groupPhrases breaks on punctuation, gaps and max words', () => {
  const p = groupPhrases(words, 2);
  assert.deepEqual(p.map((x) => x.text), ['Hello world.', 'This is', 'fine']);
});

test('parseWhisper flattens segments and trims words', () => {
  const w = parseWhisper({segments: [{words: [{word: ' hi', start: 0.1, end: 0.1}, {word: ' ', start: 0.2, end: 0.3}]}]});
  assert.deepEqual(w, [{word: 'hi', start: 0.1, end: 0.15}]);
  assert.deepEqual(parseTimedWords('0.5 1.0 la la\nbad line'), [{word: 'la la', start: 0.5, end: 1}]);
});

test('alignScript uses script spelling only when word counts match', () => {
  assert.equal(alignScript(words, 'Hallo world. This is fine')[0].word, 'Hallo');
  assert.equal(alignScript(words, 'completely different length script here now ok yes')[0].word, 'Hello');
});

test('word-behind-head puts text between background and subject', () => {
  const g = buildSceneGraph({manifest: {id: 't', preset: 'word-behind-head'}, words, beats: [], fps: 30, duration: 3,
    media: {video: 'v.mp4', subject: 's.webm'}});
  const z = (layer: string) => g.scenes.find((s) => s.layer === layer)!.z;
  assert.ok(z('background') < z('text') && z('text') < z('cutout') && z('cutout') < z('caption'));
  assert.equal(g.durationInFrames, 90);
  assert.throws(() => buildSceneGraph({manifest: {id: 't', preset: 'vox-style-collage'}, words, beats: [], fps: 30, duration: 1, media: {}}), /planned/);
});

test('framing keeps the head in a landscape crop of portrait footage', () => {
  const g = {sourceSize: {width: 1080, height: 1920}, subjectAnchor: {top: 0.15, cx: 0.5}} as any;
  const f = framing(g, 1920, 1080);
  const headY = f.toFrameY(0.15);
  assert.ok(headY > 0 && headY < 0.15, `head at ${headY}`);
});
