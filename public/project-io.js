// Project backup files, brand kit and the scripting API surface.
export const projectFormat = 'style-my-video-project';
export const projectVersion = 1;
const ratios = ['16:9', '9:16', '1:1'];
const finite = value => typeof value === 'number' && Number.isFinite(value);

export function exportProject(project, {brand} = {}) {
  return JSON.stringify({format: projectFormat, version: projectVersion, savedAt: new Date().toISOString(), project, brand: brand || project.brand || null}, null, 2);
}

function timed(list, name) {
  if (list === undefined) return [];
  if (!Array.isArray(list)) throw new Error(`"${name}" must be a list.`);
  return list.filter(item => item && typeof item === 'object').map((item, index) => {
    if (!finite(item.start) || !finite(item.length) || item.start < 0 || item.length <= 0) throw new Error(`${name} item ${index + 1} has an invalid start or length.`);
    return {...item, id: typeof item.id === 'string' && item.id ? item.id : globalThis.crypto?.randomUUID?.() ?? String(Math.random()).slice(2)};
  });
}

// Accepts a backup file (or a bare project object) and returns a clean project. Throws with a readable message.
export function parseProject(input) {
  let data = input;
  if (typeof input === 'string') {
    try { data = JSON.parse(input); } catch { throw new Error('This file is not valid JSON.'); }
  }
  if (!data || typeof data !== 'object') throw new Error('This file does not contain a project.');
  if (data.format && data.format !== projectFormat) throw new Error('This is not a Style My Video project file.');
  if (data.version > projectVersion) throw new Error('This project was saved by a newer version of Style My Video.');
  const source = data.project ?? data;
  if (!source || typeof source !== 'object' || !Array.isArray(source.clips)) throw new Error('The project has no clip list.');
  const project = {
    ...source,
    name: String(source.name || 'Imported project').slice(0, 120),
    ratio: ratios.includes(source.ratio) ? source.ratio : '9:16',
    clips: timed(source.clips, 'Clip').map(clip => ({...clip, offset: finite(clip.offset) && clip.offset >= 0 ? clip.offset : 0})),
    titles: timed(source.titles, 'Title'),
    sounds: timed(source.sounds, 'Sound'),
    layers: timed(source.layers, 'Layer'),
  };
  // Clips sit on one magnetic track: keep them in order without overlaps.
  project.clips.sort((a, b) => a.start - b.start);
  let cursor = 0;
  for (const clip of project.clips) { clip.start = Math.max(cursor, clip.start); cursor = clip.start + clip.length; }
  if (data.brand && !project.brand) project.brand = data.brand;
  return project;
}

// Assets a project needs that are not available here.
export function missingAssets(project, available) {
  const ids = new Set();
  for (const item of [...project.clips, ...project.sounds, ...project.layers]) {
    for (const key of ['asset', 'logo', 'avatar', 'frameBackground']) if (typeof item[key] === 'string' && item[key] && !available.has(item[key])) ids.add(item[key]);
  }
  return [...ids];
}

export const defaultBrand = Object.freeze({handle: '', displayName: '', primary: '#ffffff', accent: '#ffd84a', font: '', logo: ''});

// Applies a brand kit to captions, text layers, cards and outros. Returns the number of things changed.
export function applyBrand(project, brand) {
  const b = {...defaultBrand, ...brand};
  let changed = 0;
  const handle = b.handle ? (b.handle.startsWith('@') ? b.handle : '@' + b.handle) : '';
  if (project.captionKit) {
    project.captionKit = {...project.captionKit, accentColor: b.accent, decorationColor: b.accent, ...(b.font ? {font: b.font} : {})};
    changed++;
  }
  for (const layer of project.layers || []) {
    if (layer.type === 'outro') { if (handle) layer.handle = handle; if (b.logo) layer.logo = b.logo; layer.colors = [b.accent, b.primary || '#ffffff']; changed++; }
    else if (layer.type === 'card') { if (handle) layer.handle = handle; if (b.displayName) layer.displayName = b.displayName; layer.accent = b.accent; if (b.logo) layer.avatar = b.logo; changed++; }
    else if (layer.type === 'text' && layer.style) { layer.style = {...layer.style, accentColor: b.accent, ...(b.font ? {font: b.font} : {})}; changed++; }
    else if (layer.type === 'hud' || layer.type === 'list') { layer.color = b.accent; changed++; }
  }
  if (project.layout && project.layout.type !== 'none') { project.layout = {...project.layout, editTabColor: b.accent}; changed++; }
  project.brand = b;
  return changed;
}
