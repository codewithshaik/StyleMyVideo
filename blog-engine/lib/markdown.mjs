// Small Markdown renderer for blog articles. Covers what the articles use: headings, paragraphs,
// emphasis, links, images and video figures, lists, quotes, code, tables, and ::: blocks
// (takeaways, cta, tip, note, verify, steps). No raw HTML is passed through: everything is escaped.

export function escapeHtml(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function slugify(text) {
  return String(text).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&[a-z]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}

const SAFE_URL = /^(https?:\/\/|\/|#|mailto:)/i;

export function safeUrl(url) {
  const value = String(url ?? '').trim();
  return SAFE_URL.test(value) && !/^\/\//.test(value) ? value : '#';
}

export function inline(text, ctx = {}) {
  const codes = [];
  let out = escapeHtml(text).replace(/`([^`]+)`/g, (_, code) => { codes.push(code); return `\u0000${codes.length - 1}\u0000`; });
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, (_, label, href, title) => {
    const url = safeUrl(href.replace(/&amp;/g, '&'));
    ctx.links?.push(url);
    const external = /^https?:\/\//i.test(url) && !(ctx.siteUrl && url.startsWith(ctx.siteUrl));
    const rel = external ? ' rel="noopener noreferrer" target="_blank"' : '';
    const titleAttr = title ? ` title="${title}"` : '';
    return `<a href="${escapeHtml(url)}"${rel}${titleAttr}>${label}</a>`;
  });
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  return out.replace(/\u0000(\d+)\u0000/g, (_, index) => `<code>${codes[Number(index)]}</code>`);
}

function mediaFigure(alt, src, caption, ctx) {
  const local = !/^(https?:)?\/\//i.test(src) && !src.startsWith('/');
  const url = safeUrl(local && ctx.assetBase ? `${ctx.assetBase}/${src.replace(/^\.\//, '')}` : src);
  ctx.images?.push({ src: url, alt });
  const cap = caption ? `<figcaption>${inline(caption, ctx)}</figcaption>` : '';
  if (/\.(mp4|webm)(\?|$)/i.test(url)) {
    return `<figure class="post-media post-video"><video src="${escapeHtml(url)}" autoplay muted loop playsinline preload="metadata" aria-label="${escapeHtml(alt)}"></video>${cap}</figure>`;
  }
  return `<figure class="post-media"><img src="${escapeHtml(url)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async">${cap}</figure>`;
}

function table(lines, ctx) {
  const cells = line => line.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim());
  const [head, , ...rows] = lines;
  const th = cells(head).map(cell => `<th scope="col">${inline(cell, ctx)}</th>`).join('');
  const tr = rows.map(row => `<tr>${cells(row).map(cell => `<td>${inline(cell, ctx)}</td>`).join('')}</tr>`).join('');
  return `<div class="post-table"><table><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table></div>`;
}

export function renderMarkdown(source, ctx = {}) {
  ctx.headings ??= [];
  ctx.links ??= [];
  ctx.images ??= [];
  ctx.verify ??= [];
  ctx.faqs ??= [];
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const html = [];
  let i = 0;
  let inFaq = false;
  let faq = null;
  const closeFaq = () => { if (faq) { ctx.faqs.push(faq); faq = null; } };
  const usedIds = new Set();
  const headingId = text => {
    let id = slugify(text) || 'section';
    while (usedIds.has(id)) id += '-x';
    usedIds.add(id);
    return id;
  };

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i += 1; continue; }

    const fence = line.match(/^```(\w*)/);
    if (fence) {
      const code = [];
      i += 1;
      while (i < lines.length && !lines[i].startsWith('```')) code.push(lines[i++]);
      i += 1;
      html.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
      continue;
    }

    const block = line.match(/^:::(\w+)\s*(.*)$/);
    if (block) {
      const [, kind, rest] = block;
      const inner = [];
      i += 1;
      while (i < lines.length && lines[i].trim() !== ':::') inner.push(lines[i++]);
      i += 1;
      const content = inner.join('\n');
      if (kind === 'verify') {
        ctx.verify.push(content.trim() || rest);
        if (ctx.preview) html.push(`<aside class="post-verify"><strong>Check before publishing:</strong> ${inline(content.trim() || rest, ctx)}</aside>`);
        continue;
      }
      const sub = renderMarkdown(content, { ...ctx, headings: [], faqs: [], nested: true });
      if (kind === 'takeaways') html.push(`<aside class="post-takeaways"><p class="post-kicker">${escapeHtml(rest || 'Key takeaways')}</p>${sub}</aside>`);
      else if (kind === 'cta') html.push(ctx.renderCta ? ctx.renderCta(rest, sub) : `<aside class="post-cta">${sub}</aside>`);
      else if (kind === 'steps') html.push(`<div class="post-steps">${sub}</div>`);
      else html.push(`<aside class="post-callout post-${escapeHtml(kind)}"><p class="post-kicker">${escapeHtml(rest || kind)}</p>${sub}</aside>`);
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      const level = Math.max(2, heading[1].length);
      const text = heading[2].trim();
      if (heading[1].length === 1) ctx.extraH1 = true;
      if (level === 2) {
        closeFaq();
        inFaq = /^(frequently asked questions|faqs?)\b/i.test(text);
      }
      if (inFaq && level === 3) { closeFaq(); faq = { q: text, a: [] }; }
      const id = headingId(text);
      if (!ctx.nested && level <= 3) ctx.headings.push({ level, text, id });
      html.push(`<h${level} id="${id}">${inline(text, ctx)}</h${level}>`);
      i += 1;
      continue;
    }

    const image = line.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)\s*$/);
    if (image) { html.push(mediaFigure(image[1], image[2], image[3], ctx)); i += 1; continue; }

    if (/^\|.*\|\s*$/.test(line) && /^\|?\s*:?-{3,}/.test(lines[i + 1] || '')) {
      const rows = [];
      while (i < lines.length && /^\|.*\|\s*$/.test(lines[i])) rows.push(lines[i++]);
      html.push(table(rows, ctx));
      continue;
    }

    if (/^>\s?/.test(line)) {
      const quote = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) quote.push(lines[i++].replace(/^>\s?/, ''));
      html.push(`<blockquote>${renderMarkdown(quote.join('\n'), { ...ctx, nested: true, headings: [] })}</blockquote>`);
      continue;
    }

    const listMatch = line.match(/^(\s*)([-*]|\d+\.)\s+/);
    if (listMatch) {
      const ordered = /\d/.test(listMatch[2]);
      const items = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
        let item = lines[i].replace(/^\s*([-*]|\d+\.)\s+/, '');
        i += 1;
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*([-*]|\d+\.)\s+/.test(lines[i])) item += ' ' + lines[i++].trim();
        items.push(`<li>${inline(item, ctx)}</li>`);
      }
      const tag = ordered ? 'ol' : 'ul';
      html.push(`<${tag}>${items.join('')}</${tag}>`);
      if (faq) faq.a.push(items.map(item => item.replace(/<[^>]+>/g, '')).join(' '));
      continue;
    }

    const paragraph = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|:::|```|>|\s*([-*]|\d+\.)\s|!\[)/.test(lines[i])
      && !(/^\|.*\|\s*$/.test(lines[i]) && /^\|?\s*:?-{3,}/.test(lines[i + 1] || ''))) paragraph.push(lines[i++].trim());
    const text = paragraph.join(' ');
    if (faq) faq.a.push(text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*`]/g, ''));
    html.push(`<p>${inline(text, ctx)}</p>`);
  }
  closeFaq();
  return html.join('\n');
}

export function plainText(markdown) {
  return markdown.replace(/```[\s\S]*?```/g, ' ').replace(/^:::.*$/gm, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#>*`|_-]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function wordCount(markdown) {
  const text = plainText(markdown.replace(/^:::verify[\s\S]*?^:::$/gm, ' '));
  return text ? text.split(' ').length : 0;
}
