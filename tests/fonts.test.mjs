import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {fontCatalog,fontFaceUrl,fontString,nearestFace,findFont,loadBundledFonts,registerUserFont,fontOptions} from '../public/fonts.js';

test('every catalogued font face ships as a bundled woff2 file with a licence',()=>{
  for(const font of fontCatalog){
    assert.ok(existsSync(new URL('../public/fonts/licenses/'+font.id+'.txt',import.meta.url)),font.id+' licence');
    for(const [weight,style] of font.faces){
      assert.ok(existsSync(new URL('../public'+fontFaceUrl(font.id,weight,style),import.meta.url)),font.id+' '+weight+' '+style);
    }
  }
});

test('font strings pick the nearest available face and keep a fallback',()=>{
  assert.equal(fontString('inter',40,850),'800 40px "Inter", system-ui, sans-serif');
  assert.equal(fontString('instrument-serif',33.6,400,'italic'),'italic 400 34px "Instrument Serif", Georgia, serif');
  assert.deepEqual(nearestFace(findFont('anton'),900,'italic'),[400,'normal']);
  assert.equal(findFont('missing').id,'inter');
});

test('bundled fonts register once and report failures without throwing',async()=>{
  const added=[];
  class Face{constructor(family,source,options){Object.assign(this,{family,source,options});}load(){return this.family==='Anton'?Promise.reject(new Error('nope')):Promise.resolve(this);}}
  const failed=await loadBundledFonts({add:face=>added.push(face)},Face);
  assert.equal(added.length,fontCatalog.reduce((n,font)=>n+font.faces.length,0));
  assert.equal(failed.length,1);
  assert.match(added[0].source,/\/fonts\/inter-400-normal\.woff2/);
});

test('user fonts become selectable with a safe family name',async()=>{
  const font=await registerUserFont('My "Brand" Sans.ttf',new ArrayBuffer(8),null,null);
  assert.equal(font.family,'My Brand Sans');
  assert.equal(font.id,'user-my-brand-sans');
  assert.ok(fontOptions().some(([id])=>id===font.id));
  assert.match(fontString(font.id,20),/"My Brand Sans"/);
});
