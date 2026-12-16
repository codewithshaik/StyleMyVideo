import test from 'node:test';
import assert from 'node:assert/strict';
import {createLayer,layerTypes,paintLayer,paintBand,activeLayers,envelope,paintLayout,layoutKinds,shapeKinds,fxKinds,hudStyles,deviceFrames,enterPresets,exitPresets} from '../public/layers.js';
import {paintWords,textPresets,presetStyle,wordState,wordAnimations,layoutWords,pathPlacement,textPaths,decorations,revealModes,isEmphasis,splitWords} from '../public/kinetic.js';

function recorder(width=720,height=1280){
  const calls=[];
  const canvas={width,height,naturalWidth:width,naturalHeight:height};
  const gradient={addColorStop(){}};
  const target={canvas,calls,filter:'none',globalAlpha:1,measureText:text=>({width:String(text).length*10}),
    createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,createPattern:()=>({}),
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),getContext(){return target;}};
  const ctx=new Proxy(target,{get(t,key){if(key in t)return t[key];return (...args)=>{calls.push([key,...args]);};},set(t,key,value){t[key]=value;return true;}});
  canvas.getContext=()=>ctx;
  return {ctx,calls,canvas};
}
const env=(extra={})=>{const {canvas}=recorder();return {w:720,h:1280,unit:720,source:()=>canvas,video:()=>canvas,createCanvas:()=>recorder(160,160).canvas,snapshot:()=>canvas,...extra};};

test('every layer type, shape, fx, HUD style and frame paints without throwing',()=>{
  for(const [type] of layerTypes){
    const {ctx}=recorder();
    const layer=createLayer(type,0);
    assert.ok(paintLayer(ctx,layer,.5,env({face:{x:300,y:400,height:200,confidence:.9}})),type);
  }
  for(const [shape] of shapeKinds){const {ctx}=recorder();assert.ok(paintLayer(ctx,createLayer('shape',0,{shape}),.4,env()),shape);}
  for(const [fx] of fxKinds){const {ctx}=recorder();assert.ok(paintLayer(ctx,createLayer('fx',0,{fx}),.4,env()),fx);}
  for(const [style] of hudStyles){const {ctx}=recorder();assert.ok(paintLayer(ctx,createLayer('hud',0,{style}),.4,env({face:{x:1,y:2,height:100}})),style);}
  for(const [frame] of deviceFrames){const {ctx}=recorder();assert.ok(paintLayer(ctx,createLayer('video',0,{frame}),.4,env()),frame);}
});

test('layers only paint inside their time range and bands keep their order',()=>{
  const layers=[createLayer('shape',1,{z:'back'}),createLayer('text',0,{z:'front',length:2}),createLayer('fx',0,{z:'top',hidden:true})];
  assert.deepEqual(activeLayers(layers,1.5).map(l=>l.type),['shape','text']);
  const {ctx}=recorder();
  assert.equal(paintBand(ctx,layers,'back',.5,env()),0);
  assert.equal(paintBand(ctx,layers,'back',1.5,env()),1);
  assert.equal(paintBand(ctx,layers,'front',1.5,env()),1);
});

test('entry and exit envelopes animate and settle to identity',()=>{
  for(const [preset] of enterPresets){
    const layer={length:3,enter:{preset,duration:.3},exit:{preset:'none'}};
    const settled=envelope(layer,1);
    assert.deepEqual([settled.alpha,settled.scale,settled.dx,settled.dy,settled.blur,settled.wipe],[1,1,0,0,0,1],preset);
  }
  assert.ok(envelope({length:3,enter:{preset:'fade',duration:.3}},.15).alpha<1);
  assert.ok(envelope({length:3,enter:{preset:'blur',duration:.3}},0).blur>20);
  for(const [preset] of exitPresets){const e=envelope({length:3,enter:{preset:'none'},exit:{preset,duration:.25}},2.99);assert.ok(Number.isFinite(e.alpha),preset);}
});

test('a HUD attached to the face follows it and hides when no face is found',()=>{
  const {ctx,calls}=recorder();
  const hud=createLayer('hud',0);
  paintLayer(ctx,hud,.5,env({face:{x:333,y:444,height:120}}));
  assert.deepEqual(calls.find(call=>call[0]==='translate').slice(1,3),[333,444]);
  const empty=recorder();
  paintLayer(empty.ctx,hud,.5,env());
  assert.equal(empty.calls.filter(call=>call[0]==='translate').length,0);
});

test('keyframed layer properties drive the transform',()=>{
  const {ctx,calls}=recorder();
  const layer=createLayer('shape',0,{enter:{preset:'none'},tracks:{x:[{time:0,value:0},{time:1,value:1,ease:'linear'}]}});
  paintLayer(ctx,layer,.5,env());
  assert.equal(calls.find(call=>call[0]==='translate')[1],360);
});

test('every text preset, animation, reveal mode, decoration and path renders',()=>{
  const words=splitWords('9/10 times the truth is just disguise',2);
  for(const preset of textPresets){const {ctx}=recorder();paintWords(ctx,words,presetStyle(preset.id),.6,{unit:720,width:720});}
  for(const [animation] of wordAnimations)for(const [reveal] of revealModes){const {ctx}=recorder();paintWords(ctx,words,{...presetStyle('bold-pop'),animation,reveal},.4,{unit:720,width:720});}
  for(const [decoration] of decorations){const {ctx}=recorder();paintWords(ctx,words,{...presetStyle('bold-pop'),decoration},.4,{unit:720,width:720});}
  for(const [path] of textPaths){const {ctx}=recorder();paintWords(ctx,words,{...presetStyle('bold-pop'),path},.4,{unit:720,width:720});}
});

test('words reveal on their own timing and keywords are emphasised',()=>{
  const {ctx,calls}=recorder();
  const words=[{text:'just',start:0},{text:'disguise',start:.5,emphasis:true}];
  paintWords(ctx,words,{...presetStyle('bold-pop'),animation:'none'},.2,{unit:720,width:720});
  assert.deepEqual(calls.filter(c=>c[0]==='fillText').map(c=>c[1]),['just']);
  assert.ok(isEmphasis({text:'10x'},presetStyle('bold-pop')));
  assert.ok(!isEmphasis({text:'the'},presetStyle('bold-pop')));
});

test('per-word pop overshoots and blur-in clears',()=>{
  assert.ok(Math.abs(wordState('pop',0,.2).scale-.8)<1e-6);
  assert.ok(wordState('pop',.12,.2).scale>1.04);
  assert.equal(wordState('blur',.3,.2).blur,0);
  assert.ok(wordState('blur',0,.2).blur>=20);
  assert.equal(wordState('typewriter',.1,.2).chars,.5);
});

test('lines wrap to the max width and arc paths bend words',()=>{
  const {ctx}=recorder();
  const style={...presetStyle('bold-pop'),maxWidth:.3};
  const layout=layoutWords(ctx,splitWords('one two three four five six'),style,720,720);
  assert.ok(layout.lines.length>1);
  const arc=pathPlacement(layout.boxes,{path:'arc',bend:.5},layout.width,720);
  assert.ok(arc.some(place=>Math.abs(place.angle)>.01));
});

test('every layout renders the edit and the raw clip',()=>{
  for(const [type] of layoutKinds){
    const {ctx,calls}=recorder();
    const edited=recorder(720,1280).canvas,raw=recorder(720,1280).canvas;
    const painted=paintLayout(ctx,{type,title:'HOW IT EDITS',cta:'DM me to start'},edited,raw,1,env());
    assert.equal(painted,type!=='none',type);
    if(type!=='none')assert.ok(calls.some(c=>c[0]==='drawImage'),type);
  }
});

import {doodlePoints,shapeKinds as kinds2,fxKinds as fx2} from '../public/layers.js';
test('doodle shapes produce drawable polylines',()=>{
  const circle=doodlePoints('scribble-circle',100,50);assert.ok(circle.main.length>60&&!circle.head);
  const arrow=doodlePoints('doodle-arrow',100,50);assert.equal(arrow.head.length,3);
  assert.deepEqual(doodlePoints('squiggle',100,20,7),doodlePoints('squiggle',100,20,7));
  for(const id of ['scribble-circle','squiggle','doodle-arrow','sparkle','heart','speed-lines'])assert.ok(kinds2.some(([k])=>k===id));
  for(const id of ['glow-sweep','halftone','solid'])assert.ok(fx2.some(([k])=>k===id));
});
