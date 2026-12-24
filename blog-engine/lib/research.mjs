// Keyword discovery: expands seed topics with search suggestions, sorts them by intent and
// relevance, and drops ones the blog already covers. Optionally adds "striking distance"
// queries from Search Console (pages ranking 8–30 that a new or better article could lift).
import { setTimeout as sleep } from 'node:timers/promises';

const MODIFIERS = ['how to', 'best', 'free', 'vs', 'for', 'without', 'tutorial', 'app', 'online', 'ideas', 'tips', 'why'];

export function classifyIntent(query) {
  const q = query.toLowerCase();
  if (/\b(vs|versus|alternative|alternatives|best|top|review|compare|comparison)\b/.test(q)) return 'commercial';
  if (/\b(free|download|online|app|tool|software|generator|maker|editor)\b/.test(q)) return 'transactional';
  return 'informational';
}

async function suggestions(query, { language = 'en', country = 'us' } = {}) {
  const url = `https://suggestqueries.google.com/complete/search?client=firefox&hl=${language}&gl=${country}&q=${encodeURIComponent(query)}`;
  const response = await fetch(url, { headers: { 'user-agent': 'blog-engine keyword research' } });
  if (!response.ok) throw new Error(`Suggestions returned HTTP ${response.status}`);
  const data = JSON.parse(await response.text());
  return Array.isArray(data?.[1]) ? data[1].map(String) : [];
}

export async function research(config, posts, { seeds, limit = 60, delayMs = 250, fetcher = suggestions } = {}) {
  const settings = config.research || {};
  const seedList = seeds?.length ? seeds : settings.seeds || [];
  if (!seedList.length) throw new Error('Add research.seeds to blog.config.json or pass --seed.');
  const relevant = (settings.relevantTerms || []).map(term => term.toLowerCase());
  const exclude = (settings.excludeTerms || []).map(term => term.toLowerCase());
  const covered = new Set(posts.flatMap(post => [post.primaryKeyword, ...post.keywords]).filter(Boolean).map(k => k.toLowerCase()));
  const found = new Map();
  const errors = [];
  for (const seed of seedList) {
    for (const query of [seed, ...MODIFIERS.map(mod => (mod === 'vs' || mod === 'for' || mod === 'without' ? `${seed} ${mod}` : `${mod} ${seed}`))]) {
      try {
        for (const suggestion of await fetcher(query, settings)) {
          const key = suggestion.toLowerCase().trim();
          if (!found.has(key)) found.set(key, { keyword: key, seed, sources: new Set() });
          found.get(key).sources.add(query);
        }
      } catch (error) { errors.push(`${query}: ${error.message}`); }
      await sleep(delayMs);
    }
  }
  const rows = [...found.values()]
    .filter(row => !exclude.some(term => row.keyword.includes(term)))
    .map(row => {
      const words = row.keyword.split(/\s+/).length;
      const relevance = relevant.filter(term => row.keyword.includes(term)).length;
      const intent = classifyIntent(row.keyword);
      const longTail = words >= 4 ? 2 : words === 3 ? 1 : 0;
      const score = relevance * 3 + longTail + Math.min(row.sources.size, 3) + (intent === 'commercial' ? 2 : intent === 'transactional' ? 1 : 0);
      return { keyword: row.keyword, seed: row.seed, intent, words, relevance, mentions: row.sources.size, score,
        covered: [...covered].some(done => done && (row.keyword.includes(done) || done.includes(row.keyword))) };
    })
    .sort((a, b) => b.score - a.score || a.keyword.localeCompare(b.keyword));
  return { generatedAt: new Date().toISOString(), seeds: seedList, errors, keywords: rows.slice(0, limit) };
}

export function researchMarkdown(result) {
  const lines = [`# Keyword ideas · ${result.generatedAt.slice(0, 10)}`, '',
    'Suggestions come from public search autocomplete, so they show what people type, not monthly volume. Check volume and the current top results before writing.', '',
    '| Keyword | Intent | Score | Already covered |', '|---|---|---|---|'];
  for (const row of result.keywords) lines.push(`| ${row.keyword} | ${row.intent} | ${row.score} | ${row.covered ? 'yes' : ''} |`);
  if (result.errors.length) lines.push('', `${result.errors.length} lookups failed; first: ${result.errors[0]}`);
  return lines.join('\n') + '\n';
}
