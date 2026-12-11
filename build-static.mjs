// Builds a static copy of the editor into dist/ for hosts like Vercel, Netlify or Cloudflare Pages.
// Server-only features (local transcription, AI generation) are switched off in this build.
import {build} from 'esbuild';
import {cp, mkdir, rm, writeFile} from 'node:fs/promises';

const out = new URL('./dist/', import.meta.url).pathname;
await rm(out, {recursive: true, force: true});
await mkdir(out + 'vendor', {recursive: true});
await cp(new URL('./public/', import.meta.url).pathname, out, {recursive: true});
for (const name of ['elah-engine', 'deliver-engine']) {
  await build({entryPoints: [new URL(`./public/${name}-entry.js`, import.meta.url).pathname], outfile: `${out}vendor/${name}.js`, bundle: true, format: 'esm', platform: 'browser', target: 'es2022', minify: true});
}
await writeFile(out + 'static-mode.json', JSON.stringify({static: true}));
console.log('Static editor built in dist/');
