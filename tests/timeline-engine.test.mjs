import assert from 'node:assert/strict';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import test from 'node:test';
import {build} from 'esbuild';

const outputDir=await mkdtemp(join(tmpdir(),'style-my-video-tests-'));
const output=join(outputDir,'timeline-engine.mjs');
await build({
  entryPoints:[fileURLToPath(new URL('../public/timeline-engine.js',import.meta.url))],
  outfile:output,bundle:true,format:'esm',platform:'node',
  plugins:[{name:'engine-test-entry',setup(builder){
    builder.onResolve({filter:/^\/vendor\/elah-engine\.js$/},()=>({path:fileURLToPath(import.meta.resolve('@elah/core/engine'))}));
  }}],
});
const adapter=await import(pathToFileURL(output).href);

const assets=new Map([
  ['a',{id:'a',name:'A',kind:'video',url:'blob:a',duration:5}],
  ['b',{id:'b',name:'B',kind:'video',url:'blob:b',duration:5}],
  ['c',{id:'c',name:'C',kind:'video',url:'blob:c',duration:5}],
  ['still',{id:'still',name:'Still',kind:'image',url:'blob:still',duration:5}],
]);
const project=()=>({ratio:'16:9',clips:[
  {id:'clip-a',asset:'a',start:0,length:5,offset:0},
  {id:'clip-b',asset:'b',start:5,length:5,offset:0},
  {id:'clip-c',asset:'c',start:10,length:5,offset:0},
],titles:[]});
const byId=clips=>new Map(clips.map(clip=>[clip.id,clip]));

test('splits the selected clip at a frame and preserves source offsets',()=>{
  const result=adapter.splitTimelineClip(project(),assets,'16:9','clip-a',2);
  assert.ok(result);
  const clips=byId(result.clips);
  assert.equal(clips.get('clip-a').length,2);
  assert.equal(clips.get(result.rightId).start,2);
  assert.equal(clips.get(result.rightId).length,3);
  assert.equal(clips.get(result.rightId).offset,2);
});

test('inserts media at the requested playhead and ripples later clips',()=>{
  const result=adapter.insertTimelineClip(project(),assets,'16:9',assets.get('still'),2);
  assert.ok(result);
  assert.equal(result.start,2);
  assert.deepEqual(result.clips.map(clip=>clip.start),[0,2,7,10,15]);
  assert.equal(result.clips.find(clip=>clip.id===result.id).asset,'still');
});

test('right trim shortens media and closes the gap by moving later clips',()=>{
  const result=adapter.trimTimelineClip(project(),assets,'16:9','clip-a','right',-1);
  assert.ok(result);
  assert.equal(result.find(clip=>clip.id==='clip-a').length,4);
  assert.equal(result.find(clip=>clip.id==='clip-b').start,4);
  assert.equal(result.find(clip=>clip.id==='clip-c').start,9);
});

test('left trim updates source-in while keeping the clip end fixed',()=>{
  const result=adapter.trimTimelineClip(project(),assets,'16:9','clip-b','left',1);
  assert.ok(result);
  const clip=result.find(item=>item.id==='clip-b');
  assert.equal(clip.start,6);
  assert.equal(clip.length,4);
  assert.equal(clip.offset,1);
});

test('moving a clip before its neighbor reorders the magnetic track',()=>{
  const result=adapter.moveTimelineClip(project(),assets,'16:9','clip-b',0);
  assert.ok(result);
  assert.deepEqual(result.map(clip=>clip.id),['clip-b','clip-a','clip-c']);
  assert.deepEqual(result.map(clip=>clip.start),[0,5,10]);
});

test('duplicate places a copy after the selected clip and ripples following clips',()=>{
  const result=adapter.duplicateTimelineClip(project(),assets,'16:9','clip-a');
  assert.ok(result);
  assert.equal(result.start,5);
  assert.equal(result.clips.length,4);
  assert.equal(result.clips.find(clip=>clip.id===result.id).asset,'a');
  assert.equal(result.clips.find(clip=>clip.id==='clip-b').start,10);
});

test('remove closes the gap and keeps remaining clips in order',()=>{
  const result=adapter.removeTimelineClip(project(),assets,'16:9','clip-b');
  assert.ok(result);
  assert.deepEqual(result.map(clip=>clip.id),['clip-a','clip-c']);
  assert.deepEqual(result.map(clip=>clip.start),[0,5]);
});
