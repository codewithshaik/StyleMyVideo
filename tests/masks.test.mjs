import test from 'node:test';
import assert from 'node:assert/strict';
import {maskShapes,paintMaskedFrame,maskPath,silhouette,depthSplitY} from '../public/masks.js';
import {createLayer,paintBand} from '../public/layers.js';

function recorder(){const calls=[];const target={calls,canvas:{width:100,height:100},measureText:t=>({width:t.length*5}),width:100,height:100};
  const proxy=new Proxy(target,{get(t,k){if(k in t)return t[k];return (...a)=>calls.push([k,...a]);},set(t,k,v){t[k]=v;return true;}});
  target.getContext=()=>proxy;return proxy;}

test('every mask shape paints the frame through the mask',()=>{
  for(const [shape] of maskShapes){
    const ctx=recorder();
    const painted=paintMaskedFrame(ctx,{width:100,height:100},{shape},{w:100,h:100,elapsed:1,createCanvas:()=>recorder()});
    assert.equal(painted,shape!=='none',shape);
    if(shape!=='none')assert.ok(ctx.calls.some(c=>c[0]==='drawImage'),shape);
  }
});

test('the cross mask is five separate panels',()=>{
  const ctx=recorder();
  maskPath(ctx,{shape:'cross'},50,50,90,90,100);
  assert.equal(ctx.calls.filter(c=>c[0]==='rect').length,5);
});

test('a growing mask starts small',()=>{
  const ctx=recorder();
  paintMaskedFrame(ctx,{},{shape:'rect',w:1,h:1,reveal:1},{w:100,h:100,elapsed:.1});
  const rect=ctx.calls.find(c=>c[0]==='rect');
  assert.ok(rect[3]<100);
});

test('silhouette fills the matte with a colour',()=>{
  const target=recorder();
  silhouette({width:100,height:100},'#000000',target);
  assert.equal(target.fillStyle,'#000000');
  assert.ok(target.calls.some(c=>c[0]==='fillRect'));
});

test('split layers paint above the neck behind the person and below it in front',()=>{
  const face={x:50,y:30,height:20};
  assert.ok(Math.abs(depthSplitY(face,100)-42.4)<1e-9);
  const layer=createLayer('shape',0,{z:'split',enter:{preset:'none'}});
  const env={w:100,h:100,unit:100,face};
  const back=recorder(),front=recorder();
  assert.equal(paintBand(back,[layer],'behind',.5,env),1);
  assert.equal(paintBand(front,[layer],'front',.5,env),1);
  assert.deepEqual(back.calls.find(c=>c[0]==='rect').slice(1),[0,0,100,depthSplitY(face,100)]);
  assert.equal(paintBand(recorder(),[layer],'top',.5,env),0);
});

test('a masked layer clips before painting',()=>{
  const ctx=recorder();
  paintBand(ctx,[createLayer('shape',0,{enter:{preset:'none'},mask:{shape:'ellipse',w:.3,h:.3}})],'front',.5,{w:100,h:100,unit:100});
  assert.ok(ctx.calls.some(c=>c[0]==='clip'));
});

import {alphaBounds} from '../public/masks.js';
test('alphaBounds finds the opaque region',()=>{
  const w=10,h=8,data=new Uint8ClampedArray(w*h*4);
  for(const [x,y] of [[2,3],[6,5],[4,1]])data[(y*w+x)*4+3]=255;
  assert.deepEqual(alphaBounds(data,w,h),{x:2,y:1,w:5,h:5});
  assert.equal(alphaBounds(new Uint8ClampedArray(16),2,2),null);
});
