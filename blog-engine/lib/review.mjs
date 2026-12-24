// Quality gate. Errors block approval and publishing; warnings are advice for the editor.
import { renderPostBody, seoTitle } from './render.mjs';

const DEFAULT_BANNED = [
  'guaranteed', 'guarantee you', '100% free forever', 'go viral overnight', 'instantly viral', 'number one tool',
  'best in the world', 'never fails', 'no.1', '#1 ai', 'lorem ipsum', 'as an ai language model', 'TODO',
];

export function reviewPost(config, post, allPosts) {
  const errors = [];
  const warnings = [];
  const { html, ctx } = renderPostBody(config, post, { preview: true });
  const text = post.body.toLowerCase();
  const fullTitle = seoTitle(config, post);

  if (!post.data.title) errors.push('Add a title.');
  if (!post.description) errors.push('Add a meta description.');
  else if (post.description.length < 110 || post.description.length > 165) warnings.push(`Meta description is ${post.description.length} characters; aim for 120–160.`);
  if (fullTitle.length > 65) warnings.push(`Search title is ${fullTitle.length} characters; aim for 60 or fewer (set seoTitle).`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(post.slug)) errors.push('Slug must be lowercase words joined by hyphens.');
  if (post.slug.split('-').length > 8) warnings.push('Slug is long; 3–6 words reads better in search results.');
  if (allPosts.filter(other => other.slug === post.slug).length > 1) errors.push('Another post already uses this slug.');
  if (!post.primaryKeyword) warnings.push('Set primaryKeyword so the checks can see what the article targets.');
  else {
    const keyword = post.primaryKeyword.toLowerCase();
    if (!post.title.toLowerCase().includes(keyword) && !(post.data.seoTitle || '').toLowerCase().includes(keyword)) warnings.push('Primary keyword is not in the title or seoTitle.');
    const firstParagraph = post.body.split(/\n\s*\n/).find(block => block.trim() && !/^[#:!>]/.test(block.trim())) || '';
    if (!firstParagraph.toLowerCase().includes(keyword)) warnings.push('Primary keyword is not in the first paragraph.');
    if (!ctx.headings.some(h => h.text.toLowerCase().includes(keyword.split(' ')[0]))) warnings.push('No subheading mentions the primary keyword topic.');
  }
  if (ctx.extraH1) errors.push('Use ## for sections: the title is the only H1.');
  if (ctx.headings.filter(h => h.level === 2).length < 3) warnings.push('Fewer than three ## sections; long articles scan better with more.');
  if (post.words < config.review.minWords) warnings.push(`Article has ${post.words} words; the target is at least ${config.review.minWords}.`);
  if (post.words > config.review.maxWords) warnings.push(`Article has ${post.words} words; consider splitting above ${config.review.maxWords}.`);
  if (!ctx.faqs.length) warnings.push('No "## Frequently asked questions" section, so no FAQ rich result.');
  if (ctx.verify.length) errors.push(`${ctx.verify.length} fact check note(s) still open: ${ctx.verify.map(v => v.split('\n')[0]).join(' | ')}`);

  const internal = new Set(html.match(/href="(\/[^"#?]*)/g)?.map(m => m.slice(6)).filter(href => !href.startsWith(config.blog.path + '/assets')) || []);
  if (internal.size < config.review.minInternalLinks) warnings.push(`${internal.size} internal link(s); aim for ${config.review.minInternalLinks}+ to product pages and other posts.`);
  const known = new Set([...config.knownPaths, config.blog.indexPath, config.blog.path, ...config.internalLinks.map(rule => rule.href),
    ...(config.cta ? [config.cta.href, config.cta.secondaryHref] : []), ...allPosts.map(other => other.url)]);
  for (const href of internal) {
    const clean = href.replace(/\/$/, '') || '/';
    if (!known.has(href) && !known.has(clean) && !href.startsWith(config.blog.path + '/media/') && !href.startsWith(config.blog.path + '/covers/')) {
      warnings.push(`Internal link ${href} is not in knownPaths; check that the page exists.`);
    }
    const target = allPosts.find(other => other.url === clean);
    if (target && !(target.date <= post.date && (target.status === 'published' || target.status === 'scheduled'))) {
      errors.push(`Links to ${clean}, which is not approved to publish before this post.`);
    }
  }
  for (const image of ctx.images) if (!image.alt.trim()) errors.push(`Image ${image.src} needs alt text.`);
  if (!post.data.coverAlt) warnings.push('Add coverAlt to describe the cover image.');
  const allowed = (config.review.allowedPhrases || []).map(phrase => phrase.toLowerCase());
  for (const phrase of [...DEFAULT_BANNED, ...config.review.bannedPhrases].filter(item => !allowed.includes(item.toLowerCase()))) {
    if (text.includes(phrase.toLowerCase())) errors.push(`Remove the claim "${phrase}" or back it up and add it to review.allowedPhrases.`);
  }
  for (const match of post.body.matchAll(/\b(\d{2,3})\s?%/g)) {
    const around = post.body.slice(Math.max(0, match.index - 160), match.index + 160);
    if (!/\]\(https?:\/\//.test(around)) warnings.push(`"${match[0]}" has no source link nearby; link the source or remove the figure.`);
  }
  if (!post.date) errors.push('Set date (the publish time, for example 2027-01-06T09:00:00+05:30).');
  if ((post.status === 'scheduled' || post.status === 'published') && !post.data.reviewedBy) errors.push('A person must approve this post (reviewedBy) before it can be scheduled.');
  return { errors, warnings };
}
