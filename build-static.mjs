// Builds a static copy of the editor into dist/ for hosts like Vercel, Netlify or Cloudflare Pages.
// Server-only features (local transcription, AI generation) are switched off in this build.
import {build} from 'esbuild';
import {cp, mkdir, readFile, readdir, rm, writeFile} from 'node:fs/promises';

const out = new URL('./dist/', import.meta.url).pathname;
await rm(out, {recursive: true, force: true});
await mkdir(out + 'vendor', {recursive: true});
await cp(new URL('./public/', import.meta.url).pathname, out, {recursive: true});
for (const name of ['elah-engine', 'deliver-engine']) {
  await build({entryPoints: [new URL(`./public/${name}-entry.js`, import.meta.url).pathname], outfile: `${out}vendor/${name}.js`, bundle: true, format: 'esm', platform: 'browser', target: 'es2022', minify: true});
}
await mkdir(out + 'api', {recursive: true});
await writeFile(out + 'api/config', JSON.stringify({static: true, configured: false, localReady: false}));

// One base URL for canonical links, Open Graph, robots.txt and the sitemap.
const config = JSON.parse(await readFile(new URL('./site.config.json', import.meta.url), 'utf8'));
const vercelDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const siteUrl = (process.env.SITE_URL || (vercelDomain ? `https://${vercelDomain}` : config.siteUrl)).replace(/\/+$/, '');
const buildDate = new Date().toISOString().slice(0, 10);
for (const name of await readdir(out)) {
  if (!/\.(html|xml|txt|webmanifest)$/.test(name)) continue;
  const text = await readFile(out + name, 'utf8');
  if (text.includes('%SITE_URL%') || text.includes('%BUILD_DATE%')) await writeFile(out + name, text.replaceAll('%SITE_URL%', siteUrl).replaceAll('%BUILD_DATE%', buildDate));
}
console.log('Site URL: ' + siteUrl);
console.log('Static editor built in dist/');
