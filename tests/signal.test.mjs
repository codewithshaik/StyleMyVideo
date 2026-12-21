import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {workspaces, defaults} from '../public/ui/workspaces.js';
import {vectorPoint, ycbcr} from '../public/ui/scopes.js';

const editorTabs = ['media', 'titles', 'motion', 'autocut', 'creative', 'graphics', 'generate', 'edit', 'effects', 'person', 'color', 'audio', 'fusion', 'deliver'];

test('every editor tab has a home in a Signal workspace', () => {
  const homed = new Set(workspaces.flatMap(ws => [...ws.library, ...ws.inspector]));
  for (const tab of editorTabs) assert.ok(homed.has(tab), `${tab} has no workspace`);
  for (const tab of homed) assert.ok(editorTabs.includes(tab), `${tab} is not an editor tab`);
  assert.deepEqual(workspaces.map(ws => ws.id), ['cut', 'edit', 'motion', 'color', 'sound', 'deliver']);
  for (const ws of workspaces) assert.equal(defaults[ws.id].length, 3);
});

test('tokens define every colour the Signal layer uses', async () => {
  const tokens = await readFile(new URL('../public/ui/tokens.css', import.meta.url), 'utf8');
  const signal = await readFile(new URL('../public/ui/signal.css', import.meta.url), 'utf8');
  const used = new Set([...signal.matchAll(/var\((--[a-z0-9-]+)/g)].map(match => match[1]).filter(name => !['--lib-w', '--insp-w', '--tl-h', '--lane', '--seg', '--scope-h', '--scope-cols', '--dot', '--lv'].includes(name)));
  for (const name of used) assert.match(tokens, new RegExp(`${name}:`), `${name} is not a token`);
  assert.doesNotMatch(signal.replace(/\/\*[\s\S]*?\*\//g, ''), /#[0-9a-f]{3,6}\b/i, 'signal.css must not hard-code colours');
});

test('vectorscope places colours on the standard Rec.709 axes', () => {
  assert.deepEqual(vectorPoint(128, 128, 128).map(value => Math.round(value * 1000)), [0, 0]);
  const [, cb, cr] = ycbcr(1, 0, 0);
  assert.ok(cb < 0 && cr > .49 && cr < .51, 'red sits up and slightly left');
  const [bx] = vectorPoint(0, 0, 255);
  assert.ok(bx > .99, 'blue sits on the right edge');
  const skin = vectorPoint(224, 172, 138), angle = Math.atan2(skin[1], skin[0]) * 180 / Math.PI;
  assert.ok(angle > 110 && angle < 135, `skin tone line at ${angle.toFixed(1)}°`);
});
