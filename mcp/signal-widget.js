// Keep every existing control, but arrange it in the same Signal workspaces as the editor.
export function installSignalWidget({onTool,onImport,onDevice,onDemo}){
 const $=id=>document.getElementById(id);
 const make=(tag,cls,text)=>Object.assign(document.createElement(tag),{className:cls,textContent:text||''});
 const app=document.querySelector('.app'),main=document.querySelector('.main'),top=document.querySelector('.top');
 const library=make('aside','col library'),viewer=make('section','col viewer'),inspector=make('aside','col inspector');
 const tabs=make('nav','inspector-tabs'),body=make('div','inspector-body'),bar=make('nav','workspace-bar');
 const program=document.querySelector('.program'),gfx=$('gfx').parentElement,wave=$('wave').parentElement,swarm=$('swarm').parentElement;
 $('menu').hidden=true;$('menu').style.display='none';
 const open=make('button','btn','Open project');open.onclick=onImport;top.querySelector('.actions').prepend(open);
 $('full').textContent='Fullscreen';$('export').textContent='Export project';$('sub').textContent='Create or open a project';$('tools-live').textContent='Connecting…';
 program.querySelector('.ph b').textContent='Layout preview';program.append(make('div','preview-note','Project layout only · playback of source media is available in the full editor.'));
 wave.querySelector('.ph b').textContent='Cue overview (metadata)';$('loud').querySelector('.ph b').textContent='Grade and mix settings';$('lufs').hidden=true;$('lufs').style.display='none';$('loud').querySelector('.scopes').hidden=true;$('loud').querySelector('.scopes').style.display='none';
 $('tracks').querySelector('.empty').textContent='Create a project or open a .smv.json file to begin.';
 document.querySelector('.transport .spacer+span').textContent='';$('play').textContent='▶ Preview';
 for(const [id,label] of [['project-motion-gallery','Motion graphics'],['project-template-gallery','Style templates'],['project-text-gallery','Animated captions']]){const section=make('details','preset-section');section.append(make('summary','',label),Object.assign(make('div',''),{id}));$('animated-presets').append(section);}
 const stack=make('details','preset-section');const subject=make('details','preset-section');subject.append(make('summary','','Subject & tracking'),Object.assign(make('div',''),{id:'project-person-gallery'}));$('animated-presets').append(subject);
 stack.append(make('summary','','Stackable looks'),Object.assign(make('div',''),{id:'stack-controls'}));$('animated-presets').append(stack);$('animated-presets').querySelector('details').open=true;
 const local=make('section','panel');local.append(make('div','ph','Local media operations'),make('p','desc','These commands open the corresponding control on the device holding your footage.'));const devices=make('div','device-grid');local.append(devices);
 const sfx=make('div','panel');sfx.append(make('div','ph','Sound effect library'));const soundList=make('div','sound-list');sfx.append(soundList);
 const panes={Tools:[$('dock')],Effects:[$('animated-presets')],Color:[$('color')],Captions:[$('captions')],Sound:[sfx,wave,$('loud')],Device:[local]};
 for(const [name,nodes] of Object.entries(panes)){const pane=make('div','inspector-pane');pane.dataset.pane=name;pane.append(...nodes);body.append(pane);const b=make('button','',name);b.dataset.pane=name;b.onclick=()=>showPane(name);tabs.append(b);}
 function showPane(name){for(const b of tabs.children){b.classList.toggle('on',b.dataset.pane===name);b.setAttribute('aria-pressed',String(b.dataset.pane===name));}for(const p of body.children)p.hidden=p.dataset.pane!==name;body.scrollTop=0;}
 const workspaces=[['Cut','edit_timeline','Tools'],['Edit','edit_text_and_captions','Tools'],['Motion','edit_layers','Effects'],['Color','edit_clip_look','Color'],['Sound','edit_audio','Sound'],['Deliver','edit_project_settings','Tools']];
 for(const [name,tool,pane] of workspaces){const b=make('button','',name);b.onclick=()=>{for(const other of bar.querySelectorAll('button'))other.classList.toggle('on',other===b);onTool(tool);showPane(pane)};bar.append(b);}
 bar.children[0].classList.add('on');bar.append(make('span','spacer'),make('small','','Signal Studio · MCP'));
 const demo=make('button','btn','Open sample');demo.onclick=onDemo;library.append(demo);
 const activity=make('details','library-details');activity.append(make('summary','','Activity'),$('feed-panel'),swarm);
 library.append($('pool'),$('source'),gfx,activity);viewer.append(program);inspector.append(tabs,body);main.replaceChildren(library,viewer,inspector);
 top.after(bar);showPane('Tools');
 return {showPane,loadSounds(items,listen,add){for(const item of items||[]){const row=make('div','sound-row');row.append(make('strong','',item.name));const p=make('button','btn','Play');p.onclick=()=>listen(item.id);const a=make('button','btn','Add');a.onclick=()=>add(item.id);row.append(p,a);soundList.append(row)}},loadDevices(actions){devices.replaceChildren();for(const [id,action] of Object.entries(actions||{})){const b=make('button','btn');b.append(make('strong','',action.label),make('small','',action.detail));b.onclick=()=>onDevice(id);devices.append(b)}}};
}
