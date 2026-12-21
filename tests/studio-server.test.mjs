import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, readdir, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {byteRange, handleStudio, safeName, trustedCaller} from '../studio-server.mjs';
import {studioLink} from '../mcp/studio-link.js';
import {stretch, toWav} from '../public/offline-audio.js';
import {matchGrade, nearestLook} from '../public/reference.js';
import {looks} from '../public/storyboard.js';

const origin = 'http://127.0.0.1:4173';
const post = (path, body, headers = {}) => { const req = Object.assign(Readable.from([Buffer.from(body)]), {method:'POST', headers:{origin, ...headers}}), url = new URL(path, origin); let sent; return handleStudio(req, {}, {pathname:url.pathname, searchParams:url.searchParams, origin, json:(_, status, value) => { sent = {status, value}; }}).then(() => sent); };

test('byte ranges let a browser seek inside a video', () => {
  assert.equal(byteRange(undefined, 100), undefined); assert.deepEqual(byteRange('bytes=0-', 100), {start:0, end:99}); assert.deepEqual(byteRange('bytes=10-19', 100), {start:10, end:19});
  assert.deepEqual(byteRange('bytes=-10', 100), {start:90, end:99}); assert.deepEqual(byteRange('bytes=90-500', 100), {start:90, end:99}); assert.equal(byteRange('bytes=100-', 100), null);
});
test('finished videos stay in the output folder, never replace a file and need our own page', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'smv-')), old = process.env.STYLE_MY_VIDEO_OUTPUT; process.env.STYLE_MY_VIDEO_OUTPUT = folder;
  t.after(async () => { if (old === undefined) delete process.env.STYLE_MY_VIDEO_OUTPUT; else process.env.STYLE_MY_VIDEO_OUTPUT = old; await rm(folder, {recursive:true}); });
  const bytes = {'content-type':'application/octet-stream'}, a = await post('/api/studio/save?name=' + encodeURIComponent('../../etc/my reel'), 'one', bytes), b = await post('/api/studio/save?name=' + encodeURIComponent('../../etc/my reel'), 'two', bytes);
  assert.ok(a.value.path.startsWith(folder + '/')); assert.notEqual(a.value.path, b.value.path); assert.equal(await readFile(a.value.path, 'utf8'), 'one'); assert.equal((await readdir(folder)).length, 2);
  await assert.rejects(post('/api/studio/save?name=x', 'x', {...bytes, origin:'https://evil.example'}), {status:403}); assert.equal(safeName('..'), 'video');
});
test('Claude and the studio exchange changes, results and requests', async () => {
  await assert.rejects(studioLink.send({type:'quick'}), /not open/);
  studioLink.sync({summary:{name:'A'}, messages:[{step:'review', text:'brighter'}]}); const waiting = studioLink.send({type:'quick', text:'x'});
  const [command] = studioLink.sync({}).commands; assert.equal(command.text, 'x'); studioLink.sync({after:command.id, results:[{id:command.id, ok:true, message:'Done'}]}); assert.equal((await waiting).message, 'Done');
  assert.equal(studioLink.read({clear:true}).messages[0].text, 'brighter'); assert.equal(studioLink.read().messages.length, 0); assert.equal(studioLink.sync({after:command.id}).commands.length, 0);
});
test('speech is sent as a small 16 kHz WAV and speed changes keep the length right', async () => {
  const tone = Float32Array.from({length:48000}, (_, i) => Math.sin(i / 48000 * 2 * Math.PI * 220) * .5), wav = toWav(tone, 48000, 16000), bytes = wav instanceof Blob ? new Uint8Array(await wav.arrayBuffer()) : new Uint8Array(wav.buffer || wav);
  assert.equal(String.fromCharCode(...bytes.slice(0, 4)), 'RIFF'); assert.ok(Math.abs(bytes.length - 32044) < 200); assert.ok(Math.abs(stretch(tone, 2, 48000).length - 24000) < 2500);
});
test('a reference match brightens dark footage toward it and picks a known look', () => {
  const dark = {light:.2, contrast:.15, red:.2, green:.2, blue:.2, saturation:.2}, bright = {light:.6, contrast:.25, red:.62, green:.6, blue:.58, saturation:.4}, grade = matchGrade(dark, bright);
  assert.ok(grade.exposure > 0 && grade.saturation > 1); assert.ok(looks[nearestLook(bright)]);
});
test('only MCP clients and pages on this computer reach the live studio tools', () => { assert.ok(trustedCaller(undefined)); assert.ok(trustedCaller('http://localhost:4173')); assert.ok(trustedCaller('https://stylemyvideo.vercel.app', 'https://stylemyvideo.vercel.app')); for (const bad of ['https://evil.example', 'http://localhost.evil.example', 'null']) assert.ok(!trustedCaller(bad, 'http://127.0.0.1:4173')); });
test('with two studio tabs open, Claude talks to the one with a video', () => {
  studioLink.sync({client:'a', summary:{name:'A'}}); studioLink.sync({client:'b', summary:{empty:true}, focused:true}); assert.equal(studioLink.read().summary.name, 'A');
  studioLink.sync({client:'c', summary:{name:'C'}}); assert.equal(studioLink.read().summary.name, 'A'); studioLink.sync({client:'c', summary:{name:'C'}, focused:true}); assert.equal(studioLink.read().summary.name, 'C');
});
