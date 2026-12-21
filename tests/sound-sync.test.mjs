import test from 'node:test';
import assert from 'node:assert/strict';
import {soundHitOffset, hitCue, cueHit, soundCue} from '../public/motion.js';
import {inspect, soundSync, syncSounds} from '../public/qa.js';

const project = () => ({name:'t', ratio:'9:16', clips:[{id:'c1', start:0, length:6}], layers:[],
  titles:[{id:'cap1', caption:true, text:'hello there', start:1, length:1.5, words:[{text:'hello', start:0}, {text:'there', start:.5}]},
    {id:'cap2', caption:true, text:'second line', start:3, length:1.5}], sounds:[]});

test('a swell is heard at its peak, a hit at its attack', () => {
  assert.ok(soundHitOffset('whoosh') > .2, 'whoosh peaks late in its file');
  assert.ok(soundHitOffset('pop') < .01 && soundHitOffset('tick') < .01, 'pops and ticks hit at once');
  const cue = hitCue('whoosh', 2);
  assert.ok(Math.abs(cueHit(cue) - 2) < 1e-3);
  assert.ok(cue.start < 2);
});

test('QA finds a sound that is heard off its caption and moves it onto the frame', () => {
  const p = project();
  p.sounds.push({...soundCue('whoosh', 2.9), anchor:{id:'cap2'}});          // file starts near the caption, so it is heard ~0.3 s late
  p.sounds.push({...soundCue('tick', 1.56), anchor:{id:'cap1', word:1}});   // 2 frames late on word 2
  p.sounds.push(hitCue('pop', 1));                                          // on its caption already
  const issues = inspect(p).issues.filter(i => i.check === 'sfx_sync');
  assert.equal(issues.length, 2);
  assert.equal(syncSounds(p), 2);
  assert.equal(soundSync(p).length, 0);
  assert.ok(Math.abs(cueHit(p.sounds[0]) - 3) < 1e-3);
  assert.ok(Math.abs(cueHit(p.sounds[1]) - 1.5) < 1e-3);
});

test('an unanchored sound snaps to the nearest caption within a quarter second, a stray one is left alone', () => {
  const p = project();
  p.sounds.push({...soundCue('pop', 1.1)});
  p.sounds.push({...soundCue('pop', 5.2)});
  syncSounds(p);
  assert.ok(Math.abs(cueHit(p.sounds[0]) - 1) < 1e-3);
  assert.equal(p.sounds[1].start, 5.2);
});

test('every skill is reachable by its /name, and engine skills reach the engine job with their sounds', async () => {
  const {skillCatalog} = await import('../mcp/project-tools.js');
  const {findSkill, addEngineSkill} = await import('../mcp/skills.js');
  const {manifestFromProject} = await import('../mcp/motion-engine.js');
  const {soundEvents} = await import('../public/qa.js');
  assert.ok(skillCatalog.filter(item => item.runs === 'engine').length >= 50);
  for (const name of ['/glass-graph', '/tier-list', '/split-headline', '/led-words', '/end-grid', '/effect-orbit', '/motion-slam', '/caption-neon', '/sfx-pop'])
    assert.ok(findSkill(skillCatalog, name), name);
  const p = project();
  addEngineSkill(p, findSkill(skillCatalog, '/toggles'), {at:2, params:{items:['a', 'b']}});
  const job = manifestFromProject(p, {media:[{assetId:'v', path:'/v.mp4', kind:'video'}]});
  assert.deepEqual(job.effects.map(e => [e.effect, e.at]), [['toggles', 2]]);
  // its sound hits are picture events QA syncs sounds to
  assert.ok(soundEvents(p).some(e => Math.abs(e.at - 2.45) < 1e-6));
});

test('a whoosh heard on frame 0 starts at 0 and skips its lead-in', () => {
  const cue = hitCue('whoosh', 0);
  assert.equal(cue.start, 0);
  assert.ok(cue.offset > .2);
  assert.ok(Math.abs(cueHit(cue)) < 1e-3);
  const p = project();
  p.titles[0].start = 0;
  p.sounds.push({...soundCue('whoosh', 0), anchor:{id:'cap1'}});
  syncSounds(p);
  assert.equal(soundSync(p).length, 0);
});
