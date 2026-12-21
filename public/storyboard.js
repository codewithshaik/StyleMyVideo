// The seven-step studio's brain: hooks, storyboard lines, framings, zooms, sound plan, quick changes and the post kit.
// Pure functions over a project object. The editor, the MCP tools and the tests all use this one file,
// so what Claude plans is exactly what the studio shows and the renderer paints.
import {hitCue} from './motion.js';
import {defaultTextStyle} from './kinetic.js';
import {defaultColorGrade, filmGrades} from './color.js';
import {effects} from './effects.js';

const uid = () => globalThis.crypto?.randomUUID?.() ?? String(Math.random()).slice(2);
const round = value => Math.round(value * 1000) / 1000;
const clamp = (n, min = 0, max = 1) => Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));

export const steps = [
  {id:'hook', title:'Hook', sub:'Pick an effect'}, {id:'trim', title:'Trim', sub:'Cuts and pace'},
  {id:'storyboard', title:'Storyboard', sub:'A–F per line'}, {id:'design', title:'Design & Sound', sub:'Text, colour, effects'},
  {id:'review', title:'Review', sub:'Live preview'}, {id:'prototype', title:'Prototype', sub:'Timeline'},
  {id:'final', title:'Final', sub:'Full quality + post kit'},
];
export const niches = [['business', 'Business & marketing'], ['tech', 'Tech & AI'], ['finance', 'Finance'], ['fitness', 'Fitness'], ['food', 'Food & travel'],
  ['education', 'Education'], ['beauty', 'Beauty'], ['podcast', 'Podcast'], ['realestate', 'Real estate']];
export const levels = [
  {id:'simple', name:'Simple', short:'clean, fast', text:'Clean edit: your face, bold captions, the hook, zoom moments and jump cuts, plus a few pop-ins for key numbers and names.'},
  {id:'advanced', name:'Advanced', short:'motion graphics', text:'Everything in Simple plus motion graphics: split screens, your screen with you cut out, animated lists and numbers, part openers and more sound design.'},
];
export const framings = [
  {id:'A', name:'Face', tag:'FACE', text:'You, full screen.'},
  {id:'B', name:'Screen only', tag:'SCREEN', text:'Your screen or an image fills the frame. Your voice keeps playing.'},
  {id:'C', name:'Split', tag:'SPLIT', text:'Screen or a card on top, you below.'},
  {id:'D', name:'Screen + you', tag:'SCREEN + YOU', text:'Screen fills the frame, you at the bottom left.'},
  {id:'E', name:'Motion explainer', tag:'MOTION EXPLAINER', text:'A full-screen animated card built from your words.'},
  {id:'F', name:'Face + pop-in', tag:'FACE + POP-IN', text:'You stay on screen; a card, number or name pops in.'},
];
export const cameraMoves = [['none', 'None'], ['push', 'Slow push-in'], ['pull', 'Pull back'], ['whip', 'Whip-zoom'], ['flash', 'Flash'], ['push-flash', 'Push-in + flash'], ['slide', 'Slide in']];
export const cardTypes = [['title', 'Big title'], ['number', 'Big number'], ['checklist', 'Checklist'], ['quote', 'Quote'], ['comment', 'Comment'], ['none', 'No card']];
export const hookStyles = [
  ['behind', 'Big word behind you', ['Big word (behind you)', 'Word in front']], ['serif-stack', 'Serif stack', ['Small', 'Big', 'Small']],
  ['marker', 'Marker block', ['Line 1', 'Highlighted line']], ['red-block', 'Red block', ['Small', 'Big (red)', 'Small']],
  ['stamp', 'Stamp', ['Stamp text']], ['frosted', 'Frosted pill', ['Small', 'Big', 'Small']], ['serif-line', 'Serif line', ['One line']],
  ['caps-stack', 'Caps stack', ['Line 1', 'Line 2', 'Line 3']], ['chat', 'Chat bubble', ['Message']], ['none', 'No hook text', []],
].map(([id, name, fields]) => ({id, name, fields}));

const caption = (style, extra = {}) => ({...defaultTextStyle, strokeWidth:0, shadowBlur:.16, groupSize:4, maxWidth:.84, autoEmphasis:false, ...style, ...extra});
export const captionStyles = [
  {id:'creator-pop', name:'Creator pop', style:caption({font:'inter', weight:800, size:.066, letterSpacing:-.02})},
  {id:'one-word', name:'One word', style:caption({font:'inter', weight:900, size:.11, groupSize:1, letterSpacing:-.02})},
  {id:'phrase', name:'Phrase', style:caption({font:'inter', weight:600, size:.056, groupSize:6})},
  {id:'karaoke', name:'Karaoke', style:caption({font:'inter', weight:800, size:.062, decoration:'pill'}), reveal:'highlight'},
  {id:'serif-accent', name:'Serif accent', style:caption({font:'inter', weight:800, size:.062, accentFont:'instrument-serif', accentItalic:true, accentWeight:400, accentScale:1.2})},
  {id:'serif', name:'Serif', style:caption({font:'instrument-serif', weight:400, size:.076})},
  {id:'serif-word', name:'Serif word', style:caption({font:'instrument-serif', italic:true, weight:400, size:.13, groupSize:1})},
  {id:'small-bold', name:'Small bold', style:caption({font:'inter', weight:800, size:.046})},
  {id:'boxed', name:'Boxed', style:caption({font:'inter', weight:800, size:.054, background:'#0b0c10e6', backgroundPadding:.42, shadowBlur:0})},
  {id:'outline', name:'Outline', style:caption({font:'archivo-black', weight:400, size:.068, strokeWidth:.16, stroke:'#000000', shadowBlur:0})},
  {id:'lowercase', name:'Quiet lowercase', style:caption({font:'inter', weight:600, size:.05, lowercase:true})},
  {id:'glow', name:'Glow', style:caption({font:'space-grotesk', weight:700, size:.066, shadowBlur:.55, glow:true})},
  {id:'big-caps', name:'Big caps', style:caption({font:'anton', weight:400, size:.1, uppercase:true, groupSize:3})},
  {id:'chest', name:'Small, at chest', style:caption({font:'inter', weight:600, size:.042}), y:.66},
];
export const captionMotions = [['cut', 'Hard cut'], ['words', 'Word by word'], ['fade', 'Fade'], ['pop', 'Pop']];
const g = values => ({...defaultColorGrade(), ...values});
export const colourLooks = [
  ['original', 'Original', null], ['clean', 'Clean', g({contrast:1.06, saturation:1.04, exposure:.06})], ['punch', 'Creator punch', g({contrast:1.2, saturation:1.18, vibrance:.12})],
  ['warm', 'Warm', g({temperature:.26, contrast:1.06, saturation:1.04})], ['cool', 'Cool tech', g({temperature:-.26, contrast:1.12, saturation:.94})],
  ['film', 'Film', g({contrast:.94, saturation:.86, temperature:.1, lift:.035, gammaColor:'#c8a878', gammaTint:.18})],
  ['vivid', 'Vivid', g({saturation:1.42, contrast:1.12, vibrance:.2})], ['moody', 'Moody', g({exposure:-.32, contrast:1.24, saturation:.78, temperature:-.08})],
].map(([id, name, grade]) => ({id, name, grade}));
export const gradeOf = id => colourLooks.find(look => look.id === id)?.grade ?? (filmGrades.find(([name]) => name === id)?.[1] || null);
export const zoomLevels = {off:0, subtle:.06, medium:.12, strong:.2};

// Card and backdrop themes. A hook sets one and every framing after it uses the same look.
export const looks = {
  'behind-you':{name:'Behind You', bg:['#30080d', '#060203'], card:'glass', ink:'#ffffff', soft:'#d6b3b5', accent:'#ff2d3d'},
  'glass-card':{name:'Glass Card', bg:['#12203a', '#04070d'], card:'glass', ink:'#ffffff', soft:'#b6c2d4', accent:'#38d39f'},
  'red-stamp':{name:'Red Stamp', bg:['#3a070a', '#070203'], card:'dark', ink:'#ffffff', soft:'#d9b4b4', accent:'#ff2d3d'},
  viewfinder:{name:'Viewfinder', bg:['#1a1d22', '#060708'], card:'dark', ink:'#ffffff', soft:'#b9bec8', accent:'#ffd84a'},
  'mega-stack':{name:'Mega Stack', bg:['#20242c', '#07080a'], card:'dark', ink:'#ffffff', soft:'#b4bac6', accent:'#ffffff'},
  paper:{name:'Paper Light', bg:['#f7f5f0', '#e6e2d9'], card:'light', ink:'#14161a', soft:'#6b6f78', accent:'#e5202f'},
  neon:{name:'Neon Night', bg:['#1b0b3a', '#05020d'], card:'glass', ink:'#f3ecff', soft:'#b7a5df', accent:'#c04dff'},
  editorial:{name:'Editorial', bg:['#efe6d8', '#d8cab4'], card:'light', ink:'#231a12', soft:'#7b6a57', accent:'#c2562c'},
};

// ---------- Hooks: 21 painted openers plus the editor's own clip effects, 55 in all ----------
const hook = (id, name, look, text, style, extra = {}) => ({id, name, look, text, style, captions:'creator-pop', colour:'clean', tags:[], ...extra});
const effectName = id => effects.find(item => item.id === id)?.name || id;
const fx = (id, look, tags, extra = {}) => hook('fx-' + id, effectName(id), look, effects.find(item => item.id === id)?.description || '', 'none', {effect:id, tags, ...extra});
export const hooks = [
  hook('glass-widgets', 'Glass Widgets', 'glass-card', 'Frosted glass widgets float around your head with your name pill', 'none', {extra:'widgets', tags:['number', 'tool', 'tech', 'business', 'finance']}),
  hook('red-collage', 'Red Collage', 'red-stamp', 'Black and white you, a giant red word behind, three lines slam in', 'caps-stack', {extra:'collage', captions:'big-caps', colour:'punch', tags:['secret', 'negative', 'business', 'podcast']}),
  hook('behind-you', 'Behind You', 'behind-you', 'A huge word drops in behind your head, a serif word sits in front, glass cards pop in', 'behind', {signature:true, tags:['strong', 'business', 'tech', 'education', 'finance']}),
  hook('locked-on', 'Locked On', 'viewfinder', 'Corner brackets snap onto your face and the camera follows you', 'none', {extra:'brackets', camera:'push', tags:['spy', 'question', 'tech', 'fitness']}),
  hook('glass-graph', 'Liquid Glass Graph', 'glass-card', 'A glass card under your chin: a graph climbs while the number counts up', 'none', {extra:'graph', tags:['number', 'money', 'finance', 'business'], needs:'a number you say'}),
  hook('backdrop-word', 'Backdrop Word', 'mega-stack', 'A giant word drops in behind you', 'behind', {single:true, captions:'big-caps', tags:['strong', 'fitness', 'beauty', 'podcast']}),
  hook('task-checklist', 'Task Checklist', 'glass-card', 'A task list under your chin: each step spins, then ticks green', 'none', {extra:'checklist', tags:['list', 'steps', 'education', 'tech', 'fitness', 'food']}),
  hook('neon-sign', 'Neon Sign', 'neon', 'Your big word lights up behind you like a neon sign', 'behind', {single:true, neon:true, captions:'glow', colour:'cool', tags:['strong', 'food', 'beauty', 'tech']}),
  hook('serif-whisper', 'Serif Whisper', 'editorial', 'One quiet italic line under your face', 'serif-line', {captions:'serif', colour:'film', tags:['story', 'beauty', 'food', 'podcast', 'realestate']}),
  hook('serif-title', 'Serif Stack', 'editorial', 'Small, big, small: an editorial title in serif type', 'serif-stack', {captions:'serif-accent', colour:'warm', tags:['story', 'beauty', 'realestate', 'podcast']}),
  hook('marker-headline', 'Marker Headline', 'paper', 'A white headline block with the key words marked', 'marker', {captions:'small-bold', tags:['tool', 'list', 'education', 'tech']}),
  hook('red-alert', 'Red Block', 'red-stamp', 'The key line sits on a red block, tilted, with a hard hit', 'red-block', {captions:'big-caps', colour:'punch', tags:['negative', 'secret', 'finance', 'fitness']}),
  hook('rubber-stamp', 'Rubber Stamp', 'red-stamp', 'A stamp slams over the shot with a shake', 'stamp', {captions:'boxed', tags:['negative', 'money', 'finance', 'education']}),
  hook('frosted-pill', 'Frosted Pill', 'glass-card', 'Three short lines on frosted pills', 'frosted', {captions:'phrase', tags:['tool', 'tech', 'realestate', 'education']}),
  hook('caps-stack', 'Caps Stack', 'mega-stack', 'Three heavy lines slam in, one after another', 'caps-stack', {captions:'big-caps', colour:'punch', tags:['strong', 'fitness', 'business']}),
  hook('chat-bubble', 'Chat Bubble', 'paper', 'Your question lands as a message and gets a typing reply', 'chat', {captions:'small-bold', tags:['question', 'story', 'education', 'beauty', 'food']}),
  hook('big-number', 'Big Number', 'behind-you', 'The number you say counts up, huge, behind you', 'behind', {single:true, extra:'count', needs:'a number you say', tags:['number', 'money', 'finance', 'realestate', 'fitness']}),
  hook('search-bar', 'Search Bar', 'paper', 'A search box types your topic above your head', 'none', {extra:'search', captions:'small-bold', tags:['tool', 'question', 'tech', 'education', 'food']}),
  hook('notifications', 'Notification Stack', 'glass-card', 'Three notifications drop in with your key words', 'none', {extra:'notify', tags:['list', 'money', 'business', 'tech']}),
  hook('news-ticker', 'Breaking Ticker', 'red-stamp', 'A breaking-news lower third runs your first line', 'none', {extra:'ticker', captions:'boxed', tags:['secret', 'negative', 'finance', 'tech', 'podcast']}),
  hook('spotlight-name', 'Name Card', 'viewfinder', 'Your handle slides in while the frame tightens on you', 'none', {extra:'name', camera:'push', tags:['story', 'podcast', 'realestate', 'business']}),
  fx('rack', 'viewfinder', ['story', 'beauty', 'realestate']), fx('blackout', 'red-stamp', ['secret', 'podcast']), fx('spotlight', 'viewfinder', ['secret', 'podcast', 'fitness']),
  fx('depth', 'behind-you', ['list', 'tech', 'education']), fx('sticky', 'mega-stack', ['strong', 'education']), fx('scene', 'mega-stack', ['strong', 'realestate']),
  fx('clone', 'neon', ['fitness', 'beauty']), fx('shatter', 'neon', ['strong', 'tech']), fx('orbit', 'behind-you', ['tool', 'tech', 'food']), fx('wall', 'mega-stack', ['story', 'realestate']),
  fx('ui', 'paper', ['tool', 'tech', 'business']), fx('break', 'viewfinder', ['fitness', 'food']), fx('zoom', 'viewfinder', ['strong', 'fitness']), fx('phone', 'glass-card', ['tool', 'tech', 'business']),
  fx('check', 'glass-card', ['list', 'steps', 'education']), fx('headlines', 'red-stamp', ['secret', 'finance', 'podcast']), fx('chart', 'glass-card', ['number', 'money', 'finance'], {needs:'your real numbers'}),
  fx('reveal', 'mega-stack', ['story', 'realestate']), fx('paper', 'editorial', ['beauty', 'food']), fx('doodle', 'paper', ['education', 'food']), fx('vertigo', 'viewfinder', ['negative', 'story']),
  fx('cover', 'editorial', ['beauty', 'realestate']), fx('glass', 'behind-you', ['strong', 'tech']), fx('zine', 'editorial', ['food', 'beauty']), fx('split', 'mega-stack', ['fitness', 'realestate']),
  fx('fire', 'red-stamp', ['strong', 'fitness', 'food']), fx('lightning', 'neon', ['strong', 'tech']), fx('frost', 'behind-you', ['beauty', 'tech']), fx('plasma', 'neon', ['tech', 'podcast']),
  fx('parallax', 'mega-stack', ['realestate', 'food']), fx('stack', 'glass-card', ['list', 'business']), fx('serif', 'editorial', ['story', 'beauty']), fx('comments', 'paper', ['question', 'business']),
  fx('prompt', 'paper', ['tool', 'tech']),
];
export const hookById = id => hooks.find(item => item.id === id);

// ---------- Words ----------
const stop = new Set(('a an and are as at be been but by can could did do does for from get got had has have he her here him his how i if in into is it its just let like me more most my no not of off on one only or our out over own she should so some such than that the their them then there these they this those through to too under until up us very was we were what when where which while who whom why will with would you your yours im ive dont cant wont thats youre lets going really actually also about because been being ' +
  'aap aapka aapke ab aisa aise agar aur bas bahut bhi do ek gaya ha haan hai hain hi ho hoon hota hoti hua hum is isme iske isko jab jaise jo ka kar karke karna karta karte karenge kaun kaunsa ke ki kisi ko koi kuch kya kyu kyun main maine mein mera mere mujhe na nahi ne pe par phir raha rahe rahi sab saare se tak tha the thi toh to tum tumhara tumhare uska uske usko usi wala wale wo woh ya yahan yeh ye').split(' '));
const strong = /^(?:\d[\d.,:%x/+]*k?|never|secret|truth|stop|free|best|worst|only|first|biggest|mistake|wrong|viral|money|winning|win|insane|crazy|nobody|everyone|nothing|everything|instantly|proof|hack|trick|ai|new|fast|faster)$/i;
const numberWords = {two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, twenty:20, fifty:50, hundred:100, thousand:1000, million:1000000};
const bare = text => String(text || '').replace(/^[^\p{L}\p{N}₹$€£@#]+|[^\p{L}\p{N}%+]+$/gu, '');
const isNumber = text => /^[₹$€£]?\d[\d.,]*(?:%|x|k|m|\+)?$/i.test(bare(text));
const numberOf = text => isNumber(text) ? bare(text) : numberWords[bare(text).toLowerCase()] ? String(numberWords[bare(text).toLowerCase()]) : '';
const titleCase = text => text ? text[0].toUpperCase() + text.slice(1) : text;

export const projectEnd = project => Math.max(0, ...(project.clips || []).map(clip => clip.start + clip.length), 0) || Math.max(0, ...(project.titles || []).map(cue => cue.start + cue.length));
export const captionCues = project => (project.titles || []).filter(cue => cue.caption).sort((a, b) => a.start - b.start);
/** Every caption word with timeline times: {text, start, end, cue, index}. */
export function wordsOf(project) {
  return captionCues(project).flatMap(cue => {
    const parts = cue.words?.length ? cue.words : String(cue.text || '').split(/\s+/).filter(Boolean).map((text, i, all) => ({text, start:cue.length * i / all.length}));
    return parts.map((word, index) => ({text:word.text, start:round(cue.start + (word.start || 0)), end:round(cue.start + (parts[index + 1]?.start ?? cue.length)), cue:cue.id, index}));
  });
}
export const lineWords = (project, line) => wordsOf(project).filter(word => word.start >= line.start - .001 && word.start < line.start + line.length - .001);
export const lineText = (project, line) => lineWords(project, line).map(word => word.text).join(' ');

/** Words worth highlighting, strongest first. Only words that were really said. */
export function keywords(words, limit = 3) {
  const seen = new Map();
  words.forEach((word, i) => {
    const text = bare(word.text), key = text.toLowerCase();
    if (!text || (stop.has(key) && !isNumber(text)) || (key.length < 3 && !isNumber(text) && key !== 'ai')) return;
    const score = (strong.test(text) ? 5 : 0) + (isNumber(text) ? 2 : 0) + Math.min(4, key.length / 2.5) + (i && /^\p{Lu}/u.test(text) ? 2 : 0);
    // "detail" and "detailed" are one idea, not two.
    const old = seen.get(key) || [...seen.values()].find(item => Math.min(item.key.length, key.length) > 4 && (item.key.startsWith(key) || key.startsWith(item.key)));
    if (old) old.score += 1; else seen.set(key, {text, key, score, start:word.start, order:i});
  });
  return [...seen.values()].sort((a, b) => b.score - a.score || a.order - b.order).slice(0, limit).sort((a, b) => a.order - b.order);
}

// ---------- Storyboard ----------
const screenWords = /\b(?:screen|website|site|app|tool|tools|page|search|dashboard|library|click|open|google|claude|chatgpt|instagram|youtube|browser|link|software|template|settings|file|folder|code|prompt)\b/i;
const ctaWords = /\b(?:comment|follow|dm|subscribe|save this|link in|share this|bio|sign up|book a|download)\b/i;
const listWords = /,|\b(?:and|then|aur|first|second|third|next)\b/gi;

/** Split the transcript into script lines: sentence ends, pauses, and a length cap so no line drags. */
export function splitLines(words, end) {
  const groups = [];
  let group = [];
  words.forEach((word, i) => {
    group.push(word);
    const next = words[i + 1], length = word.end - group[0].start;
    if (!next) return;
    const sentence = /[.!?।]["”']?$/.test(word.text), pause = next.start - word.end > .5, comma = /[,;:]$/.test(word.text);
    if (length >= 1.2 && (sentence || pause || (length >= 4 && comma) || length >= 6.5 || group.length >= 18)) { groups.push(group); group = []; }
  });
  if (group.length) {
    const short = groups.length && group.at(-1).end - group[0].start < .8;
    if (short) groups.at(-1).push(...group); else groups.push(group);
  }
  return groups.map((list, i) => {
    const start = i ? list[0].start : 0, stopAt = groups[i + 1]?.[0].start ?? Math.max(end, list.at(-1).end);
    return {start:round(start), length:round(stopAt - start)};
  });
}

export function makeCard(words, framing) {
  const keys = keywords(words, 4), index = words.findIndex(word => numberOf(word.text));
  if (index >= 0 && (framing === 'F' || framing === 'E')) {
    const after = words.slice(index + 1, index + 4).map(word => bare(word.text)).filter(word => word && !stop.has(word.toLowerCase()));
    return {type:'number', text:numberOf(words[index].text), sub:after.slice(0, 2).join(' '), items:[]};
  }
  const text = words.map(word => word.text).join(' ');
  if ((text.match(listWords) || []).length >= 2 && keys.length >= 3) return {type:'checklist', text:titleCase(keys[0].text), sub:'', items:keys.slice(0, 4).map(key => titleCase(key.text))};
  return {type:'title', text:keys.slice(0, 2).map(key => titleCase(key.text)).join(' ') || titleCase(bare(words[0]?.text)), sub:'', items:[]};
}

function recommend(words, index, count, {level, previous, hasScreen}) {
  const text = words.map(word => word.text).join(' '), key = keywords(words, 1)[0]?.text || 'the point', number = words.map(word => numberOf(word.text)).find(Boolean);
  const pick = (framing, why, alts) => ({framing, why, alts:alts.filter(id => id !== framing)});
  if (index === 0) return pick('A', 'Your face sells the first line, with the hook text on top.', ['F', 'E']);
  if (ctaWords.test(text)) return {...pick('F', 'Back to you for the ask, with the comment card on screen.', ['A', 'E']), cta:true};
  if (level === 'simple') return number ? pick('F', `Stay on your face; ${number} pops in as you say it.`, ['A']) : pick('A', 'Clean and direct: just you and the captions.', ['F']);
  if (screenWords.test(text) && previous !== 'D') return hasScreen ? pick('D', `You talk about ${key}: show the screen, with you at the bottom left.`, ['B', 'C'])
    : pick('C', `You talk about ${key}: a card on top, you below while you explain. Add a screen recording to show it.`, ['D', 'E']);
  if (number && previous !== 'F') return pick('F', `Stay on your face; ${number} pops in as you say it.`, ['A', 'E']);
  if ((text.match(listWords) || []).length >= 2 && previous !== 'E') return pick('E', 'Several things in one line: each one appears as you say it.', ['C', 'F']);
  if (previous === 'A') return pick('F', `Keep the energy up: “${key}” pops in under your face.`, ['A', 'C']);
  return pick('A', 'Back to your face so the viewer reconnects.', ['F', 'C']);
}

function lineTitle(words, index, count, cta) {
  if (index === 0) return 'Hook';
  if (index === 1) return 'Second hook';
  if (cta && index >= count - 2) return 'CTA';
  return keywords(words, 2).map(key => titleCase(key.text)).join(' ').slice(0, 24) || `Line ${index + 1}`;
}

export function defaultStudio() {
  return {version:1, niche:'business', level:'advanced', step:'hook', done:[], look:'behind-you', accent:'#ff2d3d', colour:'original',
    hook:{id:'', style:'none', text:[], length:3, size:1, extra:''}, captions:{on:true, style:'creator-pop', motion:'words', size:1, y:.7, accent:'', color:'#ffffff'},
    zoom:'medium', zooms:[], sfx:{amount:'fewer', volume:.8}, lines:[], notes:[], messages:{}, prototype:null, reference:null, remember:true};
}
/** The project's studio state with every default filled in. Always the same object, so callers can hold on to it. */
export function studioOf(project) {
  const base = defaultStudio(), own = project.studio ||= {}, fill = (into, from) => { for (const key in from) if (into[key] === undefined) into[key] = from[key]; };
  for (const key of ['hook', 'captions', 'sfx']) if (own[key]) fill(own[key], base[key]);
  fill(own, base); return own;
}

/** Plan every line: framing, why, alternatives, card, camera and zoom words. Keeps nothing from an older plan. */
export function planStoryboard(project, {level, screens = []} = {}) {
  const studio = studioOf(project), words = wordsOf(project), end = projectEnd(project);
  if (level) studio.level = level;
  if (!words.length) { studio.lines = end ? [blankLine(0, end)] : []; studio.zooms = []; return studio; }
  const spans = splitLines(words, end);
  let previous = '', screen = 0, section = '';
  studio.lines = spans.map((span, index) => {
    const own = words.filter(word => word.start >= span.start - .001 && word.start < span.start + span.length - .001);
    const plan = recommend(own, index, spans.length, {level:studio.level, previous, hasScreen:screens.length > 0});
    previous = plan.framing;
    const title = lineTitle(own, index, spans.length, plan.cta);
    if (index < 2) section = 'Hook'; else if ((index - 2) % 3 === 0 || plan.cta) section = plan.cta ? 'The ask' : title;
    const card = plan.cta ? {type:'comment', text:commentWord(own), sub:'', items:[]} : makeCard(own, plan.framing);
    return {id:uid(), ...span, title, section, pick:plan.framing, framing:plan.framing, alts:plan.alts, why:plan.why, card, cutout:false,
      camera:index === 0 ? 'push-flash' : studio.level === 'advanced' && plan.framing === 'A' && index % 3 === 0 ? 'push' : 'none',
      screen:['B', 'D', 'C'].includes(plan.framing) && screens.length ? screens[screen++ % screens.length] : '', note:''};
  });
  studio.zooms = planZooms(project);
  return studio;
}
function blankLine(start, length) {
  return {id:uid(), start, length:round(length), title:'Hook', section:'Hook', pick:'A', framing:'A', alts:['F'], why:'No speech found yet. Add captions and plan again.', card:{type:'none', text:'', sub:'', items:[]}, cutout:false, camera:'push', screen:'', note:''};
}
function commentWord(words) {
  const at = words.findIndex(word => /^(?:comment|dm)$/i.test(bare(word.text)));
  const quoted = words.map(word => word.text).join(' ').match(/["“']([\p{L}\p{N} ]{2,20})["”']/u)?.[1];
  const next = bare(words[at + 1]?.text);
  return (quoted || (at >= 0 && next && !stop.has(next.toLowerCase()) ? next : '')).toUpperCase();
}
function planZooms(project) {
  const studio = project.studio, out = [];
  for (const line of studio.lines) {
    if (!['A', 'F'].includes(line.framing) && studio.lines.length > 1) continue;
    const key = keywords(lineWords(project, line), 3).sort((a, b) => Number(strong.test(b.text)) - Number(strong.test(a.text)))[0];
    if (!key || (out.length && key.start - out.at(-1).time < 3.5)) continue;
    out.push({id:uid(), time:key.start, length:.95, word:key.text});
  }
  return out;
}
export function toggleZoom(project, word) {
  const studio = studioOf(project), at = studio.zooms.findIndex(zoom => Math.abs(zoom.time - word.start) < .06);
  if (at >= 0) studio.zooms.splice(at, 1); else studio.zooms.push({id:uid(), time:word.start, length:.95, word:bare(word.text)});
  studio.zooms.sort((a, b) => a.time - b.time);
}
export function setFraming(project, lineId, framing) {
  const line = studioOf(project).lines.find(item => item.id === lineId);
  if (!line || !framings.some(item => item.id === framing)) throw new Error('Unknown line or framing.');
  line.framing = framing;
  if (['C', 'E', 'F'].includes(framing) && (!line.card?.type || line.card.type === 'none')) line.card = makeCard(lineWords(project, line), framing);
  return line;
}
export const lineAt = (project, time) => (project.studio?.lines || []).find(line => time >= line.start && time < line.start + line.length) || null;
/** The reason shown on a line: the plan's own words while its pick is on, the framing's plain meaning once changed. */
export const whyOf = line => line.framing === line.pick ? line.why : framings.find(item => item.id === line.framing).text;

/** Move every storyboard time through a time map (after cutting silences or trimming). */
export function remapStudio(project, map) {
  const studio = project.studio; if (!studio) return;
  studio.lines = studio.lines.flatMap(line => { const start = map(line.start), stopAt = map(line.start + line.length); return stopAt - start < .15 ? [] : [{...line, start:round(start), length:round(stopAt - start)}]; });
  studio.zooms = studio.zooms.map(zoom => ({...zoom, time:round(map(zoom.time))}));
  studio.notes = studio.notes.map(note => ({...note, time:round(map(note.time))}));
}
/** Keep the lines end to end over the whole edit after a clip was trimmed or removed. */
export function fitLines(project) {
  const studio = project.studio, end = projectEnd(project); if (!studio?.lines.length || !end) return;
  studio.lines = studio.lines.filter(line => line.start < end - .1);
  studio.lines.forEach((line, i) => { line.length = round((studio.lines[i + 1]?.start ?? end) - line.start); });
  studio.zooms = studio.zooms.filter(zoom => zoom.time < end);
}

/** Where every moment went after the video track changed: old timeline time to new, by source position. */
export function rippleMap(before, after) {
  const at = (clips, time) => clips.find(clip => time >= clip.start - 1e-6 && time < clip.start + clip.length - 1e-6), rate = clip => clip.freeze ? 0 : Number(clip.speed) || 1;
  const end = clips => Math.max(0, ...clips.map(clip => clip.start + clip.length));
  const find = time => {
    const old = at(before, time); if (!old) return time >= end(before) - 1e-6 ? end(after) + time - end(before) : null;
    const source = (old.offset || 0) + (time - old.start) * rate(old);
    const hit = after.filter(clip => clip.asset === old.asset && source >= (clip.offset || 0) - 1e-4 && source < (clip.offset || 0) + clip.length * (rate(clip) || 1) - 1e-4).sort((a, b) => Number(b.id === old.id) - Number(a.id === old.id) || Math.abs(a.start - old.start) - Math.abs(b.start - old.start))[0];
    return hit ? hit.start + (rate(hit) ? (source - (hit.offset || 0)) / rate(hit) : 0) : null;
  };
  return time => {
    for (let t = time; t <= end(before) + 1e-3; t += 1 / 60) { const found = find(t); if (found !== null) return round(Math.max(0, found)); }
    return round(end(after));
  };
}
/** Move captions, layers, sounds and the storyboard with a changed video track. Music and other whole-length audio stays put. */
export function rippleProject(project, before) {
  const map = rippleMap(before, project.clips);
  const move = items => (items || []).flatMap(item => { const start = map(item.start), stopAt = map(item.start + item.length); return stopAt - start < .05 ? [] : [{...item, start, length:round(stopAt - start)}]; });
  project.titles = move(project.titles); project.layers = move(project.layers);
  project.sounds = (project.sounds || []).flatMap(cue => cue.asset ? [cue] : move([{...cue, length:Math.min(cue.length, .06)}]).map(moved => ({...cue, start:moved.start})));
  // Music and other tracks end with the video, and grow back when the video does.
  const end = projectEnd(project);
  for (const cue of project.sounds) if (cue.asset) { cue.start = Math.min(cue.start, Math.max(0, end - .1)); cue.fullLength ??= cue.length; cue.length = round(Math.max(.1, Math.min(cue.fullLength, end - cue.start))); }
  remapStudio(project, map); fitLines(project);
}
const pack = clips => { let at = 0; return clips.filter(clip => clip.length > .04).map(clip => { const next = {...clip, start:round(at)}; at += clip.length; return next; }); };
/** Trim one edge of a clip by `delta` timeline seconds and close or open the gap. */
export function trimClip(clips, id, edge, delta, sourceLength = Infinity) {
  return pack(clips.map(clip => {
    if (clip.id !== id) return clip;
    const speed = clip.freeze ? 1 : Number(clip.speed) || 1, offset = clip.offset || 0;
    if (edge === 'left') { const d = Math.min(clip.length - .1, Math.max(-offset / speed, delta)); return {...clip, offset:round(offset + d * speed), length:round(clip.length - d)}; }
    return {...clip, length:round(Math.max(.1, Math.min((sourceLength - offset) / speed, clip.length + delta)))};
  }));
}
export function splitClip(clips, at) {
  return pack(clips.flatMap(clip => {
    const into = at - clip.start; if (into < .1 || into > clip.length - .1) return [clip];
    const right = {...clip, id:uid(), offset:round((clip.offset || 0) + (clip.freeze ? 0 : into * (Number(clip.speed) || 1))), length:round(clip.length - into)}; delete right.transition;
    return [{...clip, length:round(into)}, right];
  }));
}
export const removeClip = (clips, id) => pack(clips.filter(clip => clip.id !== id));

/** Spread a pasted script over the edit when no speech model is available. */
export function captionsFromScript(text, length, size = 5) {
  const words = String(text || '').split(/\s+/).filter(Boolean), weight = word => 2 + word.length, all = words.reduce((sum, word) => sum + weight(word), 0) || 1;
  const cues = []; let at = 0;
  words.forEach((word, i) => { if (i % size === 0) cues.push({id:uid(), start:round(at), length:0, text:'', color:'#ffffff', caption:true, automatic:true, words:[]}); const cue = cues.at(-1), span = length * weight(word) / all; cue.words.push({text:word, start:round(at - cue.start)}); cue.length = round(cue.length + span); at += span; });
  cues.forEach(cue => { cue.text = cue.words.map(word => word.text).join(' '); });
  return cues;
}
/** Change a caption's words and keep their timing; extra words share the last word's time. */
export function retypeCue(cue, text) {
  const next = String(text).split(/\s+/).filter(Boolean), old = cue.words || [];
  cue.text = next.join(' ');
  cue.words = next.map((word, i) => ({text:word, start:next.length === old.length ? old[i].start : round(cue.length * i / Math.max(1, next.length))}));
}
/** The parts of a look worth keeping for the next video. */
export function rememberLook(studio) {
  const {niche, level, accent, accentLocked, colour, captions, zoom, sfx, look} = studio;
  return structuredClone({niche, level, accent, accentLocked, colour:colour === 'reference' ? 'clean' : colour, captions, zoom, sfx, look, hook:{id:studio.hook.id, size:studio.hook.size}});
}

// ---------- Hooks ----------
/** Which kinds of opening line this is, from the words alone. */
export function hookSignals(words) {
  const text = words.map(word => word.text).join(' ');
  return {
    number:words.some(word => numberOf(word.text)), question:/\?|^(?:why|how|what|did|do|are|is|kya|kyun)\b/i.test(text), negative:/\b(?:never|stop|don.?t|won.?t|mistake|wrong|worst|nahi|nobody)\b/i.test(text),
    secret:/\b(?:secret|nobody|truth|won.?t tell|hidden|nahi batayega)\b/i.test(text), money:/[₹$€£]|\b(?:money|spend|budget|revenue|price|cost|profit|salary)\b/i.test(text),
    tool:screenWords.test(text), list:(text.match(listWords) || []).length >= 2, steps:/\b(?:step|steps|ways|tips|things)\b/i.test(text), spy:/\b(?:spy|competitor|find|track|watch)\b/i.test(text),
    story:/\b(?:i|my|me|main|maine)\b/i.test(text), strong:words.some(word => strong.test(bare(word.text))),
  };
}
const reasons = {
  number:key => `You say a number: ${key.number} carries the opening`, question:() => 'You open with a question', negative:() => 'You open with a warning: it needs a hard hit',
  secret:() => 'You promise a secret: a loud word lands it', money:() => 'You talk about money', tool:key => `You talk about ${/^(?:click|open|search)$/i.test(key.tool) ? 'something on screen' : 'the ' + key.tool.toLowerCase()}`, list:() => 'You list several things', steps:() => 'You promise steps',
  spy:() => 'You are looking for something: target brackets', story:() => 'You start with your own story', strong:key => `One big word: ${key.word.toUpperCase()}`,
};
/** Rank all hooks for this video. Returns the catalog entries with rank, reason and score. */
export function rankHooks(project, {niche, reference} = {}) {
  const words = wordsOf(project).filter(word => word.start < 5), signals = hookSignals(words);
  const key = {word:keywords(words, 1)[0]?.text || project.name || 'your word', tool:words.map(word => word.text).join(' ').match(screenWords)?.[0] || 'a tool', number:words.map(word => numberOf(word.text)).find(Boolean) || ''};
  const area = niche || project.studio?.niche;
  return hooks.map((item, order) => {
    const hits = item.tags.filter(tag => signals[tag]);
    let score = hits.length * 3 + (item.tags.includes(area) ? 2 : 0) + (item.effect ? 0 : 1.5) + (item.signature ? 1 : 0) - order / 200;
    if (item.needs && !signals.number) score -= 4;
    if (reference?.look === item.look) score += 2.5;
    const top = ['secret', 'number', 'spy', 'negative', 'question', 'list', 'steps', 'money', 'tool', 'strong', 'story'].find(tag => hits.includes(tag));
    return {...item, score:round(score), reason:top ? reasons[top](key) : item.tags.includes(area) ? `Fits ${niches.find(([id]) => id === area)?.[1].toLowerCase()} videos` : 'A different opening look'};
  }).sort((a, b) => b.score - a.score).map((item, index) => ({...item, rank:index + 1}));
}
/** Fill the hook's text boxes from the first line. */
export function hookText(project, styleId) {
  const all = wordsOf(project), first = project.studio?.lines?.[0], spoken = first && all.filter(word => word.start < first.start + first.length - .001);
  const words = spoken?.length > 1 ? spoken : all.filter(word => word.start < 4);
  const keys = keywords(words, 4), best = [...keys].sort((a, b) => b.score - a.score), clean = words.map(word => bare(word.text)).filter(Boolean);
  const big = best[0]?.text || clean[0] || 'WATCH', next = clean[clean.findIndex(word => word === big) + 1] || best[1]?.text || '';
  const third = Math.max(1, Math.ceil(Math.min(9, clean.length) / 3)), part = i => clean.slice(i * third, (i + 1) * third).join(' ');
  switch (styleId) {
    case 'behind': return [big.toUpperCase(), next && next.toLowerCase() !== big.toLowerCase() ? next.toLowerCase() : ''];
    case 'marker': return [part(0) || big, part(1) || next];
    case 'stamp': return [big.toUpperCase()];
    case 'serif-line': case 'chat': return [clean.slice(0, 7).join(' ')];
    case 'none': return [];
    default: return [part(0) || big, part(1) || next, part(2)];
  }
}
/** Choose a hook: sets its look, text, captions and colour for the whole video. */
export function applyHook(project, hookId, {keepDesign = false} = {}) {
  const item = hookById(hookId); if (!item) throw new Error('Unknown hook ' + hookId);
  const studio = studioOf(project), text = hookText(project, item.style);
  if (item.single && text.length > 1) text[1] = '';
  if (item.extra === 'count') text[0] = wordsOf(project).filter(word => word.start < 5).map(word => numberOf(word.text)).find(Boolean) || text[0];
  studio.hook = {...studio.hook, id:item.id, style:item.style, text, length:Math.min(3, Math.max(1.2, projectEnd(project) || 3)), extra:item.extra || '', neon:Boolean(item.neon), effect:item.effect || ''};
  studio.look = item.look;
  if (!keepDesign) {
    studio.captions.style = item.captions;
    if (!studio.accentLocked) studio.accent = looks[item.look].accent;
    setColour(project, item.colour);
  }
  if (item.camera && studio.lines[0]) studio.lines[0].camera = item.camera;
  return item;
}
export function setColour(project, id) {
  const studio = studioOf(project), grade = id === 'reference' ? studio.reference?.grade : gradeOf(id);
  if (id !== 'original' && !grade) throw new Error('Unknown colour look ' + id);
  studio.colour = id;
  for (const clip of project.clips || []) { if (grade) clip.grade = {...structuredClone(grade), studio:id}; else if (clip.grade) delete clip.grade; }
}

// ---------- Sound plan ----------
export function planSounds(project, amount = project.studio?.sfx.amount || 'fewer') {
  const studio = studioOf(project), end = projectEnd(project), out = [], volume = studio.sfx.volume;
  const add = (kind, time, gain, label) => {
    if (time > end - .08 || out.some(cue => Math.abs(cue.hitAt - time) < .1)) return;
    out.push({...hitCue(kind, Math.max(0, time)), gain:round(gain * volume), flow:true, label});
  };
  if (!studio.lines.length) return out;
  if (studio.hook.id) { add(studio.hook.extra === 'brackets' ? 'shutter' : 'boom', .12, .5, 'Hook'); if (studio.hook.length > 1.5) add('whoosh', studio.hook.length - .1, .3, 'Hook out'); }
  let section = studio.lines[0].section;
  studio.lines.forEach((line, i) => {
    if (i && line.section !== section) { add('whoosh', line.start, .32, 'New part'); section = line.section; }
    const reveal = line.start + (i ? .25 : studio.hook.length);
    if (['E', 'F'].includes(line.framing) && line.card.type !== 'none') add(line.card.type === 'number' ? 'success' : line.card.type === 'comment' ? 'notify' : 'pop', reveal, .34, 'Card');
    if (amount !== 'more') return;
    if (i && line.framing !== studio.lines[i - 1].framing) add('swoosh', line.start, .24, 'Framing');
    if (['whip', 'flash', 'push-flash'].includes(line.camera)) add('hit', line.start + .05, .3, 'Camera');
    if (['C', 'E'].includes(line.framing) && line.card.type === 'checklist') line.card.items.forEach((_, n, all) => add('tick', itemTime(line, n, all.length) + line.start, .3, 'List item'));
  });
  if (studio.zoom !== 'off') for (const zoom of studio.zooms) if (amount === 'more' || out.length < 6) add(amount === 'more' ? 'tick' : 'hit', zoom.time, .26, 'Zoom');
  return out.sort((a, b) => a.start - b.start);
}
/** When the nth checklist item appears, in seconds from the line start. */
export const itemTime = (line, index, count) => round(.3 + Math.min(line.length * .7, count * .7) * index / Math.max(1, count));
export function rebuildSounds(project) {
  project.sounds = (project.sounds || []).filter(cue => !cue.flow).concat(studioOf(project).sfx.amount === 'off' ? [] : planSounds(project));
}
export const musicCue = project => (project.sounds || []).find(cue => cue.music);

// ---------- One call: plan everything ----------
export function buildEdit(project, {hookId, level, niche, screens} = {}) {
  const studio = studioOf(project);
  if (niche) studio.niche = niche;
  planStoryboard(project, {level, screens});
  applyHook(project, hookId || studio.hook.id || rankHooks(project)[0].id);
  rebuildSounds(project);
  return studio;
}

// ---------- Quick change: plain words to edits ----------
const colourNames = {yellow:'#ffd60a', red:'#ff3b30', blue:'#2f7bff', green:'#34c759', orange:'#ff9500', pink:'#ff4f9a', purple:'#a855f7', white:'#ffffff', black:'#0b0c10', cyan:'#28d7ff', lime:'#d4ff4f', gold:'#e8b339', teal:'#1cc8b5'};
const timeIn = text => { const m = text.match(/\b(\d+):(\d{1,2}(?:\.\d+)?)\b/) || text.match(/\bat\s+(\d+(?:\.\d+)?)\s*(?:s|sec|seconds)?\b/); return !m ? null : m[2] !== undefined && m[0].includes(':') ? Number(m[1]) * 60 + Number(m[2]) : Number(m[1]); };
const findName = (list, text) => [...list].sort((a, b) => b[1].length - a[1].length).find(([id, name]) => text.includes(name.toLowerCase()) || text.includes(id));
/** Apply a typed request in place. Returns {done:[messages], left:[clauses it could not do]}; `left` is what goes to Claude. */
export function quickChange(project, request, {time = 0} = {}) {
  const studio = studioOf(project), done = [], left = [];
  let subject = '';
  const clauses = String(request || '').trim().split(/\s*(?:;|\.\s|\n|,\s*(?:and\s+)?|\band then\b|\bthen\b|\band\b)\s*/i).filter(Boolean);
  for (const clause of clauses) {
    const text = clause.toLowerCase();
    if (/caption|subtitle|\btext\b|words?\b/.test(text) && !/hook/.test(text)) subject = 'captions';
    else if (/hook/.test(text)) subject = 'hook';
    else if (/music|song|track/.test(text)) subject = 'music';
    else if (/sound|sfx|effects? volume/.test(text)) subject = 'sound';
    else if (/zoom/.test(text)) subject = 'zoom';
    else if (/accent|brand colou?r/.test(text)) subject = 'accent';
    else if (/\bline\s+\d+/.test(text)) subject = 'line';
    else if (/colou?r|look|grade|video|footage/.test(text) && !Object.keys(colourNames).some(name => text.includes(name))) subject = 'colour';
    const message = applyClause(project, studio, subject, text, clause, timeIn(text) ?? time);
    if (message) done.push(message); else left.push(clause.trim());
  }
  return {done, left};
}
function applyClause(project, studio, subject, text, original, at) {
  const colour = Object.entries(colourNames).find(([name]) => new RegExp(`\\b${name}\\b`).test(text)), hex = text.match(/#[0-9a-f]{6}\b/)?.[0], paint = hex || colour?.[1], paintName = hex || colour?.[0];
  const off = /\b(?:remove|delete|hide|no|off|without|disable|mute)\b/.test(text), on = /\b(?:show|enable|bring back|turn on|unmute)\b/.test(text);
  const bigger = /\b(?:bigger|larger|increase|louder|more|up|higher)\b/.test(text), smaller = /\b(?:smaller|decrease|quieter|less|fewer|lower|down|softer|reduce)\b/.test(text), percent = Number(text.match(/(\d{1,3})\s*%/)?.[1]);
  const c = studio.captions;
  if (subject === 'line') {
    const line = studio.lines[Number(text.match(/line\s+(\d+)/)?.[1]) - 1]; if (!line) return '';
    const framing = framings.find(item => new RegExp(`\\b(?:to|as|=)\\s*${item.id.toLowerCase()}\\b`).test(text)) || [...framings].reverse().find(item => text.includes(item.name.toLowerCase())) || (/explainer/.test(text) ? framings[4] : /pop/.test(text) ? framings[5] : null);
    if (framing) { setFraming(project, line.id, framing.id); return `Line ${studio.lines.indexOf(line) + 1} is now ${framing.id} · ${framing.name}`; }
    const move = findName(cameraMoves, text); if (move) { line.camera = move[0]; return `Line ${studio.lines.indexOf(line) + 1} camera: ${move[1]}`; }
    return '';
  }
  if (subject === 'captions') {
    if (off && !paint) { c.on = false; return 'Captions are hidden'; }
    if (on) { c.on = true; return 'Captions are on'; }
    if (paint) { studio.accent = paint; c.accent = paint; if (/\ball\b|whole|every/.test(text)) c.color = paint; return `Captions are now ${paintName}`; }
    const style = findName(captionStyles.map(item => [item.id, item.name]), text); if (style) { c.style = style[0]; return `Caption style: ${style[1]}`; }
    const motion = findName(captionMotions, text); if (motion) { c.motion = motion[0]; return `Caption motion: ${motion[1]}`; }
    if (/\b(?:move|put|place|higher|lower|top|middle|bottom|center|centre)\b/.test(text)) {
      c.y = /\btop\b/.test(text) ? .16 : /middle|cent(?:er|re)/.test(text) ? .5 : /\bbottom\b/.test(text) ? .82 : clamp(c.y + (/up|higher/.test(text) ? -.08 : .08), .1, .9); return 'Captions moved';
    }
    if (bigger || smaller) { c.size = round(clamp(c.size * (bigger ? 1.2 : 1 / 1.2), .5, 2)); return `Captions are ${bigger ? 'bigger' : 'smaller'}`; }
  }
  if (subject === 'hook') {
    if (off) { studio.hook.style = 'none'; studio.hook.extra = ''; studio.hook.effect = ''; return 'Hook text removed'; }
    const words = original.match(/(?:to|say|says)\s+["“']?(.+?)["”']?$/i)?.[1];
    const picked = findName(hooks.map(item => [item.id, item.name]), text); if (picked) { applyHook(project, picked[0]); return `Hook: ${picked[1]}`; }
    if (words) { studio.hook.text[0] = studio.hook.style === 'behind' ? words.toUpperCase() : words; if (studio.hook.style === 'none') studio.hook.style = 'behind'; return `Hook now says “${words}”`; }
    if (bigger || smaller) { studio.hook.size = round(clamp(studio.hook.size * (bigger ? 1.2 : 1 / 1.2), .5, 1.8)); return `Hook text is ${bigger ? 'bigger' : 'smaller'}`; }
  }
  if (subject === 'music') {
    const cue = musicCue(project); if (!cue) return '';
    if (off) { project.sounds = project.sounds.filter(item => item !== cue); return 'Music removed'; }
    if (percent || bigger || smaller) { cue.gain = round(clamp(percent ? percent / 100 : cue.gain * (bigger ? 1.4 : .7), .02, 1)); return `Music is at ${Math.round(cue.gain * 100)}%`; }
  }
  if (subject === 'sound') {
    if (off) { studio.sfx.amount = 'off'; rebuildSounds(project); return 'Sound effects are off'; }
    if (/louder|quieter|softer|volume/.test(text) || percent) { studio.sfx.volume = round(clamp(percent ? percent / 100 : studio.sfx.volume * (bigger ? 1.3 : .75), .05, 1)); rebuildSounds(project); return `Sound effects at ${Math.round(studio.sfx.volume * 100)}%`; }
    if (bigger || smaller || on) { studio.sfx.amount = bigger ? 'more' : 'fewer'; rebuildSounds(project); return `${bigger ? 'More' : 'Fewer'} sound effects`; }
  }
  if (subject === 'zoom') {
    if (/\badd\b|\bhere\b/.test(text)) { studio.zooms.push({id:uid(), time:round(at), length:.95, word:'Zoom'}); studio.zooms.sort((a, b) => a.time - b.time); if (studio.zoom === 'off') studio.zoom = 'medium'; return `Zoom added at ${clock(at)}`; }
    if (off) { studio.zoom = 'off'; return 'Zoom moments are off'; }
    const order = ['subtle', 'medium', 'strong'], named = order.find(id => text.includes(id)); studio.zoom = named || (bigger ? 'strong' : smaller || /slow|soft|calm/.test(text) ? 'subtle' : studio.zoom);
    if (named || bigger || smaller || /slow|soft|calm/.test(text)) return `Zoom moments: ${studio.zoom}`;
  }
  if (subject === 'accent' && paint) { studio.accent = paint; c.accent = paint; studio.accentLocked = true; return `Accent is now ${paintName}`; }
  if (/\bflash\b/.test(text) && /\badd\b/.test(text)) { const line = lineAt(project, at); if (line) { line.camera = line.camera === 'push' ? 'push-flash' : 'flash'; return `Flash added at ${clock(line.start)}`; } }
  const look = colourLooks.find(item => new RegExp(`\\b${item.name.split(' ')[0].toLowerCase()}`).test(text)) || (/black and white|b&w|mono/.test(text) ? {id:'The Lighthouse', name:'Black and white'} : null)
    || (() => { const film = filmGrades.find(([name]) => text.includes(name.toLowerCase())); return film && {id:film[0], name:film[0]}; })();
  if (look && (subject === 'colour' || !subject)) { setColour(project, look.id); return `Colour: ${look.name}`; }
  return '';
}
export const clock = value => `${Math.floor(value / 60)}:${(value % 60).toFixed(1).padStart(4, '0')}`;

// ---------- Post kit ----------
const nicheTags = {business:['marketing', 'smallbusiness', 'entrepreneur'], tech:['tech', 'ai', 'productivity'], finance:['finance', 'money', 'investing'], fitness:['fitness', 'workout', 'health'],
  food:['food', 'travel', 'foodie'], education:['learn', 'education', 'studytips'], beauty:['beauty', 'skincare', 'makeup'], podcast:['podcast', 'podcastclips', 'interview'], realestate:['realestate', 'property', 'home']};
/** Title, caption and hashtags from the words in the video. Nothing is invented. */
export function postKit(project) {
  const studio = studioOf(project), text = wordsOf(project).map(word => word.text).join(' ').trim();
  const sentences = text.match(/[^.!?।]+[.!?।]?/g)?.map(item => item.trim()).filter(Boolean) || [], first = sentences[0] || project.name || 'My video';
  const opening = first.replace(/[.!।]+$/, '').split(/\s+/), keyAt = opening.slice(0, 14).findLastIndex(word => bare(word).length > 3 && !stop.has(bare(word).toLowerCase()));
  const short = (opening.length <= 14 ? opening : opening.slice(0, Math.max(5, keyAt + 1))).join(' '), cta = sentences.find((item, i) => i && ctaWords.test(item));
  const body = sentences.slice(0, 3).join(' '), tags = [...new Set([...keywords(wordsOf(project), 6).filter(key => !/['’]/.test(key.key)).map(key => key.key.replace(/[^\p{L}\p{N}]/gu, '')).filter(tag => tag.length > 2 && !/^\d+$/.test(tag)), ...(nicheTags[studio.niche] || [])])].slice(0, 8);
  return {title:titleCase(short), caption:[titleCase(body.slice(0, 300)), cta && !body.includes(cta) ? cta : ''].filter(Boolean).join('\n\n'), hashtags:tags.map(tag => '#' + tag).join(' '), ...studio.postEdits};
}
/** Three good cover moments: after the hook lands, the first card once it is fully in, and near the end. */
export function coverTimes(project) {
  const studio = studioOf(project), end = projectEnd(project), first = studio.hook.id ? Math.min(1.2, end / 2) : Math.min(.6, end / 2);
  const card = studio.lines.find((line, i) => i && line.framing === 'F') || studio.lines[Math.floor(studio.lines.length / 2)];
  return [first, card ? card.start + card.length * .8 : end / 2, Math.max(0, end - Math.min(1.5, end / 4))].map(round);
}

// ---------- What Claude sees ----------
export function studioSummary(project) {
  const studio = studioOf(project);
  return {name:project.name, ratio:project.ratio, duration:round(projectEnd(project)), step:studio.step, done:studio.done, niche:studio.niche, level:studio.level, look:looks[studio.look]?.name, accent:studio.accent, colour:studio.colour,
    hook:{id:studio.hook.id, name:hookById(studio.hook.id)?.name || '', style:studio.hook.style, text:studio.hook.text}, captions:studio.captions, zoom:studio.zoom, zooms:studio.zooms.length,
    sounds:{plan:studio.sfx.amount, count:(project.sounds || []).filter(cue => !cue.music).length, music:musicCue(project)?.assetName || null}, reference:studio.reference && {name:studio.reference.name, pace:studio.reference.pace, cutsPerMinute:studio.reference.cutsPerMinute, look:studio.reference.look},
    lines:studio.lines.map((line, i) => ({line:i + 1, start:line.start, length:line.length, title:line.title, says:lineText(project, line), framing:line.framing, recommended:line.pick, why:line.why, camera:line.camera, card:line.card, ...(line.note ? {note:line.note} : {})})),
    notes:studio.notes.map(note => ({at:note.time, text:note.text})), messages:studio.messages};
}
