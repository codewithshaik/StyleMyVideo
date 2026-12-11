import test from 'node:test';
import assert from 'node:assert/strict';
import {exportProject,parseProject,missingAssets,applyBrand} from '../public/project-io.js';

const sample=()=>({name:'Demo',ratio:'9:16',clips:[{id:'a',asset:'v1',start:0,offset:0,length:2},{id:'b',asset:'v2',start:1,offset:0,length:2}],titles:[{id:'t',start:0,length:1,text:'hi'}],sounds:[],layers:[{id:'o',type:'outro',start:3,length:1,handle:'@YOURHANDLE'},{id:'c',type:'card',start:1,length:1},{id:'x',type:'text',start:0,length:1,style:{font:'inter'}}],captionKit:{font:'inter',accentColor:'#fff'}});

test('export then parse round-trips and fixes overlapping clips',()=>{
  const back=parseProject(exportProject(sample()));
  assert.equal(back.name,'Demo');assert.equal(back.clips[1].start,2);assert.equal(back.layers.length,3);
});

test('parseProject rejects broken files with readable errors',()=>{
  assert.throws(()=>parseProject('{nope'),/valid JSON/);
  assert.throws(()=>parseProject({format:'other'}),/not a Style My Video/);
  assert.throws(()=>parseProject({clips:[{start:0,length:-1}]}),/invalid start/);
  assert.throws(()=>parseProject({format:'style-my-video-project',version:99,project:{clips:[]}}),/newer version/);
});

test('missingAssets lists media that is not loaded',()=>{
  assert.deepEqual(missingAssets(parseProject(sample()),new Set(['v1'])),['v2']);
});

test('applyBrand sets handle, accent and font',()=>{
  const p=sample();const n=applyBrand(p,{handle:'studio',accent:'#00ffaa',font:'anton',displayName:'Studio'});
  assert.ok(n>=4);
  assert.equal(p.layers[0].handle,'@studio');assert.equal(p.layers[1].accent,'#00ffaa');assert.equal(p.layers[1].displayName,'Studio');
  assert.equal(p.layers[2].style.font,'anton');assert.equal(p.captionKit.accentColor,'#00ffaa');
});
