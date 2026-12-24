# Blog engine

A small, dependency-free blog engine for Node 22+. Articles are Markdown files in `content/blog/`,
settings live in `blog.config.json`, and the engine renders a fast, search-friendly blog: an index
with a featured post, topic filters, search and "load more", and article pages with an animated
cover, contents sidebar, reading progress, key takeaways, product call-to-action blocks, FAQ,
related posts, RSS, sitemap entries and structured data (BlogPosting, BreadcrumbList, FAQPage).

The same engine is used on more than one site; only `blog.config.json` and the content differ.

## Writing and publishing workflow

```
node blog-engine/cli.mjs research                   # keyword ideas from search suggestions
node blog-engine/cli.mjs draft "add captions to reels" --category Captions --motif captions
node blog-engine/cli.mjs cover <slug>                 # animated SVG cover in the site's colours
node blog-engine/cli.mjs review <slug>                # SEO, fact-check and claim checks
node blog-engine/cli.mjs approve <slug> --by "Shaik"  # a person signs it off
node blog-engine/cli.mjs schedule <slug> --at 2027-01-06T09:00:00+05:30
```

A post goes live only when **all** of these are true: its status is `scheduled` or `published`,
`reviewedBy` names the person who approved it, and its `date` has passed. Drafts never appear on
the public site. `review` blocks approval while any `:::verify` note is open, a banned claim
(such as "guaranteed") appears, the title is the only H1 rule is broken, or a link points at a post
that is not approved to publish first.

`draft` uses an AI model when `AI_GATEWAY_API_KEY`, `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` is set
in the environment together with `ai.model` in the config or `BLOG_AI_MODEL`. Without a key it
writes an outline. The prompt only allows the product facts listed under `facts` in the config,
and anything uncertain must be marked `:::verify`.

## Article Markdown

Front matter fields: `title`, `seoTitle`, `description`, `status` (draft, review, scheduled,
published), `date` (publish time with timezone), `updated`, `category`, `primaryKeyword`,
`keywords`, `tags`, `author` (a key under `blog.authors`), `cover` (`auto` or a path), `coverMotif`
(clips, captions, waveform, timeline, compare, cinema, brand), `coverAlt`, `hook`, `ogImage`,
`reviewedBy`, `reviewedAt`.

Blocks: `:::takeaways`, `:::steps`, `:::cta`, `:::tip Title`, `:::note Title`, `:::verify` (an editor
note that blocks publishing and never renders publicly). Images and short MP4/WebM loops use
`![alt](media/file.webp "caption")` with files in `content/blog/media/`.

## Modes

- `static`: the build writes only live posts to `blog.outDir`. Scheduled posts appear on the next
  build after their time, so a daily scheduled rebuild publishes them.
- `dynamic`: the build writes every approved post plus `manifest.json`, and the web server decides
  at request time which posts are live. Nothing needs to be rebuilt when a post's time comes.

Preview builds can pass `draftsPreview` to render every post as a `noindex` page with a preview
banner, for reading drafts in the real design on a private preview deployment.

## Search engines and measurement

- `indexnow-key` creates an IndexNow key file; `indexnow --due` tells Bing, Yandex and other
  IndexNow engines about live posts. No account is needed.
- `gsc-submit` and `report` use a Google Search Console service account
  (`GSC_SERVICE_ACCOUNT_FILE`, never committed). Google's Indexing API only accepts job postings
  and livestreams, so articles reach Google through the sitemap.
- Pages send GA4 events when gtag is present: `blog_cta_click`, `blog_read_depth`, `blog_share`,
  `blog_filter` and `blog_search`.

## Tests

`node --test "blog-engine/tests/*.test.mjs"`
