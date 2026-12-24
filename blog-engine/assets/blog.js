// Blog page behaviour: menu, topic filters, search, load more, contents highlight, reading
// progress, copy link, scroll reveals, and click tracking (GA4 events when gtag is on the page).
(() => {
  const track = (name, params = {}) => {
    const post = document.body.dataset.post || '';
    if (typeof window.gtag === 'function') window.gtag('event', name, { post, ...params });
    window.dispatchEvent(new CustomEvent('blog:track', { detail: { name, post, ...params } }));
  };

  const menu = document.querySelector('.bx-menu');
  const links = document.querySelector('.bx-links');
  menu?.addEventListener('click', () => {
    const open = links.classList.toggle('is-open');
    menu.setAttribute('aria-expanded', String(open));
  });

  document.addEventListener('click', event => {
    const target = event.target.closest('[data-track]');
    if (target) track('blog_cta_click', { cta: target.dataset.track, link_url: target.getAttribute('href') || '' });
    const copy = event.target.closest('[data-copy-link]');
    if (copy) {
      navigator.clipboard?.writeText(copy.dataset.copyLink).then(() => {
        const label = copy.textContent;
        copy.textContent = 'Copied';
        setTimeout(() => { copy.textContent = label; }, 1600);
      });
      track('blog_share', { method: 'copy' });
    }
    const share = event.target.closest('.bx-share a');
    if (share) track('blog_share', { method: share.textContent.trim() });
  });

  // Index: filters, search and load more work on the cards already in the page.
  const grid = document.querySelector('[data-grid]');
  if (grid) {
    const cards = [...grid.querySelectorAll('.bx-card')];
    const more = document.querySelector('[data-load-more]');
    const empty = document.querySelector('.bx-empty');
    const pageSize = Number(grid.dataset.pageSize) || 9;
    let shown = pageSize;
    let filter = '';
    let query = '';
    const apply = () => {
      const matches = cards.filter(card => (!filter || card.dataset.category === filter)
        && (!query || card.dataset.search.includes(query)));
      cards.forEach(card => { card.hidden = true; });
      matches.slice(0, shown).forEach(card => { card.hidden = false; });
      if (more) more.hidden = matches.length <= shown;
      // With no grid cards, the note shows only when there is no featured post either.
      const featured = document.querySelector('.bx-card-featured');
      if (empty) empty.hidden = matches.length > 0 || (cards.length === 0 && Boolean(featured));
    };
    document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => {
      document.querySelectorAll('[data-filter]').forEach(other => other.setAttribute('aria-pressed', String(other === button)));
      filter = button.dataset.filter;
      shown = pageSize;
      apply();
      track('blog_filter', { topic: filter || 'all' });
    }));
    const search = document.querySelector('[data-search-input]');
    let timer;
    search?.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        query = search.value.trim().toLowerCase();
        shown = pageSize;
        apply();
        if (query) track('blog_search', { search_term: query.slice(0, 80) });
      }, 200);
    });
    more?.addEventListener('click', () => { shown += pageSize; apply(); });
    apply();
  }

  // Article: reading progress, active contents entry, read-depth events.
  const prose = document.querySelector('.bx-prose');
  if (prose) {
    const root = document.documentElement;
    const marks = new Set();
    const onScroll = () => {
      const rect = prose.getBoundingClientRect();
      const total = rect.height - window.innerHeight * 0.6;
      const read = Math.min(1, Math.max(0, -rect.top / Math.max(total, 1)));
      root.style.setProperty('--bx-read', read.toFixed(3));
      for (const mark of [25, 50, 75, 100]) {
        if (read * 100 >= mark && !marks.has(mark)) { marks.add(mark); track('blog_read_depth', { percent: mark }); }
      }
    };
    document.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    const tocLinks = [...document.querySelectorAll('.bx-toc a')];
    const sections = tocLinks.map(link => document.getElementById(decodeURIComponent(link.hash.slice(1)))).filter(Boolean);
    if ('IntersectionObserver' in window && sections.length) {
      const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          tocLinks.forEach(link => link.classList.toggle('is-active', link.hash === '#' + entry.target.id));
        }
      }, { rootMargin: '-20% 0px -70% 0px' });
      sections.forEach(section => observer.observe(section));
    }
  }

  // Scroll reveals for article blocks and CTAs.
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const items = document.querySelectorAll('.bx-prose > figure, .bx-prose > aside, .bx-prose > .post-table, .bx-cta, .bx-related .bx-card');
    const reveal = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('is-in'); reveal.unobserve(entry.target); }
    }), { rootMargin: '0px 0px -10% 0px' });
    items.forEach(item => { item.classList.add('bx-reveal'); reveal.observe(item); });
  }
})();
