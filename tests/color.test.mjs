import assert from 'node:assert/strict';
import test from 'node:test';
import {bakeCube,defaultColorGrade,parseCube} from '../public/color.js';

const identityCube=`TITLE "Identity"
LUT_3D_SIZE 2
DOMAIN_MIN 0 0 0
DOMAIN_MAX 1 1 1
0 0 0
1 0 0
0 1 0
1 1 0
0 0 1
1 0 1
0 1 1
1 1 1`;

test('parses a 3D .cube LUT and preserves its declared domain',()=>{
  const cube=parseCube(identityCube);
  assert.equal(cube.size,2);
  assert.deepEqual(cube.domainMin,[0,0,0]);
  assert.deepEqual(cube.domainMax,[1,1,1]);
  assert.equal(cube.data.length,24);
});

test('rejects malformed and unsupported LUT files with useful errors',()=>{
  assert.throws(()=>parseCube('LUT_1D_SIZE 2'),/1D LUT files are not supported/);
  assert.throws(()=>parseCube('LUT_3D_SIZE 2\n0 0 0'),/needs 8 RGB entries/);
  assert.throws(()=>parseCube('0 0 0'),/missing LUT_3D_SIZE/);
});

test('exports a reusable 17-point LUT with all RGB samples',()=>{
  const output=bakeCube(defaultColorGrade(),undefined,17);
  const lines=output.trimEnd().split('\n');
  assert.match(lines[0],/^TITLE/);
  assert.equal(lines[1],'LUT_3D_SIZE 17');
  assert.equal(lines.length,4+17**3);
  assert.equal(parseCube(output).data.length,17**3*3);
});

test('neutral LUT export preserves the identity cube corners',()=>{
  const output=bakeCube(defaultColorGrade(),undefined,2);
  const cube=parseCube(output);
  assert.ok(Math.max(...cube.data.slice(0,3))<.001);
  assert.ok(Math.min(...cube.data.slice(-3))>.999);
});
