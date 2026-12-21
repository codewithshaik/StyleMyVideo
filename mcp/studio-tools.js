// MCP tools for the seven-step studio. On the local server they are live: Claude reads the open studio and changes it.
// The hosted server cannot reach a studio on someone's computer, so there only open_studio is registered.
import {registerAppTool, registerAppResource, RESOURCE_MIME_TYPE} from '@modelcontextprotocol/ext-apps/server';
import {z} from 'zod';
import {niches, levels, steps, hooks, framings, cameraMoves, cardTypes, captionStyles, captionMotions, colourLooks, zoomLevels} from '../public/storyboard.js';
import {musicBeds} from '../public/music-beds.js';
import {filmGrades} from '../public/color.js';
import {studioLink} from './studio-link.js';
import {studioWidgetHtml} from './studio-widget-html.js';

export const studioUri = 'ui://style-my-video/seven-step-studio.html';
export const studioIsLocal = () => !process.env.VERCEL;
export const studioToolNames = () => ['open_studio', ...(studioIsLocal() ? ['get_studio', 'change_studio', 'studio_pictures'] : [])];
export const studioCatalog = {steps, niches:niches.map(([id, name]) => ({id, name})), levels, framings, captionStyles:captionStyles.map(({id, name}) => ({id, name})), captionMotions:captionMotions.map(([id, name]) => ({id, name})), colours:colourLooks.map(({id, name}) => ({id, name})), zooms:Object.keys(zoomLevels), music:musicBeds.map(({id, name, mood}) => ({id, name, mood})), hooks:hooks.map(({id, name, text, look, needs}) => ({id, name, text, look, needs}))};
const ids = list => list.map(item => Array.isArray(item) ? item[0] : item.id), short = max => z.string().trim().max(max);
const view = extra => { const {open, summary, messages} = studioLink.read(extra); return {format:'style-my-video-studio', local:studioIsLocal(), open, studio:summary?.empty ? null : summary, requests:messages}; };
const reply = (text, data) => ({content:[{type:'text', text:`${text}\n${JSON.stringify(data)}`}], structuredContent:data});
const failed = error => ({isError:true, content:[{type:'text', text:error.message || String(error)}]});

export function registerStudioTools(server, siteUrl, appDomain) {
  registerAppResource(server, 'Style My Video seven-step studio', studioUri, {description:'Hook, trim, storyboard, design and sound, review, prototype and final, linked to the open studio.'}, async () => ({contents:[{uri:studioUri, mimeType:RESOURCE_MIME_TYPE, text:studioWidgetHtml(siteUrl),
    _meta:{ui:{domain:appDomain, prefersBorder:true, csp:{resourceDomains:[appDomain], connectDomains:[appDomain], frameDomains:[], baseUriDomains:[]}}, 'openai/ui':{availableDisplayModes:['inline', 'fullscreen'], preferredDisplayMode:'fullscreen'},
      'openai/widgetDomain':appDomain, 'openai/widgetCSP':{resource_domains:[appDomain], connect_domains:[appDomain], redirect_domains:[appDomain]}}}]}));
  const meta = {ui:{resourceUri:studioUri, visibility:['model', 'app']}, 'openai/outputTemplate':studioUri, 'openai/widgetAccessible':true};
  registerAppTool(server, 'open_studio', {
    title:'Open the video studio',
    description:`Use when someone wants to edit their own video. Returns the studio link and shows the seven steps (hook, trim, storyboard, design and sound, review, prototype, final) next to the chat. First ask two questions: their niche (${niches.map(item => item[1]).join(', ')}) and how much editing (Simple: clean and fast, or Advanced: motion graphics). The person picks the video file in the studio; the file stays on their computer.`,
    inputSchema:z.object({niche:z.enum(ids(niches)).optional(), level:z.enum(ids(levels)).optional(), prompt:short(500).optional().describe('What they asked for in one line, e.g. "yellow captions and more sound effects".')}),
    annotations:{readOnlyHint:true, destructiveHint:false, idempotentHint:true, openWorldHint:false}, _meta:meta,
  }, async args => {
    if (studioIsLocal()) studioLink.touch();
    const url = new URL('/studio.html', siteUrl); for (const key of ['niche', 'level', 'prompt']) if (args[key]) url.searchParams.set(key, args[key]);
    const now = view(), next = now.open ? now.studio ? 'The studio is open with a video. Read it with get_studio.' : 'The studio is open and waiting for a video.' : 'Give the person this link to open in a browser' + (studioIsLocal() ? ' on this computer. Then you can read and change the studio live.' : '. This hosted connection cannot see their studio; they can press "Copy for Claude" there and paste it here.');
    return reply(`${next}\n${url}`, {...now, url:String(url), catalog:studioCatalog});
  });
  if (!studioIsLocal()) return;
  registerAppTool(server, 'get_studio', {
    title:'Read the open studio',
    description:'Reads the studio the person has open: step, hook, every storyboard line with its words, framing and reason, captions, zooms, colour, sounds, notes at a time, and requests they typed that the studio could not do itself. Call it before changing anything, and after the person says they left a note.',
    inputSchema:z.object({}), annotations:{readOnlyHint:true, destructiveHint:false, idempotentHint:true, openWorldHint:false}, _meta:meta,
  }, async () => { studioLink.touch(); const now = view(); return reply(now.open ? now.studio ? `Step: ${now.studio.step}. ${now.requests.length} requests waiting.` : 'The studio is open and has no video yet.' : 'The studio is not open. Use open_studio and give the person the link.', now); });
  registerAppTool(server, 'change_studio', {
    title:'Change the open studio',
    description:`Changes the open studio while the person watches; each change can be undone there. Actions: quick (text: a change in plain words such as "make the captions yellow", "bigger captions", "add a zoom at 0:04", "music at 20%", "warm colour"); hook (hook id, optional text list); line (line number with framing A-F, camera, card, title or why: write why in one short sentence about that line); plan (plan the storyboard again for a niche or level); trim (silences, tighter, first-word, or original to undo all trims); design (colour, caption style and motion, captions on or off, zoom strength, amount of sound effects, music); post (title, caption, hashtags, only from what is said in the video); step (go to a step that is open); done (clear the requests you handled). Framings: ${framings.map(item => `${item.id} ${item.name}`).join(', ')}. Rendering is always started by the person.`,
    inputSchema:z.object({action:z.enum(['quick', 'hook', 'line', 'plan', 'trim', 'design', 'post', 'step', 'done']), text:short(600).optional().describe('For quick.'), time:z.number().min(0).max(36000).optional().describe('For quick: the moment in seconds.'),
      hook:z.enum(ids(hooks)).optional(), hookText:z.array(short(80)).max(4).optional(), line:z.number().int().min(1).max(500).optional(), framing:z.enum(ids(framings)).optional(), camera:z.enum(ids(cameraMoves)).optional(),
      card:z.object({type:z.enum(ids(cardTypes)).optional(), text:short(90).optional(), sub:short(90).optional(), items:z.array(short(60)).max(5).optional()}).optional(), title:short(120).optional(), why:short(200).optional(),
      niche:z.enum(ids(niches)).optional(), level:z.enum(ids(levels)).optional(), caption:short(2200).optional(), hashtags:short(400).optional(), step:z.enum(ids(steps)).optional(), confirm:z.boolean().optional().describe('With step: also confirm the step the studio shows now, up to review. Use only when the person agreed to move on.'),
      trim:z.enum(['silences', 'tighter', 'first-word', 'original']).optional(), colour:z.enum([...ids(colourLooks), ...ids(filmGrades)]).optional(), captionStyle:z.enum(ids(captionStyles)).optional(), captionMotion:z.enum(ids(captionMotions)).optional(), captionsOn:z.boolean().optional(),
      zoom:z.enum(Object.keys(zoomLevels)).optional(), sounds:z.enum(['fewer', 'more', 'off']).optional(), music:z.enum(['none', ...ids(musicBeds)]).optional()}),
    annotations:{readOnlyHint:false, destructiveHint:false, idempotentHint:false, openWorldHint:false}, _meta:meta,
  }, async ({action, hookText, ...args}) => {
    try {
      const needs = {quick:'text', hook:'hook', line:'line', step:'step', trim:'trim'}[action]; if (needs && args[needs] === undefined) throw new Error(`"${action}" needs "${needs}".`);
      studioLink.touch(); const command = {...args, type:action}; if (action === 'hook') { delete command.text; if (hookText) command.text = hookText; }
      const result = await studioLink.send(command, ['trim', 'design'].includes(action) ? 20000 : 5000); if (action === 'done' && result.ok) studioLink.read({clear:true});
      if (!result.ok) throw new Error(result.message);
      await new Promise(resolve => setTimeout(resolve, 60)); return reply(result.message, {...view(), message:result.message});
    } catch (error) { return failed(error); }
  });
  registerAppTool(server, 'studio_pictures', {
    title:'Pictures for the studio panel', description:'Small pictures of the open edit, used only by the studio panel next to the chat.',
    inputSchema:z.object({kind:z.enum(['now', 'lines', 'hooks', 'colours']), from:z.number().int().min(0).max(100).default(0), count:z.number().int().min(1).max(20).default(12)}),
    annotations:{readOnlyHint:true, destructiveHint:false, idempotentHint:true, openWorldHint:false}, _meta:{ui:{resourceUri:studioUri, visibility:['app']}},
  }, async args => {
    try { const result = await studioLink.send({...args, type:'pictures'}, 20000); if (!result.ok) throw new Error(result.message); const data = {format:'style-my-video-pictures', ...result.pictures}; return {content:[{type:'text', text:'Pictures ready.'}], structuredContent:data}; }
    catch (error) { return failed(error); }
  });
}
