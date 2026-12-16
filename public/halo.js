const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const focus=/^(?:\d|always|never|first|only|exactly|stops?|moves?|head|focus)/i;

export function paintHeadHalo(ctx,{head,words,elapsed,accent,front,settings={}}){
  if(!words.length)return;
  const {width:w,height:h}=ctx.canvas;
  const size=Math.min(w,h);
  const scale=settings.scale ?? 1;
  const opacity=settings.opacity ?? .72;
  const radius=clamp(head.height*.53+size*.095,size*.20,w*.43)*scale;
  const vertical=clamp(head.height*.60+size*.06,size*.15,h*.28)*scale;
  const centerX=clamp(head.x+(settings.xOffset??0)*size,w*.18,w*.82);
  const centerY=clamp(head.y+(settings.offset ?? 0)*size,vertical*.67,h-vertical*.72);
  const family=(settings.fontFamily||'Avenir Next').replaceAll('"','');
  for(const [index,entry] of words.entries()){
    const last=index===words.length-1;
    const large=last || focus.test(entry.text);
    const rear=!last && index%2===0;
    if(rear===front)continue;
    const drift=Math.sin(elapsed*3.2+index*.8)*.16;
    const angle=(rear ? -2.35+index*.37 : last ? (words.length===1 ? .18 : .58) : 2.64-index*.19)+drift;
    const rise=clamp((elapsed-entry.start)/.18,0,1);
    const px=clamp(centerX+Math.cos(angle)*radius,w*.17,w*.83);
    const py=clamp(centerY+Math.sin(angle)*vertical+(1-rise)*size*.05,size*.06,h-size*.05);
    const pointSize=size*(large?.096:rear?.043:.052)*scale;
    const word=entry.text;
    const outlined=rear || last;
    ctx.save();
    ctx.translate(px,py);
    ctx.rotate(clamp(Math.cos(angle)*.30,-.27,.27));
    ctx.scale(.92+.08*rise,.92+.08*rise);
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font=large ? '850 '+Math.round(pointSize)+'px "'+family+'", system-ui'
      : index%3===0 ? 'italic 600 '+Math.round(pointSize)+'px Georgia, serif'
      : '550 '+Math.round(pointSize)+'px "'+family+'", system-ui';
    const maxWidth=size*(large?.48:.31);
    if(outlined){
      ctx.globalAlpha=clamp(opacity*(rear?.68:1)*(.35+rise*.65),0,1);
      ctx.lineWidth=Math.max(1,pointSize*.032);
      ctx.strokeStyle=last?accent:'#e5f6ff';
      ctx.strokeText(word,0,0,maxWidth);
      if(last){
        ctx.globalAlpha=opacity*.35*(.35+rise*.65);
        ctx.fillStyle=accent;
        ctx.fillText(word,0,0,maxWidth);
      }
    }else{
      ctx.globalAlpha=.92*(.35+rise*.65);
      ctx.fillStyle='#fff9ee';
      ctx.shadowColor='#080a15';ctx.shadowBlur=pointSize*.18;
      ctx.fillText(word,0,0,maxWidth);
    }
    ctx.restore();
  }
}
