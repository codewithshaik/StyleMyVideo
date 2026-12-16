import test from 'node:test';
import assert from 'node:assert/strict';
import {findSilences,keepRanges,cutSilences,remapItems} from '../public/silence.js';

const rate=8000;
function speechWithGaps(pattern){ // pattern: [[seconds,loud?],...]
  const total=pattern.reduce((s,[d])=>s+d,0),out=new Float32Array(Math.round(total*rate));let i=0;
  for(const [d,loud] of pattern)for(let k=0;k<Math.round(d*rate);k++,i++)out[i]=loud?.4*Math.sin(i*.3):.001*Math.sin(i);
  return out;
}

test('findSilences finds long quiet gaps and keeps padding',()=>{
  const s=findSilences(speechWithGaps([[1,1],[1,0],[1,1],[.2,0],[1,1]]),rate,{padding:.1});
  assert.equal(s.length,1);
  assert.ok(Math.abs(s[0].start-1.1)<.03&&Math.abs(s[0].end-1.9)<.03,JSON.stringify(s));
});

test('keepRanges returns the complement inside a window',()=>{
  assert.deepEqual(keepRanges([{start:1,end:2},{start:3,end:3.5}],0,4),[{start:0,end:1},{start:2,end:3},{start:3.5,end:4}]);
  assert.deepEqual(keepRanges([{start:0,end:5}],1,4),[]);
});

test('cutSilences splits clips, closes gaps and maps times',()=>{
  let n=0;
  const clips=[{id:'a',asset:'v',start:0,offset:0,length:4,transition:{type:'flash'}},{id:'b',asset:'w',start:4,offset:0,length:2}];
  const {clips:out,map,removed}=cutSilences(clips,new Map([['v',[{start:1,end:2}]]]),{makeId:()=>'n'+(++n)});
  assert.equal(out.length,3);
  assert.deepEqual(out.map(c=>[c.id,c.start,c.offset,c.length]),[['a',0,0,1],['n1',1,2,2],['b',3,0,2]]);
  assert.equal(out[1].transition,undefined);
  assert.equal(removed,1);
  assert.equal(map(.5),.5);assert.equal(map(1.5),1);assert.equal(map(2.5),1.5);assert.equal(map(5),4);
  const items=remapItems([{start:1.2,length:.5},{start:2,length:1}],map);
  assert.deepEqual(items,[{start:1,length:1}]);
});

test('cutSilences respects clip speed',()=>{
  const {clips:out}=cutSilences([{id:'a',asset:'v',start:0,offset:0,length:2,speed:2}],new Map([['v',[{start:1,end:2}]]]));
  assert.deepEqual(out.map(c=>[c.start,c.offset,c.length]),[[0,0,.5],[.5,2,1]]);
});
