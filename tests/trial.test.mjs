import test from 'node:test';
import assert from 'node:assert/strict';
import {trialRemaining,nextTrialState,formatClock,trialSeconds,trialGateEnabled,startTrial} from '../public/trial.js';

test('trial counts down two minutes and resets after a day',()=>{
  const start=1_000_000;
  assert.equal(trialRemaining(null,start),trialSeconds);
  const state=nextTrialState(null,start);
  assert.equal(trialRemaining(state,start+30_000),90);
  assert.equal(trialRemaining(state,start+500_000),0);
  assert.equal(nextTrialState(state,start+60_000),state);
  const later=start+25*3600e3;
  assert.equal(trialRemaining(state,later),trialSeconds);
  assert.equal(nextTrialState(state,later).startedAt,later);
  assert.equal(formatClock(89.6),'1:29');
});

import {matchTemplate} from '../public/home.js';
test('home prompt matches the closest built-in look',()=>{
  assert.equal(matchTemplate('clean podcast clip with karaoke subtitles').id,'clean-podcast');
  assert.equal(matchTemplate('before and after transformation').id,'showcase');
  assert.equal(matchTemplate('halftone pop poster with doodles').id,'pop-poster');
  const fallback=matchTemplate('something');assert.equal(fallback.confident,false);
});

test('disabled trial returns without reading account state or installing a lock',()=>{
  assert.equal(trialGateEnabled,false);
  assert.equal(startTrial({onLock:()=>assert.fail('trial must not lock')}),null);
});
