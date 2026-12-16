import test from 'node:test';
import assert from 'node:assert/strict';
import {transitionKinds,transitionAt,paintTransition} from '../public/transitions.js';

const clips=[{start:0,length:2},{start:2,length:2,transition:{type:'dip-black',duration:.4}},{start:4,length:2,transition:{type:'rack-focus',duration:.3}}];
function recorder(){const calls=[];const target={calls,canvas:{width:10,height:10},createRadialGradient:()=>({addColorStop(){}}),getContext(){return target;}};
  return new Proxy(target,{get(t,k){if(k in t)return t[k];return (...a)=>calls.push([k,...a]);},set(t,k,v){t[k]=v;return true;}});}

test('transitions straddle the cut and peak at it',()=>{
  assert.equal(transitionAt(clips,1.7),null);
  const before=transitionAt(clips,1.9),at=transitionAt(clips,2),after=transitionAt(clips,2.1);
  assert.equal(before.phase,'out');assert.equal(after.phase,'in');
  assert.ok(Math.abs(at.amount-1)<1e-9);
  assert.ok(before.amount<1&&before.amount>0);
  assert.equal(transitionAt(clips,2.25),null);
});

test('rack focus only plays after the cut, from blurred to sharp',()=>{
  assert.equal(transitionAt(clips,3.95),null);
  assert.equal(transitionAt(clips,4).amount,1);
  assert.ok(transitionAt(clips,4.2).amount<.4);
});

test('every transition paints',()=>{
  for(const [type] of transitionKinds){
    if(type==='none')continue;
    const ctx=recorder();
    assert.ok(paintTransition(ctx,{width:10,height:10},{type,phase:'in',p:.6,amount:.8},{w:10,h:10,createCanvas:()=>({width:1,height:1,getContext:()=>recorder()})}),type);
  }
  assert.equal(paintTransition(recorder(),{},null,{w:1,h:1}),false);
});
