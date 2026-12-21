import test from 'node:test';
import assert from 'node:assert/strict';
import * as s from '../public/storyboard.js';
import {cameraAt} from '../public/framing.js';

const script = 'Nobody tells you this secret. One raw video can become a finished reel in 5 minutes. Open the studio, pick a hook, choose the captions, and add the sound. Every line gets its own framing. Comment STUDIO and I will send you the link.';
const make = () => { const project = {name:'Test', ratio:'9:16', clips:[{id:'a', asset:'v', start:0, length:8, offset:0}, {id:'b', asset:'v', start:8, length:8, offset:8}], titles:s.captionsFromScript(script, 16)}; s.buildEdit(project, {hookId:'behind-you', level:'advanced', niche:'business'}); return project; };

test('the plan covers the whole video with one framed, explained line after another', () => {
  const project = make(), {lines} = project.studio;
  assert.equal(s.hooks.length, 55); assert.equal(new Set(s.hooks.map(hook => hook.id)).size, 55);
  assert.equal(lines[0].start, 0); assert.ok(Math.abs(lines.at(-1).start + lines.at(-1).length - 16) < .01);
  lines.forEach((line, i) => { assert.ok('ABCDEF'.includes(line.framing)); assert.ok(line.why); if (i) assert.ok(Math.abs(lines[i - 1].start + lines[i - 1].length - line.start) < .01); });
});
test('studio state keeps its identity, so a held reference never goes stale', () => {
  const project = make(), held = s.studioOf(project), captions = held.captions; s.planStoryboard(project); s.rebuildSounds(project);
  assert.equal(s.studioOf(project), held); assert.equal(held.captions, captions);
});
test('hooks are ranked with a reason, and every hook can be applied', () => {
  const project = make(), ranked = s.rankHooks(project, {niche:'business'});
  assert.equal(ranked.length, 55); assert.ok(ranked.every(hook => hook.reason && hook.rank));
  for (const hook of s.hooks) { s.applyHook(project, hook.id); assert.equal(project.studio.hook.id, hook.id); }
});
test('shortening the video moves words, lines, sounds and music with it', () => {
  const project = make(); project.sounds.push({id:'m', sound:'file', asset:'x', music:true, start:0, length:16, gain:.18});
  const before = structuredClone(project.clips), last = project.titles.at(-1).start; project.clips = s.trimClip(before, 'a', 'right', -2, 60); s.rippleProject(project, before);
  assert.equal(s.projectEnd(project), 14); assert.ok(Math.abs(last - project.titles.at(-1).start - 2) < .01);
  assert.equal(project.sounds.find(cue => cue.music).length, 14); const line = project.studio.lines.at(-1); assert.ok(Math.abs(line.start + line.length - 14) < .02);
  const short = structuredClone(project.clips); project.clips = s.trimClip(short, 'a', 'right', 2, 60); s.rippleProject(project, short); assert.equal(project.sounds.find(cue => cue.music).length, 16);
});
test('split and remove leave no gaps', () => {
  const parts = s.splitClip(make().clips, 3); assert.deepEqual(parts.map(clip => clip.length), [3, 5, 8]); assert.equal(parts[1].offset, 3);
  assert.deepEqual(s.removeClip(parts, parts[0].id).map(clip => clip.start), [0, 5]);
});
test('typed changes do what they say and hand the rest to Claude', () => {
  const project = make(), {studio} = project;
  assert.deepEqual(s.quickChange(project, 'make the captions yellow and bigger. do a backflip').left, ['do a backflip']); assert.equal(studio.captions.accent, '#ffd60a'); assert.ok(studio.captions.size > 1);
  s.quickChange(project, 'line 3 to E'); assert.equal(studio.lines[2].framing, 'E'); s.quickChange(project, 'no zooms'); assert.equal(studio.zoom, 'off'); s.quickChange(project, 'hide the captions'); assert.equal(studio.captions.on, false);
});
test('fixing a caption keeps its word timing', () => { const cue = make().titles[0], end = cue.start + cue.length; s.retypeCue(cue, 'Nobody shares this secret'); assert.equal(cue.text, 'Nobody shares this secret'); assert.ok(cue.words.every((word, i) => !i || word.start >= cue.words[i - 1].start)); assert.ok(cue.start + cue.length <= end + .01); });
test('the post kit ends on a real word and skips useless tags', () => {
  const project = {name:'x', clips:[{id:'a', asset:'v', start:0, length:14}], titles:s.captionsFromScript("what's up guys i think this is going to be a good video and we're going to show you the detailed clear detail info", 14)};
  s.buildEdit(project, {hookId:'behind-you'}); const kit = s.postKit(project); assert.match(kit.title, /video$/); assert.doesNotMatch(kit.hashtags, /#whats\b/);
  assert.equal(s.keywords(s.wordsOf(project), 9).filter(key => /^detail/.test(key.key)).length, 1);
});
test('the opening frame never flashes white', () => { const project = make(), line = project.studio.lines[0]; line.camera = 'push-flash'; assert.equal(cameraAt(line, [], 'subtle', 0).flash, 0); assert.ok(cameraAt({...line, start:5}, [], 'subtle', 5).flash > 0); });
