const $ = id => document.getElementById(id);
const labels = {
  sound_effect:'Sound effect', music:'Music', motion_graphic:'Motion graphic',
  design_asset:'Design asset', lut:'LUT', font:'Font', reference:'Reference',
};
const size = bytes => bytes >= 1048576 ? `${(bytes/1048576).toFixed(1)} MB` : bytes >= 1024 ? `${Math.round(bytes/1024)} KB` : `${bytes} B`;

export function installCreativeLibrary({onUse, report}) {
  const list=$('creative-assets'), kind=$('creative-kind'), category=$('creative-category');
  let page=1, request=0, timer;
  const pageSize=24;
  function linkFor(asset) {
    const link=document.createElement('a');
    link.href=`/api/asset-library/${encodeURIComponent(asset.id)}/license`;
    link.target='_blank';link.rel='noopener noreferrer';link.textContent='License / provenance';
    return link;
  }
  function previewFor(asset) {
    const box=document.createElement('div');box.className='creative-preview';
    if(['png','jpg','jpeg','gif','svg'].includes(asset.format)){
      const image=document.createElement('img');image.loading='lazy';image.alt='';image.src=asset.url;box.append(image);
    }else if(['mp4','webm'].includes(asset.format)){
      const video=document.createElement('video');video.preload='none';video.muted=true;video.loop=true;video.playsInline=true;video.src=asset.url;
      video.addEventListener('pointerenter',()=>void video.play().catch(()=>{}));video.addEventListener('pointerleave',()=>video.pause());box.append(video);
    }else if(['wav','mp3','ogg'].includes(asset.format)){
      const audio=document.createElement('audio');audio.controls=true;audio.preload='none';audio.src=asset.url;audio.setAttribute('aria-label',`Preview ${asset.title}`);box.append(audio);
    }else{box.textContent=asset.format.toUpperCase();}
    return box;
  }
  function cardFor(asset) {
    const card=document.createElement('article');card.className='creative-card';
    const name=document.createElement('strong');name.textContent=asset.title;name.title=asset.title;
    const type=document.createElement('span');type.className='creative-type';type.textContent=`${labels[asset.kind]||asset.kind} · ${asset.category.replaceAll('/',' · ')}`;
    const rights=document.createElement('small');rights.textContent=`${asset.license} · ${size(asset.sizeBytes)} · ${asset.creator}`;
    const status=document.createElement('small');status.className='creative-status';
    status.textContent=asset.status==='staged_not_app_approved'?'Local library · staged; review before product use':asset.status||'License reviewed';
    const links=document.createElement('div');links.className='creative-links';
    try {
      const sourceUrl=new URL(asset.source);
      if(sourceUrl.protocol==='https:'){
        const source=document.createElement('a');source.href=sourceUrl.href;source.target='_blank';source.rel='noopener noreferrer';source.textContent='Original source';
        links.append(source);
      }
    } catch {}
    links.append(linkFor(asset));
    const add=document.createElement('button');add.className='asset-add';add.type='button';
    add.textContent=asset.kind==='sound_effect'?'Add sound effect':asset.kind==='music'?'Add music':asset.kind==='lut'?'Apply LUT':asset.kind==='font'?'Load font':asset.kind==='reference'?'Open reference':'Add to graphics';
    add.dataset.icon=({sound_effect:'audio',music:'audio',lut:'lut',font:'text',reference:'globe'})[asset.kind]||'graphics';
    add.onclick=async()=>{add.disabled=true;add.setAttribute('aria-busy','true');try{await onUse(asset);}catch(error){report(error.message||'Could not add this asset.');}finally{add.disabled=false;add.removeAttribute('aria-busy');}};
    card.append(previewFor(asset),name,type,rights,status,links,add);return card;
  }
  async function refresh(){
    const id=++request,query=new URLSearchParams({page:String(page),pageSize:String(pageSize)});
    if(kind.value)query.set('kind',kind.value);if(category.value)query.set('category',category.value);
    const q=$('creative-search').value.trim();if(q)query.set('q',q);
    list.replaceChildren();list.textContent='Loading the local creative collection…';
    try{
      const response=await fetch('/api/asset-library?'+query);
      const data=await response.json();if(!response.ok)throw new Error(data.error||'The asset collection is unavailable.');
      if(id!==request)return;
      list.replaceChildren(...data.items.map(cardFor));
      if(!data.items.length)list.textContent='No assets match those filters.';
      $('creative-count').textContent=`${data.total.toLocaleString()} assets`;
      $('creative-page').textContent=`Page ${data.page} · ${data.total.toLocaleString()} results`;
      $('creative-prev').disabled=data.page<=1;$('creative-next').disabled=data.page*data.pageSize>=data.total;
      const selected=category.value;category.replaceChildren(new Option('All categories',''));
      for(const value of data.categories)category.append(new Option(value.replaceAll('/',' · '),value));
      if(data.categories.includes(selected))category.value=selected;
      $('creative-summary').textContent=`${data.counts.sound_effect||0} SFX · ${data.counts.music||0} music · ${data.counts.motion_graphic||0} motion graphics · ${data.counts.design_asset||0} design assets · ${data.counts.lut||0} LUTs · ${data.counts.font||0} fonts`;
    }catch(error){if(id===request){list.textContent=error.message;$('creative-count').textContent='Unavailable';$('creative-page').textContent='';$('creative-prev').disabled=true;$('creative-next').disabled=true;}}
  }
  kind.onchange=()=>{page=1;category.value='';void refresh();};
  category.onchange=()=>{page=1;void refresh();};
  $('creative-search').oninput=()=>{clearTimeout(timer);page=1;timer=setTimeout(()=>void refresh(),180);};
  $('creative-prev').onclick=()=>{page=Math.max(1,page-1);void refresh();};
  $('creative-next').onclick=()=>{page++;void refresh();};
  void refresh();
  return {refresh};
}
