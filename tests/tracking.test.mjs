import assert from 'node:assert/strict';
import test from 'node:test';
import {captionAnimation,captionDesigns,captionStyles,clipFrame,createVisualTemplate,matchVisualTemplate,smoothTrackingPoint} from '../public/tracking.js';
import {retainPersonMask} from '../public/person.js';

test('fits landscape footage to a landscape preview without cropping',()=>{
  assert.deepEqual(clipFrame(1920,1080,1920,1080),{x:0,y:0,w:1920,h:1080});
});

test('fills a portrait preview from landscape footage and stays inside crop limits',()=>{
  const crop=clipFrame(1080,1920,1920,1080,1.35,{x:.1,y:.45,width:.2,height:.3},{x:.5,y:.39});
  assert.ok(crop.w>=1080);
  assert.ok(crop.h>=1920);
  assert.ok(crop.x<=0 && crop.x>=1080-crop.w);
  assert.ok(crop.y<=0 && crop.y>=1920-crop.h);
});

test('a face lock places the subject anchor when the crop allows it',()=>{
  const crop=clipFrame(1080,1920,1920,1080,1.35,{x:.52,y:.35,width:.2,height:.3},{x:.5,y:.39});
  const x=(crop.x+.52*crop.w)/1080;
  const y=(crop.y+.35*crop.h)/1920;
  assert.ok(Math.abs(x-.5)<.02);
  assert.ok(Math.abs(y-.39)<.02);
});

test('caption animation styles return finite positions and fade values',()=>{
  for(const [style] of captionStyles){
    const result=captionAnimation(style,.2,.4,48,1,.5);
    for(const value of Object.values(result)){
      if(typeof value==='number')assert.ok(Number.isFinite(value),`${style} must return finite values`);
    }
  }
  assert.equal(captionAnimation('karaoke',.2,.4,48,1,.5).highlight,true);
});

test('caption design presets have unique ids and readable labels',()=>{
  assert.ok(captionDesigns.length>=7);
  assert.equal(new Set(captionDesigns.map(([id])=>id)).size,captionDesigns.length);
  assert.ok(captionDesigns.every(([id,name])=>id&&name));
});

function faceFrame(cx,cy){
  const width=120,height=80,data=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4;
    const noise=((x*17+y*29+x*y*7)%31);
    data[i]=data[i+1]=data[i+2]=70+noise;data[i+3]=255;
  }
  for(let y=-12;y<12;y++)for(let x=-12;x<12;x++){
    const eye=(Math.abs(y+4)<2&&Math.abs(x)>4&&Math.abs(x)<9);
    const mouth=(y>5&&y<8&&Math.abs(x)<6);
    const value=eye||mouth?16:(Math.abs(x)<2&&y>-2&&y<6?210:174);
    const i=((cy+y)*width+cx+x)*4;
    data[i]=data[i+1]=data[i+2]=value;
  }
  return {width,height,data};
}

test('manual subject lock follows a matching image patch when face detection misses',()=>{
  const first=faceFrame(44,38),next=faceFrame(52,42);
  const template=createVisualTemplate(first,44,38,24);
  const match=matchVisualTemplate(next,template,{x:44,y:38},24,20);
  assert.ok(match);
  assert.ok(Math.abs(match.x-52)<=2);
  assert.ok(Math.abs(match.y-42)<=2);
  assert.ok(match.score>.8);
});

test('visual subject lock handles a selected face close to the source edge',()=>{
  const image=faceFrame(8,8);
  const template=createVisualTemplate(image,8,8,24);
  assert.ok(template);
  const match=matchVisualTemplate(image,template,{x:8,y:8},24,8);
  assert.ok(match);
  assert.ok(Math.abs(match.x-8)<=2);
  assert.ok(Math.abs(match.y-8)<=2);
});

test('head movement eases more on low-confidence detections',()=>{
  const from={x:.4,y:.4,width:.1,height:.1},to={x:.8,y:.7,width:.2,height:.2};
  const low=smoothTrackingPoint(from,to,1/30,.45,true);
  const high=smoothTrackingPoint(from,to,1/30,.95,true);
  assert.ok(low.x>from.x&&low.x<high.x&&high.x<to.x);
  assert.deepEqual(smoothTrackingPoint(from,to,1/30,.1,false),to);
});

test('person matte holds the last valid mask briefly through inference gaps',()=>{
  const source={},bounds=[.2,.1,.8,.95];
  const valid=retainPersonMask(undefined,source,1,1,bounds);
  const held=retainPersonMask(valid,source,2,1.2,undefined);
  assert.equal(held.stale,true);
  assert.deepEqual(held.bounds,bounds);
  assert.equal(retainPersonMask(valid,source,3,1.5,undefined).bounds,null);
  assert.equal(retainPersonMask(valid,{},2,1.2,undefined).bounds,null);
});
