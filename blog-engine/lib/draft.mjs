// Article drafts. With an AI key it asks a model for a full draft built on the site's own
// product facts; without one it writes a structured outline to fill in. Either way the result
// is saved with status: draft, and nothing is published until a person approves it.
import { stringifyFrontMatter } from './frontmatter.mjs';
import { slugify } from './markdown.mjs';
import { classifyIntent } from './research.mjs';

export function briefFor(config, keyword, options = {}) {
  const intent = options.intent || classifyIntent(keyword);
  const title = options.title || keyword.replace(/\b\w/g, char => char.toUpperCase());
  return { keyword, intent, title, slug: options.slug || slugify(title).split('-').slice(0, 7).join('-'), category: options.category || config.blog.categories[0] || 'Guides' };
}

function prompt(config, brief) {
  const facts = (config.facts || []).map(fact => `- ${fact}`).join('\n') || '- (no product facts configured)';
  const links = config.internalLinks.map(rule => `- ${rule.phrase}: ${rule.href}`).join('\n');
  return `Write a blog article in Markdown for ${config.site.name} (${config.site.url}).

Target keyword: "${brief.keyword}" (search intent: ${brief.intent}).
Working title: ${brief.title}

Product facts you may state (state nothing else about the product):
${facts}

Pages you can link to:
${links}

Structure:
1. First line: a one-sentence hook in plain words that makes the reader want the answer.
2. An opening paragraph that answers the question directly and uses the keyword naturally.
3. A ":::takeaways" block (closed with ":::") with 3–5 bullet points.
4. 5–8 sections with "## " headings that match what searchers ask; use "### " for sub-steps.
5. One ":::steps" block with a numbered list for the main how-to.
6. One ":::cta" block (closed with ":::") with a short line on how ${config.site.name} helps, placed after the first third.
7. A comparison table where it helps the reader decide.
8. A "## Frequently asked questions" section with 4 "### " questions and short answers.
9. A short conclusion.

Rules: 1,200–1,800 words. Original writing in a warm, expert voice. No invented statistics, quotes, customers, rankings or prices. Anything about other companies or numbers you are not certain of goes in a ":::verify" block (closed with ":::") saying what to check. Never claim results are guaranteed. Do not use the heading level "# ". Return only the Markdown body, without front matter.`;
}

async function callModel(config, text) {
  const ai = config.ai || {};
  const model = process.env.BLOG_AI_MODEL || ai.model;
  if (!model) throw new Error('Set ai.model in blog.config.json or BLOG_AI_MODEL to the model you want to use.');
  if (process.env.AI_GATEWAY_API_KEY) {
    const response = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
      method: 'POST', headers: { authorization: `Bearer ${process.env.AI_GATEWAY_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model, messages: [{ role: 'user', content: text }], max_tokens: 6000 }),
    });
    if (!response.ok) throw new Error(`AI Gateway returned HTTP ${response.status}`);
    return (await response.json()).choices[0].message.content;
  }
  if (process.env.ANTHROPIC_API_KEY) {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model, max_tokens: 6000, messages: [{ role: 'user', content: text }] }),
    });
    if (!response.ok) throw new Error(`Anthropic API returned HTTP ${response.status}`);
    return (await response.json()).content.map(part => part.text || '').join('');
  }
  if (process.env.OPENAI_API_KEY) {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST', headers: { authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model, messages: [{ role: 'user', content: text }] }),
    });
    if (!response.ok) throw new Error(`OpenAI API returned HTTP ${response.status}`);
    return (await response.json()).choices[0].message.content;
  }
  return null;
}

function outline(config, brief) {
  return `The answer to "${brief.keyword}" in one plain sentence goes here.

Open by answering the question directly. Mention ${brief.keyword} once, naturally.

:::takeaways
- First takeaway
- Second takeaway
- Third takeaway
:::

## What ${brief.keyword} means

## Step by step

:::steps
1. Step one
2. Step two
3. Step three
:::

:::cta
One line on how ${config.site.name} helps with this.
:::

## Mistakes to avoid

## Frequently asked questions

### Question one?

Answer.

### Question two?

Answer.

## Wrapping up
`;
}

export async function draftArticle(config, brief, { useModel = true } = {}) {
  const body = (useModel ? await callModel(config, prompt(config, brief)) : null) || outline(config, brief);
  const cleaned = body.replace(/^---[\s\S]*?\n---\n/, '').replace(/^```(?:markdown)?\n|\n```\s*$/g, '').trim() + '\n';
  const data = {
    title: brief.title, description: '', status: 'draft', date: '', category: brief.category,
    primaryKeyword: brief.keyword, keywords: [brief.keyword], tags: [], author: Object.keys(config.blog.authors)[0] || 'editorial',
    cover: 'auto', coverMotif: 'clips', coverAlt: '', hook: '', reviewedBy: '',
  };
  return { slug: brief.slug, text: stringifyFrontMatter(data, cleaned), usedModel: cleaned !== outline(config, brief).trim() + '\n' };
}
