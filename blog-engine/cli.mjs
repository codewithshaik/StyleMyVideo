#!/usr/bin/env node
// Blog engine command line. Run `node blog-engine/cli.mjs help` for the list of commands.
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomBytes } from 'node:crypto';
import { loadConfig, loadPosts, isLive, isApproved, byNewest, parseDate } from './lib/site.mjs';
import { parseFrontMatter, stringifyFrontMatter } from './lib/frontmatter.mjs';
import { build, mergeSitemap } from './lib/build.mjs';
import { reviewPost } from './lib/review.mjs';
import { research, researchMarkdown } from './lib/research.mjs';
import { briefFor, draftArticle } from './lib/draft.mjs';
import { coverSvg } from './lib/cover.mjs';
import { indexNow, submitSitemap, searchReport } from './lib/indexing.mjs';
import { sitemapEntries } from './lib/render.mjs';

const HELP = `Blog engine

  build [--previews] [--sitemap dist/sitemap.xml]   Render the blog into blog.outDir
  review [slug] [--approved]                      Run the quality and fact checks (exit 1 on errors);
                                                  --approved checks only posts queued to publish
  research [--seed "topic"]...                    Find keyword ideas and save them under content/blog/_research
  draft "keyword" [--title ..] [--category ..] [--motif ..] [--no-ai]
                                                  Write a draft (uses an AI key if one is set)
  cover <slug|--all> [--png]                      Make the animated SVG cover (and a PNG for social cards)
  approve <slug> --by "Name"                      Record a person's approval once checks pass
  schedule <slug> --at 2027-01-06T09:00:00+05:30  Queue an approved post for a time
  due                                             List live posts the production sitemap does not show yet
  indexnow [--due | --since 26] [url...]          Tell IndexNow search engines about live URLs
                                                  (--since: posts that went live in the last N hours)
  indexnow-key --out public                       Create an IndexNow key file
  gsc-submit                                      Submit the sitemap to Google Search Console
  report [--days 28] [--by page|query]            Search clicks, impressions and position for blog pages

Options: --config path/to/blog.config.json (default ./blog.config.json)`;

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) { args._.push(arg); continue; }
    const key = arg.slice(2);
    const next = argv[i + 1];
    const value = next === undefined || next.startsWith('--') ? true : (i += 1, next);
    if (args[key] === undefined) args[key] = value;
    else args[key] = [].concat(args[key], value);
  }
  return args;
}

const list = value => (value === undefined ? [] : [].concat(value));
const exists = path => access(path).then(() => true, () => false);

async function findPost(config, slug) {
  const posts = await loadPosts(config);
  const post = posts.find(item => item.slug === slug);
  if (!post) throw new Error(`No post with slug "${slug}". Posts: ${posts.map(item => item.slug).join(', ') || 'none'}`);
  return { post, posts };
}

async function updateFrontMatter(post, changes) {
  const { data, body } = parseFrontMatter(await readFile(post.file, 'utf8'));
  await writeFile(post.file, stringifyFrontMatter({ ...data, ...changes }, body));
}

function printReview(post, result) {
  const mark = result.errors.length ? 'BLOCKED' : result.warnings.length ? 'OK with notes' : 'OK';
  console.log(`\n${post.slug} [${post.status}] ${post.words} words · ${mark}`);
  for (const error of result.errors) console.log(`  ✗ ${error}`);
  for (const warning of result.warnings) console.log(`  ! ${warning}`);
}

async function renderPng(svgPath, pngPath) {
  try {
    await promisify(execFile)('convert', ['-density', '96', '-background', 'none', svgPath, '-resize', '1200x630!', pngPath]);
    return true;
  } catch { return false; }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const command = args._.shift() || 'help';
  if (command === 'help') { console.log(HELP); return; }
  const config = await loadConfig(args.config || 'blog.config.json');

  if (command === 'build') {
    const result = await build(config, { previews: Boolean(args.previews) });
    if (args.sitemap && config.blog.mode !== 'dynamic') await mergeSitemap(config, join(config.root, args.sitemap), sitemapEntries(config, result.live));
    console.log(`Blog built: ${result.live.length} live, ${result.shipped.length} shipped, ${result.posts.length - result.shipped.length} not approved or not due.`);
    return;
  }

  if (command === 'review') {
    const posts = await loadPosts(config);
    let targets = args._.length ? posts.filter(post => args._.includes(post.slug)) : posts;
    if (args.approved) targets = targets.filter(post => isApproved(post) || post.status === 'scheduled' || post.status === 'published');
    let blocked = 0;
    for (const post of targets) {
      const result = reviewPost(config, post, posts);
      printReview(post, result);
      if (result.errors.length) blocked += 1;
    }
    console.log(`\n${targets.length} checked, ${blocked} blocked.`);
    if (blocked && !args['no-fail']) process.exitCode = 1;
    return;
  }

  if (command === 'research') {
    const posts = await loadPosts(config);
    const result = await research(config, posts, { seeds: list(args.seed), limit: Number(args.limit) || 60 });
    const dir = join(config.contentPath, '_research');
    await mkdir(dir, { recursive: true });
    const day = result.generatedAt.slice(0, 10);
    await writeFile(join(dir, `keywords-${day}.json`), JSON.stringify(result, null, 1));
    await writeFile(join(dir, `keywords-${day}.md`), researchMarkdown(result));
    console.log(researchMarkdown(result));
    return;
  }

  if (command === 'draft') {
    const keyword = args._.join(' ').trim();
    if (!keyword) throw new Error('Give the keyword to write about, for example: draft "add captions to reels"');
    const brief = briefFor(config, keyword, { title: args.title, category: args.category, slug: args.slug });
    const file = join(config.contentPath, `${brief.slug}.md`);
    if (await exists(file)) throw new Error(`${file} already exists.`);
    const draft = await draftArticle(config, brief, { useModel: !args['no-ai'] });
    let text = draft.text;
    if (args.motif) text = text.replace(/coverMotif: \w+/, `coverMotif: ${args.motif}`);
    await mkdir(config.contentPath, { recursive: true });
    await writeFile(file, text);
    console.log(`${draft.usedModel ? 'Draft' : 'Outline'} saved to ${file}. Status is draft; it will not publish until approved and scheduled.`);
    return;
  }

  if (command === 'cover') {
    const posts = await loadPosts(config);
    const targets = args.all ? posts : posts.filter(post => args._.includes(post.slug));
    if (!targets.length) throw new Error('Name a post slug or pass --all.');
    const dir = join(config.contentPath, 'covers');
    await mkdir(dir, { recursive: true });
    for (const post of targets) {
      if (post.data.cover && post.data.cover !== 'auto') { console.log(`${post.slug}: uses its own cover, skipped.`); continue; }
      const svg = join(dir, `${post.slug}.svg`);
      await writeFile(svg, coverSvg(post, config));
      const png = args.png ? await renderPng(svg, join(dir, `${post.slug}.png`)) : false;
      console.log(`${post.slug}: cover written${args.png ? (png ? ' with PNG' : ' (PNG skipped: ImageMagick not found)') : ''}.`);
    }
    return;
  }

  if (command === 'approve') {
    const [slug] = args._;
    const { post, posts } = await findPost(config, slug);
    if (!args.by || args.by === true) throw new Error('Say who approved it: --by "Your name".');
    const result = reviewPost(config, post, posts);
    if (result.errors.filter(error => !error.startsWith('A person must approve')).length) {
      printReview(post, result);
      throw new Error('Fix the blocking issues before approving.');
    }
    await updateFrontMatter(post, { reviewedBy: String(args.by), reviewedAt: new Date().toISOString(), status: post.status === 'draft' || post.status === 'idea' ? 'review' : post.status });
    console.log(`${slug} approved by ${args.by}. Schedule it with: schedule ${slug} --at <time>`);
    return;
  }

  if (command === 'schedule') {
    const [slug] = args._;
    const { post } = await findPost(config, slug);
    const at = parseDate(args.at);
    if (!at) throw new Error('Give a time with --at, for example 2027-01-06T09:00:00+05:30');
    if (!post.data.reviewedBy) throw new Error('Approve the post first (approve <slug> --by "Name").');
    await updateFrontMatter(post, { status: 'scheduled', date: args.at });
    console.log(`${slug} scheduled for ${at.toISOString()}.`);
    return;
  }

  if (command === 'due') {
    const posts = (await loadPosts(config)).filter(post => isLive(post)).sort(byNewest);
    let liveXml = '';
    try { liveXml = await (await fetch(`${config.site.url}/sitemap.xml`)).text(); } catch { /* treat as empty */ }
    const pending = posts.filter(post => !liveXml.includes(`${config.site.url}${post.url}<`));
    console.log(JSON.stringify({ changed: pending.length > 0, urls: pending.map(post => config.site.url + post.url) }));
    return;
  }

  if (command === 'indexnow') {
    let urls = args._.filter(url => url.startsWith(config.site.url));
    if (args.due || args.since) {
      const since = args.since ? Date.now() - Number(args.since) * 3600e3 : 0;
      urls = (await loadPosts(config)).filter(post => isLive(post) && post.date.getTime() >= since).map(post => config.site.url + post.url);
    }
    if (!config.indexing?.indexNowKey) { console.log('IndexNow is not set up yet (indexing.indexNowKey is empty); nothing sent.'); return; }
    console.log(JSON.stringify(await indexNow(config, urls)));
    return;
  }

  if (command === 'indexnow-key') {
    const key = randomBytes(16).toString('hex');
    const out = join(config.root, typeof args.out === 'string' ? args.out : 'public');
    await mkdir(out, { recursive: true });
    await writeFile(join(out, `${key}.txt`), key);
    console.log(`Key file written to ${join(out, key + '.txt')}. Add "indexing": {"indexNowKey": "${key}"} to blog.config.json.`);
    return;
  }

  if (command === 'gsc-submit') {
    console.log(JSON.stringify(await submitSitemap(config, `${config.site.url}/sitemap.xml`)));
    return;
  }

  if (command === 'report') {
    const rows = await searchReport(config, { days: Number(args.days) || 28, dimension: args.by === 'query' ? 'query' : 'page' });
    console.log('| Page or query | Clicks | Impressions | CTR | Position |\n|---|---|---|---|---|');
    for (const row of rows) console.log(`| ${row.keys[0]} | ${row.clicks} | ${row.impressions} | ${(row.ctr * 100).toFixed(1)}% | ${row.position.toFixed(1)} |`);
    return;
  }

  throw new Error(`Unknown command "${command}".\n\n${HELP}`);
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
