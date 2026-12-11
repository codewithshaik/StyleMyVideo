import test from 'node:test';
import assert from 'node:assert/strict';
import {interpolateTransform,normalizeTransform,setTransformKeyframe} from '../public/compositing.js';

test('transform keyframes interpolate smoothly and hold at both ends',()=>{
  const clip={transform:{scale:1,x:0},transformKeyframes:[
    {time:0,value:{scale:1,x:0,opacity:1}},
    {time:2,value:{scale:3,x:100,opacity:.5}},
  ]};
  assert.deepEqual(interpolateTransform(clip,-1),{scale:1,x:0,rotation:0,opacity:1,y:0});
  assert.deepEqual(interpolateTransform(clip,1),{scale:2,x:50,rotation:0,opacity:.75,y:0});
  assert.deepEqual(interpolateTransform(clip,3),{scale:3,x:100,rotation:0,opacity:.5,y:0});
});

test('setting a keyframe replaces a nearby frame and preserves other transform values',()=>{
  const clip={transform:{scale:1,x:4,y:8,rotation:12,opacity:.8},transformKeyframes:[{time:1,value:{scale:2,x:10}}]};
  setTransformKeyframe(clip,1.01,{scale:2.5});
  assert.equal(clip.transformKeyframes.length,1);
  assert.equal(clip.transformKeyframes[0].time,1.01);
  assert.deepEqual(clip.transformKeyframes[0].value,{scale:2.5,x:10,y:8,rotation:12,opacity:.8});
});

test('transform values clamp to safe composition bounds',()=>{
  assert.deepEqual(normalizeTransform({scale:9,x:-20000,y:120,rotation:5000,opacity:-2}),{
    scale:3,x:-10000,y:120,rotation:3600,opacity:0,
  });
});
