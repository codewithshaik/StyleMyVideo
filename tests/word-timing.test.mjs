import test from 'node:test';
import assert from 'node:assert/strict';
import {normaliseWords} from '../public/graphics-ui.js';
import {whisperModels} from '../captions.mjs';

test('normaliseWords orders, clamps and separates word times',()=>{
  const out=normaliseWords([{text:'b',start:.5},{text:'a',start:-1},{text:' ',start:.2},{text:'c',start:.5},{text:'d',start:9}],2);
  assert.deepEqual(out.map(w=>[w.text,w.start]),[['a',0],['b',.5],['c',.54],['d',1.96]]);
});

test('only known Whisper models are offered',()=>{
  assert.deepEqual(Object.keys(whisperModels),['tiny','base','small','turbo']);
  assert.ok(Object.values(whisperModels).every(repo=>repo.startsWith('mlx-community/whisper-')));
});
