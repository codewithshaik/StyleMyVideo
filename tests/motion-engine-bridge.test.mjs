import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFromPrompt} from '../mcp/prompt-video.js';
import {creatorEffects, creatorGrades} from '../mcp/creator-styles.js';
import {engineEffectIds, engineGradeIds, engineEffects, engineGrade, manifestFromProject, mergeEngineCheck, engineQaChecks, findEngine, renderWithEngine} from '../mcp/motion-engine.js';

const beats = Array.from({length:40}, (_, i) => +(0.5 + i * 0.5).toFixed(2));

test('every creator effect and film grade has a motion-engine id', () => {
  for (const item of creatorEffects) assert.ok(engineEffectIds[item.id], `${item.name} (${item.id}) has no engine id`);
  for (const item of creatorGrades) assert.ok(engineGradeIds[item.name], `${item.name} has no engine grade`);
  assert.equal(new Set(Object.values(engineEffectIds)).size, 32);
  assert.equal(new Set(Object.values(engineGradeIds)).size, 20);
});

test('the one-prompt build becomes an engine job with each effect at its clip time and the grade', () => {
  const built = buildFromPrompt({prompt:'Text behind my head, orbit, vertigo and a checklist, Dune grade, cut on the beat with sound effects',
    media:[{assetId:'v1', assetName:'talk.mp4', path:'/footage/talk.mp4', kind:'video', duration:12}], onsets:beats});
  const job = built.engine;
  assert.equal(job.preset, 'word-behind-head');
  assert.equal(job.video, '/footage/talk.mp4');
  assert.equal(job.grade, 'dune');
  assert.deepEqual(job.effects.map(item => item.effect), ['orbit', 'vertigo', 'checklist']);
  const clips = [...built.project.clips].sort((a, b) => a.start - b.start);
  job.effects.forEach((item, index) => {
    assert.ok(Math.abs(item.at - (clips[index].start + (clips[index].effectStart || 0))) < .011, 'effect starts with its clip');
    assert.ok(item.at + item.duration <= clips[index].start + clips[index].length + .011, 'effect stays inside its clip');
  });
  assert.deepEqual(job.aspectRatios, ['9x16']);
  assert.equal(job.sfx, true);
  assert.match(built.engineRun, /npm run build-job -- --job=/);
});

test('the grade on most of the timeline wins; projects without footage get a duration', () => {
  const project = {name:'Mix', ratio:'16:9', clips:[{start:0, length:4, grade:{film:'Drive'}}, {start:4, length:1, grade:{film:'Barbie'}, effect:'chips'}], sounds:[]};
  assert.equal(engineGrade(project), 'drive');
  assert.deepEqual(engineEffects(project), [{effect:'chips', at:4, duration:1}]);
  const job = manifestFromProject(project);
  assert.equal(job.duration, 5); assert.deepEqual(job.aspectRatios, ['16x9']); assert.equal(job.id, 'mix');
});

test('rendered-video measurements join the QA report', () => {
  const clean = {status:'clean', score:100, checks:[], remaining:[]};
  const good = mergeEngineCheck(clean, {ok:true, issues:[], sync:{picture_max_ms:20, audio_max_ms:8}, loudness:{lufs:'-14.2', truePeak:'-1.4'}}, {output:'/out/a.mp4'});
  assert.equal(good.status, 'clean'); assert.equal(good.score, 100); assert.equal(good.checks.length, 4); assert.ok(good.pixelChecked);
  const bad = mergeEngineCheck(clean, {ok:false, issues:['x'], sync:{picture_max_ms:70, audio_max_ms:40}, loudness:{lufs:'-9', truePeak:'0.2'}});
  assert.equal(bad.status, 'needs review'); assert.equal(bad.score, 60);
  assert.deepEqual(bad.remaining.map(row => row.check), ['engine_cut_sync', 'engine_sfx_sync', 'engine_loudness', 'engine_true_peak']);
  assert.equal(engineQaChecks({sync:{picture_max_ms:33.3}}, 30)[0].passed, true, 'one frame at 30 fps is allowed');
});

test('without an installed engine the job and the command come back instead of an error', async () => {
  const run = await renderWithEngine({id:'x', preset:'auto', aspectRatios:['9x16']}, {engine:null});
  assert.equal(run.ran, false); assert.match(run.command, /build-job -- --job=x/);
});

test('the engine is found through MOTION_ENGINE_DIR', {skip:!process.env.MOTION_ENGINE_DIR}, () => {
  assert.ok(findEngine());
});
