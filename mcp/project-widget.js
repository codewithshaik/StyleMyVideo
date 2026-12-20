// Project studio MCP app: shows the project a Style My Video tool returned and keeps
// editing it by calling the same server tools Claude uses.
import {App} from '@modelcontextprotocol/ext-apps';

const $ = id => document.getElementById(id);
const app = new App({name:'Style My Video project studio', version:'1.0.0'});
let project, history = [];

const readResult = result => {
  if (result?.structuredContent) return result.structuredContent;
  const text = result?.content?.find(item => item.type === 'text')?.text;
  try { return JSON.parse(text); } catch { return undefined; }
};
const say = (text, error = false) => { $('message').textContent = text; $('message').className = 'message' + (error ? ' error' : ''); };
const fill = (select, items, preferred) => {
  select.replaceChildren(...items.map(item => Array.isArray(item) ? new Option(item[1], item[0]) : typeof item === 'string' ? new Option(item, item) : new Option(item.name, item.id)));
  if (preferred !== undefined) select.value = preferred;
};

function render(result) {
  if (!result?.project) return;
  project = result.project;
  const summary = result.summary;
  $('name').textContent = summary.name || 'Untitled project';
  $('meta').textContent = `${summary.ratio} · ${summary.duration.toFixed(1)} s · ${summary.clips.length} clips · ${summary.titles.length} titles and captions · ${summary.layers.length} graphics · ${summary.sounds.length} sounds`;
  const total = Math.max(1, summary.duration);
  const lane = (label, items, kind) => {
    const row = document.createElement('div'); row.className = 'row';
    const name = document.createElement('span'); name.textContent = label;
    const track = document.createElement('div'); track.className = 'lane';
    for (const item of items) {
      const bar = document.createElement('div');
      bar.className = 'bar ' + (typeof kind === 'function' ? kind(item) : kind);
      bar.style.left = (item.start / total * 100) + '%';
      bar.style.width = Math.max(.6, item.length / total * 100) + '%';
      bar.textContent = item.text || item.name || item.sound || item.assetName || item.type || '';
      bar.title = `${bar.textContent} · ${item.start.toFixed(2)}–${(item.start + item.length).toFixed(2)} s · id ${item.id}`;
      track.append(bar);
    }
    row.append(name, track); return row;
  };
  $('timeline').replaceChildren(
    lane('Video', summary.clips, 'clip'),
    lane('Titles', summary.titles.filter(item => item.kind !== 'caption'), item => item.kind),
    lane('Captions', summary.titles.filter(item => item.kind === 'caption'), 'caption'),
    lane('Graphics', summary.layers, 'layer'),
    lane('Sound', summary.sounds, 'sound'));
  $('tools').hidden = false;
  for (const id of ['copy', 'download']) $(id).disabled = false;
  $('ratio').value = summary.ratio;
  if (result.message) say(result.message);
}

async function run(name, args) {
  if (!project) return;
  for (const button of document.querySelectorAll('[data-run]')) button.disabled = true;
  say('Working…');
  try {
    const result = await app.callServerTool({name, arguments:{project, ...args}});
    if (result?.isError) throw new Error(result.content?.[0]?.text || 'The tool failed.');
    history.push(project); $('undo').disabled = false;
    render(readResult(result));
    void app.updateModelContext?.({content:[{type:'text', text:`The user changed the Style My Video project in the app (${name}). Latest project file:\n${JSON.stringify(project)}`}]}).catch(() => {});
  } catch (error) { say(error.message || String(error), true); }
  finally { for (const button of document.querySelectorAll('[data-run]')) button.disabled = false; }
}

const number = id => Math.max(0, Number($(id).value) || 0);
const actions = {
  auto:() => run('apply_project_style', {action:'auto_edit', look:$('look').value}),
  template:() => run('apply_project_style', {action:'template', templateId:$('template').value}),
  subtitle:() => run('edit_text_and_captions', {action:'set_subtitle_style', preset:$('subtitle').value}),
  text:() => run('edit_text_and_captions', {action:'add_motion_text', text:$('text').value || 'YOUR HEADLINE', motion:$('motion').value, start:number('text-at')}),
  quick:() => run('edit_layers', {action:'add_quick_look', quickLook:$('quick').value, start:number('quick-at')}),
  sfx:() => run('edit_audio', {action:'add_sfx', sound:$('sfx').value, start:number('sfx-at')}),
  master:() => run('edit_audio', {action:'set_master', master:$('master').value}),
  effect:() => run('edit_clip_look', {clipId:'all', effect:$('effect').value}),
  transition:() => run('edit_clip_look', {clipId:'all', transition:{type:$('transition').value}}),
  grade:() => run('edit_clip_look', {clipId:'all', gradePreset:$('grade').value}),
  person:() => run('edit_person_tracking', {clipId:'all', headTracking:$('head').value, background:$('backdrop').value, isolatePerson:$('isolate').checked}),
  settings:() => run('edit_project_settings', {ratio:$('ratio').value, safeZone:$('safe').value, deliver:{resolution:$('resolution').value}}),
};
for (const button of document.querySelectorAll('[data-run]')) button.addEventListener('click', () => actions[button.dataset.run]());

$('undo').addEventListener('click', () => {
  const previous = history.pop(); $('undo').disabled = !history.length;
  if (!previous) return;
  void app.callServerTool({name:'inspect_project', arguments:{project:previous}})
    .then(result => { render(readResult(result)); say('Last change undone.'); })
    .catch(error => say(error.message || String(error), true));
});
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(JSON.stringify(project, null, 2)); say('Project copied. In the editor, choose Graphics → Open project file, or paste it into styleMyVideo.loadProject().'); }
  catch { say('Copy was blocked here. Use Download instead.', true); }
});
$('download').addEventListener('click', () => {
  const name = (project?.project?.name || 'project').replace(/[^a-z0-9-_ ]+/gi, '').trim().replace(/\s+/g, '-') + '.smv.json';
  const link = Object.assign(document.createElement('a'), {href:'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(project, null, 2)), download:name});
  document.body.append(link); link.click(); link.remove();
  say(`Saved ${name}. Open it in the editor with Graphics → Open project file.`);
});
$('open').addEventListener('click', event => {
  event.preventDefault(); void app.openLink({url:$('open').href}).catch(() => window.open($('open').href, '_blank', 'noopener,noreferrer'));
});

app.ontoolresult = result => {
  if (result?.isError) return say(result.content?.[0]?.text || 'The tool failed.', true);
  const data = readResult(result);
  if (data?.format === 'style-my-video-tool-result') render(data);
};
app.onhostcontextchanged = context => { if (context?.theme) document.documentElement.dataset.theme = context.theme; };
app.onteardown = async () => ({});

await app.connect();
try {
  const catalog = readResult(await app.callServerTool({name:'list_style_catalog', arguments:{category:'all'}}));
  fill($('look'), catalog.automaticEdits, 'kinetic');
  fill($('template'), catalog.editor.templates);
  fill($('subtitle'), [{id:'classic', name:'Classic caption animations'}, ...catalog.editor.textPresets], 'bold-pop');
  fill($('motion'), catalog.motionGraphics);
  fill($('quick'), catalog.editor.quickLooks);
  fill($('sfx'), catalog.soundEffects, 'whoosh');
  fill($('master'), catalog.editor.master);
  fill($('effect'), [{id:'', name:'None'}, ...catalog.clipEffects]);
  fill($('transition'), catalog.transitions, 'flash');
  fill($('grade'), catalog.editor.gradePresets, 'warm');
  fill($('safe'), catalog.editor.safeZones, 'reels');
} catch (error) { say('Could not load the style lists: ' + (error.message || error), true); }
