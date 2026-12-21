import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {motionTemplates, motionTemplateCatalog, templateFromPrompt, templateJob, motionTemplateDocs} from '../mcp/motion-templates.js';
import {buildFromPrompt, enginePresets} from '../mcp/prompt-video.js';
import {manifestFromProject} from '../mcp/motion-engine.js';

test('the MCP copy of each template matches motion-engine/templates/<id>/template.json', () => {
  for (const template of motionTemplates) {
    const file = JSON.parse(readFileSync(new URL(`../motion-engine/templates/${template.id}/template.json`, import.meta.url), 'utf8'));
    assert.deepEqual(template, file, `${template.id}: run the sync in mcp/motion-templates.js`);
  }
});

test('every template ships a skill, style sheet, a reference breakdown per theme and an asset library', () => {
  for (const template of motionTemplates) {
    for (const rel of [template.skill, template.styleSheet, template.assets, ...template.themes.map(theme => theme.reference)]) assert.ok(existsSync(new URL(`../${rel}`, import.meta.url)), rel);
    const skill = readFileSync(new URL(`../${template.skill}`, import.meta.url), 'utf8');
    assert.match(skill, new RegExp(`^---\\nname: ${template.id}\\ndescription: `), 'skill frontmatter');
    const docs = motionTemplateDocs(template.id);
    assert.equal(docs.onDisk, true);
    assert.equal(Object.keys(docs.references).length, template.themes.length);
    assert.ok(docs.assets.fonts.length && docs.assets.music.length && docs.assets.inserts.every(item => /public domain|cc0/i.test(item.license)));
  }
  assert.deepEqual(motionTemplateCatalog[0].themes.map(theme => theme.id), ['neon-blue', 'studio-red', 'burgundy']);
  assert.deepEqual(motionTemplateCatalog[1].themes.map(theme => theme.id), ['glass-ui', 'screens-type', 'depth-3d']);
});

test('a prompt picks the template and theme; the job carries the theme', () => {
  assert.deepEqual(templateFromPrompt('studio kinetic reel in burgundy'), {template:'studio-kinetic', theme:'burgundy'});
  assert.deepEqual(templateFromPrompt('glowing words on a stage, red and white'), {template:'studio-kinetic', theme:'studio-red'});
  assert.equal(templateFromPrompt('glowing words reel').theme, 'neon-blue');
  assert.equal(templateFromPrompt('a calm minimal edit'), null);
  assert.ok(enginePresets.some(preset => preset.id === 'studio-kinetic'));
  const built = buildFromPrompt({prompt:'Studio kinetic reel, burgundy, glowing words', media:[{assetId:'v', assetName:'talk.mp4', path:'/footage/talk.mp4', kind:'video', duration:10}]});
  assert.equal(built.engine.preset, 'studio-kinetic');
  assert.equal(built.engine.params.theme, 'burgundy');
  const job = templateJob('studio-kinetic', 'studio-red');
  const manifest = manifestFromProject({name:'t', clips:[{start:0, length:5}]}, {preset:job.preset, params:job.params});
  assert.deepEqual([manifest.preset, manifest.params.theme], ['studio-kinetic', 'studio-red']);
  assert.equal(templateJob('studio-kinetic', 'nope').theme, 'neon-blue');
  assert.throws(() => templateJob('nope'), /Unknown motion template/);
});
