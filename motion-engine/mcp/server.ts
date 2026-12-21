/**
 * Local MCP server for the motion engine (stdio). Register it in an MCP client, e.g. .mcp.json:
 *   {"mcpServers": {"motion-engine": {"command": "npx", "args": ["tsx", "mcp/server.ts"], "cwd": "<repo>/motion-engine"}}}
 * Renders run on this machine (Remotion + Chrome + Python); media paths are local files.
 */
import {McpServer} from '@modelcontextprotocol/server';
import {serveStdio} from '@modelcontextprotocol/server/stdio';
import {z} from 'zod';
import {addEffects, analyzeJob, checkJob, createJob, getTimeline, listEffects, listStyles, listSubtitleStyles, makeVideo, patchTimeline, planFromPrompt, renderJob} from '../src/api';
import {PRESETS} from '../src/presets';

const server = new McpServer({name: 'motion-engine', version: '0.2.0'});
const json = (v: unknown) => ({content: [{type: 'text' as const, text: JSON.stringify(v, null, 1)}]});
const fail = (e: unknown) => ({isError: true, content: [{type: 'text' as const, text: e instanceof Error ? e.message : String(e)}]});
const wrap = <A,>(fn: (a: A) => Promise<unknown> | unknown) => async (a: A) => { try { return json(await fn(a)); } catch (e) { return fail(e); } };
const ro = {readOnlyHint: true, openWorldHint: false};

server.registerTool('motion_list_styles', {title: 'List motion styles', description: 'The 14 engine styles (presets) with the inputs each needs, aspect ratios and tunable defaults, plus the 60 subtitle styles.',
  inputSchema: z.object({}), annotations: ro}, wrap(() => ({styles: listStyles(), subtitleStyles: listSubtitleStyles()})));

const ratio = z.enum(['9x16', '1x1', '16x9', '4x3']);
const effectReq = z.object({effect: z.string(), at: z.number().min(0).optional(), duration: z.number().positive().optional(), params: z.record(z.string(), z.unknown()).optional()});

server.registerTool('motion_list_effects', {title: 'List effects and grades', description: 'Every effect the engine can add on top of a style: camera moves (orbit, vertigo, zoom-through...), compositing (green screen, frame break, phone, clone, shatter...), typography overlays (headline wall, doodle, glass type, cover story, comments, checklist, chart...) and 20 film grades (ids "grade:<film>").',
  inputSchema: z.object({}), annotations: ro}, wrap(() => listEffects()));

server.registerTool('motion_plan_from_prompt', {title: 'Plan an edit from a prompt', description: 'Turn a plain-language request into a style, timed effects, a film grade and aspect ratios, without rendering. Use it to show the user the plan first.',
  inputSchema: z.object({prompt: z.string(), seconds: z.number().optional(), video: z.boolean().optional(), photos: z.boolean().optional(), clips: z.boolean().optional(), music: z.boolean().optional(), speakers: z.boolean().optional()}), annotations: ro},
  wrap((a) => planFromPrompt(a.prompt, a, a.seconds)));

server.registerTool('motion_make_video', {title: 'Make a video from one prompt', description: 'One prompt to a finished, QA-checked video: plans the style, effects, grade and ratio, analyses the footage (speech, beats, head, cut-out), renders, then checks cut/sound sync and loudness. Returns the files, QA issues (if any) and the editable timeline. Media paths are local files.',
  inputSchema: z.object({id: z.string().regex(/^[\w-]{1,64}$/), prompt: z.string(), video: z.string().optional(), photos: z.union([z.string(), z.array(z.string())]).optional(), clips: z.array(z.string()).optional(),
    music: z.string().optional(), audio: z.string().optional(), speakers: z.array(z.object({id: z.string(), name: z.string().optional(), video: z.string(), audio: z.string().optional()})).optional(),
    title: z.string().optional(), cta: z.string().optional(), background: z.string().optional(), chromaKey: z.string().optional(), seconds: z.number().optional()})},
  wrap((a) => makeVideo(a as never)));

server.registerTool('motion_add_effects', {title: 'Add effects to a job', description: 'Add effects or a grade to an existing timeline at given times (seconds). Then render again.',
  inputSchema: z.object({id: z.string(), effects: z.array(effectReq)})}, wrap((a) => addEffects(a.id, a.effects)));
server.registerTool('motion_create_job', {title: 'Create a motion job', description: 'Write a job manifest. Paths are local files. preset is a style id or "auto". ' +
  'Use video for a talking head, photos (list or folder) + audio for photo edits, clips + music for beat cuts, speakers for podcasts, trackPoint {x,y,t} for tracked text. data = real figures only.',
  inputSchema: z.object({id: z.string().regex(/^[\w-]{1,64}$/), preset: z.union([z.enum(Object.keys(PRESETS) as [string, ...string[]]), z.literal('auto')]),
    video: z.string().optional(), audio: z.string().optional(), music: z.string().optional(), musicVolume: z.number().min(0).max(1).optional(),
    script: z.string().optional(), lyrics: z.string().optional(), photos: z.union([z.string(), z.array(z.string())]).optional(), clips: z.array(z.string()).optional(),
    speakers: z.array(z.object({id: z.string(), name: z.string().optional(), video: z.string(), audio: z.string().optional()})).optional(),
    trackPoint: z.object({x: z.number(), y: z.number(), t: z.number().optional()}).optional(),
    title: z.string().optional(), subtitle: z.string().optional(), cta: z.string().optional(),
    data: z.array(z.object({label: z.string(), value: z.number(), prefix: z.string().optional(), suffix: z.string().optional(), icon: z.string().optional(), decimals: z.number().optional()})).optional(),
    aspectRatios: z.array(ratio).optional(), duration: z.number().optional(), language: z.string().optional(), params: z.record(z.string(), z.unknown()).optional(),
    effects: z.array(effectReq).optional(), grade: z.string().optional(), chromaKey: z.string().optional(), background: z.string().optional()}),
}, wrap((a) => createJob(a as never)));

server.registerTool('motion_analyze_job', {title: 'Analyse and build the timeline', description: 'Transcribe, detect beats (frame-exact), track the head, cut out the subject, pick SFX from the library and build timeline.json. Returns a summary with scene ids.',
  inputSchema: z.object({id: z.string(), force: z.boolean().optional(), preset: z.string().optional()})}, wrap((a) => analyzeJob(a.id, a)));

server.registerTool('motion_get_timeline', {title: 'Read the timeline', description: 'The full scene graph (timeline.json) of a job.',
  inputSchema: z.object({id: z.string()}), annotations: ro}, wrap((a) => getTimeline(a.id)));

server.registerTool('motion_patch_timeline', {title: 'Edit the timeline', description: 'Apply edits to scenes: update params/frames, shift, remove or add a scene. Edited timelines are kept on later analysis runs.',
  inputSchema: z.object({id: z.string(), patches: z.array(z.union([
    z.object({op: z.literal('update'), id: z.string(), params: z.record(z.string(), z.unknown()).optional(), startFrame: z.number().optional(), endFrame: z.number().optional(), z: z.number().optional()}),
    z.object({op: z.literal('remove'), id: z.string()}),
    z.object({op: z.literal('shift'), id: z.string(), frames: z.number()}),
    z.object({op: z.literal('add'), scene: z.object({id: z.string(), startFrame: z.number(), endFrame: z.number(), layer: z.string(), z: z.number(), preset: z.string(), params: z.record(z.string(), z.unknown())})}),
  ]))})}, wrap((a) => patchTimeline(a.id, a.patches as never)));

server.registerTool('motion_render_job', {title: 'Render', description: 'Render the job to MP4 per aspect ratio (SFX mixed to the millisecond, loudness -14 LUFS). frames=[a,b] renders a range for a quick check.',
  inputSchema: z.object({id: z.string(), ratios: z.array(ratio).optional(), frames: z.tuple([z.number(), z.number()]).optional()})}, wrap((a) => renderJob(a.id, a)));

server.registerTool('motion_check_job', {title: 'QA a render', description: 'Objective QA on a render: each cut vs its beat (picture and audio, ms), loudness and true peak, and a contact sheet path. ok=false lists issues to fix.',
  inputSchema: z.object({id: z.string(), ratio: ratio.optional()}), annotations: ro}, wrap((a) => checkJob(a.id, a.ratio)));

await serveStdio(() => server);
