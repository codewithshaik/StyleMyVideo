// Builds a static copy of the editor into dist/ for hosts like Vercel, Netlify or Cloudflare Pages.
// Server-only features (local transcription, AI generation) are switched off in this build.
import {build} from 'esbuild';
import {cp, mkdir, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const out = fileURLToPath(new URL('./dist/', import.meta.url));
await rm(out, {recursive: true, force: true});
await mkdir(out + 'vendor', {recursive: true});
await cp(fileURLToPath(new URL('./public/', import.meta.url)), out, {recursive: true});
for (const name of ['elah-engine', 'deliver-engine', 'render-engine']) {
  await build({entryPoints: [fileURLToPath(new URL(`./public/${name}-entry.js`, import.meta.url))], outfile: `${out}vendor/${name}.js`, bundle: true, format: 'esm', platform: 'browser', target: 'es2022', minify: true});
}
for (const name of ['widget', 'project-widget', 'studio-widget', 'host']) await build({entryPoints:[fileURLToPath(new URL(`./mcp/${name}.js`,import.meta.url))],outfile:`${out}mcp-${name}.js`,bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true});
await mkdir(out + 'api', {recursive: true});
await writeFile(out + 'api/config', JSON.stringify({static: true, configured: false, localReady: false}));

// One base URL for canonical links, Open Graph, robots.txt and the sitemap.
const config = JSON.parse(await readFile(new URL('./site.config.json', import.meta.url), 'utf8'));
const siteUrl = (process.env.SITE_URL || config.siteUrl).replace(/\/+$/, '');
const buildDate = new Date().toISOString().slice(0, 10);
async function replaceIn(dir) {
  for (const entry of await readdir(dir, {withFileTypes: true})) {
    if (entry.isDirectory()) { if (entry.name !== 'vendor' && entry.name !== 'fonts' && entry.name !== 'vision') await replaceIn(dir + entry.name + '/'); continue; }
    if (!/\.(html|xml|txt|webmanifest)$/.test(entry.name)) continue;
    const text = await readFile(dir + entry.name, 'utf8');
    if (text.includes('%SITE_URL%') || text.includes('%BUILD_DATE%')) await writeFile(dir + entry.name, text.replaceAll('%SITE_URL%', siteUrl).replaceAll('%BUILD_DATE%', buildDate));
  }
}
await replaceIn(out);
console.log('Site URL: ' + siteUrl);
console.log('Static editor built in dist/');
