import {App} from '@modelcontextprotocol/ext-apps';

const $=id=>document.getElementById(id);
const app=new App({name:'Style My Video edit builder',version:'1.0.0'});
let latest;

function addOptions(select,items,preferred){
  select.replaceChildren(...items.map(item=>new Option(item.name,item.id)));
  if(items.some(item=>item.id===preferred))select.value=preferred;
}
function renderRecipe(recipe){
  latest=recipe;
  $('preview-title').textContent=`${recipe.style?.name||'Style'} · ${recipe.aspectRatio||''}`;
  $('result').textContent=JSON.stringify(recipe,null,2);
  $('status').textContent='Recipe ready. Your footage remains in the editor on your device.';
}
function readResult(result){
  if(result?.structuredContent)return result.structuredContent;
  const content=result?.content?.find(item=>item.type==='text')?.text;
  if(content){try{return JSON.parse(content);}catch{}}
}
function applyArgs(args={}){
  if(args.platform)$('format').value=({reels:'9:16',shorts:'9:16',tiktok:'9:16',youtube:'16:9',square:'1:1'})[args.platform]||args.platform;
  if(args.style)$('style').value=args.style;
  if(args.subtitleDesign)$('design').value=args.subtitleDesign;
  if(args.subtitleAnimation)$('animation').value=args.subtitleAnimation;
  if(typeof args.followHead==='boolean')$('tracking').checked=args.followHead;
  if(typeof args.separatePerson==='boolean')$('isolation').checked=args.separatePerson;
  if(typeof args.addSoundCues==='boolean')$('sfx').checked=args.addSoundCues;
}
app.ontoolinput=params=>applyArgs(params?.arguments);
app.ontoolresult=result=>{
  const data=readResult(result);
  if(data?.format==='style-my-video-edit-recipe')renderRecipe(data);
};
app.onhostcontextchanged=context=>{
  if(context?.theme)document.documentElement.dataset.theme=context.theme;
};
app.onteardown=async()=>({});

async function loadCatalog(){
  try{
    const result=await app.callServerTool({name:'list_style_catalog',arguments:{category:'all'}});
    const catalog=readResult(result);if(!catalog)throw new Error('The style list returned no data.');
    const edit=[...(catalog.automaticEdits||[]),...(catalog.motionGraphics||[]),...(catalog.frameDesigns||[])];
    addOptions($('style'),edit,'stack');
    addOptions($('design'),catalog.captions?.designs||[],'creator');
    addOptions($('animation'),catalog.captions?.animations||[],'karaoke');
    $('status').textContent=`${edit.length} edit looks and ${(catalog.soundEffects||[]).length} sound styles available.`;
  }catch(error){$('status').textContent=`Could not load style options: ${error.message||error}`;}
}
function platform(){return ({'9:16':'reels','16:9':'youtube','1:1':'square'})[$('format').value]||'reels';}
$('build').addEventListener('click',async()=>{
  const button=$('build');button.disabled=true;$('status').textContent='Building the edit recipe…';
  try{
    const result=await app.callServerTool({name:'build_edit_recipe',arguments:{
      platform:platform(),style:$('style').value,subtitleDesign:$('design').value,subtitleAnimation:$('animation').value,
      followHead:$('tracking').checked,separatePerson:$('isolation').checked,addSoundCues:$('sfx').checked,
    }});
    const recipe=readResult(result);if(!recipe)throw new Error(result?.content?.[0]?.text||'The MCP tool returned no recipe.');
    renderRecipe(recipe);
  }catch(error){$('status').textContent=`Recipe request failed: ${error.message||error}`;}
  finally{button.disabled=false;}
});
$('open').addEventListener('click',event=>{
  event.preventDefault();void app.openLink({url:$('open').href}).catch(()=>window.open($('open').href,'_blank','noopener,noreferrer'));
});

await app.connect();
await loadCatalog();
