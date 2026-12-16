import test from 'node:test';
import assert from 'node:assert/strict';
import {safeZones,safeRect,avoidPoint} from '../public/safezones.js';

test('safeRect excludes platform UI bands',()=>{
  assert.deepEqual(safeRect('none',100,200),{x:0,y:0,w:100,h:200});
  const r=safeRect('tiktok',1000,2000);
  assert.equal(Math.round(r.y),240);assert.equal(Math.round(r.y+r.h),1520);
});

test('avoidPoint pushes captions out of the bottom bar and the right rail',()=>{
  const p=avoidPoint('tiktok',.5,.85,.3,.04);
  assert.ok(p.y<=1-safeZones.tiktok.bottom-.04+1e-9);
  const q=avoidPoint('reels',.95,.6,.05,.02);
  assert.ok(q.x<=1-safeZones.reels.right-.05+1e-9);
  assert.deepEqual(avoidPoint('none',.9,.9),{x:.9,y:.9});
});
