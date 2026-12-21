import {installButtonMotion} from './button-motion.js';
// One consistent line-icon set for the whole app (24px grid, 1.75 stroke, currentColor).
const paths = {
  media: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 9h18M7 5v4M12 5v4M17 5v4"/>',
  titles: '<path d="M5 7V5h14v2M12 5v14M9 19h6"/>',
  motion: '<path d="M4 17c3-8 6-8 8 0s5 8 8 0"/><circle cx="4" cy="17" r="1.2"/><circle cx="20" cy="17" r="1.2"/>',
  autocut: '<path d="M4 20 15 9M14 4l1.2 2.8L18 8l-2.8 1.2L14 12l-1.2-2.8L10 8l2.8-1.2zM19 13l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z"/>',
  graphics: '<rect x="3.5" y="3.5" width="8" height="8" rx="1.5"/><circle cx="17" cy="7.5" r="4"/><path d="m7.5 13.5 4.5 7.5H3z"/><path d="M14 14h7v7h-7z"/>',
  generate: '<path d="M12 3l1.8 4.6L18.5 9.5l-4.7 1.9L12 16l-1.8-4.6L5.5 9.5l4.7-1.9zM18.5 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  edit: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  effects: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16zM12 8.5h4M12 12h5M12 15.5h4"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  color: '<path d="M12 3.5c3.5 4 6 7.2 6 10.2A6 6 0 0 1 6 13.7c0-3 2.5-6.2 6-10.2z"/><path d="M9 14a3 3 0 0 0 3 3"/>',
  audio: '<path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 7v10M21 12h0"/>',
  fusion: '<path d="m12 3 4 4-4 4-4-4zM12 13l4 4-4 4-4-4z"/><path d="M3 12h4M17 12h4"/>',
  deliver: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5"/><path d="M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  import: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  captions: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10 10.5a2 2 0 1 0 0 3M16 10.5a2 2 0 1 0 0 3"/>',
  split: '<circle cx="6" cy="7" r="2.5"/><circle cx="6" cy="17" r="2.5"/><path d="M8 8.5 20 18M8 15.5 20 6"/>',
  duplicate: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  remove: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
  pause: '<path d="M8 5h3v14H8zM13 5h3v14h-3z" fill="currentColor"/>',
  restart: '<path d="M6 5v14"/><path d="M18 5.5v13L9 12z" fill="currentColor"/>',
  keyframe: '<path d="m12 4 8 8-8 8-8-8z"/>',
  lut: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M10 4v16"/>',
  home: '<path d="m4 11 8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  save: '<path d="M5 3h12l3 3v15H4V3zM8 3v6h8V3M8 21v-7h8v7"/>',
  folder: '<path d="M3 6h7l2 2h9v12H3zM3 8V5h7l2 3"/>',
  paste: '<rect x="7" y="5" width="13" height="16" rx="2"/><rect x="10" y="3" width="7" height="4" rx="1"/><path d="M4 17V7"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  previous: '<path d="m15 5-7 7 7 7"/>',
  fullscreen: '<path d="M9 4H4v5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  target: '<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  person: '<circle cx="12" cy="7" r="3"/><path d="M5 21v-3a7 7 0 0 1 14 0v3M3 3v5M3 3h5M21 3h-5M21 3v5"/>',
  zoom: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M10.5 7v7M7 10.5h7"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  focus: '<path d="M8 3H3v5M16 3h5v5M21 16v5h-5M8 21H3v-5"/><circle cx="12" cy="12" r="4"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9l5 6M21 9l-5 6"/>',
  volume: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9a5 5 0 0 1 0 6M19 6a9 9 0 0 1 0 12"/>',
  flash: '<path d="m13 2-9 12h7l-1 8 10-13h-8z"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 5h4M10 19h4"/>',
  orbit: '<ellipse cx="12" cy="12" rx="10" ry="5" transform="rotate(-30 12 12)"/><circle cx="12" cy="12" r="2.5"/><circle cx="19" cy="7" r="2" fill="currentColor"/>',
  depth: '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="9" y="9" width="8" height="8" rx="1"/><rect x="15" y="15" width="6" height="6" rx="1"/>',
  spotlight: '<path d="M8 3h8l-2 5h-4zM10 8 3 21h18L14 8"/><path d="M12 8v10"/>',
  dark: '<path d="M20 15a9 9 0 1 1-11-11 7 7 0 0 0 11 11z"/>',
  shatter: '<path d="M3 3h18v18H3zM3 3l8 7-4 5 9 6M21 3l-5 8 5 4M11 10l5 1-4 5 2 5"/>',
  brush: '<path d="m13 13 7-9c1.5-1.8 3 .2 1.5 2L15 15M14 14c-2-2-5 0-5 3s-5 4-5 4c6 2 11-1 11-5z"/>',
  cards: '<rect x="2" y="6" width="14" height="13" rx="2"/><rect x="9" y="3" width="13" height="13" rx="2"/><path d="M12 12h7M12 8h7"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="2"/><path d="m3 18 6-6 4 4 4-5 4 5"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
  fire: '<path d="M12 3c1 5 6 6 7 11a7 7 0 0 1-14 0c0-3 2-5 4-7 0 3 1 4 2 4 2-3 2-5 1-8z"/>',
  snow: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3"/>',
  chart: '<path d="M4 3v17h17M8 16v-5M13 16V7M18 16V4"/>',
  list: '<path d="m3 6 2 2 3-4M11 6h10M3 12h5M11 12h10M3 18h5M11 18h10"/>',
  link: '<path d="M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m14.5 14.5 6 6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 10v6M12 7v.1"/>',
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  text: '<path d="M4 5h16M12 5v14M8 19h8"/>',
  left: '<path d="M19 12H5m7-7-7 7 7 7"/>',
  right: '<path d="M5 12h14m-7-7 7 7-7 7"/>',
  wave: '<path d="M2 12h3l3-8 4 16 4-13 3 5h3"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>',
  loading:'<path d="M12 3a9 9 0 0 1 9 9M12 21a9 9 0 0 1-9-9"/>',

};

export function icon(name, {size = 16, label = ''} = {}) {
  const body = paths[name];
  if (!body) return '';
  const a11y = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"';
  return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" ${a11y}>${body}</svg>`;
}
export const iconNames = Object.keys(paths);

// The Style My Video mark: a play frame with a brush stroke sweeping through it ("style" + "video").
export function logoMark(size = 32) {
  return `<svg class="logo-mark" width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true">
  <defs><linearGradient id="smv-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff4b55"/><stop offset="1" stop-color="#b30f1d"/></linearGradient></defs>
  <rect x="2" y="2" width="36" height="36" rx="11" fill="url(#smv-g)"/>
  <path d="M14 12.2c0-1.4 1.5-2.3 2.7-1.6l11 6.6c1.2.7 1.2 2.4 0 3.1l-11 6.6c-1.2.7-2.7-.2-2.7-1.6z" fill="#ffffff"/>
  <path d="M30.5 6.5l1 2.6 2.6 1-2.6 1-1 2.6-1-2.6-2.6-1 2.6-1z" fill="#ffffff"/>
  <path d="M9 31.5c4.5-1.6 9-1.9 13.5-.9" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/>
</svg>`;
}

// Insert decorative icons without replacing interactive descendants or label nodes.
const tabIcons={media:'media',titles:'titles',motion:'motion',autocut:'autocut',graphics:'graphics',creative:'folder',generate:'generate',edit:'edit',effects:'effects',person:'layers',color:'color',audio:'audio',fusion:'fusion',deliver:'deliver'};
const idIcons={'new-cut':'plus',undo:'undo',export:'deliver',import:'plus',upload:'import','add-title':'titles','auto-captions':'captions',captions:'import',restart:'restart','timeline-add':'plus',cut:'split',split:'split',duplicate:'duplicate',delete:'remove','zoom-out':'minus','zoom-in':'plus','generate-submit':'generate','run-autocut':'autocut','add-motion':'motion','add-sound':'audio','open-motion-demo':'play','apply-motion':'motion','restore-motion':'undo','creative-prev':'previous','creative-next':'next','cancel-job':'stop','reset-grade':'undo',copy:'duplicate',full:'fullscreen',open:'folder',build:'autocut'};
const effectIcons={rack:'focus',blackout:'dark',spotlight:'spotlight',depth:'depth',sticky:'target',scene:'text',clone:'duplicate',shatter:'shatter',orbit:'orbit',wall:'cards',ui:'graphics',break:'fullscreen',zoom:'zoom',phone:'phone',check:'list',headlines:'titles',through:'zoom',chart:'chart',reveal:'fullscreen',green:'person',paper:'brush',doodle:'brush',vertigo:'depth',cover:'film',glass:'text',zine:'cards',split:'split',fire:'fire',lightning:'flash',frost:'snow','pixel-shatter':'shatter',plasma:'color',parallax:'depth',none:'undo','':'undo'};
const toolIcons={create_project:'plus',inspect_project:'search',edit_project_settings:'edit',edit_timeline:'split',edit_clip_look:'effects',edit_person_tracking:'target',edit_text_and_captions:'captions',edit_layers:'layers',edit_audio:'audio',apply_project_style:'autocut',build_edit_recipe:'autocut',build_reel_from_script:'film',list_style_catalog:'list',get_editor_guide:'info',describe_tools:'list'};
const exactLabels={'+':'plus','＋':'plus','-':'minus','−':'minus','↶':'undo','▶':'play','⏸':'pause','⌖':'target','|◀':'restart','×':'close','✕':'close'};
const labelRules=[
  [/^(unmute|volume|sound on)/i,'volume'],[/^(mute|silence audio)/i,'mute'],
  [/^(cancel|stop)/i,'stop'],[/^pause/i,'pause'],[/^(play|preview|watch)/i,'play'],
  [/^(previous|back|move earlier|all words.*earlier)/i,'previous'],[/^(next|move later|all words.*later)/i,'next'],
  [/^(remove|delete|clear)/i,'remove'],[/^(reset|restore|undo)/i,'undo'],[/^dismiss|^close/i,'close'],
  [/^(import|upload|open project|open video editor|open editor)/i,'import'],
  [/^(save|download|export|render)/i,'save'],[/^copy/i,'duplicate'],[/^paste/i,'paste'],
  [/^split|^cut clip/i,'split'],[/^duplicate|^clone/i,'duplicate'],
  [/^pick face|^track|^follow face|^apply tracking|^set head|brackets|^use the playhead/i,'target'],
  [/^isolate|^cut out person|^person:/i,'person'],[/^keyframe|keyframe at|^zoom keyframes/i,'keyframe'],
  [/^zoom|^fullscreen|^fit/i,'fullscreen'],[/^detect|^snap|^spread words|^find and remove silences/i,'wave'],
  [/^add.*(sound|sfx|sting)|^fade|^duck|^audio|^music/i,'audio'],
  [/^add.*(title|text)|^save text|^captions|^text|^subtitle/i,'captions'],
  [/^add.*flash|^white flash|^light leak|^glow/i,'flash'],
  [/^apply lut/i,'lut'],[/^load font/i,'text'],[/^open reference/i,'globe'],[/^phone/i,'phone'],[/^polaroid|^image|^make sticker/i,'image'],[/^video|^film|^letterbox/i,'film'],
  [/^move to playhead/i,'clock'],[/^pop in|^motion|^animate/i,'motion'],[/^apply|^build|^run/i,'check'],
  [/^generate|^upgrade/i,'generate'],[/^add|^new|^create/i,'plus'],[/^file/i,'folder'],
  [/^edit/i,'edit'],[/^clip/i,'film'],[/^color/i,'color'],[/^agents/i,'autocut'],
  [/^sign|^log/i,'user'],[/^dip to black/i,'dark'],[/^vignette/i,'effects'],
];
export function iconForAction({id='',tab='',tool='',preset,previewKind='',label='',title='',context='',explicit}={}){
  if(explicit&&paths[explicit])return explicit;
  if(preset!==undefined)return previewKind==='grade'?'color':effectIcons[preset]||'effects';
  if(tool&&toolIcons[tool])return toolIcons[tool];
  if(tab&&tabIcons[tab])return tabIcons[tab];
  if(id==='play')return /pause/i.test(label)?'pause':'play';
  if(idIcons[id])return idIcons[id];
  const name=label.trim();
  if(exactLabels[name])return name==='⌖'?'target':exactLabels[name];
  const readable=(name.replace(/^[^\p{L}\p{N}]+/u,'')||title).trim();
  if(/^run /.test(readable)){const key=readable.slice(4);if(toolIcons[key])return toolIcons[key];}
  if(context==='segment')return 'film';
  if(context==='sound')return 'audio';
  if(context==='font'||context==='text')return 'text';
  if(context==='captions')return 'captions';
  if(context==='layer')return ({text:'text',image:'image',video:'film',shape:'graphics',hud:'target',list:'list',card:'cards',outro:'cards',fx:'effects'})[readable.toLowerCase()]||'layers';
  for(const [rule,icon] of labelRules)if(rule.test(readable))return icon;
  if(context==='sound')return 'audio';
  if(context==='segment')return 'film';
  if(context==='graphic')return 'graphics';
  if(context==='template')return 'cards';
  return 'arrow';
}

const generatedLabels=new WeakMap();
function actionContext(button){
  if(button.classList.contains('segment')){
    if(button.classList.contains('sound'))return 'sound';
    if(button.classList.contains('title'))return 'text';
    if(button.classList.contains('graphic')||button.classList.contains('motion')||button.classList.contains('person'))return 'graphic';
    return 'segment';
  }
  if(button.closest('#fonts'))return 'font';
  if(button.closest('#cap-modes'))return 'captions';
  if(button.closest('#gfx'))return 'graphic';
  return button.dataset.iconContext||'';
}
export function decorate(button,name){
  if(!button||!paths[name])return;
  const holder=button.querySelector('.preset-name,.tile-label')||button;
  const old=holder.querySelector(':scope > svg.icon');
  if(old?.dataset.actionIcon===name)return;
  if(old)old.remove();
  holder.insertAdjacentHTML('afterbegin',icon(name,{size:15}).replace('<svg ','<svg data-action-icon="'+name+'" '));
  button.classList.add('has-icon');
  button.dataset.actionIcon=name;
}
export function enhanceButton(button){
  if(!button?.matches?.('button, a.button'))return;
  const label=button.textContent.trim();
  const title=button.getAttribute('title')||'';
  const aria=button.getAttribute('aria-label')||'';
  const prev=generatedLabels.get(button)||{};
  const semantic=aria&&aria!==prev.aria?aria:label||title||aria;
  const name=iconForAction({id:button.id,tab:button.dataset.tab,tool:button.dataset.tool,preset:button.dataset.presetId,
    previewKind:button.closest('[data-preview-kind]')?.dataset.previewKind,label:semantic,title,context:actionContext(button),explicit:button.dataset.icon});
  const readable=(semantic.replace(/^[^\p{L}\p{N}]+/u,'')||title||({plus:'Add',minus:'Subtract',target:'Use playhead',close:'Close',play:'Play',pause:'Pause',restart:'Jump to start',undo:'Undo'})[name]||'Action').trim();
  const iconOnly=!/[\p{L}\p{N}]/u.test(label)&&!button.querySelector('canvas');
  if(!iconOnly&&!button.querySelector('canvas')){
    const textNode=[...button.childNodes].find(node=>node.nodeType===3&&node.textContent.trim());
    if(textNode){const stripped=textNode.textContent.replace(/^\s*[▶⏸✂⤢◉]\s+/u,'');if(stripped!==textNode.textContent)textNode.textContent=stripped;}
  }
  // Remove only legacy stand-alone glyphs. Never remove canvas or trim handles.
  if(iconOnly&&label&&exactLabels[label]&&button.childNodes.length===1&&button.firstChild.nodeType===3)button.firstChild.remove();
  decorate(button,name);
  if(iconOnly)button.classList.add('icon-only');
  else button.classList.remove('icon-only');
  if(!aria||aria===prev.aria){if(aria!==readable)button.setAttribute('aria-label',readable);prev.aria=readable;}
  if(!title||title===prev.title){if(title!==readable)button.setAttribute('title',readable);prev.title=readable;}
  generatedLabels.set(button,prev);
}
export function applyIcons(root=document){
  for(const button of root.querySelectorAll('button, a.button'))enhanceButton(button);
  const spark=root.querySelector('#spark');if(spark&&!spark.firstChild)spark.innerHTML=icon('generate',{size:16});
  const brand=root.querySelector('.brand .logo');if(brand&&!brand.querySelector('svg')){brand.innerHTML=logoMark(32);brand.classList.add('has-mark');}
}
export function installButtonIcons(root=document){
  installButtonMotion(root);
  applyIcons(root);
  if(typeof MutationObserver==='undefined')return ()=>{};
  const observer=new MutationObserver(records=>{
    const buttons=new Set();
    const collect=node=>{
      if(node.nodeType!==1)return;
      const button=node.closest('button, a.button');if(button)buttons.add(button);
      for(const item of node.querySelectorAll('button, a.button'))buttons.add(item);
    };
    for(const record of records){
      const target=record.target.nodeType===1?record.target:record.target.parentElement;
      const parent=target?.closest?.('button, a.button');if(parent)buttons.add(parent);
      for(const node of record.addedNodes||[])collect(node);
    }
    for(const button of buttons)if(button.isConnected)enhanceButton(button);
  });
  observer.observe(root.documentElement||root,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['aria-label','data-icon','data-preset-id']});
  return ()=>observer.disconnect();
}
export function setPlayIcon(button,playing){
  button.setAttribute('aria-label',playing?'Pause':'Play');
  button.setAttribute('title',playing?'Pause (Space)':'Play (Space)');
  button.replaceChildren();
  decorate(button,playing?'pause':'play');button.classList.add('icon-only');
}
