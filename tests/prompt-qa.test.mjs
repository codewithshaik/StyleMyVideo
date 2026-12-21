import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFromPrompt, planFromPrompt} from '../mcp/prompt-video.js';
import {qaLoop, inspect, FPS} from '../mcp/qa.js';
import {newProject} from '../mcp/project-ops.js';

const beats = Array.from({length:24}, (_, i) => Math.round((.5 + i * .5) * 1000) / 1000); // 120 bpm
const onBeat = (time, list = beats) => list.some(beat => Math.round(beat * FPS) === Math.round(time * FPS));

test('the prompt is read into a plan', () => {
  const plan = planFromPrompt('A hype TikTok edit synced to the beat, head tracking, text behind my head, floating text, warm grade with an outro', {media:[{assetId:'a', kind:'video'}], onsets:beats});
  assert.equal(plan.platform, 'tiktok'); assert.equal(plan.ratio, '9:16'); assert.equal(plan.grade, 'warm');
  assert.ok(plan.beatSync && plan.textBehindPerson && plan.isolatePerson && plan.floatingText && plan.outro);
  assert.equal(plan.headTracking, 'both');
  assert.equal(plan.enginePreset, 'word-behind-head');
});

test('one prompt builds a clean edit with every cut and hit exactly on a beat', () => {
  const media = [1.37, 2.21, 1.62, 2.9].map((duration, i) => ({assetId:`clip-${i}`, assetName:`clip-${i}.mp4`, kind:'video', duration}));
  const built = buildFromPrompt({prompt:'Energetic reel cut on the beat with head tracking and floating text "Big news"', media, onsets:beats, tempo:120,
    script:'We shipped the biggest update of the year and it changes how you edit forever'});
  const {project, report} = built;
  assert.equal(report.status, 'clean', JSON.stringify(report.remaining));
  const clips = [...project.clips].sort((a, b) => a.start - b.start);
  for (const clip of clips.slice(1)) assert.ok(onBeat(clip.start), `cut at ${clip.start} is on a beat`);
  for (const cue of project.titles.filter(item => item.motion)) assert.ok(!beats.some(beat => Math.abs(beat - cue.start) <= .25) || onBeat(cue.start));
  assert.ok(project.clips.every(clip => clip.headMode === 'both'));
  assert.ok(project.titles.some(cue => cue.caption));
  assert.equal(project.safeAvoid, true);
  assert.equal(built.engine.preset, 'real-estate-tracked-3d-text');
  assert.ok(built.steps.length > 5);
});

test('QA finds and fixes black gaps, overlapping captions and off-beat cuts', () => {
  const project = newProject({ratio:'9:16'});
  project.clips = [{id:'a', asset:'x', start:0, length:1.4, offset:0}, {id:'b', asset:'y', start:1.6, length:2, offset:0}];
  project.titles = [{id:'c1', caption:true, text:'hello there friends', start:0, length:1.2}, {id:'c2', caption:true, text:'and welcome back', start:1, length:1.5}];
  project.onsets = [1.5, 2.5, 3];
  const before = inspect(project).issues.map(issue => issue.check);
  for (const check of ['picture_gap', 'caption_overlap', 'safe_zone', 'loudness']) assert.ok(before.includes(check), check);
  const report = qaLoop(project);
  assert.equal(report.status, 'clean', JSON.stringify(report.remaining));
  assert.equal(project.clips[1].start, 1.5);
  assert.ok(report.fixed.length >= 3 && report.passes.length >= 2);
});

test('QA without fixes only reports', () => {
  const project = newProject();
  assert.equal(qaLoop(project, {fix:false}).status, 'blocked');
});
