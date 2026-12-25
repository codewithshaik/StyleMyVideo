// Local-only reference library. Intentionally not imported by api/mcp.js or the hosted UI.
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve,sep} from 'node:path';
import {McpServer} from '@modelcontextprotocol/server';
import {serveStdio} from '@modelcontextprotocol/server/stdio';
import {z} from 'zod';

const root = process.env.STYLE_MY_VIDEO_REFERENCE_LIBRARY
 ? pathToFileURL(resolve(process.env.STYLE_MY_VIDEO_REFERENCE_LIBRARY)+sep)
 : new URL('../out/video-intelligence/asset-library/',import.meta.url);
const categories=['01_characters','02_objects','03_motion_graphics','04_designs','05_subtitle_styles','06_backgrounds','07_colors','08_animations','09_transitions','10_audio','11_edit_references','review_queue'];
const semanticCategories=categories.slice(0,4);
const read=async(name)=>JSON.parse(await readFile(new URL(name,root),'utf8'));
const result=(data)=>({content:[{type:'text',text:JSON.stringify(data)}],structuredContent:data});
const annotation={readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false};
const usage=(r)=>({id:r.id,reference_name:r.reference_name,category:r.category,source_id:r.source_id,scene:r.scene,when_to_use:r.when_to_use,how_to_use:r.how_to_use,when_to_avoid:r.when_to_avoid,status:r.edge_quality_v4?.status??r.status??'unreviewed',production_eligible:false,rights:'private-reference-only'});
export function searchRecords(records,{query='',category,source_id,limit=20}={}){
 const words=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
 return records.filter(r=>(!category||r.category===category)&&(!source_id||r.source_id===source_id)&&words.every(w=>[r.reference_name,r.description,r.usage_guidance?.scene_description,r.when_to_use].join(' ').toLowerCase().includes(w))).slice(0,limit).map(usage);
}
export function referenceRecipe(r){
 if(!r)throw new Error('Unknown reference ID');
 return {...usage(r),type:'reference-only-edit-guidance',layer:r.usage_guidance?.suggested_layer??'unverified',timing:r.usage_guidance?.timing??{},related_records:r.usage_guidance?.related_records??{},limitations:r.usage_guidance?.limitations??['Not an isolated asset.'],instructions:'Use original or authorized media. No source pixels, soundtrack, or unverified assets will be applied.',timeline_mutated:false};
}
async function records(){
 const c=await read('catalog.json');
 const extra=await Promise.all(semanticCategories.map(async cat=>{try{return (await read(cat+'/SEMANTIC-OBSERVATIONS.json')).records}catch(e){if(e.code==='ENOENT')return [];throw e}}));
 return {catalog:c,records:[...c.records,...extra.flat()]};
}
export function createPrivateLibraryServer(){
 const server=new McpServer({name:'StyleMyVideo Private Reference Library',version:'1.0.0'});
 const reg=(name,title,description,inputSchema,handler)=>server.registerTool(name,{title,description,inputSchema,annotations:annotation},async args=>result(await handler(args)));
 reg('video_library_status','Local reference library status','Read verified counts and quality gates. No media is uploaded.',z.object({}),async()=>{const {catalog:c,records:r}=await records();return {sources:c.source_count,frames:c.source_frames,scenes:c.source_scenes,catalog_records:c.records.length,semantic_observations:r.length-c.records.length,reference_delivery:c.reference_delivery,usage:c.usage_documentation,semantic_review:c.semantic_review,semantic_isolation:c.semantic_isolation,storyboards:c.storyboards?{videos:c.storyboards.videos,scenes:c.storyboards.scenes,named_scenes:c.storyboards.named_scenes,templates:c.storyboards.templates,status:c.storyboards.status}:undefined,quality:c.edge_quality_v4?.counts,production_verified:0}});
 reg('video_library_search','Search private reference guidance','Search local reference names and editing guidance. Results are not approved reusable media.',z.object({query:z.string().max(160).default(''),category:z.enum(categories).optional(),source_id:z.string().optional(),limit:z.number().int().min(1).max(50).default(20)}),async a=>({results:searchRecords((await records()).records,a)}));
 reg('video_asset_details','Read reference guidance','Read one reference by stable ID; no binary source media or path is returned.',z.object({id:z.string().max(300)}),async({id})=>{const r=(await records()).records.find(x=>x.id===id);if(!r)return {error:'Unknown reference ID'};return {...usage(r),layer:r.usage_guidance?.suggested_layer,related_records:r.usage_guidance?.related_records,limitations:r.usage_guidance?.limitations,semantic_review:r.semantic_review,isolation_attempts:r.isolation_attempts?.map(({id,quality})=>({id,quality})),native_screening:r.native_screening?{status:r.native_screening.status,note:r.native_screening.note}:undefined}});
 reg('video_storyboard_reference','Read a per-video storyboard','List private storyboard videos or inspect a source scene and its asset reference IDs. Does not import source media or mutate a timeline.',z.object({source_id:z.string().optional(),scene_id:z.number().int().min(0).optional()}),async({source_id,scene_id})=>{
  const index=await read('12_storyboards/index.json');
  if(!source_id)return {videos:index.videos.map(({source_id,name,scenes,named_scenes,reel_type})=>({source_id,name,scenes,named_scenes,reel_type})),status:index.summary.status};
  const v=index.videos.find(x=>x.source_id===source_id);if(!v)return {error:'Unknown source ID'};
  const board=await read('12_storyboards/'+v.source_id+'/storyboard.json');
  const scenes=scene_id===undefined?board.scenes:board.scenes.filter(s=>s.scene_id===scene_id);
  return {source_id:v.source_id,name:v.name,scope:board.scope,reel_type:board.reel_type,scenes:scenes.map(s=>({scene_id:s.scene_id,title:s.title,status:s.status,start_seconds:s.start_seconds,end_seconds_exclusive:s.end_seconds_exclusive,source_frames:s.source_images.map(({frame,pts_seconds,role})=>({frame,pts_seconds,role})),asset_ids:Object.fromEntries(Object.entries(s.asset_references).map(([k,rs])=>[k,rs.map(({id,status})=>({id,status}))])),how_to_build:s.how_to_build,layer_order_status:s.layer_order_status,transition_status:s.transition_status,incoming_cut:s.incoming_cut?{outgoing_scene:s.incoming_cut.outgoing_scene,incoming_scene:s.incoming_cut.incoming_scene,boundary_seconds:s.incoming_cut.boundary_seconds,before_frame:s.incoming_cut.before.frame,after_frame:s.incoming_cut.after.frame,evidence_windows:s.incoming_cut.evidence_windows.map(({reference_id,start_seconds,end_seconds,boundary_seconds})=>({reference_id,start_seconds,end_seconds,boundary_seconds})),status:s.incoming_cut.status}:null,template_ready:false})),production_eligible:false,timeline_mutated:false};
 });
 reg('video_asset_recipe','Plan an original edit','Return a non-mutating reference-based edit recipe. Never imports source footage or marks an asset approved.',z.object({id:z.string().max(300)}),async({id})=>referenceRecipe((await records()).records.find(x=>x.id===id)));
 return server;
}
if(process.argv[1]===fileURLToPath(import.meta.url))serveStdio(createPrivateLibraryServer);
