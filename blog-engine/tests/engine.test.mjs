import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseFrontMatter, stringifyFrontMatter } from '../lib/frontmatter.mjs';
import { renderMarkdown } from '../lib/markdown.mjs';
import { loadConfig, loadPosts, isLive } from '../lib/site.mjs';
import { build, mergeSitemap } from '../lib/build.mjs';
import { reviewPost } from '../lib/review.mjs';
import { pickRelated, sitemapEntries } from '../lib/render.mjs';
import { coverSvg } from '../lib/cover.mjs';
import { research, classifyIntent } from '../lib/research.mjs';

const post = (fields, body = 'Intro about captions.\n\n## One\n\nText.\n') => stringifyFrontMatter(fields, body);

async function site(mode = 'static') {
  const root = await mkdtemp(join(tmpdir(), 'blog-'));
  await mkdir(join(root, 'content/blog'), { recursive: true });
  await writeFile(join(root, 'blog.config.json'), JSON.stringify({
    site: { name: 'Demo', url: 'https://demo.example' }, blog: { mode, title: 'Blog', description: 'Demo blog', categories: ['Guides'] },
    cta: { title: 'Try it', text: 'Free', label: 'Start', href: '/' }, knownPaths: ['/'],
  }));
  const write = (name, fields, body) => writeFile(join(root, 'content/blog', name), post(fields, body));
  await write('live-one.md', { title: 'Live one', description: 'd', status: 'published', date: '2026-01-01', reviewedBy: 'Shaik', category: 'Guides' });
  await write('future.md', { title: 'Future', description: 'd', status: 'scheduled', date: '2999-01-01T09:00:00Z', reviewedBy: 'Shaik' });
  await write('unapproved.md', { title: 'Unapproved', description: 'd', status: 'scheduled', date: '2026-01-02' });
  await write('draft.md', { title: 'Draft', description: 'd', status: 'draft', date: '2026-01-03' });
  return { root, config: await loadConfig(join(root, 'blog.config.json')) };
}

test('front matter round trip keeps lists, quotes and dates', () => {
  const text = stringifyFrontMatter({ title: 'A: B', tags: ['x y', 'z'], date: '2027-01-06T09:00:00+05:30', n: 3 }, 'Body\n');
  const { data, body } = parseFrontMatter(text);
  assert.equal(data.title, 'A: B');
  assert.deepEqual(data.tags, ['x y', 'z']);
  assert.equal(data.date, '2027-01-06T09:00:00+05:30');
  assert.equal(body, 'Body\n');
});

test('markdown escapes HTML, blocks unsafe links and collects FAQs', () => {
  const ctx = {};
  const html = renderMarkdown('<script>x</script> [bad](javascript:alert(1))\n\n## FAQ\n\n### Is it free?\n\nYes, to start.\n', ctx);
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('href="#"'));
  assert.deepEqual(ctx.faqs, [{ q: 'Is it free?', a: ['Yes, to start.'] }]);
});

test('only approved posts whose time has come are live', async () => {
  const { config } = await site();
  const live = (await loadPosts(config)).filter(item => isLive(item)).map(item => item.slug);
  assert.deepEqual(live, ['live-one']);
});

test('static build writes only live posts and a feed', async () => {
  const { config } = await site();
  await build(config);
  const files = await readdir(config.outPath);
  assert.ok(files.includes('live-one.html'));
  assert.ok(!files.includes('future.html') && !files.includes('draft.html') && !files.includes('unapproved.html'));
  const index = await readFile(join(config.outPath, 'index.html'), 'utf8');
  assert.ok(index.includes('Live one') && !index.includes('Future'));
  assert.ok((await readFile(join(config.outPath, 'feed.xml'), 'utf8')).includes('https://demo.example/blog/live-one'));
});

test('dynamic build ships approved future posts in the manifest, never drafts', async () => {
  const { config } = await site('dynamic');
  await build(config);
  const manifest = JSON.parse(await readFile(join(config.outPath, 'manifest.json'), 'utf8'));
  assert.deepEqual(manifest.posts.map(item => item.slug).sort(), ['future', 'live-one']);
  assert.ok((await readFile(join(config.outPath, 'index.template.html'), 'utf8')).includes('<!--BLOG:CARDS-->'));
});

test('related posts never point at later posts', async () => {
  const { config } = await site();
  const posts = await loadPosts(config);
  const live = posts.find(item => item.slug === 'live-one');
  const future = posts.find(item => item.slug === 'future');
  assert.deepEqual(pickRelated(live, posts.filter(item => item.reviewedBy !== undefined)), []);
  assert.deepEqual(pickRelated(future, [live, future]).map(item => item.slug), ['live-one']);
});

test('review blocks open fact checks, banned claims and unapproved scheduling', async () => {
  const { config, root } = await site();
  await writeFile(join(root, 'content/blog/claims.md'), post({ title: 'Claims', description: 'd', status: 'scheduled', date: '2026-02-01' },
    'Results are guaranteed.\n\n:::verify\nCheck the price.\n:::\n'));
  const posts = await loadPosts(config);
  const { errors } = reviewPost(config, posts.find(item => item.slug === 'claims'), posts);
  assert.ok(errors.some(error => error.includes('fact check')));
  assert.ok(errors.some(error => error.includes('guaranteed')));
  assert.ok(errors.some(error => error.includes('approve')));
});

test('sitemap merge replaces old blog entries and keeps the rest', async () => {
  const { config, root } = await site();
  const file = join(root, 'sitemap.xml');
  await writeFile(file, '<?xml version="1.0"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://demo.example/</loc></url>\n  <url><loc>https://demo.example/blog/old</loc></url>\n</urlset>\n');
  const posts = (await loadPosts(config)).filter(item => isLive(item));
  await mergeSitemap(config, file, sitemapEntries(config, posts));
  const xml = await readFile(file, 'utf8');
  assert.ok(xml.includes('https://demo.example/</loc>'));
  assert.ok(!xml.includes('/blog/old'));
  assert.ok(xml.includes('/blog/live-one'));
});

test('cover is a well-formed SVG with the title', async () => {
  const { config } = await site();
  const [first] = await loadPosts(config);
  const svg = coverSvg({ ...first, data: { ...first.data, coverMotif: 'captions' } }, config);
  assert.ok(svg.startsWith('<svg') && svg.trim().endsWith('</svg>'));
  assert.ok(svg.includes('STOP'));
});

test('research ranks relevant long-tail suggestions and marks covered topics', async () => {
  const { config } = await site();
  config.research = { seeds: ['captions'], relevantTerms: ['reels'] };
  const fetcher = async query => [`${query} for reels on iphone`, 'captions'];
  const result = await research(config, [], { fetcher, delayMs: 0 });
  assert.ok(result.keywords[0].keyword.includes('reels'));
  assert.equal(classifyIntent('best caption app'), 'commercial');
});

test('drafts preview renders every dated post as noindex pages', async () => {
  const { config } = await site();
  await build(config, { draftsPreview: true });
  const files = await readdir(config.outPath);
  assert.ok(files.includes('draft.html') && files.includes('future.html'));
  const page = await readFile(join(config.outPath, 'draft.html'), 'utf8');
  assert.ok(page.includes('noindex') && !page.includes('rel="canonical"'));
  assert.ok((await readFile(join(config.outPath, 'index.html'), 'utf8')).includes('noindex'));
});
