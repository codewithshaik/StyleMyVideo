import test from 'node:test';
import assert from 'node:assert/strict';
import {planReel,motionStyles, cueHit} from '../public/motion.js';

const styleIds=new Set(motionStyles.map(([id])=>id));
styleIds.add('outro');

test('planReel paces beats back-to-back, styles every beat and always ends on outro',()=>{
  const plan=planReel('Most batteries fade slowly. This one does not. It charges fast and lasts.',{wordsPerSecond:3});
  assert.ok(plan.beatCount>=2);
  assert.equal(plan.titles.at(-1).motion,'outro');
  assert.ok(plan.titles.every(title=>styleIds.has(title.motion)));
  let cursor=0;
  for(const title of plan.titles){
    assert.ok(Math.abs(title.start-cursor)<1e-6,'beats run back-to-back with no gap or overlap');
    assert.ok(title.length>0);
    cursor+=title.length;
  }
  assert.ok(Math.abs(plan.totalDuration-cursor)<1e-2);
});

test('planReel wraps a long sentence into several beats and paces faster narration shorter',()=>{
  const long='one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen.';
  const plan=planReel(long,{wordsPerSecond:3});
  assert.ok(plan.beatCount>=2,'a 15-word sentence is split into more than one beat');
  const slow=planReel('A short line.',{wordsPerSecond:1});
  const fast=planReel('A short line.',{wordsPerSecond:4});
  assert.ok(slow.totalDuration>fast.totalDuration,'a slower words-per-second paces the same line longer');
});

test('planReel never leaves a beat blank, even for an empty script',()=>{
  const plan=planReel('   ');
  assert.equal(plan.beatCount,1);
  assert.ok(plan.titles[0].text.length>0);
});

test('planReel only adds sound cues when asked, each heard on its beat\'s first frame',()=>{
  const script='First beat here. Second beat here. Third beat here.';
  const withSound=planReel(script,{addSoundCues:true});
  const silent=planReel(script,{addSoundCues:false});
  assert.equal(withSound.sounds.length,withSound.beatCount);
  assert.deepEqual(silent.sounds,[]);
  withSound.sounds.forEach((cue,i)=>{
    assert.ok(Math.abs(cueHit(cue)-withSound.titles[i].start)<1e-3);
    assert.equal(cue.anchor.id,withSound.titles[i].id);
  });
});
