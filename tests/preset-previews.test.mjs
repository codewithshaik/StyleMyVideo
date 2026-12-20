import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {effects} from '../public/effects.js';
import {filmGrades} from '../public/color.js';
import {createPreviewScene,drawEffectPreview,createGradePreview,drawGradePreview,PREVIEW_WIDTH,PREVIEW_HEIGHT} from '../public/preset-previews.js';

let createCanvas;
try{({createCanvas}=createRequire(import.meta.url)('@napi-rs/canvas'));}
catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;}
const pixelTest=(name,fn)=>test(name,{skip:!createCanvas&&'requires @napi-rs/canvas'},fn);
const pixels=ctx=>Buffer.from(ctx.getImageData(0,0,PREVIEW_WIDTH,PREVIEW_HEIGHT).data);
const canvas=()=>createCanvas(PREVIEW_WIDTH,PREVIEW_HEIGHT);

pixelTest('demo actor is transparent outside the subject, independent of the source',()=>{
  const scene=createPreviewScene(createCanvas),{source,subject}=scene.frame(1);
  assert.equal(subject.getContext('2d').getImageData(0,0,1,1).data[3],0);
  assert.equal(source.getContext('2d').getImageData(0,0,1,1).data[3],255);
});
for(const effect of [{id:'',name:'None'},...effects])pixelTest('animated preset: '+effect.name,()=>{
  const previous=globalThis.document;
  globalThis.document={createElement:()=>canvas()};
  try{
    const scene=createPreviewScene(createCanvas),ctx=canvas().getContext('2d');
    drawEffectPreview(ctx,scene,effect.id,.3);const a=pixels(ctx);
    drawEffectPreview(ctx,scene,effect.id,2.9);const b=pixels(ctx);
    assert.ok(a.some((v,i)=>i%4===3&&v===255));
    assert.ok(b.some((v,i)=>i%4===3&&v===255));
    assert.ok(!a.equals(b),'preview animation must change pixels');
    if(effect.id){
      drawEffectPreview(ctx,scene,'',2.9);
      assert.ok(!b.equals(pixels(ctx)),'preview must show a distinct effect');
    }
  }finally{globalThis.document=previous;}
});
for(const [name,grade] of filmGrades)pixelTest('film comparison: '+name,()=>{
  const frames=createGradePreview(createPreviewScene(createCanvas),grade,createCanvas),ctx=canvas().getContext('2d');
  drawGradePreview(ctx,frames,0);const before=pixels(ctx);
  drawGradePreview(ctx,frames,3.2);const after=pixels(ctx);
  drawGradePreview(ctx,frames,1.4);const wipe=pixels(ctx);
  assert.ok(!before.equals(after));
  assert.ok(!wipe.equals(before)&&!wipe.equals(after));
  assert.equal(before.length,PREVIEW_WIDTH*PREVIEW_HEIGHT*4);
});

pixelTest('gallery searches, applies, pauses and disposes preview work',async()=>{
  const {mountPresetGallery,unmountPresetGallery}=await import('../public/preset-previews.js');
  class Element{
    constructor(tag){this.tag=tag;this.children=[];this.attributes={};this.dataset={};this.hidden=false;}
    append(...children){this.children.push(...children);}
    replaceChildren(){this.children=[];}
    setAttribute(key,value){this.attributes[key]=value;}
    addEventListener(){}
    querySelector(selector){return this.children.find(child=>'.'+child.className===selector);}
    getClientRects(){return [1];}
  }
  const old={},queue=new Map();let next=0,observer;
  const replacements={
    document:{hidden:false,createElement(tag){
      if(tag!=='canvas')return new Element(tag);
      const c=canvas();c.setAttribute=()=>{};return c;
    },addEventListener(){},removeEventListener(){}},
    matchMedia:()=>({matches:false}),
    IntersectionObserver:class{
      constructor(callback){this.callback=callback;this.observed=[];observer=this;}
      observe(target){this.observed.push(target);}
      disconnect(){this.disconnected=true;}
    },
    requestAnimationFrame:fn=>{queue.set(++next,fn);return next;},
    cancelAnimationFrame:id=>queue.delete(id)
  };
  for(const [key,value] of Object.entries(replacements)){old[key]=Object.getOwnPropertyDescriptor(globalThis,key);Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});}
  try{
    const container=new Element('div'),applied=[];
    mountPresetGallery(container,{items:effects.slice(0,4),selected:'rack',onChoose:item=>applied.push(item.id)});
    const [tools,grid,empty]=container.children,[search,play]=tools.children;
    assert.equal(grid.children.length,4);
    assert.equal(grid.children[0].attributes['aria-pressed'],'true');
    observer.callback(observer.observed.map(target=>({target,isIntersecting:true})));
    assert.equal(queue.size,1);
    search.value='spotlight';search.oninput();
    assert.equal(grid.children.filter(c=>!c.hidden).length,1);
    grid.children.find(c=>!c.hidden).onclick();assert.deepEqual(applied,['spotlight']);
    search.value='not a match';search.oninput();assert.equal(empty.hidden,false);
    play.onclick();assert.equal(queue.size,0);
    assert.equal(play.attributes['aria-pressed'],'false');
    unmountPresetGallery(container);assert.ok(observer.disconnected);
  }finally{
    for(const [key,descriptor] of Object.entries(old)){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}
  }
});
