// Exported as CSS so each sandboxed MCP resource can use the exact same motion.
export const buttonMotionCss=`
button.has-icon,a.button.has-icon{display:inline-flex;align-items:center;justify-content:center;gap:6px;transition:border-color .18s ease,background-color .18s ease,box-shadow .18s ease,transform .16s ease}
.has-icon svg.icon{display:inline-block;flex:0 0 auto;vertical-align:middle;transform-origin:center;transition:transform .2s cubic-bezier(.2,.7,.3,1),opacity .18s ease}
.has-icon:hover:not(:disabled) svg.icon,.has-icon:focus-visible svg.icon{transform:translateY(-1px) scale(1.13)}
.has-icon:active:not(:disabled){transform:scale(.97)}
.has-icon:active:not(:disabled) svg.icon{transform:scale(.86)}
.has-icon:focus-visible{outline:2px solid var(--accent,#dfff61);outline-offset:2px}
.has-icon[aria-pressed=true] svg.icon,.has-icon.current svg.icon,.has-icon.on svg.icon{color:var(--accent,#dfff61)}
.has-icon[data-action-icon=undo]:hover:not(:disabled) svg.icon{transform:rotate(-22deg)}
.has-icon[data-action-icon=next]:hover:not(:disabled) svg.icon,.has-icon[data-action-icon=right]:hover:not(:disabled) svg.icon,.has-icon[data-action-icon=arrow]:hover:not(:disabled) svg.icon{transform:translateX(3px)}
.has-icon[data-action-icon=previous]:hover:not(:disabled) svg.icon,.has-icon[data-action-icon=left]:hover:not(:disabled) svg.icon{transform:translateX(-3px)}
.has-icon[data-action-icon=split]:hover:not(:disabled) svg.icon{transform:rotate(-9deg) scale(1.12)}
.has-icon[data-action-icon=orbit]:hover:not(:disabled) svg.icon{transform:rotate(20deg) scale(1.1)}
.has-icon[data-action-icon=import]:hover:not(:disabled) svg.icon{transform:translateY(2px)}
.has-icon[data-action-icon=deliver]:hover:not(:disabled) svg.icon,.has-icon[data-action-icon=save]:hover:not(:disabled) svg.icon{transform:translateY(-2px)}
.has-icon[data-action-icon=target]:hover:not(:disabled) svg.icon{transform:scale(.84)}
.has-icon[aria-busy=true] svg.icon{opacity:.8;animation:smv-button-loading 1.05s ease-in-out infinite}
.has-icon[aria-busy=true]{cursor:progress}
@keyframes smv-button-loading{0%,100%{opacity:.35;transform:scale(.8)}50%{opacity:1;transform:scale(1.13)}}
button.preset-card.has-icon{display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;gap:0}
.preset-card .preset-name{display:flex;align-items:flex-start;gap:5px;text-align:left}
.preset-card .preset-name svg.icon{width:13px;height:13px;margin-top:1px}
button.segment.has-icon{display:block;text-align:left;white-space:nowrap;overflow:hidden}
button.segment.has-icon svg.icon{width:12px;height:12px;margin-right:4px}
button.segment.has-icon:active{transform:none}
button.segment.has-icon:hover svg.icon{transform:none}
.has-icon.icon-only svg.icon{margin:0}
@media(prefers-reduced-motion:reduce){.has-icon,.has-icon svg.icon{animation:none!important;transition:none!important;transform:none!important}}
`;
export function installButtonMotion(root=document){
  if(root.getElementById('smv-button-motion'))return;
  const style=root.createElement('style');style.id='smv-button-motion';style.textContent=buttonMotionCss;root.head.append(style);
}
