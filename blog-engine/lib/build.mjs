// Writes the blog into the output folder.
// static mode: only live posts, as finished pages (for Vercel, Cloudflare and other static hosts).
// dynamic mode: every approved post plus a manifest, so a server can hide posts until their time.
import { cp, mkdir, readFile, rm, writeFile, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPosts, isLive, isApproved, byNewest } from './site.mjs';
import { card, pickRelated, renderFeed, renderIndex, renderPost, sitemapEntries } from './render.mjs';
import { createHash } from 'node:crypto';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const exists = path => access(path).then(() => true, () => false);

async function assetVersion() {
  const hash = createHash('sha1');
  for (const name of ['blog.css', 'blog.js']) hash.update(await readFile(join(ENGINE, 'assets', name)));
  return hash.digest('hex').slice(0, 8);
}

async function copyContentAssets(config, out) {
  for (const folder of ['covers', 'media']) {
    const from = join(config.contentPath, folder);
    if (await exists(from)) await cp(from, join(out, folder), { recursive: true });
  }
  await mkdir(join(out, 'assets'), { recursive: true });
  await cp(join(ENGINE, 'assets'), join(out, 'assets'), { recursive: true });
}

async function markPngCovers(config, posts) {
  for (const post of posts) post.hasPngCover = await exists(join(config.contentPath, 'covers', `${post.slug}.png`));
}

// draftsPreview renders every post, drafts included, as noindex preview pages. Use it only on
// private preview deployments so drafts can be read in the real design before approval.
export async function build(config, { now = new Date(), previews = false, draftsPreview = false } = {}) {
  config.assetVersion = await assetVersion();
  const posts = (await loadPosts(config)).sort(byNewest);
  await markPngCovers(config, posts);
  const out = config.outPath;
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  await copyContentAssets(config, out);

  const dynamic = config.blog.mode === 'dynamic';
  const live = draftsPreview ? posts.filter(post => post.date) : posts.filter(post => isLive(post, now));
  const shipped = dynamic && !draftsPreview ? posts.filter(isApproved) : live;
  const relatedPool = dynamic ? shipped : live;

  if (dynamic) await mkdir(join(out, 'posts'), { recursive: true });
  for (const post of shipped) {
    const html = renderPost(config, post, pickRelated(post, relatedPool), { preview: draftsPreview });
    await writeFile(join(out, dynamic ? `posts/${post.slug}.html` : `${post.slug}.html`), html);
  }
  if (previews) {
    await mkdir(join(out, '_preview'), { recursive: true });
    for (const post of posts) await writeFile(join(out, '_preview', `${post.slug}.html`), renderPost(config, post, pickRelated(post, relatedPool), { preview: true }));
  }

  if (dynamic) {
    await writeFile(join(out, 'index.template.html'), renderIndex(config, shipped, { dynamic: true }));
    const manifest = {
      blogPath: config.blog.path, indexPath: config.blog.indexPath,
      posts: shipped.map(post => ({
        slug: post.slug, url: post.url, title: post.title, description: post.description, category: post.category,
        publishAt: post.date.toISOString(), updated: post.updated.toISOString(),
        file: `posts/${post.slug}.html`, card: card(config, post), featured: card(config, post, { featured: true }),
      })),
    };
    await writeFile(join(out, 'manifest.json'), JSON.stringify(manifest, null, 1));
  } else {
    await writeFile(join(out, 'index.html'), renderIndex(config, live, { noindex: draftsPreview }));
    await writeFile(join(out, 'feed.xml'), renderFeed(config, live));
    await writeFile(join(out, 'sitemap-entries.xml'), sitemapEntries(config, live));
  }
  return { posts, live, shipped };
}

// Adds the blog's URLs to an existing sitemap.xml in the built site, or writes one.
export async function mergeSitemap(config, sitemapPath, entries) {
  let xml = await readFile(sitemapPath, 'utf8').catch(() => '');
  const blogUrl = config.site.url + config.blog.path;
  if (!xml.includes('<urlset')) {
    xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n</urlset>\n';
  }
  // Drop blog entries from an earlier build, then add the current ones.
  xml = xml.replace(new RegExp(`\\s*<url>\\s*<loc>${blogUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^<]*</loc>[\\s\\S]*?</url>`, 'g'), '');
  xml = xml.replace("</urlset>", entries.trim() ? `${entries.replace(/\n+$/, "")}\n</urlset>` : "</urlset>");
  await writeFile(sitemapPath, xml);
}
