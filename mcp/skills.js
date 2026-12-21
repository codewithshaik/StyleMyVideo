// Every effect, motion graphic, subtitle style, template, transition, look, grade, graphic, sound and
// person effect as a slash skill: "/glass-graph", "/effect-orbit", "/caption-neon". The studio's "/" menu
// and the list_skills / apply_skill tools read this one list, so anything you can pick in the UI Claude can
// apply by name, and the other way round.
// Two kinds:
//  - editor skills run an existing project tool (effect_orbit, motion_slam ...) and show in the editor preview;
//  - engine skills (the one-prompt effects from engine-effects.json) are added to project.effectSkills at a
//    time and rendered by the motion engine (render_with_motion_engine), each with its own sound hits.
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
export const engineEffects = require('./engine-effects.json');
const groupNames = {camera:'Camera & motion', composite:'Compositing & 3D', type:'Typography & social', skill:'One-prompt skills', transition:'Transitions', grade:'Film grades'};

/** Editor families: tool-name prefix → group label. */
const editorFamilies = [['effect_', 'Clip effects'], ['motion_', 'Motion graphics'], ['caption_', 'Subtitle styles'], ['template_', 'Templates'],
  ['transition_', 'Transitions'], ['look_', 'Looks'], ['graphic_', 'Graphics'], ['person_', 'Person & tracking'], ['sfx_', 'Sound effects']];

const words = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Build the catalog from the registered editor aliases ([name, title, description]) and the engine effects. */
export function buildSkillCatalog(aliases = []) {
  const editor = [];
  for (const [name, title, description] of aliases) {
    const family = editorFamilies.find(([prefix]) => name.startsWith(prefix));
    if (!family) continue;
    editor.push({slash:'/' + name.replace(/_/g, '-'), id:name, label:title.replace(/ (effect|motion graphic|subtitle style|template|transition|look|graphic|sound cue)$/i, ''),
      group:family[1], runs:'editor', tool:name, desc:String(description).split('. ')[0]});
  }
  // engine film grades are the editor's grade_ tools already (the engine renders the same looks), so they are not listed twice
  const engine = engineEffects.filter(item => item.group !== 'grade').map(item => ({slash:item.slash, id:item.id, label:item.label, group:groupNames[item.group] || item.group,
    runs:'engine', tool:'skill_' + item.id.replace(/[^a-z0-9]+/g, '_'), desc:item.desc, duration:item.duration, needsSubject:item.needsSubject, params:item.params,
    sounds:item.hits.map(hit => `${hit.role} at ${hit.at}s (${hit.event})`)}));
  return [...engine, ...editor];
}

/** Find a skill by "/slash", id, tool name or label; exact first, then every word of the query. */
export function findSkill(catalog, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return null;
  const bare = q.replace(/^\//, '');
  const exact = catalog.find(item => item.slash === '/' + bare || item.id === bare || item.tool === bare || item.slash === '/' + bare.replace(/_/g, '-') || words(item.label) === words(bare));
  if (exact) return exact;
  const want = words(bare).split(' ');
  return catalog.find(item => want.every(word => words(`${item.slash} ${item.label}`).includes(word))) || null;
}

export function searchSkills(catalog, {query, group, runs} = {}) {
  const want = words(query).split(' ').filter(Boolean);
  return catalog.filter(item => (!group || item.group.toLowerCase().includes(String(group).toLowerCase())) && (!runs || item.runs === runs)
    && want.every(word => words(`${item.slash} ${item.label} ${item.desc} ${item.group}`).includes(word)));
}

const round = value => Math.round(value * 1000) / 1000;
/** Add an engine skill to the project at a time. Its sound hits go with it, so QA can check sync and the engine plays them. */
export function addEngineSkill(project, skill, {at = 0, duration, params} = {}) {
  const def = engineEffects.find(item => item.id === skill.id);
  const length = duration ?? def.duration;
  const entry = {id:globalThis.crypto?.randomUUID?.() ?? String(Math.random()).slice(2), effect:def.id, at:round(at), duration:round(length),
    ...(params && Object.keys(params).length ? {params} : {}), hits:def.hits.filter(hit => hit.at <= length)};
  project.effectSkills = [...(project.effectSkills || []).filter(item => !(item.effect === def.id && Math.abs(item.at - entry.at) < 1e-3)), entry].sort((a, b) => a.at - b.at);
  const n = entry.hits.length;
  return `Added ${skill.slash} at ${entry.at}s for ${entry.duration}s (${n ? `${n} sound${n === 1 ? '' : 's'}, each on its own frame` : 'no sounds of its own'}). The motion engine renders it: render_with_motion_engine.`;
}
export function removeEngineSkill(project, id) {
  const before = (project.effectSkills || []).length;
  project.effectSkills = (project.effectSkills || []).filter(item => item.id !== id && item.effect !== id);
  return `${before - project.effectSkills.length} effect skill${before - project.effectSkills.length === 1 ? '' : 's'} removed.`;
}
