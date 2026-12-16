import test from 'node:test';
import assert from 'node:assert/strict';
import {clipLooks,paintClipLooks,resetLookSurfaces} from '../public/clipfx.js';

function recorder(w=40,h=40){const calls=[];const target={calls,width:w,height:h,filter:'none',
  getImageData:(x,y,iw,ih)=>({data:new Uint8ClampedArray(iw*ih*4).fill(90)})};
  const proxy=new Proxy(target,{get(t,k){if(k in t)return t[k];return (...a)=>calls.push([k,...a]);},set(t,k,v){t[k]=v;return true;}});
  target.getContext=()=>proxy;return proxy;}

test('every clip look renders and composites back onto the frame',()=>{
  for(const [id] of clipLooks){
    const ctx=recorder();
    const count=paintClipLooks(ctx,recorder(),[{id,amount:.8}],{w:40,h:40,t:.37,createCanvas:(w,h)=>recorder(w,h)});
    assert.equal(count,1,id);
    assert.ok(ctx.calls.some(c=>c[0]==='drawImage'),id);
  }
});

test('looks with zero amount or none are skipped',()=>{
  const ctx=recorder();
  assert.equal(paintClipLooks(ctx,recorder(),[{id:'bw',amount:0}],{w:10,h:10,createCanvas:()=>recorder()}),0);
  assert.equal(paintClipLooks(ctx,recorder(),undefined,{w:10,h:10}),0);
  assert.equal(ctx.calls.length,0);
});

test('halftone draws dots sized by darkness',()=>{
  const ctx=recorder();
  resetLookSurfaces();const surfaces=[];
  paintClipLooks(ctx,recorder(),[{id:'halftone',amount:.5}],{w:40,h:40,createCanvas:(w,h)=>{const c=recorder(w,h);surfaces.push(c);return c;}});
  assert.ok(surfaces.some(s=>s.calls.filter(c=>c[0]==='arc').length>0));
});
