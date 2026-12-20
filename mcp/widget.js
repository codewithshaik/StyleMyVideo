import {App} from '@modelcontextprotocol/ext-apps';
import {installButtonIcons} from '../public/icons.js';
const stopButtonIcons=installButtonIcons();
import {mountPresetGallery,unmountPresetGallery} from '../public/preset-previews.js';
import {filmGrades,defaultColorGrade} from '../public/color.js';

const $=id=>document.getElementById(id);
const app=new App({name:'Style My Video edit builder',version:'1.1.0'},{availableDisplayModes:['inline','fullscreen']});
let pendingArgs={};
let catalogReady=false,catalog,clipEffect='none',colorGrade='none',building=false;
const editorUrl=$('open').href;
function selectCard(container,id){
  for(const button of container.querySelectorAll('[data-preset-id]'))button.setAttribute('aria-pressed',String(button.dataset.presetId===id));
}
function updatePresetFields(){
  selectCard($('effect-gallery'),clipEffect);selectCard($('grade-gallery'),colorGrade);
  $('word-field').hidden=clipEffect!=='blackout';
  for(const id of ['effect-text','effect-start','effect-duration'])$(id).disabled=clipEffect==='none';
}
function mountGalleries(){
  const grades=Object.fromEntries(filmGrades);
  mountPresetGallery($('effect-gallery'),{
    items:[{id:'none',name:'Keep current effect',description:'No effect change.'},...(catalog.clipEffects||[])],
    selected:clipEffect,busy:()=>building,onChoose:item=>{
      clipEffect=item.id;
      if(item.id!=='blackout')$('effect-word').value='';
      updatePresetFields();
    }
  });
  mountPresetGallery($('grade-gallery'),{
    kind:'grade',items:[{id:'none',name:'Keep current grade',grade:defaultColorGrade()},...(catalog.colorGrades||[]).filter(item=>grades[item.id]).map(item=>({...item,grade:grades[item.id]}))],
    selected:colorGrade,busy:()=>building,onChoose:item=>{colorGrade=item.id;updatePresetFields();}
  });
  updatePresetFields();
}

function addOptions(select,items,preferred){
  select.replaceChildren(...items.map(item=>new Option(item.name,item.id)));
  if(items.some(item=>item.id===preferred))select.value=preferred;
}
function renderRecipe(recipe){
  $('preview-title').textContent=`${recipe.style?.name||'Style'} · ${recipe.aspectRatio||''}`;
  $('result').textContent=JSON.stringify(recipe,null,2);
  $('open').href=recipe.presetEditorUrl||editorUrl;
  $('open').textContent=recipe.presets?.clipEffect||recipe.presets?.colorGrade?'Apply presets in editor':'Open video editor';
  $('status').textContent='Recipe ready. Your footage remains in the editor on your device.';
}
function readResult(result){
  if(result?.structuredContent)return result.structuredContent;
  const content=result?.content?.find(item=>item.type==='text')?.text;
  if(content){try{return JSON.parse(content);}catch{}}
}
function applyArgs(args={}){
  if(args.platform)$('format').value=args.platform;
  if(args.clipEffect)clipEffect=args.clipEffect;
  if(args.colorGrade)colorGrade=args.colorGrade;
  for(const [key,id] of [['effectText','effect-text'],['effectStart','effect-start'],['effectDuration','effect-duration'],['effectWord','effect-word']])
    if(args[key]!=null)$(id).value=args[key];
  if(catalogReady)updatePresetFields();
  if(args.style)$('style').value=args.style;
  if(args.subtitleDesign)$('design').value=args.subtitleDesign;
  if(args.subtitleAnimation)$('animation').value=args.subtitleAnimation;
  if(typeof args.followHead==='boolean')$('tracking').checked=args.followHead;
  if(typeof args.separatePerson==='boolean')$('isolation').checked=args.separatePerson;
  if(typeof args.addSoundCues==='boolean')$('sfx').checked=args.addSoundCues;
}
app.ontoolinput=params=>{pendingArgs=params?.arguments||{};if(catalogReady)applyArgs(pendingArgs);};
app.ontoolresult=result=>{
  const data=readResult(result);
  if(data?.format==='style-my-video-edit-recipe')renderRecipe(data);
};
app.onhostcontextchanged=context=>{
  if(context?.theme)document.documentElement.dataset.theme=context.theme;
};
app.onteardown=async()=>{stopButtonIcons();unmountPresetGallery($('effect-gallery'));unmountPresetGallery($('grade-gallery'));return {};};

async function loadCatalog(){
  try{
    const result=await app.callServerTool({name:'list_style_catalog',arguments:{category:'all'}});
    catalog=readResult(result);if(!catalog)throw new Error('The style list returned no data.');
    const candidates=[...(catalog.automaticEdits||[]),...(catalog.motionGraphics||[]),...(catalog.frameDesigns||[])];
    const edit=candidates.filter((item,index)=>candidates.findIndex(other=>other.id===item.id)===index);
    addOptions($('style'),edit,'stack');
    addOptions($('design'),catalog.captions?.designs||[],'creator');
    addOptions($('animation'),catalog.captions?.animations||[],'karaoke');
    catalogReady=true;applyArgs(pendingArgs);mountGalleries();$('build').disabled=false;
    $('status').textContent=`${edit.length} edit looks and ${(catalog.soundEffects||[]).length} sound styles, ${(catalog.clipEffects||[]).length} effects and ${(catalog.colorGrades||[]).length} film grades available.`;
  }catch(error){$('status').textContent=`Could not load style options: ${error.message||error}`;}
}
function platform(){return $('format').value||'reels';}
$('build').addEventListener('click',async()=>{
  const button=$('build');button.disabled=true;building=true;button.setAttribute('aria-busy','true');$('status').textContent='Building the edit recipe…';
  try{
    const result=await app.callServerTool({name:'build_edit_recipe',arguments:{
      platform:platform(),style:$('style').value,subtitleDesign:$('design').value,subtitleAnimation:$('animation').value,
      followHead:$('tracking').checked,separatePerson:$('isolation').checked,addSoundCues:$('sfx').checked,
      clipEffect,colorGrade,
      ...(clipEffect!=='none'?{
        effectText:$('effect-text').value,
        ...($('effect-start').value!==''?{effectStart:Number($('effect-start').value)}:{}),
        ...($('effect-duration').value!==''?{effectDuration:Number($('effect-duration').value)}:{}),
        ...(clipEffect==='blackout'&&$('effect-word').value?{effectWord:$('effect-word').value}:{})
      }:{}),
    }});
    const recipe=readResult(result);if(!recipe)throw new Error(result?.content?.[0]?.text||'The MCP tool returned no recipe.');
    renderRecipe(recipe);
  }catch(error){$('status').textContent=`Recipe request failed: ${error.message||error}`;}
  finally{button.disabled=false;building=false;button.removeAttribute('aria-busy');}
});
$('open').addEventListener('click',event=>{
  event.preventDefault();void app.openLink({url:$('open').href}).catch(()=>window.open($('open').href,'_blank','noopener,noreferrer'));
});

try{await app.connect();await loadCatalog();}
catch(error){$('status').textContent=`Could not connect to the MCP host: ${error.message||error}`;}
