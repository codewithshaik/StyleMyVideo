// Tool dock for the studio app: one tab per MCP tool, with a form built from that tool's
// live input schema, so every tool and every option has UI (and new tools appear by themselves).

// Fields that matter for each action of the action-based tools. Other fields stay under "More options".
const actionFields = {
  edit_timeline:{add_media:['assetId', 'assetName', 'kind', 'duration', 'sourceIn', 'at'], split:['clipId', 'at'], set_duration:['clipId', 'length'], trim_end:['clipId', 'delta', 'length'],
    set_source_in:['clipId', 'offset'], trim_start:['clipId', 'delta'], move:['clipId', 'index'], duplicate:['clipId'], remove:['clipId'], set_speed:['clipId', 'speed'], freeze:['clipId', 'enabled'], mute:['clipId', 'enabled']},
  edit_text_and_captions:{add_title:['text', 'start', 'length', 'color'], add_motion_text:['text', 'motion', 'start', 'length', 'color'], add_frame_card:['frame', 'frameTransition', 'start', 'length'],
    add_captions:['captions', 'replaceExisting'], captions_from_text:['text', 'start', 'length', 'wordsPerSecond', 'wordsPerCaption', 'replaceExisting'], import_srt:['srt'], set_word_timing:['titleId', 'words'],
    update:['titleId', 'text', 'start', 'length', 'color', 'motion', 'frame', 'frameTransition', 'captionStyle', 'preset', 'style', 'removeOwnStyle'], remove:['titleId'], clear_captions:[], set_subtitle_style:['preset', 'style']},
  edit_layers:{add:['type', 'textPreset', 'start', 'length', 'props'], add_quick_look:['quickLook', 'start', 'length', 'props'], update:['layerId', 'textPreset', 'start', 'length', 'props'],
    keyframe:['layerId', 'time', 'ease', 'props'], clear_keyframes:['layerId'], duplicate:['layerId'], remove:['layerId']},
  edit_audio:{add_sfx:['sound', 'start', 'gain'], update_sound:['soundId', 'sound', 'start', 'length', 'gain', 'pan', 'fadeIn', 'fadeOut', 'duck', 'duckLevel', 'muted'], remove_sound:['soundId'],
    clip_audio:['clipId', 'volume', 'pan', 'muted'], set_master:['master'], outro_sting:[], set_onsets:['onsets', 'tempo'], snap_to_onsets:['window'], sfx_on_onsets:['sound'], flash_on_onsets:[], clear_onsets:[],
    silence_settings:['threshold', 'minSilence', 'padding']},
  apply_project_style:{auto_edit:['look', 'tracking', 'sounds', 'variation'], template:['templateId'], brand:['brand'], layout:['layout'], interview_motion:['referenceCopy'], reel_from_script:['script', 'platform', 'wordsPerSecond', 'sounds']},
};
const groups = [['PROJECT', ['create_project', 'inspect_project', 'edit_project_settings']],
  ['EDIT', ['edit_timeline', 'edit_clip_look', 'edit_person_tracking', 'edit_text_and_captions', 'edit_layers', 'edit_audio', 'apply_project_style']],
  ['PLAN', ['build_edit_recipe', 'build_reel_from_script', 'list_style_catalog', 'get_editor_guide']]];
const colors = {create_project:'media', inspect_project:'audio', edit_project_settings:'audio', edit_timeline:'razor', edit_clip_look:'color', edit_person_tracking:'layer', edit_text_and_captions:'caps',
  edit_layers:'gfx', edit_audio:'sfx', apply_project_style:'media', build_edit_recipe:'caps', build_reel_from_script:'gfx', list_style_catalog:'audio', get_editor_guide:'audio'};
const longText = new Set(['script', 'srt', 'text', 'visualDirection']);
const timeFields = new Set(['start', 'at', 'time']);
const examples = {
  props:'{"text":"Follow for more","z":"front","enter":{"preset":"pop","duration":0.3}}',
  captions:'[{"text":"Hello there","start":0.5,"length":1.2}]', words:'[{"text":"Hello","start":0},{"text":"there","start":0.4}]', onsets:'[0.5, 1.02, 1.5]',
  looks:'[{"id":"film","amount":0.6}]',
};

export function installDock({app, el, readResult, state, apply, log, status}) {
  let tools = [], current, lastResult;
  const tabs = document.getElementById('tabs'), form = document.getElementById('form'), result = document.getElementById('result'), resultActions = document.getElementById('result-actions');

  async function load() {
    const data = readResult(await app.callServerTool({name:'describe_tools', arguments:{}}));
    tools = data.tools;
    document.getElementById('dock-count').textContent = `${tools.length} tools`;
    const known = new Set(groups.flatMap(([, names]) => names));
    const all = [...groups, ['MORE', tools.map(tool => tool.name).filter(name => !known.has(name))]];
    tabs.replaceChildren(...all.flatMap(([label, names]) => {
      const present = names.map(name => tools.find(tool => tool.name === name)).filter(Boolean);
      if (!present.length) return [];
      return [el('span', {className:'grp', textContent:label}), ...present.map(tool => {
        const button = el('button', {type:'button', title:tool.description, onclick:() => open(tool.name)}, el('i'), tool.name);
        button.dataset.tool = tool.name; button.querySelector('i').style.background = `var(--${colors[tool.name] || 'faint'})`;
        return button;
      })];
    }));
    open(state.file() ? 'edit_timeline' : 'create_project');
  }

  function open(name, preset = {}) {
    current = tools.find(tool => tool.name === name);
    if (!current) return;
    for (const button of tabs.querySelectorAll('button')) button.classList.toggle('on', button.dataset.tool === name);
    resultActions.replaceChildren();
    renderForm(preset);
  }

  function renderForm(preset = {}) {
    const schema = current.inputSchema || {};
    const props = Object.entries(schema.properties || {}).filter(([key]) => key !== 'project');
    form.replaceChildren(el('p', {className:'desc', textContent:current.description}));
    const action = props.find(([key]) => key === 'action');
    const values = {...preset};
    if (action) {
      const control = field('action', action[1], values.action ?? action[1].default ?? action[1].enum[0], true);
      const select = control.querySelector('select');
      if (select.value === '') select.value = JSON.stringify(action[1].enum[0]);
      select.onchange = event => renderForm({...safeCollect(), action:JSON.parse(event.target.value)});
      form.append(control);
      values.action = JSON.parse(select.value);
    }
    const relevant = action ? actionFields[current.name]?.[values.action] : undefined;
    const main = props.filter(([key]) => key !== 'action' && (!relevant || relevant.includes(key)));
    const rest = props.filter(([key]) => key !== 'action' && relevant && !relevant.includes(key));
    for (const [key, spec] of main) form.append(field(key, spec, values[key], (schema.required || []).includes(key)));
    if (rest.length) {
      const more = el('details', {style:'grid-column:1/-1'}, el('summary', {textContent:`More options (${rest.length})`, style:'color:var(--dim);font-size:10px;cursor:pointer'}));
      const box = el('div', {className:'form', style:'margin-top:6px'});
      for (const [key, spec] of rest) box.append(field(key, spec, values[key], false));
      more.append(box); form.append(more);
    }
    const needsProject = 'project' in (schema.properties || {});
    const run = el('button', {type:'submit', className:'btn primary', textContent:`Run ${current.name}`});
    if (needsProject && !state.file()) { run.disabled = true; run.title = 'Create or load a project first (PROJECT → create_project).'; }
    form.append(el('div', {className:'run-row'}, run, el('small', {style:'color:var(--dim)', textContent:needsProject ? 'Runs on the project in this studio.' : 'Needs no project.'})));
  }

  // One control per schema property; nested objects become fieldsets.
  function field(key, spec, value, required) {
    const label = el('label', {className:'field'}, el('b', {textContent:key + (required ? ' *' : '')}));
    if (spec.description) label.title = spec.description;
    label.dataset.key = key;
    const idList = {clipId:state.summary()?.clips, titleId:state.summary()?.titles, layerId:state.summary()?.layers, soundId:state.summary()?.sounds}[key];
    const consts = spec.anyOf?.every(option => 'const' in option) ? spec.anyOf.map(option => option.const) : null;
    let control;
    if (idList) {
      control = el('select');
      control.append(new Option('—', ''), ...(key === 'clipId' ? [new Option('all clips', 'all')] : []),
        ...idList.map(item => new Option(`${item.text || item.assetName || item.name || item.sound || item.type || item.id} · ${item.start.toFixed(1)}s`, item.id)));
      const sel = state.selected();
      control.value = value ?? (sel && {clipId:'clip', titleId:'title', layerId:'layer', soundId:'sound'}[key] === sel.kind ? sel.id : '');
      control.dataset.kind = 'string';
    } else if (spec.enum || consts) {
      const options = spec.enum || consts;
      control = el('select');
      if (!required || spec.default === undefined) control.append(new Option('—', ''));
      control.append(...options.map(option => new Option(option === '' ? '(none)' : String(option), JSON.stringify(option))));
      const initial = value ?? spec.default;
      control.value = initial === undefined ? '' : JSON.stringify(initial);
      control.dataset.kind = 'json';
    } else if (spec.type === 'boolean') {
      control = el('select');
      control.append(new Option('—', ''), new Option('yes', 'true'), new Option('no', 'false'));
      control.value = value === undefined ? (spec.default === undefined ? '' : String(spec.default)) : String(value);
      control.dataset.kind = 'json';
    } else if (spec.type === 'number' || spec.type === 'integer') {
      control = el('input', {type:'number', step:spec.type === 'integer' ? 1 : 'any'});
      if (spec.minimum !== undefined) control.min = spec.minimum;
      if (spec.maximum !== undefined) control.max = spec.maximum;
      control.value = value ?? spec.default ?? '';
      control.dataset.kind = 'number';
      if (timeFields.has(key)) {
        const now = el('button', {type:'button', textContent:'⌖', title:'Use the playhead time', onclick:() => { control.value = state.position().toFixed(2); }});
        label.append(el('div', {className:'with'}, control, now));
        return label;
      }
    } else if (spec.type === 'object' && spec.properties) {
      const box = el('fieldset', {}, el('legend', {textContent:key}));
      box.dataset.key = key; box.dataset.kind = 'object';
      for (const [child, childSpec] of Object.entries(spec.properties)) box.append(field(child, childSpec, value?.[child], false));
      return box;
    } else if (spec.type === 'array' || spec.type === 'object' || spec.anyOf) {
      control = el('textarea', {placeholder:examples[key] || (spec.type === 'array' ? '[ … ] JSON list' : '{ … } JSON')});
      control.value = value === undefined ? '' : JSON.stringify(value);
      control.dataset.kind = 'jsonText'; label.classList.add('wide');
    } else if (longText.has(key)) {
      control = el('textarea', {maxLength:spec.maxLength || 100000});
      control.value = value ?? spec.default ?? '';
      control.dataset.kind = 'string'; label.classList.add('wide');
    } else {
      const colour = spec.pattern?.includes('0-9a-f');
      control = el('input', {type:'text', placeholder:colour ? '#ffd84a' : ''});
      if (spec.maxLength) control.maxLength = spec.maxLength;
      control.value = value ?? spec.default ?? '';
      control.dataset.kind = 'string';
      if (colour) {
        const swatch = el('input', {type:'color', value:/^#[0-9a-f]{6}$/i.test(control.value) ? control.value : '#ffd84a', style:'width:30px;padding:0', oninput:event => { control.value = event.target.value; }});
        label.append(el('div', {className:'with'}, control, swatch));
        return label;
      }
    }
    label.append(control);
    return label;
  }

  // Reads the form back into tool arguments, leaving out empty fields.
  function collect(root = form) {
    const out = {};
    for (const node of root.querySelectorAll(':scope > [data-key], :scope > details > .form > [data-key]')) {
      const key = node.dataset.key;
      if (node.dataset.kind === 'object') { const nested = collect(node); if (Object.keys(nested).length) out[key] = nested; continue; }
      const control = node.querySelector('select,textarea,input:not([type=color])');
      if (!control || control.value === '') continue;
      const kind = control.dataset.kind;
      if (kind === 'number') out[key] = Number(control.value);
      else if (kind === 'json') out[key] = JSON.parse(control.value);
      else if (kind === 'jsonText') { try { out[key] = JSON.parse(control.value); } catch { throw new Error(`"${key}" must be valid JSON, for example ${examples[key] || '[] or {}'}.`); } }
      else out[key] = control.value;
    }
    return out;
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!current) return;
    let args;
    try { args = collect(); } catch (error) { result.textContent = error.message; return; }
    if ('project' in (current.inputSchema?.properties || {})) args.project = state.file();
    const toolName=current.name, submit=form.querySelector('button[type=submit]');
    if(submit?.disabled)return;
    if(submit){submit.disabled=true;submit.setAttribute('aria-busy','true');}
    status('working · ' + toolName);
    try {
      const response = await app.callServerTool({name:toolName, arguments:args});
      if (response?.isError) throw new Error(response.content?.[0]?.text || 'The tool failed.');
      show(toolName, readResult(response), args);
    } catch (error) { result.textContent = '✕ ' + (error.message || error); status(error.message || String(error), true); log(toolName, '✕ ' + (error.message || error)); }
    finally{if(submit){submit.disabled=false;submit.removeAttribute('aria-busy');}}
  });

  function show(name, data, args) {
    lastResult = data;
    resultActions.replaceChildren();
    if (data?.format === 'style-my-video-tool-result') {
      apply(data, name);
      result.textContent = `${data.message}\n\n${JSON.stringify(data.summary, null, 2)}`;
      renderForm({action:args.action});
      return;
    }
    result.textContent = JSON.stringify(data, null, 2);
    log(name, `${name} returned ${data?.format || 'data'}`); status(`${name} done.`);
    const button = (label, action) => resultActions.append(el('button', {type:'button', className:'btn', textContent:label, onclick:action}));
    if (name === 'build_reel_from_script') {
      button('Lay these beats on the project', () => run('apply_project_style', {action:'reel_from_script', script:args.script, platform:args.platform, wordsPerSecond:args.wordsPerSecond, sounds:args.addSoundCues}));
    }
    if (name === 'build_edit_recipe') {
      button('Apply this recipe to the project', async () => {
        const recipe = lastResult, looks = state.catalog()?.automaticEdits?.map(item => item.id) || [];
        if (looks.includes(recipe.style.id)) await run('apply_project_style', {action:'auto_edit', look:recipe.style.id, sounds:recipe.sound.addCues, tracking:recipe.subject.followHead});
        await run('edit_person_tracking', {clipId:'all', headTracking:recipe.subject.followHead ? 'captions' : 'off', isolatePerson:recipe.subject.separateForegroundLayer, subtitleAnimation:recipe.subtitles.animation});
        await run('edit_project_settings', {ratio:recipe.aspectRatio});
        // Apply the renderer-native effect and grade as part of the recipe.
        const p=recipe.presets||{};
        const options=Object.fromEntries([['effect',p.clipEffect],['gradePreset',p.colorGrade],['effectText',p.effectText],
          ['effectStart',p.effectStart],['effectDuration',p.effectDuration],['effectWord',p.effectWord]].filter(([,value])=>value!==undefined));
        if(Object.keys(options).length)await run('edit_clip_look',{clipId:'all',...options});
      });
    }
    if (name === 'list_style_catalog' || name === 'get_editor_guide') button('Copy JSON', () => navigator.clipboard?.writeText(JSON.stringify(data, null, 2)));
  }
  async function run(name, args) {
    if (!state.file()) return status('Create or load a project first.', true);
    const response = await app.callServerTool({name, arguments:{project:state.file(), ...args}});
    if (response?.isError) return status(response.content?.[0]?.text || 'The tool failed.', true);
    const data = readResult(response); apply(data, name); result.textContent = data.message;
  }

  return {load, open, current:() => current?.name, refresh:() => current && renderForm(safeCollect())};
  function safeCollect() { try { return collect(); } catch { return {}; } }
}
