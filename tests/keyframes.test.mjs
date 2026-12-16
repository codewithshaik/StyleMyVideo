import test from 'node:test';
import assert from 'node:assert/strict';
import {cubicBezier,easings,easingFunction,spring,sampleTrack,animateProperties,setKey,removeKey,snapToFrame,popScale,mixValues,parseColor} from '../public/keyframes.js';
import {interpolateTransform} from '../public/compositing.js';

const near=(a,b,eps=1e-3)=>assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`);

test('every easing starts at 0 and ends at 1',()=>{
  for(const [name,fn] of Object.entries(easings)){
    near(fn(0),0); near(fn(1),1);
    assert.ok(Number.isFinite(fn(.5)),name);
  }
});

test('cubic bezier matches the CSS ease curve and linear identity',()=>{
  const ease=cubicBezier(.25,.1,.25,1);
  near(ease(.5),.8024,2e-3);
  const linear=cubicBezier(0,0,1,1);
  for(const t of [.1,.33,.9])near(linear(t),t);
  near(easingFunction({bezier:[0,0,1,1]})(.4),.4);
});

test('back easing overshoots before settling',()=>{
  const values=Array.from({length:21},(_,i)=>easings.backOut(i/20));
  assert.ok(Math.max(...values)>1.05);
  near(values.at(-1),1);
});

test('spring easings are damped step responses that bounce more as the damping ratio drops',()=>{
  const sample=fn=>Array.from({length:201},(_,i)=>fn(i/200));
  const smooth=sample(easings.springSmooth), bouncy=sample(easings.springBouncy), snappy=sample(easings.springSnappy);
  near(smooth[0],0);near(smooth.at(-1),1);
  near(bouncy[0],0);near(bouncy.at(-1),1);
  near(snappy[0],0);near(snappy.at(-1),1);
  assert.ok(Math.max(...bouncy)>Math.max(...smooth),'lower damping ratio overshoots more');
  assert.ok(Math.max(...smooth)>Math.max(...snappy),'higher damping ratio overshoots less');
  // critically/over-damped (dampingRatio >= 1) never overshoots
  const values=sample(spring(10,1.4));
  assert.ok(Math.max(...values)<=1,'overdamped spring never overshoots 1');
  assert.equal(easingFunction({spring:[10,.6]})(.5),spring(10,.6)(.5));
});

test('tracks interpolate numbers, colours and arrays with per-key easing and hold at the ends',()=>{
  const keys=[{time:1,value:0},{time:3,value:100,ease:'linear'}];
  assert.equal(sampleTrack(keys,0),0);
  near(sampleTrack(keys,2),50);
  assert.equal(sampleTrack(keys,9),100);
  near(sampleTrack([{time:0,value:0},{time:1,value:10,ease:'easeIn'}],.5),1.25);
  assert.equal(sampleTrack([{time:0,value:'#000000'},{time:1,value:'#ffffff'}],.5),'#808080');
  assert.deepEqual(sampleTrack([{time:0,value:[0,10]},{time:2,value:[10,30]}],1),[5,20]);
  assert.equal(sampleTrack([],1,7),7);
  assert.equal(mixValues('left','right',.5),'left');
  assert.deepEqual(parseColor('#fff'),[255,255,255,1]);
});

test('animateProperties only changes keyed properties',()=>{
  const value=animateProperties({blur:20,opacity:1,color:'#ff0000'},{blur:[{time:0,value:20},{time:.25,value:0,ease:'linear'}]},.125);
  near(value.blur,10);
  assert.equal(value.opacity,1);
  assert.equal(value.color,'#ff0000');
});

test('setKey replaces a key on the same frame and removeKey drops empty tracks',()=>{
  const tracks={};
  setKey(tracks,'x',1,10);setKey(tracks,'x',1.005,20);setKey(tracks,'x',.5,0,'backOut');
  assert.deepEqual(tracks.x.map(k=>[k.time,k.value]),[[.5,0],[1.005,20]]);
  removeKey(tracks,'x',.5);removeKey(tracks,'x',1.005);
  assert.equal(tracks.x,undefined);
});

test('frame snapping and caption pop follow the 80 to 105 to 100 percent curve',()=>{
  assert.equal(snapToFrame(1.017,30),1.0333333333333334);
  assert.equal(snapToFrame(1.03,24),1.0416666666666667);
  near(popScale(0),.8);
  near(popScale(.12),1.05);
  near(popScale(.2),1);
  near(popScale(5),1);
});

test('transform keyframes honour a segment easing and stay linear by default',()=>{
  const clip={transformKeyframes:[{time:0,value:{x:0}},{time:2,value:{x:100},ease:'easeIn'}]};
  near(interpolateTransform(clip,1).x,12.5);
  delete clip.transformKeyframes[1].ease;
  near(interpolateTransform(clip,1).x,50);
});
