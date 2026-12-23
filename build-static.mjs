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

// Blog: renders approved posts whose publish time has passed into dist/blog and adds them to the sitemap.
// Scheduled posts appear on the first build after their time (see .github/workflows/blog-publish.yml).
{
  const {loadConfig} = await import('./blog-engine/lib/site.mjs');
  const {build: buildBlog, mergeSitemap} = await import('./blog-engine/lib/build.mjs');
  const {sitemapEntries} = await import('./blog-engine/lib/render.mjs');
  process.env.SITE_URL ||= siteUrl;
  const blogConfig = await loadConfig(fileURLToPath(new URL('./blog.config.json', import.meta.url)));
  // Private Vercel preview deployments also show drafts (marked noindex) so they can be read before approval.
  const draftsPreview = process.env.VERCEL_ENV === 'preview' || process.env.BLOG_PREVIEW_DRAFTS === '1';
  const blog = await buildBlog(blogConfig, {draftsPreview});
  if (!draftsPreview) await mergeSitemap(blogConfig, out + 'sitemap.xml', sitemapEntries(blogConfig, blog.live));
  console.log(`Blog: ${blog.live.length} ${draftsPreview ? 'post(s) in drafts preview' : 'published post(s)'}.`);
}
console.log('Site URL: ' + siteUrl);
console.log('Static editor built in dist/');
