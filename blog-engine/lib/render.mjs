// HTML for the blog index and article pages, plus feed and sitemap entries.
import { escapeHtml as e, renderMarkdown, safeUrl } from './markdown.mjs';

const fmtDate = (date, locale = 'en-US') => date
  ? date.toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }) : '';
const isoDay = date => (date ? date.toISOString().slice(0, 10) : '');
const abs = (config, path) => (/^https?:\/\//.test(path) ? path : config.site.url + path);
const initials = name => String(name).split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase();

export function coverUrl(config, post) {
  if (post.data.cover && post.data.cover !== 'auto') return post.data.cover.startsWith('/') || /^https?:/.test(post.data.cover)
    ? post.data.cover : `${config.blog.path}/${post.data.cover}`;
  return `${config.blog.path}/covers/${post.slug}.svg`;
}

export function ogImageUrl(config, post) {
  if (post?.data.ogImage) return abs(config, post.data.ogImage.startsWith('/') ? post.data.ogImage : `${config.blog.path}/${post.data.ogImage}`);
  if (post?.hasPngCover) return abs(config, `${config.blog.path}/covers/${post.slug}.png`);
  return abs(config, config.site.ogImage || '/og-image.jpg');
}

export function seoTitle(config, post) {
  const base = post.data.seoTitle || post.title;
  const full = `${base} | ${config.site.name}`;
  return full.length <= 65 ? full : base;
}

function head(config, { title, description, path, image, type = 'website', post = null, noindex = false, jsonLd = [] }) {
  const url = abs(config, path);
  const t = config.theme;
  const meta = [
    `<meta charset="utf-8">`, `<meta name="viewport" content="width=device-width,initial-scale=1">`,
    `<title>${e(title)}</title>`, `<meta name="description" content="${e(description)}">`,
    noindex ? `<meta name="robots" content="noindex,follow">` : `<link rel="canonical" href="${e(url)}">`,
    noindex ? '' : `<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">`,
    `<meta property="og:type" content="${type}">`, `<meta property="og:site_name" content="${e(config.site.name)}">`,
    `<meta property="og:locale" content="${e(config.site.locale)}">`, `<meta property="og:title" content="${e(title)}">`,
    `<meta property="og:description" content="${e(description)}">`, `<meta property="og:url" content="${e(url)}">`,
    `<meta property="og:image" content="${e(image)}">`, `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${e(title)}">`, `<meta name="twitter:description" content="${e(description)}">`,
    `<meta name="twitter:image" content="${e(image)}">`, `<meta name="theme-color" content="${e(t.bg)}">`,
    `<link rel="alternate" type="application/rss+xml" title="${e(config.blog.title)}" href="${e(config.blog.path)}/feed.xml">`,
  ];
  if (config.site.twitter) meta.push(`<meta name="twitter:site" content="${e(config.site.twitter)}">`);
  if (post) {
    meta.push(`<meta property="article:published_time" content="${post.date.toISOString()}">`,
      `<meta property="article:modified_time" content="${post.updated.toISOString()}">`,
      `<meta property="article:section" content="${e(post.category)}">`,
      ...post.tags.map(tag => `<meta property="article:tag" content="${e(tag)}">`));
    if (post.keywords.length) meta.push(`<meta name="keywords" content="${e(post.keywords.join(', '))}">`);
  }
  if (config.site.favicon) meta.push(`<link rel="icon" href="${e(config.site.favicon)}">`);
  if (t.fontsCss) meta.push(`<link rel="stylesheet" href="${e(t.fontsCss)}">`);
  for (const face of (t.fontFaces || []).slice(0, 2)) {
    meta.push(`<link rel="preload" href="${e(face.src)}" as="font" type="font/woff2" crossorigin>`);
  }
  const faces = (t.fontFaces || []).map(face => `@font-face{font-family:'${String(face.family).replace(/[^\w -]/g, '')}';src:url('${String(face.src).replace(/['()\\]/g, '')}') format('woff2');font-weight:${Number(face.weight) || 400};font-style:${face.style === 'italic' ? 'italic' : 'normal'};font-display:swap}`).join('');
  meta.push(`<link rel="stylesheet" href="${e(config.blog.path)}/assets/blog.css?v=${config.assetVersion}">`);
  meta.push(`<style>${faces}:root{${themeVars(t)}}</style>`);
  if (config.analytics?.ga4 && /^G-[A-Z0-9]+$/.test(config.analytics.ga4)) {
    meta.push(`<script async src="https://www.googletagmanager.com/gtag/js?id=${config.analytics.ga4}"></script>`,
      `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${config.analytics.ga4}');</script>`);
  }
  if (config.headHtml) meta.push(config.headHtml);
  for (const node of jsonLd) {
    meta.push(`<script type="application/ld+json">${JSON.stringify(node).replace(/</g, '\\u003c')}</script>`);
  }
  meta.push(`<script defer src="${e(config.blog.path)}/assets/blog.js?v=${config.assetVersion}"></script>`);
  return meta.filter(Boolean).join('\n  ');
}

function themeVars(t) {
  const map = { bg: '--bx-bg', surface: '--bx-surface', surface2: '--bx-surface-2', border: '--bx-border', text: '--bx-text',
    muted: '--bx-muted', accent: '--bx-accent', accent2: '--bx-accent-2', accentInk: '--bx-accent-ink',
    fontDisplay: '--bx-font-display', fontBody: '--bx-font-body', fontMono: '--bx-font-mono', radius: '--bx-radius' };
  return Object.entries(map).map(([key, prop]) => `${prop}:${String(t[key]).replace(/[;{}<>]/g, '')}`).join(';');
}

function header(config) {
  const links = config.nav.map(link => `<a href="${e(safeUrl(link.href))}"${link.href === config.blog.indexPath ? ' aria-current="page"' : ''}>${e(link.label)}</a>`).join('');
  const cta = config.headerCta ? `<a class="bx-btn bx-btn-primary" data-track="header_cta" href="${e(safeUrl(config.headerCta.href))}">${e(config.headerCta.label)}</a>` : '';
  const logo = config.site.logo ? `<img src="${e(config.site.logo)}" alt="" width="28" height="28">` : '';
  return `<a class="bx-skip" href="#bx-main">Skip to content</a>
<header class="bx-header"><nav class="bx-nav" aria-label="Main">
  <a class="bx-brand" href="${e(safeUrl(config.site.home || '/'))}">${logo}<span>${e(config.site.name)}</span></a>
  <div class="bx-links">${links}</div>${cta}
  <button class="bx-menu" type="button" aria-expanded="false" aria-label="Menu"><span></span><span></span></button>
</nav></header>`;
}

function footer(config) {
  const groups = (config.footer?.groups || []).map(group => `<div><h2>${e(group.title)}</h2><ul>${group.links
    .map(link => `<li><a href="${e(safeUrl(link.href))}">${e(link.label)}</a></li>`).join('')}</ul></div>`).join('');
  return `<footer class="bx-footer"><div class="bx-footer-inner">
  <div class="bx-footer-brand"><strong>${e(config.site.name)}</strong><p>${e(config.footer?.text || config.blog.description)}</p></div>
  <div class="bx-footer-groups">${groups}</div></div>
  <p class="bx-footer-meta">© ${new Date().getUTCFullYear()} ${e(config.site.name)} · <a href="${e(config.blog.path)}/feed.xml">RSS</a></p></footer>`;
}

function ctaBlock(config, post, variant = 'inline', text = '') {
  const c = config.cta;
  if (!c) return '';
  const body = text || `<p>${e(c.text)}</p>`;
  const second = c.secondaryLabel ? `<a class="bx-btn bx-btn-ghost" data-track="cta_secondary" href="${e(safeUrl(c.secondaryHref))}">${e(c.secondaryLabel)}</a>` : '';
  return `<aside class="bx-cta bx-cta-${variant}" data-post="${e(post?.slug || '')}">
  <div class="bx-cta-art" aria-hidden="true"><span></span><span></span><span></span></div>
  <div class="bx-cta-copy"><p class="bx-kicker">${e(c.kicker || config.site.name)}</p><h2>${e(c.title)}</h2>${body}
  <div class="bx-cta-actions"><a class="bx-btn bx-btn-primary" data-track="cta_${variant}" href="${e(safeUrl(c.href))}">${e(c.label)}</a>${second}</div></div></aside>`;
}

export function card(config, post, { featured = false } = {}) {
  const img = coverUrl(config, post);
  const cls = featured ? 'bx-card bx-card-featured' : 'bx-card';
  const tags = [post.category, ...post.tags].join(' ').toLowerCase();
  return `<article class="${cls}" data-category="${e(post.category)}" data-search="${e((post.title + ' ' + post.description + ' ' + tags).toLowerCase())}">
  <a class="bx-card-media" href="${e(post.url)}" tabindex="-1" aria-hidden="true"><img src="${e(img)}" alt="" width="1200" height="630" loading="${featured ? 'eager' : 'lazy'}" decoding="async"></a>
  <div class="bx-card-body"><p class="bx-chip">${e(post.category)}</p>
  <h${featured ? 2 : 3}><a href="${e(post.url)}">${e(post.title)}</a></h${featured ? 2 : 3}>
  ${featured ? `<p class="bx-card-dek">${e(post.description)}</p>` : ''}
  <p class="bx-meta"><span class="bx-avatar" aria-hidden="true">${e(initials(post.author.name))}</span><span>${e(post.author.name)}</span><span aria-hidden="true">·</span><time datetime="${isoDay(post.date)}">${fmtDate(post.date)}</time><span aria-hidden="true">·</span><span>${post.readMinutes} min read</span></p></div>
</article>`;
}

function organization(config) {
  return { '@type': 'Organization', '@id': config.site.url + '/#organization', name: config.site.name, url: config.site.url,
    ...(config.site.logo ? { logo: { '@type': 'ImageObject', url: abs(config, config.site.logo) } } : {}) };
}

function tidy(html) {
  return html.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n');
}

export function renderIndex(config, posts, { dynamic = false, noindex = false } = {}) {
  const categories = [...new Set([...(config.blog.categories || []), ...posts.map(post => post.category)])];
  const chips = ['All', ...categories].map((cat, index) => `<button type="button" class="bx-filter" data-filter="${e(index ? cat : '')}" aria-pressed="${index ? 'false' : 'true'}">${e(cat)}</button>`).join('');
  const [first, ...rest] = posts;
  const featured = dynamic ? '<!--BLOG:FEATURED-->' : (first ? card(config, first, { featured: true }) : '');
  const cards = dynamic ? '<!--BLOG:CARDS-->' : rest.map(post => card(config, post)).join('\n');
  const empty = `<p class="bx-empty"${posts.length || dynamic ? ' hidden' : ''}>New articles are on the way.</p>`;
  const jsonLd = dynamic ? [] : [{ '@context': 'https://schema.org', '@type': 'Blog', '@id': abs(config, config.blog.indexPath) + '#blog',
    name: config.blog.title, description: config.blog.description, url: abs(config, config.blog.indexPath), inLanguage: config.site.language,
    publisher: organization(config),
    blogPost: posts.slice(0, 20).map(post => ({ '@type': 'BlogPosting', headline: post.title, url: abs(config, post.url), datePublished: post.date.toISOString() })) }];
  const title = config.blog.seoTitle || `${config.blog.title} | ${config.site.name}`;
  return tidy(`<!doctype html>
<html lang="${e(config.site.language)}" class="bx-root">
<head>
  ${head(config, { title, description: config.blog.description, path: config.blog.indexPath, image: ogImageUrl(config, null), jsonLd: noindex ? [] : jsonLd, noindex })}
  ${dynamic ? '<!--BLOG:JSONLD-->' : ''}
</head>
<body class="bx bx-index">
${header(config)}
<main id="bx-main" tabindex="-1">
  ${noindex ? '<p class="bx-preview-banner">Preview build · drafts are shown here and nowhere else</p>' : ''}
  <section class="bx-hero">
    <div class="bx-hero-glow" aria-hidden="true"></div>
    <p class="bx-kicker">${e(config.blog.kicker || config.site.name + ' blog')}</p>
    <h1>${e(config.blog.heading || config.blog.title)}</h1>
    <p class="bx-lead">${e(config.blog.description)}</p>
    <label class="bx-search"><span class="bx-visually-hidden">Search articles</span><input type="search" placeholder="Search articles" data-search-input autocomplete="off"></label>
  </section>
  <section class="bx-featured" aria-label="Featured article">${featured}</section>
  <section class="bx-list" aria-labelledby="bx-recent">
    <div class="bx-list-head"><h2 id="bx-recent">Latest articles</h2><div class="bx-filters" role="group" aria-label="Filter by topic">${chips}</div></div>
    <div class="bx-grid" data-grid data-page-size="${config.blog.postsPerPage}">${cards}</div>
    ${empty}
    <div class="bx-more"><button type="button" class="bx-btn bx-btn-ghost" data-load-more hidden>Load more articles</button></div>
  </section>
  ${ctaBlock(config, null, 'banner')}
</main>
${footer(config)}
</body>
</html>
`);
}

function autoLink(html, config, post) {
  // Link the first mention of each configured phrase in body paragraphs, up to the configured limit.
  let added = 0;
  const limit = config.autoLinkLimit ?? 4;
  let out = html;
  for (const rule of config.internalLinks) {
    if (added >= limit) break;
    if (rule.href === post.url || out.includes(`href="${rule.href}"`)) continue;
    const pattern = new RegExp(`(<p>(?:(?!</p>)[^<]|<(?!a\\b)[^>]*>)*?)\\b(${rule.phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})\\b`, 'i');
    let done = false;
    out = out.replace(pattern, (match, before, phrase) => {
      if (done || /<a\b[^>]*>[^<]*$/.test(before)) return match;
      done = true;
      return `${before}<a href="${e(rule.href)}" data-track="auto_link">${phrase}</a>`;
    });
    if (done) added += 1;
  }
  return out;
}

export function renderPostBody(config, post, { preview = false } = {}) {
  const ctx = { siteUrl: config.site.url, assetBase: config.blog.path, preview,
    renderCta: (rest, inner) => ctaBlock(config, post, 'inline', inner) };
  const html = autoLink(renderMarkdown(post.body, ctx), config, post);
  return { html, ctx };
}

export function renderPost(config, post, related, { preview = false } = {}) {
  const { html, ctx } = renderPostBody(config, post, { preview });
  const url = abs(config, post.url);
  const image = ogImageUrl(config, post);
  const toc = ctx.headings.filter(h => h.level === 2)
    .map(h => `<li><a href="#${e(h.id)}">${e(h.text)}</a></li>`).join('');
  const share = encodeURIComponent(url);
  const shareText = encodeURIComponent(post.title);
  const jsonLd = [
    { '@context': 'https://schema.org', '@type': 'BlogPosting', '@id': url + '#article', headline: post.title, description: post.description,
      image: [image], datePublished: post.date.toISOString(), dateModified: post.updated.toISOString(),
      author: post.author.type === 'Person'
        ? { '@type': 'Person', name: post.author.name, ...(post.author.url ? { url: abs(config, post.author.url) } : {}) }
        : { '@type': 'Organization', name: post.author.name, url: config.site.url },
      publisher: organization(config), mainEntityOfPage: { '@type': 'WebPage', '@id': url },
      articleSection: post.category, keywords: post.keywords.join(', '), wordCount: post.words, inLanguage: config.site.language },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: config.site.name, item: config.site.url + '/' },
      { '@type': 'ListItem', position: 2, name: config.blog.title, item: abs(config, config.blog.indexPath) },
      { '@type': 'ListItem', position: 3, name: post.title, item: url }] },
  ];
  if (ctx.faqs.length) jsonLd.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: ctx.faqs.map(faq => ({
    '@type': 'Question', name: faq.q, acceptedAnswer: { '@type': 'Answer', text: faq.a.join(' ') } })) });
  const relatedCards = related.map(item => card(config, item)).join('');
  const hook = post.data.hook ? `<p class="bx-hook">${e(post.data.hook)}</p>` : '';
  return tidy(`<!doctype html>
<html lang="${e(config.site.language)}" class="bx-root">
<head>
  ${head(config, { title: seoTitle(config, post), description: post.description, path: post.url, image, type: 'article', post, noindex: preview, jsonLd: preview ? [] : jsonLd })}
</head>
<body class="bx bx-article" data-post="${e(post.slug)}">
<div class="bx-progress" aria-hidden="true"><span></span></div>
${header(config)}
<main id="bx-main" tabindex="-1">
  ${preview ? `<p class="bx-preview-banner">Preview · status: ${e(post.status)}${post.data.reviewedBy ? '' : ' · not approved yet'} · this page is not public</p>` : ''}
  <article class="bx-post">
    <header class="bx-post-hero">
      <nav class="bx-crumbs" aria-label="Breadcrumb"><ol><li><a href="${e(config.site.home || '/')}">${e(config.site.name)}</a></li><li><a href="${e(config.blog.indexPath)}">${e(config.blog.title)}</a></li><li><span aria-current="page">${e(post.category)}</span></li></ol></nav>
      <p class="bx-chip">${e(post.category)}</p>
      <h1>${e(post.title)}</h1>
      <p class="bx-lead">${e(post.description)}</p>
      <p class="bx-meta"><span class="bx-avatar" aria-hidden="true">${e(initials(post.author.name))}</span><span><strong>${e(post.author.name)}</strong>${post.author.role ? ` · ${e(post.author.role)}` : ''}</span><span aria-hidden="true">·</span><time datetime="${isoDay(post.date)}">${fmtDate(post.date)}</time>${isoDay(post.updated) !== isoDay(post.date) ? `<span aria-hidden="true">·</span><span>Updated <time datetime="${isoDay(post.updated)}">${fmtDate(post.updated)}</time></span>` : ''}<span aria-hidden="true">·</span><span>${post.readMinutes} min read</span></p>
      <figure class="bx-cover"><img src="${e(coverUrl(config, post))}" alt="${e(post.data.coverAlt || post.title)}" width="1200" height="630" fetchpriority="high"></figure>
    </header>
    <div class="bx-post-layout">
      <aside class="bx-toc" aria-label="On this page">
        <p class="bx-kicker">On this page</p><ol>${toc}</ol>
        <div class="bx-share"><p class="bx-kicker">Share</p>
          <button type="button" class="bx-share-btn" data-copy-link="${e(url)}">Copy link</button>
          <a class="bx-share-btn" href="https://twitter.com/intent/tweet?url=${share}&amp;text=${shareText}" rel="noopener noreferrer" target="_blank">X</a>
          <a class="bx-share-btn" href="https://www.linkedin.com/sharing/share-offsite/?url=${share}" rel="noopener noreferrer" target="_blank">LinkedIn</a>
          <a class="bx-share-btn" href="https://wa.me/?text=${shareText}%20${share}" rel="noopener noreferrer" target="_blank">WhatsApp</a></div>
      </aside>
      <div class="bx-prose">${hook}${html}</div>
    </div>
    <section class="bx-author"><span class="bx-avatar bx-avatar-lg" aria-hidden="true">${e(initials(post.author.name))}</span><div><p class="bx-kicker">Written by</p><p><strong>${e(post.author.name)}</strong>${post.author.role ? ` · ${e(post.author.role)}` : ''}</p>${post.author.bio ? `<p>${e(post.author.bio)}</p>` : ''}</div></section>
  </article>
  ${ctaBlock(config, post, 'banner')}
  ${relatedCards ? `<section class="bx-related" aria-labelledby="bx-related-h"><h2 id="bx-related-h">Keep reading</h2><div class="bx-grid">${relatedCards}</div></section>` : ''}
</main>
${footer(config)}
</body>
</html>
`);
}

// Related reading only ever points at posts published before this one, so a link never
// leads to an article that is still scheduled.
export function pickRelated(post, livePosts, count = 3) {
  const older = livePosts.filter(other => other.slug !== post.slug && other.date <= post.date);
  const score = other => (other.category === post.category ? 3 : 0)
    + other.tags.filter(tag => post.tags.includes(tag)).length * 2
    + other.keywords.filter(word => post.keywords.includes(word)).length;
  return older.sort((a, b) => score(b) - score(a) || b.date - a.date).slice(0, count);
}

export function renderFeed(config, posts) {
  const items = posts.slice(0, 30).map(post => `  <item>
    <title>${e(post.title)}</title>
    <link>${e(abs(config, post.url))}</link>
    <guid isPermaLink="true">${e(abs(config, post.url))}</guid>
    <pubDate>${post.date.toUTCString()}</pubDate>
    <category>${e(post.category)}</category>
    <description>${e(post.description)}</description>
  </item>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>${e(config.blog.title)} · ${e(config.site.name)}</title>
  <link>${e(abs(config, config.blog.indexPath))}</link>
  <atom:link href="${e(abs(config, config.blog.path + '/feed.xml'))}" rel="self" type="application/rss+xml"/>
  <description>${e(config.blog.description)}</description>
  <language>${e(config.site.language)}</language>
${items}
</channel>
</rss>
`;
}

export function sitemapEntries(config, posts) {
  if (!posts.length) return '';
  const newest = posts[0]?.updated;
  const index = `  <url><loc>${e(abs(config, config.blog.indexPath))}</loc>${newest ? `<lastmod>${isoDay(newest)}</lastmod>` : ''}</url>`;
  return [index, ...posts.map(post => `  <url><loc>${e(abs(config, post.url))}</loc><lastmod>${isoDay(post.updated)}</lastmod></url>`)].join('\n');
}
