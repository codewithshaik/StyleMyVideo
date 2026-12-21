// Generates static SEO pages into public/ from scripts/seo-pages-data.mjs. Run: node scripts/gen-seo-pages.mjs
import {fileURLToPath} from 'node:url';
import {mkdir, writeFile} from 'node:fs/promises';
import {pages, guides} from './seo-pages-data.mjs';

const out = fileURLToPath(new URL('../public/',import.meta.url));
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const all = [...pages, ...guides];
const path = page => (page.kind === 'guide' ? '/guides/' : '/') + page.slug;
const shortName = page => page.h1.replace(/^(A |An )/, '');

function jsonLd(page) {
  const url = `%SITE_URL%${path(page)}`;
  const crumbs = [{'@type': 'ListItem', position: 1, name: 'Home', item: '%SITE_URL%/'}];
  if (page.kind === 'guide') crumbs.push({'@type': 'ListItem', position: 2, name: 'Guides', item: '%SITE_URL%/guides'});
  crumbs.push({'@type': 'ListItem', position: crumbs.length + 1, name: page.h1, item: url});
  const graph = [
    {'@type': 'BreadcrumbList', itemListElement: crumbs},
    {'@type': 'FAQPage', mainEntity: page.faq.map(([q, a]) => ({'@type': 'Question', name: q, acceptedAnswer: {'@type': 'Answer', text: a}}))},
    page.kind === 'guide'
      ? {'@type': 'Article', headline: page.h1, description: page.description, mainEntityOfPage: url, image: '%SITE_URL%/og-image.jpg', datePublished: '2026-12-11', dateModified: '%BUILD_DATE%', author: {'@type': 'Organization', name: 'Style My Video'}, publisher: {'@type': 'Organization', name: 'Style My Video', logo: {'@type': 'ImageObject', url: '%SITE_URL%/icon-512.png'}}}
      : {'@type': 'WebPage', name: page.title, url, description: page.description, isPartOf: {'@type': 'WebSite', name: 'Style My Video', url: '%SITE_URL%/'}},
  ];
  return JSON.stringify({'@context': 'https://schema.org', '@graph': graph});
}

function render(page) {
  const url = `%SITE_URL%${path(page)}`;
  const body = page.sections.map(([heading, items]) => {
    const list = items.length > 1 && items.every(i => i.length < 190) && heading !== 'How it works'
      ? `<ul>${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`
      : heading === 'How it works' ? `<ol>${items.map(i => `<li>${esc(i)}</li>`).join('')}</ol>` : items.map(i => `<p>${esc(i)}</p>`).join('');
    return `<section class="seo-block"><h2>${esc(heading)}</h2>${list}</section>`;
  }).join('\n');
  const faq = page.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('');
  const related = page.related.map(slug => all.find(p => p.slug === slug)).filter(Boolean)
    .map(p => `<a href="${path(p)}">${esc(shortName(p))}</a>`).join('');
  const cta = page.template ? `/studio.html?template=${encodeURIComponent(page.template)}` : '/studio.html';
  return `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#060608" />
  <title>${esc(page.title)}</title>
  <meta name="description" content="${esc(page.description)}" />
  <meta name="keywords" content="${esc(page.keywords)}" />
  <link rel="canonical" href="${url}" />
  <meta name="robots" content="index, follow, max-image-preview:large" />
  <meta property="og:type" content="${page.kind === 'guide' ? 'article' : 'website'}" />
  <meta property="og:site_name" content="Style My Video" />
  <meta property="og:title" content="${esc(page.title.replace(/ \| Style My Video$/, ''))}" />
  <meta property="og:description" content="${esc(page.description)}" />
  <meta property="og:url" content="${url}" />
  <meta property="og:image" content="%SITE_URL%/og-image.jpg" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(page.title.replace(/ \| Style My Video$/, ''))}" />
  <meta name="twitter:description" content="${esc(page.description)}" />
  <meta name="twitter:image" content="%SITE_URL%/og-image.jpg" />
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  <link rel="icon" href="/icon-192.png" type="image/png" sizes="192x192" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <link rel="manifest" href="/site.webmanifest" />
  <link rel="preload" href="/fonts/instrument-serif-400-normal.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="stylesheet" href="/home.css" />
  <link rel="stylesheet" href="/seo.css" />
  <script type="application/ld+json">${jsonLd(page)}</script>
</head>
<body class="seo-page">
  <header class="navbar">
    <div class="nav-inner">
      <a href="/" class="brand" aria-label="Style My Video home"><span class="brand-mark" id="logo" aria-hidden="true"></span><span class="brand-name">Style <b>my</b> Video</span></a>
      <nav class="nav-links" aria-label="Primary"><a href="/#effects">Effects</a><a href="/auto-captions">Captions</a><a href="/remove-video-background">Background</a><a href="/#pricing">Pricing</a></nav>
      <div class="nav-actions"><a href="${cta}" class="btn btn-primary">Open editor</a></div>
    </div>
  </header>
  <main class="seo-main">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span>${page.kind === 'guide' ? '<a href="/guides">Guides</a><span aria-hidden="true">/</span>' : ''}<span aria-current="page">${esc(page.h1)}</span></nav>
    <article>
      <h1>${esc(page.h1)}</h1>
      <p class="seo-lede">${esc(page.lede)}</p>
      <p class="seo-cta"><a href="${cta}" class="btn btn-primary">Try it free in your browser</a><span>2 minutes a day, nothing to install</span></p>
${body}
      <section class="seo-block faq-list" aria-labelledby="faq-title"><h2 id="faq-title">Frequently asked questions</h2>${faq}</section>
      <section class="seo-block seo-related"><h2>Keep exploring</h2><div>${related}<a href="/">Style My Video home</a></div></section>
    </article>
  </main>
  <footer class="footer"><div class="footer-inner"><div class="footer-brand"><span class="brand-name">Style <b>my</b> Video</span><p>Describe the style, get the edit.</p></div>
    <div class="footer-links"><a href="/auto-captions">Auto captions</a><a href="/caption-styles">Caption styles</a><a href="/remove-video-background">Background removal</a><a href="/reels-editor">Reels editor</a><a href="/silence-remover">Silence remover</a><a href="/beat-sync">Beat sync</a><a href="/guides">Guides</a></div></div></footer>
  <script type="module">import {logoMark} from '/icons.js';document.getElementById('logo').innerHTML=logoMark(30);</script>
</body>
</html>
`;
}

function renderGuidesIndex() {
  const page = {kind: 'guide', slug: '', title: 'Short-Form Video Guides: Captions, Safe Zones & Editing Tips | Style My Video', description: 'Practical guides for Reels, Shorts and TikTok creators: safe zones, caption fonts and editing tips.', h1: 'Short-form video guides', lede: 'Short, practical guides for people who edit Reels, Shorts and TikTok.', keywords: 'reels editing tips, caption guide', sections: [], faq: [['Who writes these guides?', 'The Style My Video team. We update them when platforms or the editor change.']], related: ['auto-captions', 'reels-editor']};
  const html = render({...page, slug: 'guides-index'}).replace(/<section class="seo-block seo-related">[\s\S]*?<\/section>/, `<section class="seo-block"><h2>All guides</h2><ul>${guides.map(g => `<li><a href="${path(g)}">${esc(g.h1)}</a>: ${esc(g.description)}</li>`).join('')}</ul></section>`)
    .replaceAll('%SITE_URL%/guides/guides-index', '%SITE_URL%/guides').replace('<span aria-current="page">Short-form video guides</span>', '<span aria-current="page">Guides</span>')
    .replace('<a href="/guides">Guides</a><span aria-hidden="true">/</span>', '').replace(/"item":"%SITE_URL%\/guides"/g, '"item":"%SITE_URL%/guides"');
  return html;
}

await mkdir(out + 'guides', {recursive: true});
for (const page of pages) await writeFile(out + page.slug + '.html', render(page));
for (const page of guides) await writeFile(out + 'guides/' + page.slug + '.html', render(page));
await writeFile(out + 'guides/index.html', renderGuidesIndex());
await writeFile(out + 'sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>%SITE_URL%/</loc><lastmod>%BUILD_DATE%</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>
${pages.map(p => `  <url><loc>%SITE_URL%/${p.slug}</loc><lastmod>%BUILD_DATE%</lastmod><changefreq>monthly</changefreq><priority>0.8</priority></url>`).join('\n')}
  <url><loc>%SITE_URL%/guides</loc><lastmod>%BUILD_DATE%</lastmod><changefreq>monthly</changefreq><priority>0.6</priority></url>
${guides.map(p => `  <url><loc>%SITE_URL%/guides/${p.slug}</loc><lastmod>%BUILD_DATE%</lastmod><changefreq>monthly</changefreq><priority>0.6</priority></url>`).join('\n')}
</urlset>
`);
console.log(`Generated ${pages.length + guides.length + 1} pages and the sitemap.`);
