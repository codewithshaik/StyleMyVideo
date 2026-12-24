// Loads blog.config.json and the Markdown posts under the content folder.
import { readFile, readdir, stat } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import { parseFrontMatter } from './frontmatter.mjs';
import { wordCount } from './markdown.mjs';

export const STATUSES = ['idea', 'draft', 'review', 'scheduled', 'published'];

const DEFAULT_THEME = {
  mode: 'dark', bg: '#07080c', surface: '#11131a', surface2: '#181b24', border: 'rgba(255,255,255,0.10)',
  text: '#f3f5fb', muted: '#a3abc2', accent: '#7c5cff', accent2: '#21d4fd', accentInk: '#ffffff',
  fontDisplay: "'Inter', system-ui, sans-serif", fontBody: "'Inter', system-ui, sans-serif",
  fontMono: "ui-monospace, 'JetBrains Mono', monospace", radius: '18px', fontsCss: '',
};

export async function loadConfig(configPath) {
  const file = resolve(configPath);
  const raw = JSON.parse(await readFile(file, 'utf8'));
  const root = dirname(file);
  const siteUrl = String(process.env.SITE_URL || raw.site?.url || '').replace(/\/+$/, '');
  if (!/^https:\/\//.test(siteUrl)) throw new Error('blog.config.json needs site.url starting with https://');
  const blogPath = (raw.blog?.path || '/blog').replace(/\/+$/, '');
  return {
    ...raw,
    root,
    site: { locale: 'en_US', language: 'en', ...raw.site, url: siteUrl },
    blog: {
      title: 'Blog', description: '', mode: 'static', postsPerPage: 9, indexPath: blogPath,
      contentDir: 'content/blog', outDir: 'dist/blog', authors: {}, categories: [],
      ...raw.blog, path: blogPath,
    },
    theme: { ...DEFAULT_THEME, ...raw.theme },
    nav: raw.nav || [],
    cta: raw.cta || null,
    internalLinks: raw.internalLinks || [],
    knownPaths: raw.knownPaths || [],
    review: { minWords: 900, maxWords: 2600, minInternalLinks: 3, bannedPhrases: [], ...raw.review },
    contentPath: join(root, raw.blog?.contentDir || 'content/blog'),
    outPath: join(root, raw.blog?.outDir || 'dist/blog'),
  };
}

export function parseDate(value) {
  if (!value) return null;
  const text = String(value);
  // A bare date publishes at 00:00 UTC that day.
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T00:00:00Z` : text);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function loadPosts(config) {
  let names = [];
  try { names = await readdir(config.contentPath); } catch { return []; }
  const posts = [];
  for (const name of names.filter(file => file.endsWith('.md') && !file.startsWith('_')).sort()) {
    const file = join(config.contentPath, name);
    const source = await readFile(file, 'utf8');
    const { data, body } = parseFrontMatter(source);
    const slug = String(data.slug || name.replace(/\.md$/, ''));
    const status = STATUSES.includes(data.status) ? data.status : 'draft';
    const date = parseDate(data.date);
    const updated = parseDate(data.updated) || date;
    const authorKey = data.author || Object.keys(config.blog.authors)[0] || 'editorial';
    const author = config.blog.authors[authorKey] || { name: String(authorKey), role: '' };
    const words = wordCount(body);
    posts.push({
      file, slug, data, body, status, date, updated, author, authorKey, words,
      readMinutes: Math.max(1, Math.round(words / 230)),
      title: String(data.title || slug),
      description: String(data.description || ''),
      category: String(data.category || config.blog.categories[0] || 'Guides'),
      tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
      keywords: Array.isArray(data.keywords) ? data.keywords.map(String) : [],
      primaryKeyword: String(data.primaryKeyword || ''),
      url: `${config.blog.path}/${slug}`,
      mtime: (await stat(file)).mtime,
    });
  }
  return posts;
}

// A post goes out only once a person has approved it and its publish time has passed.
export function isLive(post, now = new Date()) {
  return (post.status === 'published' || post.status === 'scheduled')
    && Boolean(post.data.reviewedBy) && post.date instanceof Date && post.date <= now;
}

// Approved posts that are queued with a time, whether or not that time has come.
export function isApproved(post) {
  return (post.status === 'published' || post.status === 'scheduled') && Boolean(post.data.reviewedBy) && post.date instanceof Date;
}

export function byNewest(a, b) {
  return (b.date?.getTime() || 0) - (a.date?.getTime() || 0) || a.slug.localeCompare(b.slug);
}
