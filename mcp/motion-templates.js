import {readFileSync, existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

// Motion-engine templates the MCP studio offers (each one a preset + its skill, style sheet, references and asset library).
// Source of truth: motion-engine/templates/<id>/template.json. This copy is kept identical by tests/motion-templates.test.mjs,
// so the hosted MCP (which bundles mcp/ but not motion-engine/) can list them.
export const motionTemplates = [
 {
  "id": "studio-kinetic",
  "name": "Studio Kinetic",
  "preset": "studio-kinetic",
  "summary": "Creator-reel look: a glowing 3D hook title, then the cut-out speaker on a designed stage with a light line over a heavy glowing word behind the head, full-screen inserts, picture cards and graphic sections, joined by duotone drains, halftone bursts and pixel dissolves, ending on a bracketed word.",
  "needs": "video (talking head); optional photos for inserts and cards, optional music bed",
  "aspectRatios": [
   "9x16"
  ],
  "skill": "motion-engine/templates/studio-kinetic/SKILL.md",
  "styleSheet": "motion-engine/templates/studio-kinetic/style-sheet.md",
  "assets": "motion-engine/templates/studio-kinetic/assets.json",
  "promptWords": [
   "studio kinetic",
   "on a stage",
   "designed stage",
   "spotlight stage",
   "glowing words",
   "glow words",
   "creator studio"
  ],
  "themes": [
   {
    "id": "neon-blue",
    "name": "Neon blue",
    "reference": "motion-engine/templates/studio-kinetic/references/neon-blue.md",
    "description": "Black studio, spotlight cone, blue glass card behind the speaker, glowing extruded blue word, select-box lines, cyan duotone drain, space insert, social cards, bracketed end word.",
    "swatches": [
     "#04060c",
     "#1e6bff",
     "#36c6ff",
     "#ffffff"
    ],
    "layouts": [
     "studioA",
     "insert",
     "studioB",
     "studioA"
    ],
    "promptWords": [
     "blue",
     "neon",
     "dark",
     "black"
    ]
   },
   {
    "id": "studio-red",
    "name": "Studio red",
    "reference": "motion-engine/templates/studio-kinetic/references/studio-red.md",
    "description": "Seamless white studio, italic small line over a big red italic word, red pixel blocks, picture card with a halftone burst, social cards, light-streak transition, phone frame over an insert with stickers.",
    "swatches": [
     "#f2eff0",
     "#d3122c",
     "#ff4d5e",
     "#8c1020"
    ],
    "layouts": [
     "studioA",
     "pip",
     "studioB",
     "phone"
    ],
    "promptWords": [
     "red",
     "white",
     "light",
     "bright"
    ]
   },
   {
    "id": "burgundy",
    "name": "Burgundy",
    "reference": "motion-engine/templates/studio-kinetic/references/burgundy.md",
    "description": "Maroon spotlight stage, dot-leader line over a cream word, arc text around the speaker, sparkles and blob outlines, boxed-word section with loading and waveform pills, poster collage with orange labels and drop-in sunglasses.",
    "swatches": [
     "#2a030c",
     "#6a0d22",
     "#f7ebdd",
     "#ff2fb4"
    ],
    "layouts": [
     "studioA",
     "boxed",
     "poster",
     "studioB"
    ],
    "promptWords": [
     "burgundy",
     "maroon",
     "wine",
     "pink",
     "magenta"
    ]
   }
  ],
  "params": {
   "theme": "neon-blue | studio-red | burgundy",
   "hook": "true: glowing 3D title over the first hookSec seconds",
   "hookSec": 0.55,
   "hookLines": "optional [line1, line2] for the hook title (default: the first phrase)",
   "sectionSec": 2.2,
   "wordsPerPhrase": 4,
   "outroSec": 1.0,
   "endWord": "optional end-card word (default: the last phrase's keyword)",
   "endSmall": "small word above the end word (default To)",
   "hx": 0.5,
   "hy": 0.42,
   "hh": 0.075,
   "sfx": true
  }
 }
];

const lower = text => String(text || '').toLowerCase();

export const findMotionTemplate = id => motionTemplates.find(item => item.id === id || item.preset === id);

// The template a prompt names, and its theme: {template, theme} or null.
export function templateFromPrompt(text) {
  const t = lower(text);
  const template = motionTemplates.find(item => item.promptWords.some(word => t.includes(word)));
  if (!template) return null;
  const theme = template.themes.find(item => item.promptWords.some(word => new RegExp(`\\b${word}\\b`).test(t))) || template.themes[0];
  return {template:template.id, theme:theme.id};
}

// Engine preset and params for a template + theme (unknown theme → the template's first).
export function templateJob(id, theme, params = {}) {
  const template = findMotionTemplate(id);
  if (!template) throw new Error(`Unknown motion template "${id}". Known: ${motionTemplates.map(item => item.id).join(', ')}.`);
  const chosen = template.themes.find(item => item.id === theme) || template.themes[0];
  return {preset:template.preset, params:{...params, theme:chosen.id}, template:template.id, theme:chosen.id};
}

// What the studio and list_style_catalog show: no file paths beyond the repo-relative docs.
export const motionTemplateCatalog = motionTemplates.map(({id, name, summary, needs, aspectRatios, skill, styleSheet, assets, themes}) => ({
  id, name, summary, needs, aspectRatios, skill, styleSheet, assets,
  themes:themes.map(({id: themeId, name: themeName, description, swatches, reference}) => ({id:themeId, name:themeName, description, swatches, reference})),
}));

// The template's skill and instruction library (SKILL.md, style sheet, each reference breakdown, assets.json) where the repo is
// on disk (the local MCP); the hosted MCP returns the catalog entry and the repo paths.
export function motionTemplateDocs(id, theme) {
  const template = findMotionTemplate(id);
  if (!template) throw new Error(`Unknown motion template "${id}". Known: ${motionTemplates.map(item => item.id).join(', ')}.`);
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const read = rel => { const file = path.join(root, rel); return existsSync(file) ? readFileSync(file, 'utf8') : null; };
  const themes = theme ? template.themes.filter(item => item.id === theme) : template.themes;
  const assets = read(template.assets);
  return {template:motionTemplateCatalog.find(item => item.id === template.id), params:template.params,
    skill:read(template.skill), styleSheet:read(template.styleSheet), assets:assets ? JSON.parse(assets) : null,
    references:Object.fromEntries(themes.map(item => [item.id, read(item.reference)])),
    onDisk:Boolean(read(template.skill))};
}
