// Browser test host for the same MCP resource ChatGPT renders. All operations are real JSON-RPC calls to /api/mcp, not an alternate mock editor.
import {AppBridge,PostMessageTransport} from '@modelcontextprotocol/ext-apps/app-bridge';
const iframe=document.querySelector('iframe'),status=document.querySelector('#connection');
let seq=0;
// ?app=studio shows the seven-step panel, ?app=builder the edit builder; without it, the project app.
const [uri,tool]={studio:['ui://style-my-video/seven-step-studio.html','open_studio'],builder:['ui://style-my-video/edit-builder-v2.html','build_edit_recipe']}[new URLSearchParams(location.search).get('app')]||['ui://style-my-video/project-studio.html','create_sample_project'];
async function rpc(method,params={}){
 const response=await fetch('/api/mcp',{method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream','mcp-protocol-version':'2025-06-18'},body:JSON.stringify({jsonrpc:'2.0',id:++seq,method,params})});
 if(!response.ok)throw Error('MCP request failed ('+response.status+')');
 const text=await response.text(),line=text.split(/\r?\n/).find(l=>l.startsWith('data: '));
 const message=JSON.parse(line?line.slice(6):text);if(message.error)throw Error(message.error.message);return message.result;
}
const bridge=new AppBridge(null,{name:'StyleMyVideo browser MCP host',version:'1.0.0'},{serverTools:{},openLinks:{},logging:{}},{hostContext:{theme:'dark',displayMode:'fullscreen',availableDisplayModes:['inline','fullscreen']}});
bridge.oncalltool=params=>rpc('tools/call',params);
bridge.onupdatemodelcontext=async()=>({});
bridge.onrequestdisplaymode=async({mode})=>({mode});
bridge.onopenlink=async({url})=>{const link=new URL(url);if(link.origin!==location.origin)throw Error('External navigation blocked');window.open(link.href,'_blank','noopener,noreferrer');return {};};
bridge.oninitialized=async()=>{
 status.textContent='Connected · live MCP';
 try{const args={};await bridge.sendToolInput({arguments:args});await bridge.sendToolResult(await rpc('tools/call',{name:tool,arguments:args}));}
 catch(e){status.textContent='MCP error: '+e.message;}
};
try{
 const result=await rpc('resources/read',{uri});
 const resource=result.contents.find(x=>x.uri===uri);
 if(!resource?.text)throw Error('Studio resource not found');
 await bridge.connect(new PostMessageTransport(iframe.contentWindow,iframe.contentWindow));
 iframe.srcdoc=resource.text;
}catch(e){status.textContent='MCP unavailable: '+e.message;}
