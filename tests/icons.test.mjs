import test from 'node:test';
import assert from 'node:assert/strict';
import {icon,iconNames,iconForAction} from '../public/icons.js';
import {buttonMotionCss} from '../public/button-motion.js';
import {effects} from '../public/effects.js';
import {filmGrades} from '../public/color.js';
import {readFileSync} from 'node:fs';

test('core action icons reflect the action and play/pause state',()=>{
  const cases=[
    [{id:'cut'},'split'],[{id:'export'},'deliver'],[{id:'undo'},'undo'],
    [{id:'play',label:'Pause'},'pause'],[{id:'play',label:'Play'},'play'],
    [{label:'Copy grade'},'duplicate'],[{label:'Paste grade'},'paste'],
    [{label:'Pick face in preview'},'target'],[{label:'Cancel local render'},'stop'],
    [{label:'Track head'},'target'],[{label:'Preview sound'},'play'],
    [{label:'Move to playhead'},'clock'],[{label:'Delete'},'remove'],
    [{tool:'edit_clip_look'},'effects'],[{tool:'build_reel_from_script'},'film'],
    [{tab:'creative'},'folder'],[{context:'segment',label:'Color shot.mp4'},'film'],
  ];
  for(const [input,expected] of cases)assert.equal(iconForAction(input),expected,JSON.stringify(input));
});

test('all renderer presets and film grades have valid semantic icons',()=>{
  for(const {id} of effects){
    const name=iconForAction({preset:id,previewKind:'effect'});
    assert.ok(iconNames.includes(name),id);
    assert.notEqual(name,'arrow',id);
    assert.match(icon(name),/<svg .*aria-hidden="true"/);
  }
  for(const [name] of filmGrades)assert.equal(iconForAction({preset:name,previewKind:'grade'}),'color');
});

test('editor and both MCP widgets install dynamic icon enhancement; motion honors reduced-motion',()=>{
  for(const file of ['public/studio.js','mcp/widget.js','mcp/project-widget.js']){
    assert.match(readFileSync(file,'utf8'),/installButtonIcons\(\)/);
  }
  assert.match(buttonMotionCss,/aria-busy=true/);
  assert.match(buttonMotionCss,/prefers-reduced-motion:reduce/);
  assert.match(buttonMotionCss,/preset-name svg.icon/);
});
