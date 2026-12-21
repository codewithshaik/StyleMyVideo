// Local-only studio services: save finished videos to a real folder and keep the studio linked to Claude.
import {createWriteStream} from 'node:fs';
import {access, mkdir, rename, rm} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {pipeline} from 'node:stream/promises';
import {studioLink} from './mcp/studio-link.js';

const fail = (status, message) => Object.assign(new Error(message), {status});
export const outputFolder = () => process.env.STYLE_MY_VIDEO_OUTPUT || join(homedir(), 'Movies', 'Style My Video');
export const safeName = name => (String(name || '').normalize('NFC').replace(/[^\p{L}\p{N}._ -]+/gu, '-').replace(/^[.\s-]+|[.\s-]+$/g, '').slice(0, 90) || 'video');

async function freePath(folder, name, extension) {
  for (let n = 1; ; n++) { const path = join(folder, `${name}${n > 1 ? ' ' + n : ''}.${extension}`); if (!await access(path).then(() => true, () => false)) return path; }
}
/** Handle /api/studio/*. Returns false when the path is not ours. */
export async function handleStudio(req, res, {pathname, searchParams, origin, json}) {
  if (!pathname.startsWith('/api/studio/')) return false;
  if (req.method !== 'POST' || req.headers.origin !== origin) throw fail(403, 'Request must originate from Style My Video.');
  if (pathname === '/api/studio/sync') {
    if (!req.headers['content-type']?.startsWith('application/json')) throw fail(415, 'Send JSON.');
    const chunks = []; let size = 0;
    for await (const chunk of req) { size += chunk.length; if (size > 2_000_000) throw fail(413, 'The studio state is too large.'); chunks.push(chunk); }
    let body; try { body = JSON.parse(Buffer.concat(chunks).toString()); } catch { throw fail(400, 'Invalid studio state.'); }
    json(res, 200, studioLink.sync(body)); return true;
  }
  if (pathname === '/api/studio/save') {
    const extension = searchParams.get('type') === 'jpg' ? 'jpg' : 'mp4', folder = outputFolder();
    if (req.headers['content-type'] !== 'application/octet-stream') throw fail(415, 'Send the video bytes.');
    await mkdir(folder, {recursive:true});
    const path = await freePath(folder, safeName(searchParams.get('name')), extension), part = path + '.part';
    try { await pipeline(req, createWriteStream(part, {flags:'wx'})); await rename(part, path); }
    catch (error) { await rm(part, {force:true}); throw error; }
    json(res, 200, {path}); return true;
  }
  throw fail(404, 'Unknown studio request.');
}

/** One HTTP byte range as {start,end}. undefined: send the whole file. null: the range cannot be met. */
export function byteRange(header, size) {
  const match = header?.match(/^bytes=(\d*)-(\d*)$/); if (!match || !match[1] && !match[2]) return undefined;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2])), end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start >= size || end < start ? null : {start, end};
}

/** MCP clients send no Origin. A browser does, and then it must be a page from this computer: other websites may not drive the open studio. */
export const trustedCaller = (header, site) => { if (!header) return true; try { const url = new URL(header); return ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || Boolean(site) && url.origin === new URL(site).origin; } catch { return false; } };
