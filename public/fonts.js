// Bundled open-licence fonts (SIL OFL 1.1, Permanent Marker under Apache 2.0) plus user-imported fonts.
// Fonts must be loaded before a frame is painted, or canvas text silently falls back to system-ui.

export const fontCatalog = [
  {id:'inter', family:'Inter', role:'Grotesk', faces:[[400,'normal'],[600,'normal'],[800,'normal'],[900,'normal'],[400,'italic'],[800,'italic']]},
  {id:'space-grotesk', family:'Space Grotesk', role:'Grotesk', faces:[[500,'normal'],[700,'normal']]},
  {id:'anton', family:'Anton', role:'Condensed', faces:[[400,'normal']]},
  {id:'bebas-neue', family:'Bebas Neue', role:'Condensed', faces:[[400,'normal']]},
  {id:'oswald', family:'Oswald', role:'Condensed', faces:[[500,'normal'],[700,'normal']]},
  {id:'archivo-black', family:'Archivo Black', role:'Display', faces:[[400,'normal']]},
  {id:'instrument-serif', family:'Instrument Serif', role:'Serif', faces:[[400,'normal'],[400,'italic']]},
  {id:'playfair-display', family:'Playfair Display', role:'Serif', faces:[[700,'normal'],[400,'italic'],[700,'italic']]},
  {id:'dm-serif-display', family:'DM Serif Display', role:'Serif', faces:[[400,'normal'],[400,'italic']]},
  {id:'bricolage-grotesque', family:'Bricolage Grotesque', role:'Display', faces:[[600,'normal'],[800,'normal']]},
  {id:'plus-jakarta-sans', family:'Plus Jakarta Sans', role:'Grotesk', faces:[[400,'normal'],[500,'normal'],[700,'normal']]},
  {id:'jetbrains-mono', family:'JetBrains Mono', role:'Mono', faces:[[400,'normal'],[700,'normal']]},
  {id:'caveat-brush', family:'Caveat Brush', role:'Script', faces:[[400,'normal']]},
  {id:'permanent-marker', family:'Permanent Marker', role:'Script', faces:[[400,'normal']]},
];
const systemFallback = {Grotesk:'system-ui, sans-serif', Condensed:'"Arial Narrow", system-ui, sans-serif', Display:'system-ui, sans-serif',
  Serif:'Georgia, serif', Mono:'ui-monospace, monospace', Script:'cursive', User:'system-ui, sans-serif'};

const userFonts = new Map();
let bundledLoad;

export function fontFaceUrl(id, weight, style) {
  return `/fonts/${id}-${weight}-${style}.woff2`;
}

export function fontOptions() {
  return [...fontCatalog, ...userFonts.values()].map(font => [font.id, font.family + ' · ' + font.role]);
}

export function findFont(id) {
  return fontCatalog.find(font => font.id === id) || userFonts.get(id) || fontCatalog[0];
}

// Picks the closest available face so a request never falls back to a synthesized weight silently.
export function nearestFace(font, weight = 400, style = 'normal') {
  const faces = font.faces?.length ? font.faces : [[400,'normal']];
  const sameStyle = faces.filter(([, s]) => s === style);
  const pool = sameStyle.length ? sameStyle : faces;
  return pool.reduce((best, face) => Math.abs(face[0] - weight) < Math.abs(best[0] - weight) ? face : best, pool[0]);
}

// Builds a canvas font shorthand string for a font id.
export function fontString(id, size, weight = 400, style = 'normal') {
  const font = findFont(id);
  const [faceWeight, faceStyle] = nearestFace(font, weight, style);
  const px = Math.max(1, Math.round(size));
  return `${faceStyle === 'italic' ? 'italic ' : ''}${faceWeight} ${px}px "${font.family}", ${systemFallback[font.role] || systemFallback.User}`;
}

export function loadBundledFonts(fontSet = globalThis.document?.fonts, FontFaceClass = globalThis.FontFace) {
  if (!fontSet || !FontFaceClass) return Promise.resolve([]);
  bundledLoad ||= Promise.allSettled(fontCatalog.flatMap(font => font.faces.map(([weight, style]) => {
    const face = new FontFaceClass(font.family, `url(${fontFaceUrl(font.id, weight, style)}) format("woff2")`, {weight:String(weight), style, display:'block'});
    fontSet.add(face);
    return face.load();
  }))).then(results => results.filter(result => result.status === 'rejected').map(result => String(result.reason)));
  return bundledLoad;
}

export async function registerUserFont(name, buffer, fontSet = globalThis.document?.fonts, FontFaceClass = globalThis.FontFace) {
  const family = String(name || 'Custom font').replace(/\.(?:woff2?|ttf|otf)$/i, '').replace(/["\\]/g, '').trim().slice(0, 60) || 'Custom font';
  const id = 'user-' + family.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (FontFaceClass && fontSet) {
    const face = new FontFaceClass(family, buffer);
    await face.load();
    fontSet.add(face);
  }
  const font = {id, family, role:'User', faces:[[400,'normal']]};
  userFonts.set(id, font);
  return font;
}

export function userFontList() {
  return [...userFonts.values()];
}
