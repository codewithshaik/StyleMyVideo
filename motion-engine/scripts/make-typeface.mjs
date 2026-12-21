#!/usr/bin/env node
// TTF -> three.js typeface JSON (same conversion as three's TTFLoader, which imports opentype from a CDN and can't be bundled).
// Usage: node scripts/make-typeface.mjs src/fonts/Anton-Regular.ttf src/fonts/anton.typeface.json
import {readFileSync, writeFileSync} from 'node:fs';
import opentype from 'opentype.js';

const [src, out] = process.argv.slice(2);
const buf = readFileSync(src);
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const round = Math.round, scale = 100000 / ((font.unitsPerEm || 2048) * 72);
const glyphs = {};
for (let i = 0; i < font.glyphs.length; i++) {
  const g = font.glyphs.get(i);
  const codes = g.unicodes?.length ? g.unicodes : g.unicode !== undefined ? [g.unicode] : [];
  if (!codes.length || codes[0] > 0x24f) continue; // Latin + Latin Extended is enough for captions
  let o = '';
  for (const c of g.path.commands) {
    const t = c.type === 'C' ? 'b' : c.type.toLowerCase();
    o += t + ' ';
    if (c.x !== undefined) o += `${round(c.x * scale)} ${round(c.y * scale)} `;
    if (c.x1 !== undefined) o += `${round(c.x1 * scale)} ${round(c.y1 * scale)} `;
    if (c.x2 !== undefined) o += `${round(c.x2 * scale)} ${round(c.y2 * scale)} `;
  }
  const token = {ha: round(g.advanceWidth * scale), x_min: round((g.xMin ?? 0) * scale), x_max: round((g.xMax ?? 0) * scale), o};
  for (const u of codes) glyphs[String.fromCodePoint(u)] = token;
}
writeFileSync(out, JSON.stringify({glyphs, familyName: font.getEnglishName('fullName'),
  ascender: round(font.ascender * scale), descender: round(font.descender * scale),
  underlinePosition: font.tables.post.underlinePosition, underlineThickness: font.tables.post.underlineThickness,
  boundingBox: {xMin: font.tables.head.xMin, xMax: font.tables.head.xMax, yMin: font.tables.head.yMin, yMax: font.tables.head.yMax},
  resolution: 1000, original_font_information: {license: 'SIL Open Font License 1.1 (see OFL-Anton.txt)'}}));
console.log(`${Object.keys(glyphs).length} glyphs -> ${out}`);
