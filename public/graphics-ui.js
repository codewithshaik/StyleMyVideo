// Library panel and inspector for graphic layers, subtitle styles and layouts.
import {createLayer, layerTypes, layerBands, enterPresets, exitPresets, shapeKinds, hudStyles, fxKinds, deviceFrames, layoutKinds, defaultLayout} from './layers.js';
import {textPresets, presetStyle, wordAnimations, revealModes, decorations, textPaths, defaultTextStyle} from './kinetic.js';
import {fontOptions} from './fonts.js';
import {easingNames, setKey, sampleTrack} from './keyframes.js';
import {maskShapes, defaultMask} from './masks.js';
import {builtInTemplates, applyTemplate, captureTemplate} from './templates.js';
import {icon} from './icons.js';
import {exportProject, parseProject, missingAssets, applyBrand, defaultBrand} from './project-io.js';

const el = (tag, props = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.includes('-')) node.setAttribute(key, String(value)); else node[key] = value;
  }
  node.append(...children.filter(child => child !== undefined && child !== null));
  return node;
};

export function installGraphicsUI(api) {
  // Library tab.
  const nav = document.querySelector('.library nav');
  const button = el('button', {textContent:'Graphics', title:'Graphic layers, subtitle styles and layouts'});
  button.dataset.tab = 'graphics';
  nav.append(button);
  const panel = el('div', {id:'graphics', hidden:true});
  panel.append(el('div', {className:'panel-heading'}, el('h2', {textContent:'Graphics & titles'})));
  const body = el('div', {className:'graphics-panel'});
  panel.append(body);
  document.querySelector('.library').append(panel);

  const layers = () => (api.project.layers ||= []);
  const add = (type, overrides = {}) => {
    const project = api.project;
    const videoAsset = [...api.assets.values()].find(asset => asset.kind === 'video');
    const imageAsset = [...api.assets.values()].find(asset => asset.kind === 'image');
    const extra = type === 'video' ? {asset:videoAsset?.id || imageAsset?.id || ''} : type === 'image' ? {asset:imageAsset?.id || ''} : {};
    const layer = createLayer(type, api.position, {...extra, ...overrides});
    api.change(() => { project.layers = [...(project.layers || []), layer]; api.select(layer.id); });
    api.tab('edit');
    api.report(`${layer.name || type} added at the playhead. Edit it in the inspector.`);
  };

  const storageKey = 'style-my-video-templates';
  const userTemplates = () => { try { return JSON.parse(localStorage.getItem(storageKey) || '[]'); } catch { return []; } };
  const storeTemplates = list => { try { localStorage.setItem(storageKey, JSON.stringify(list)); } catch { api.report('Templates could not be saved in this browser.'); } };
  function useTemplate(template) {
    const project = api.project;
    if (!project.clips?.length) return api.report('Import footage first, then apply a style template.');
    api.change(() => {
      applyTemplate(project, template);
      const video = [...api.assets.values()].find(asset => asset.kind === 'video') || [...api.assets.values()].find(asset => asset.kind === 'image');
      for (const layer of project.layers) if (layer.type === 'video' && !layer.asset && video) layer.asset = video.id;
    });
    api.report(`${template.name} applied. Every part is editable, and Undo restores the previous look.`);
  }

  const openSections = new Map([['Add a layer at the playhead',true]]);
  const sectionIcons={'One-click style templates':'cards','Add a layer at the playhead':'layers','Text styles':'text','Quick looks':'effects','Subtitle style for all captions':'captions','Frame layout':'fullscreen','Brand kit':'user','Project file':'folder'};
  function organizeLibrary(){
    let content;
    for(const node of [...body.children]){
      if(node.tagName==='H3'){
        const title=node.textContent;
        const detail=el('details',{className:'library-section',open:openSections.get(title)??false});
        const summary=el('summary',{},el('span',{className:'section-symbol'}),el('span',{textContent:title}),el('span',{className:'section-chevron','aria-hidden':'true'}));
        summary.firstElementChild.innerHTML=icon(sectionIcons[title]||'graphics',{size:17});
        content=el('div',{className:'library-section-body'});
        detail.append(summary,content);detail.ontoggle=()=>openSections.set(title,detail.open);node.replaceWith(detail);
      }else if(content)content.append(node);
    }
  }
  function renderLibrary() {
    for(const detail of body.querySelectorAll('details.library-section'))openSections.set(detail.querySelector('summary span:nth-child(2)').textContent,detail.open);
    body.replaceChildren();
    body.append(el('h3', {textContent:'One-click style templates'}));
    const templates = el('div', {className:'graphics-grid template-grid'});
    for (const template of [...builtInTemplates, ...userTemplates()]) {
      const tile=el('button',{className:'graphic-tile',title:template.description||'Your saved template','data-icon':'cards','aria-label':template.name,'aria-pressed':String(api.project.style===template.id),onclick:()=>useTemplate(template)});
      const visual=el('span',{className:'template-art','data-template':template.id,'aria-hidden':'true'},el('i'),el('i'),el('b',{textContent:({'showcase':'BEFORE / AFTER','raw-vs-edit':'RAW / EDIT','explainer':'EXPLAIN','kinetic-poster':'KINETIC','red-studio':'INTERVIEW','pop-poster':'POP','clean-podcast':'PODCAST'})[template.id]||'STYLE'}));
      tile.append(visual,el('span',{className:'tile-label',textContent:template.name+(template.user?' ★':'')}));templates.append(tile);
    }
    body.append(templates);
    const saveRow = el('div', {className:'graphics-actions'});
    saveRow.append(el('button', {textContent:'Save this look as a template', onclick:() => {
      const name = `My look ${userTemplates().length + 1}`;
      storeTemplates([...userTemplates(), captureTemplate(api.project, name)]);
      api.report(`Saved "${name}". It appears in the template list.`); renderLibrary();
    }}));
    if (userTemplates().length) saveRow.append(el('button', {textContent:'Delete my templates', onclick:() => { storeTemplates([]); renderLibrary(); api.report('Your saved templates were removed.'); }}));
    body.append(saveRow);

    body.append(el('h3', {textContent:'Add a layer at the playhead'}));
    const grid = el('div', {className:'graphics-grid layer-grid'});
    for (const [type, name] of layerTypes) grid.append(el('button', {textContent:name, 'data-icon-context':'layer','data-icon':({text:'text',image:'image',video:'film',shape:'graphics',hud:'target',list:'list',card:'cards',outro:'cards',fx:'effects'})[type]||'layers', onclick:() => add(type)}));
    body.append(grid);

    body.append(el('h3', {textContent:'Text styles'}));
    const textGrid = el('div', {className:'graphics-grid text-preview-grid'});
    for (const preset of textPresets){
      const tile=el('button',{className:'graphic-tile','data-icon':'text','aria-label':preset.name,onclick:()=>add('text',{style:presetStyle(preset.id),name:preset.name})});
      tile.append(el('span',{className:'type-art','data-style':preset.id,'aria-hidden':'true'},el('strong',{textContent:'Make it'}),el('em',{textContent:'MOVE'})),el('span',{className:'tile-label',textContent:preset.name}));textGrid.append(tile);
    }
    body.append(textGrid);

    body.append(el('h3', {textContent:'Quick looks'}));
    const looks = el('div', {className:'graphics-grid quick-grid'});
    const quick = [
      ['Face tracking brackets', () => add('hud', {style:'brackets', color:'#ffd84a', length:2})],
      ['Tracker box + handles', () => add('hud', {style:'box-handles', color:'#ffffff', readout:false, length:2})],
      ['Outro end card', () => add('outro', {})],
      ['Glow star burst', () => add('shape', {shape:'burst', w:.5, fill:'#ffd84a', z:'behind', x:.5, y:.4})],
      ['Red underline bar', () => add('shape', {shape:'line', w:.5, h:.012, fill:'#ff2d3d', y:.62})],
      ['Exclamation marks', () => add('shape', {shape:'bang', w:.12, h:.14, fill:'#ff8a1f', x:.25, y:.35})],
      ['Phone picture-in-picture', () => add('video', {frame:'phone', w:.42, h:.62, y:.52})],
      ['Polaroid sticker', () => add('image', {frame:'polaroid', w:.28, rotation:-6, x:.28, y:.66})],
      ['Film grain', () => add('fx', {fx:'grain', amount:.5, length:30, start:0})],
      ['Vignette', () => add('fx', {fx:'vignette', amount:.55, length:30, start:0})],
      ['Light leak', () => add('fx', {fx:'light-leak', amount:.6})],
      ['Dip to black', () => add('fx', {fx:'dim', amount:1, length:.4, enter:{preset:'fade', duration:.2}, exit:{preset:'fade', duration:.2}})],
      ['White flash', () => add('fx', {fx:'flash', color:'#ffffff', amount:.9, length:.25, enter:{preset:'none'}, exit:{preset:'none'}})],
      ['Letterbox', () => add('fx', {fx:'letterbox', amount:1, length:30, start:0})],
    ];
    for (const [name, action] of quick) looks.append(el('button', {textContent:name, onclick:action}));
    body.append(looks);

    // Subtitle style for all captions.
    body.append(el('h3', {textContent:'Subtitle style for all captions'}));
    const project = api.project;
    const kitSelect = el('select');
    kitSelect.append(new Option('Classic caption animations', ''));
    for (const preset of textPresets) kitSelect.append(new Option(preset.name, preset.id));
    kitSelect.value = project.captionKit?.preset || '';
    kitSelect.onchange = () => api.change(() => {
      if (!kitSelect.value) delete project.captionKit;
      else project.captionKit = {...presetStyle(kitSelect.value), preset:kitSelect.value, y:project.captionKit?.y ?? .78};
    });
    body.append(el('label', {}, 'Style', kitSelect));
    if (project.captionKit) {
      body.append(el('p', {className:'grade-note', textContent:'Applies to every caption that has no animation of its own. Change any field below.'}));
      styleEditor(body, project.captionKit, true);
    }

    // Layout.
    body.append(el('h3', {textContent:'Frame layout'}));
    const layout = {...defaultLayout, ...project.layout};
    const layoutSelect = select(layoutKinds, layout.type, value => api.change(() => { project.layout = {...defaultLayout, ...project.layout, type:value}; }));
    body.append(el('label', {}, 'Layout', layoutSelect));
    if (layout.type !== 'none') {
      const fields = el('div', {className:'fields'});
      const setLayout = (key, value) => api.change(() => { project.layout = {...defaultLayout, ...project.layout, [key]:value}; });
      for (const [key, label] of [['rawLabel','Raw card label'],['editLabel','Edited card label'],['title','Title'],['subtitle','Bold subtitle'],['ctaSmall','Small call to action'],['cta','Call to action'],['watermark','Watermark']]) {
        fields.append(textInput(label, layout[key], value => setLayout(key, value)));
      }
      for (const [key, label] of [['background','Background top'],['background2','Background bottom'],['textColor','Text colour'],['editTabColor','Edited tab colour'],['rawTabColor','Raw tab colour']]) {
        fields.append(colorInput(label, layout[key], value => setLayout(key, value)));
      }
      fields.append(numberInput('Back card tilt (°)', layout.tilt, value => setLayout('tilt', value), {min:-30, max:30, step:1}));
      body.append(fields);
    }

    // Brand kit: remembered in this browser and applied to captions, text, cards and outros.
    body.append(el('h3', {textContent:'Brand kit'}));
    const brandKey = 'style-my-video-brand';
    const storedBrand = () => { try { return {...defaultBrand, ...JSON.parse(localStorage.getItem(brandKey) || 'null'), ...project.brand}; } catch { return {...defaultBrand, ...project.brand}; } };
    const brand = storedBrand();
    const brandFields = el('div', {className:'fields'});
    const setBrand = (key, value) => { brand[key] = value; try { localStorage.setItem(brandKey, JSON.stringify(brand)); } catch {} api.change(() => { project.brand = {...brand}; }); };
    brandFields.append(textInput('Handle', brand.handle, value => setBrand('handle', value.trim())));
    brandFields.append(textInput('Display name', brand.displayName, value => setBrand('displayName', value.trim())));
    brandFields.append(colorInput('Accent colour', brand.accent, value => setBrand('accent', value)));
    brandFields.append(labelled('Brand font', select([['', 'Keep template fonts'], ...fontOptions()], brand.font, value => setBrand('font', value))));
    const images = [...api.assets.values()].filter(asset => asset.kind === 'image');
    brandFields.append(labelled('Logo', select([['', 'No logo'], ...images.map(asset => [asset.id, asset.name])], brand.logo, value => setBrand('logo', value))));
    brandFields.append(el('button', {textContent:'Apply brand to this project', onclick:() => {
      let count = 0; api.change(() => { count = applyBrand(project, brand); });
      api.report(count ? `Brand applied to ${count} parts of the edit.` : 'Add captions, text or an outro first, then apply the brand.');
    }}));
    body.append(brandFields);

    // Project file: backup, move between devices, or edit with scripts and AI agents.
    body.append(el('h3', {textContent:'Project file'}));
    const fileRow = el('div', {className:'graphics-actions'});
    const picker = el('input', {type:'file', accept:'.json,application/json', hidden:true});
    picker.onchange = async () => {
      const file = picker.files?.[0]; picker.value = '';
      if (!file) return;
      try {
        const next = parseProject(await file.text());
        api.replaceProject(next);
        const missing = missingAssets(next, new Set(api.assets.keys()));
        api.report(missing.length ? `Project opened. ${missing.length} media file(s) are not on this device yet; import them to relink.` : 'Project opened.');
      } catch (error) { api.report(error.message); }
    };
    fileRow.append(el('button', {textContent:'Save project file (.json)', onclick:() => {
      const blob = new Blob([exportProject(project)], {type:'application/json'});
      const link = el('a', {href:URL.createObjectURL(blob), download:(project.name || 'project').replace(/[^a-z0-9-_ ]+/gi, '').trim().replace(/\s+/g, '-') + '.smv.json'});
      document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 4000);
      api.report('Project file saved. Media stays on this device and is matched by ID when you reopen it.');
    }}), el('button', {textContent:'Open project file', onclick:() => picker.click()}), picker);
    body.append(fileRow);
    organizeLibrary();
  }

  // Small control builders. Every edit goes through api.change so undo and save work.
  function select(options, value, onChange) {
    const node = el('select');
    for (const [key, name] of options) node.append(new Option(name, key));
    node.value = value ?? options[0]?.[0];
    node.onchange = () => onChange(node.value);
    return node;
  }
  function labelled(label, control) { return el('label', {}, label, control); }
  function textInput(label, value, onChange, {multiline = false} = {}) {
    const input = el(multiline ? 'textarea' : 'input', {value:value ?? ''});
    input.onchange = () => onChange(input.value);
    return labelled(label, input);
  }
  function colorInput(label, value, onChange) {
    const input = el('input', {type:'color', value:/^#[0-9a-f]{6}$/i.test(value || '') ? value : String(value || '#ffffff').slice(0, 7)});
    input.onchange = () => onChange(input.value);
    return labelled(label, input);
  }
  function numberInput(label, value, onChange, limits = {}) {
    const input = el('input', {type:'number', value:Number(value ?? 0), ...limits});
    input.onchange = () => { if (input.value !== '' && input.checkValidity()) onChange(input.valueAsNumber); else input.reportValidity(); };
    return labelled(label, input);
  }
  function checkbox(label, value, onChange) {
    const input = el('input', {type:'checkbox', checked:Boolean(value)});
    input.onchange = () => onChange(input.checked);
    return el('label', {className:'motion-check'}, input, ' ' + label);
  }
  const percent = value => Math.round((value ?? 0) * 1000) / 10;

  // Edits a kinetic text style object in place.
  function styleEditor(parent, style, isCaption = false) {
    const set = (key, value) => api.change(() => { style[key] = value; delete style.preset; });
    const box = el('fieldset', {}, el('legend', {textContent:isCaption ? 'Subtitle style' : 'Text style'}));
    if (!isCaption) {
      const preset = select([['', 'Apply a preset…'], ...textPresets.map(p => [p.id, p.name])], '', value => api.change(() => Object.assign(style, presetStyle(value))));
      box.append(labelled('Preset', preset));
    }
    box.append(labelled('Font', select(fontOptions(), style.font, value => set('font', value))));
    box.append(el('div', {className:'row'},
      numberInput('Size (% of frame)', percent(style.size), value => set('size', value / 100), {min:1, max:40, step:.1}),
      numberInput('Weight', style.weight, value => set('weight', value), {min:100, max:900, step:100})));
    box.append(el('div', {className:'row'}, colorInput('Text colour', style.color, value => set('color', value)), colorInput('Keyword colour', style.accentColor, value => set('accentColor', value))));
    box.append(el('div', {className:'row'}, checkbox('Italic', style.italic, value => set('italic', value)), checkbox('Uppercase', style.uppercase, value => set('uppercase', value))));
    box.append(labelled('Word animation', select(wordAnimations, style.animation, value => set('animation', value))));
    box.append(el('div', {className:'row'},
      numberInput('Word animation (s)', style.wordDuration, value => set('wordDuration', value), {min:.02, max:2, step:.01}),
      numberInput('Words per phrase', style.groupSize, value => set('groupSize', value), {min:1, max:30, step:1})));
    box.append(labelled('Reveal', select(revealModes, style.reveal, value => set('reveal', value))));
    box.append(labelled('Decoration', select(decorations, style.decoration, value => set('decoration', value))));
    box.append(colorInput('Decoration colour', style.decorationColor, value => set('decorationColor', value)));
    box.append(labelled('Keyword font', select([['', 'Same as text'], ...fontOptions()], style.accentFont || '', value => set('accentFont', value))));
    box.append(el('div', {className:'row'},
      numberInput('Keyword scale', style.accentScale, value => set('accentScale', value), {min:.5, max:3, step:.05}),
      checkbox('Keyword italic', style.accentItalic, value => set('accentItalic', value))));
    box.append(checkbox('Pick keywords automatically', style.autoEmphasis !== false, value => set('autoEmphasis', value)));
    box.append(labelled('Text path', select(textPaths, style.path, value => set('path', value))));
    box.append(numberInput('Path bend', style.bend, value => set('bend', value), {min:0, max:1.5, step:.05}));
    box.append(el('div', {className:'row'},
      numberInput('Outline width', style.strokeWidth, value => set('strokeWidth', value), {min:0, max:.4, step:.01}),
      colorInput('Outline colour', style.stroke, value => set('stroke', value))));
    box.append(el('div', {className:'row'},
      numberInput('Shadow / glow', style.shadowBlur, value => set('shadowBlur', value), {min:0, max:2, step:.02}),
      colorInput('Shadow colour', style.shadow, value => set('shadow', value))));
    box.append(textInput('Background (hex, blank for none)', style.background, value => set('background', value.trim())));
    box.append(numberInput('Max line width (%)', percent(style.maxWidth), value => set('maxWidth', value / 100), {min:10, max:100, step:1}));
    box.append(numberInput('Letter spacing', style.letterSpacing, value => set('letterSpacing', value), {min:-.1, max:.5, step:.005}));
    box.append(checkbox('Blinking cursor', style.cursor, value => set('cursor', value)));
    if (isCaption) box.append(numberInput('Vertical position (% from top)', percent(style.y ?? .78), value => set('y', value / 100), {min:5, max:95, step:.5}));
    parent.append(box);
  }

  function inspectLayer(container, layer) {
    const set = (key, value) => api.change(() => { layer[key] = value; });
    container.append(el('p', {className:'grade-note', textContent:`${layerTypes.find(([t]) => t === layer.type)?.[1] || layer.type} layer`}));
    container.append(textInput('Name', layer.name, value => set('name', value)));
    container.append(el('div', {className:'row'},
      numberInput('Start (s)', layer.start, value => set('start', Math.max(0, value)), {min:0, step:.01}),
      numberInput('Duration (s)', layer.length, value => set('length', Math.max(.05, value)), {min:.05, step:.01})));
    if (!['outro', 'fx'].includes(layer.type)) container.append(labelled('Placement', select(layerBands, layer.z, value => set('z', value))));

    // Type-specific controls.
    const assets = [...api.assets.values()];
    const assetOptions = kinds => [['', 'None'], ...assets.filter(asset => kinds.includes(asset.kind)).map(asset => [asset.id, asset.name])];
    switch (layer.type) {
      case 'text':
        container.append(textInput('Text', layer.text, value => api.change(() => { layer.text = value; delete layer.words; }), {multiline:true}));
        styleEditor(container, layer.style ||= {...defaultTextStyle});
        break;
      case 'shape':
        container.append(labelled('Shape', select(shapeKinds, layer.shape, value => set('shape', value))));
        container.append(el('div', {className:'row'},
          numberInput('Width (% of frame)', percent(layer.w), value => set('w', value / 100), {min:1, max:300, step:.5}),
          numberInput('Height (% of width)', percent(layer.h), value => set('h', value / 100), {min:.2, max:300, step:.5})));
        container.append(el('div', {className:'row'}, colorInput('Fill', layer.fill, value => set('fill', value)), colorInput('Outline', layer.stroke || '#ffffff', value => set('stroke', value))));
        container.append(el('div', {className:'row'},
          numberInput('Outline width', layer.strokeWidth, value => set('strokeWidth', value), {min:0, max:.1, step:.001}),
          numberInput('Points / corners', layer.points ?? 5, value => set('points', value), {min:3, max:40, step:1})));
        container.append(numberInput('Corner roundness', layer.radius ?? .3, value => set('radius', value), {min:0, max:.5, step:.01}));
        break;
      case 'image':
      case 'video':
        container.append(labelled(layer.type === 'video' ? 'Clip' : 'Image', select(assetOptions(layer.type === 'video' ? ['video', 'image'] : ['image']), layer.asset, value => set('asset', value))));
        container.append(labelled('Frame', select(deviceFrames, layer.frame, value => set('frame', value))));
        container.append(el('div', {className:'row'},
          numberInput('Width (% of frame)', percent(layer.w), value => set('w', value / 100), {min:2, max:200, step:.5}),
          layer.type === 'video' ? numberInput('Height (% of frame)', percent(layer.h), value => set('h', value / 100), {min:2, max:200, step:.5}) : undefined));
        container.append(el('div', {className:'row'},
          numberInput('Corner radius', layer.radius ?? .04, value => set('radius', value), {min:0, max:.3, step:.005}),
          numberInput('Shadow', layer.shadow ?? .5, value => set('shadow', value), {min:0, max:2, step:.05})));
        container.append(el('div', {className:'row'},
          numberInput('Border', layer.border ?? 0, value => set('border', value), {min:0, max:.05, step:.001}),
          colorInput('Border colour', layer.borderColor || '#ffffff', value => set('borderColor', value))));
        container.append(checkbox('Black and white', layer.greyscale, value => set('greyscale', value)));
        if (layer.type === 'video') {
          container.append(numberInput('Source in (s)', layer.offset ?? 0, value => set('offset', Math.max(0, value)), {min:0, step:.01}));
          container.append(checkbox('Loop', layer.loop !== false, value => set('loop', value)));
        }
        break;
      case 'hud':
        container.append(labelled('HUD style', select(hudStyles, layer.style, value => set('style', value))));
        container.append(el('div', {className:'row'}, colorInput('Colour', layer.color, value => set('color', value)), numberInput('Size', layer.size ?? 1, value => set('size', value), {min:.2, max:4, step:.05})));
        container.append(checkbox('Live readout', layer.readout, value => set('readout', value)));
        container.append(textInput('Readout label', layer.label, value => set('label', value)));
        container.append(el('p', {className:'grade-note', textContent:'Needs head tracking on the clip (Layers tab). The HUD hides while no face is found.'}));
        break;
      case 'list':
        container.append(textInput('Items (use | between items)', layer.items, value => set('items', value), {multiline:true}));
        container.append(el('div', {className:'row'},
          numberInput('Seconds per item', layer.step ?? 1, value => set('step', value), {min:.1, max:20, step:.05}),
          numberInput('Columns', layer.columns ?? 1, value => set('columns', value), {min:1, max:3, step:1})));
        container.append(el('div', {className:'row'}, colorInput('Text', layer.color, value => set('color', value)), colorInput('Highlight', layer.highlightColor, value => set('highlightColor', value))));
        container.append(labelled('Font', select(fontOptions(), layer.font, value => set('font', value))));
        container.append(numberInput('Size (% of frame)', percent(layer.size), value => set('size', value / 100), {min:1, max:15, step:.1}));
        break;
      case 'card':
        container.append(textInput('Display name', layer.displayName, value => set('displayName', value)));
        container.append(textInput('Handle', layer.handle, value => set('handle', value)));
        container.append(textInput('Comment', layer.comment, value => set('comment', value), {multiline:true}));
        container.append(labelled('Avatar', select(assetOptions(['image']), layer.avatar, value => set('avatar', value))));
        container.append(colorInput('Accent', layer.accent, value => set('accent', value)));
        break;
      case 'outro':
        container.append(textInput('Handle', layer.handle, value => set('handle', value)));
        container.append(textInput('Call to action', layer.cta, value => set('cta', value)));
        container.append(labelled('Logo (your own image)', select(assetOptions(['image']), layer.logo, value => set('logo', value))));
        container.append(numberInput('Dim (%)', percent(layer.dim), value => set('dim', value / 100), {min:0, max:100, step:1}));
        container.append(textInput('Sweep colours (comma separated)', (layer.colors || []).join(', '), value => set('colors', value.split(',').map(c => c.trim()).filter(c => /^#[0-9a-f]{3,8}$/i.test(c)))));
        break;
      case 'fx':
        container.append(labelled('Effect', select(fxKinds, layer.fx, value => set('fx', value))));
        container.append(el('div', {className:'row'},
          numberInput('Amount (%)', percent(layer.amount), value => set('amount', value / 100), {min:0, max:100, step:1}),
          colorInput('Colour', layer.color || '#000000', value => set('color', value))));
        break;
    }

    if (!['outro', 'fx'].includes(layer.type)) {
      const local = Math.max(0, api.position - layer.start);
      const box = el('fieldset', {}, el('legend', {textContent:'Transform'}));
      const current = key => sampleTrack(layer.tracks?.[key], local, layer[key]);
      const setTransform = (key, value) => api.change(() => {
        if (layer.tracks?.[key]?.length) setKey(layer.tracks, key, local, value, 'easeInOut');
        else layer[key] = value;
      });
      box.append(el('div', {className:'row'},
        numberInput('X (% of width)', percent(current('x')), value => setTransform('x', value / 100), {step:.5}),
        numberInput('Y (% of height)', percent(current('y')), value => setTransform('y', value / 100), {step:.5})));
      box.append(el('div', {className:'row'},
        numberInput('Scale', current('scale'), value => setTransform('scale', value), {min:.05, max:10, step:.01}),
        numberInput('Rotation (°)', current('rotation'), value => setTransform('rotation', value), {min:-3600, max:3600, step:1})));
      box.append(el('div', {className:'row'},
        numberInput('Opacity (%)', percent(current('opacity')), value => setTransform('opacity', value / 100), {min:0, max:100, step:1}),
        numberInput('Blur', current('blur'), value => setTransform('blur', value), {min:0, max:80, step:.5})));
      box.append(checkbox('Follow the tracked face', layer.attach === 'face', value => set('attach', value ? 'face' : 'none')));
      const keyed = Object.keys(layer.tracks || {}).length;
      const ease = select(easingNames.map(name => [name, name]), 'easeInOut', () => {});
      box.append(labelled('Keyframe easing', ease));
      box.append(el('button', {type:'button', textContent:`◉ Keyframe all at ${local.toFixed(2)} s`, onclick:() => api.change(() => {
        layer.tracks ||= {};
        for (const key of ['x', 'y', 'scale', 'rotation', 'opacity', 'blur']) setKey(layer.tracks, key, local, current(key) ?? layer[key], ease.value);
      })}));
      if (keyed) box.append(el('button', {type:'button', textContent:'Clear keyframes', onclick:() => api.change(() => { layer.tracks = {}; })}));
      box.append(labelled('Blend', select([['source-over', 'Normal'], ['screen', 'Screen'], ['multiply', 'Multiply'], ['overlay', 'Overlay'], ['lighter', 'Add'], ['difference', 'Difference']], layer.blend || 'source-over', value => set('blend', value))));
      container.append(box);
    }
    if (!['outro', 'fx', 'hud'].includes(layer.type)) {
      const maskBox = el('fieldset', {}, el('legend', {textContent:'Mask'}));
      const mask = {...defaultMask, w:.5, h:.5, ...layer.mask};
      const setMask = (key, value) => api.change(() => { layer.mask = {...mask, [key]:value}; });
      maskBox.append(labelled('Shape', select(maskShapes.filter(([id]) => id !== 'text'), mask.shape, value => setMask('shape', value))));
      if (mask.shape !== 'none') {
        maskBox.append(el('div', {className:'row'},
          numberInput('Width (% of frame)', percent(mask.w), value => setMask('w', value / 100), {min:1, max:300, step:.5}),
          numberInput('Height (% of width)', percent(mask.h), value => setMask('h', value / 100), {min:1, max:300, step:.5})));
        maskBox.append(el('div', {className:'row'},
          numberInput('Offset X (%)', percent(mask.x - .5), value => setMask('x', value / 100 + .5), {step:.5}),
          numberInput('Offset Y (%)', percent(mask.y - .5), value => setMask('y', value / 100 + .5), {step:.5})));
      }
      container.append(maskBox);
    }
    const anim = el('fieldset', {}, el('legend', {textContent:'Entry and exit'}));
    anim.append(el('div', {className:'row'},
      labelled('Entry', select(enterPresets, layer.enter?.preset || 'none', value => set('enter', {...layer.enter, preset:value}))),
      numberInput('Entry (s)', layer.enter?.duration ?? .3, value => set('enter', {...layer.enter, duration:value}), {min:.01, max:10, step:.01})));
    anim.append(el('div', {className:'row'},
      labelled('Exit', select(exitPresets, layer.exit?.preset || 'none', value => set('exit', {...layer.exit, preset:value}))),
      numberInput('Exit (s)', layer.exit?.duration ?? .25, value => set('exit', {...layer.exit, duration:value}), {min:.01, max:10, step:.01})));
    anim.append(labelled('Entry easing', select(easingNames.map(name => [name, name]), layer.enter?.ease || 'easeOut', value => set('enter', {...layer.enter, ease:value}))));
    container.append(anim);
  }

  // Caption cue: a style of its own that overrides the project subtitle style.
  function inspectCaptionStyle(container, cue) {
    const box = el('div');
    const choose = select([['', cue.kit ? 'Custom style' : 'Use project subtitle style'], ...textPresets.map(p => [p.id, p.name])], '', value => api.change(() => {
      if (value) cue.kit = {...presetStyle(value), y:cue.kit?.y ?? api.project.captionKit?.y ?? .78};
    }));
    box.append(labelled('Rich subtitle style for this caption', choose));
    if (cue.kit) {
      box.append(el('button', {type:'button', textContent:'Remove this caption\'s own style', onclick:() => api.change(() => { delete cue.kit; })}));
      styleEditor(box, cue.kit, true);
    }
    container.append(box);
    wordTimingEditor(container, cue);
  }

  // Edit each word's text and start time (seconds from the caption start).
  function wordTimingEditor(container, cue) {
    const words = cue.words?.length ? cue.words : String(cue.text || '').split(/\s+/).filter(Boolean).map((text, i, all) => ({text, start:+(cue.length * i / all.length).toFixed(2)}));
    if (!words.length) return;
    const box = el('fieldset');
    box.append(el('legend', {textContent:'Word timing'}));
    box.append(el('p', {className:'grade-note', textContent:'Fix a word or move when it appears. Times are seconds from the start of this caption.'}));
    const grid = el('div', {className:'word-timing'});
    const commit = next => api.change(() => { cue.words = normaliseWords(next, cue.length); cue.text = cue.words.map(w => w.text).join(' '); });
    words.forEach((word, index) => {
      const text = el('input', {value:word.text, 'aria-label':`Word ${index + 1}`});
      text.onchange = () => commit(words.map((w, i) => i === index ? {...w, text:text.value.trim() || w.text} : w));
      const time = el('input', {type:'number', step:'0.01', min:'0', max:String(cue.length), value:String(Number(word.start).toFixed(2)), 'aria-label':`Word ${index + 1} start`});
      time.onchange = () => commit(words.map((w, i) => i === index ? {...w, start:Number(time.value)} : w));
      grid.append(text, time);
    });
    box.append(grid);
    const row = el('div', {className:'graphics-grid'});
    row.append(el('button', {type:'button', textContent:'Spread words evenly', onclick:() => commit(words.map((w, i) => ({...w, start:cue.length * i / words.length})))}));
    row.append(el('button', {type:'button', textContent:'All words 0.1 s earlier', onclick:() => commit(words.map(w => ({...w, start:w.start - .1})))}));
    row.append(el('button', {type:'button', textContent:'All words 0.1 s later', onclick:() => commit(words.map(w => ({...w, start:w.start + .1})))}));
    box.append(row);
    container.append(box);
  }

  return {refresh:renderLibrary, inspectLayer, inspectCaptionStyle};
}

// Keeps words in order, inside the caption, and at least a frame apart.
export function normaliseWords(words, length) {
  const out = words.filter(w => String(w.text || '').trim()).map(w => ({...w, text:String(w.text).trim(), start:Math.round(Math.min(Math.max(0, Number(w.start) || 0), Math.max(0, length - .04)) * 100) / 100}));
  out.sort((a, b) => a.start - b.start);
  for (let i = 1; i < out.length; i++) if (out[i].start < out[i - 1].start + .04) out[i].start = Math.round((out[i - 1].start + .04) * 100) / 100;
  return out;
}
