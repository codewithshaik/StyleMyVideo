import test from 'node:test';
import assert from 'node:assert/strict';
import {builtInTemplates,applyTemplate,captureTemplate} from '../public/templates.js';

const project=()=>({clips:[{id:'a',start:0,length:4},{id:'b',start:4,length:6}],titles:[],layers:[{id:'mine',type:'text',start:1,length:1}]});

test('every built-in template configures the project and keeps the user layers',()=>{
  for(const template of builtInTemplates){
    const p=project();
    const added=applyTemplate(p,template);
    assert.ok(added>0,template.id);
    assert.ok(p.layers.some(l=>l.id==='mine'),template.id);
    assert.ok(p.layers.filter(l=>l.template).every(l=>l.start>=0&&l.start+l.length<=10.001),template.id);
    assert.ok(p.layers.some(l=>l.type==='outro'&&Math.abs(l.start+l.length-10)<1e-9),template.id);
    assert.equal(p.style,template.id);
  }
});

test('applying a second template replaces the first template layers',()=>{
  const p=project();
  applyTemplate(p,builtInTemplates[0]);
  const first=p.layers.length;
  applyTemplate(p,builtInTemplates[0]);
  assert.equal(p.layers.length,first);
});

test('a saved look reapplies to a project of another length',()=>{
  const p=project();
  applyTemplate(p,builtInTemplates.find(t=>t.id==='kinetic-poster'));
  const saved=captureTemplate(p,'Mine');
  assert.equal(saved.user,true);
  const other={clips:[{id:'x',start:0,length:10},{id:'y',start:10,length:10}],titles:[]};
  applyTemplate(other,saved);
  assert.equal(other.captionKit.preset,'condensed-red');
  assert.equal(other.clips[1].transition.type,'whip-left');
  const outro=other.layers.find(l=>l.type==='outro');
  assert.ok(Math.abs(outro.start+outro.length-20)<1e-9);
  assert.ok(other.layers.every(l=>l.asset===undefined));
});
