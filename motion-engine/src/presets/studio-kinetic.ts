import {groupPhrases} from '../primitives/WordTimeline';
import {keyword, merge, scenes} from './helpers';
import type {Preset} from './types';

/**
 * Studio Kinetic (templates/studio-kinetic/style-sheet.md): a glowing 3D hook title, then the cut-out speaker on a designed
 * stage with a light line over a heavy word behind the head, alternating with full-screen inserts, picture cards
 * and graphic sections, joined by duotone drains, halftone bursts and pixel dissolves, ending on a bracketed word.
 * Three themes: neon-blue, studio-red, burgundy.
 */
const LAYOUTS: Record<string, string[]> = {
  'neon-blue': ['studioA', 'insert', 'studioB', 'studioA'],
  'studio-red': ['studioA', 'pip', 'studioB', 'phone'],
  burgundy: ['studioA', 'boxed', 'poster', 'studioB'],
};

export const studioKinetic: Preset = {
  id: 'studio-kinetic', label: 'Studio Kinetic (stage, glow words, inserts)',
  primitives: ['Studio(stage, subject, line, big, select, brackets, cards, pip, phone, boxed, poster, hook, endcard, drain, halftone, pixelcut, streak)'],
  aspectRatios: ['9x16'], needs: ['video', 'subject'], status: 'ready',
  defaults: {theme: 'neon-blue', hook: true, hookSec: 0.55, sectionSec: 2.2, wordsPerPhrase: 4, outroSec: 1.0, endWord: '', endSmall: 'To',
    hx: 0.5, hy: 0.42, hh: 0.075, sfx: true},
  build: (ctx, params) => {
    const p = merge(studioKinetic.defaults, params);
    const theme = String(p.theme);
    const T = {theme};
    const {out, f, end, add, sfx} = scenes('studio-kinetic', ctx);
    const total = end / ctx.fps;
    const subj = {hx: p.hx, hy: p.hy, hh: p.hh};
    const photos = ctx.photos;
    const hookEnd = p.hook ? p.hookSec : 0;
    const outroStart = Math.max(hookEnd + 1, total - p.outroSec);

    // phrases -> sections of about sectionSec
    const phrases = groupPhrases(ctx.words, p.wordsPerPhrase).filter((ph) => ph.start < outroStart - 0.2);
    type Sec = {start: number; end: number; phrases: typeof phrases};
    const secs: Sec[] = [];
    for (const ph of phrases) {
      const last = secs[secs.length - 1];
      if (!last || ph.start - last.start >= p.sectionSec) secs.push({start: Math.max(hookEnd, ph.start), end: 0, phrases: [ph]});
      else last.phrases.push(ph);
    }
    if (!secs.length) secs.push({start: hookEnd, end: 0, phrases: []});
    secs[0].start = hookEnd;
    secs.forEach((s, i) => { s.end = secs[i + 1]?.start ?? outroStart; });

    const words = (ph: (typeof phrases)[number]) => ph.words.map((w) => w.word.replace(/[.,!?;:"]/g, ''));
    const split = (ph: (typeof phrases)[number]) => {
      const k = keyword(ph).replace(/[.,!?;:"]/g, '');
      const ws = words(ph); const at = ws.indexOf(k);
      // the light line is what leads into the big word ("here to be the" -> "Cheapest")
      const rest = (at > 0 ? ws.slice(0, at) : ws.slice(1)).join(' ');
      return {big: k.length > 1 ? k[0].toUpperCase() + k.slice(1) : k, line: rest};
    };
    const studio = (a: number, b: number, extra: Record<string, unknown> = {}) => {
      add('studio', 0, f(a), f(b), {kind: 'stage', ...T, ...extra});
      if (ctx.hasSubject) add('studio', 20, f(a), f(b), {kind: 'subject', ...T, ...subj, ...extra});
    };
    // Where each transition's picture changes most (measured on renders): the drain and halftone open on a hard cut,
    // the pixel cut peaks as its blocks cover the frame, the streak half way across. The whoosh peaks there.
    const PEAK: Record<string, number> = {drain: 0, halftone: 0, pixelcut: 0.23, streak: 0.17};
    const covers: number[] = [];
    const transition = (kind: string, at: number) => {
      add('studio', 90, f(at), f(at + 0.45), {kind, ...T});
      covers.push(at);
      if (p.sfx) sfx('whoosh', at + (PEAK[kind] ?? 0), 0.45, `${kind} transition`);
    };
    /** A word's pop: on the frame it shows, unless a transition still covers it (then when it clears) or it is gone too soon to hear. */
    const wordPop = (at: number, until: number, kind: 'pop' | 'click' = 'pop', vol = 0.3) => {
      const cover = covers.find((c) => at >= c && at < c + 0.41);
      const when = cover === undefined ? at : cover + 0.41;
      if (p.sfx && until - when >= 0.25) sfx(kind, when, vol, 'word appears');
    };

    // ---- hook
    if (p.hook) {
      const first = phrases[0] ? words(phrases[0]) : ['STYLE', 'MY', 'VIDEO'];
      const lines = (params.hookLines as string[]) ?? [first.slice(0, Math.ceil(first.length / 2)).join(' '), first.slice(Math.ceil(first.length / 2)).join(' ')].filter(Boolean);
      add('studio', 95, 0, f(hookEnd), {kind: 'hook', ...T, lines});
      if (p.sfx) sfx('impact', 0.02, 0.4);
    }

    // ---- sections
    const layouts = LAYOUTS[theme] ?? LAYOUTS['neon-blue'];
    let photo = 0;
    const nextPhoto = () => photos.length ? photos[photo++ % photos.length] : undefined;
    secs.forEach((sec, si) => {
      const layout = layouts[si % layouts.length];
      const trans = layout === 'studioA' || layout === 'studioB' ? 'drain' : layout === 'boxed' || layout === 'poster' ? 'pixelcut' : 'halftone';
      transition(theme === 'studio-red' && layout === 'studioB' ? 'streak' : trans, sec.start);
      const img = nextPhoto();
      if (layout === 'insert' && img) add('studio', 0, f(sec.start), f(sec.end), {kind: 'image', src: img});
      else if (layout === 'phone' && img) { add('studio', 0, f(sec.start), f(sec.end), {kind: 'image', src: img}); add('studio', 40, f(sec.start), f(sec.end), {kind: 'stickers', ...T}); }
      else if (layout === 'boxed') add('studio', 0, f(sec.start), f(sec.end), {kind: 'stage', ...T, card: false});
      else if (layout === 'poster') {
        add('studio', 0, f(sec.start), f(sec.end), {kind: 'poster', ...T, photos: photos.slice(1, 4), title: sec.phrases[0] ? split(sec.phrases[0]).big.toUpperCase() : ''});
        if (ctx.hasSubject) {
          add('studio', 20, f(sec.start), f(sec.end), {kind: 'subject', ...T, hx: 0.55, hy: 0.33, hh: 0.075, outline: '#e0141f'});
          add('studio', 35, f(sec.start), f(sec.end), {kind: 'shades', ...T, hx: 0.55, hy: 0.33, hh: 0.075, delay: 0.5});
        }
      } else studio(sec.start, sec.end, layout === 'pip' ? {card: false} : {});
      if (layout === 'studioA' && si % 2 === 0) add('studio', 30, f(sec.start), f(sec.start + 0.7), {kind: 'pixels', ...T, points: [[0.12, 0.08], [0.86, 0.1]], life: 18});
      if (theme === 'neon-blue' && layout === 'studioA') add('studio', 30, f(sec.start + 0.2), f(sec.end), {kind: 'squares', ...T, x: 0.5, y: 0.08});
      if (theme === 'neon-blue' && layout === 'studioB') { add('studio', 30, f(sec.start + 0.3), f(sec.start + 1.2), {kind: 'sweep', ...T}); add('studio', 30, f(sec.start), f(sec.end), {kind: 'pills', ...T, y: 0.06}); }
      if (theme === 'burgundy' && layout !== 'poster') add('studio', 25, f(sec.start), f(sec.end), {kind: 'sparkles', ...T, blobs: layout === 'boxed' ? [[0.6, 0.18], [0.12, 0.72]] : []});
      if (layout === 'studioA' || layout === 'studioB') add('studio', 30, f(sec.start + 0.25), f(sec.end), {kind: 'crosses', ...T, points: [[0.14, 0.4, 0.05], [0.86, 0.55, 0.07]]});
      if ((layout === 'studioB' || layout === 'pip') && photos.length) add('studio', 32, f(sec.start + 0.4), f(sec.end), {kind: 'cards', ...T, photos: photos.slice(-3), side: layout === 'pip' ? 'left' : 'right', y: 0.5});
      if (layout === 'pip' && img) add('studio', 15, f(sec.start + 0.1), f(sec.end), {kind: 'pip', ...T, src: img, x: 0.5, y: 0.3, w: 0.4});

      sec.phrases.forEach((ph, pi) => {
        const a = Math.max(sec.start, ph.start), b = sec.phrases[pi + 1]?.start ?? sec.end;
        if (b - a < 0.15) return;
        const {big, line} = split(ph);
        const A = f(a), B = f(b);
        if (layout === 'boxed') {
          const ws = words(ph);
          const rows = [[{text: ws[0] ?? '', size: 0.12}, ...(ws[1] ? [{text: ws[1], boxed: true, size: 0.085}] : [])],
            ws.slice(2).length ? [{text: ws.slice(2).join(' '), size: 0.06, weight: 400}] : []].filter((r) => r.length);
          add('studio', 30, A, B, {kind: 'boxed', ...T, rows, y: 0.42});
          if (pi === 0) add('studio', 30, A, f(sec.end), {kind: 'widgets', ...T, x: 0.66, y: 0.56, wx: 0.5, wy: 0.64});
        } else if (layout === 'phone') {
          const ws = words(ph);
          add('studio', 30, A, B, {kind: 'phone', ...T, lines: [ws.slice(0, Math.ceil(ws.length / 2)).join(' '), ws.slice(Math.ceil(ws.length / 2)).join(' '), big]});
        } else if (layout === 'poster') {
          add('studio', 30, A, B, {kind: 'line', ...T, text: line || big, font: 'serif', x: 0.5, y: 0.06, size: 0.045, color: '#222'});
          add('studio', 25, A, B, {kind: 'labels', words: words(ph).slice(0, 3).map((w) => w.toUpperCase()), x: 0.05, y: 0.36});
        } else if (layout === 'insert') {
          if (line) add('studio', 30, A, B, {kind: 'select', ...T, text: line, x: 0.5, y: 0.2, size: 0.05});
          add('studio', 30, f(a + 0.15), B, {kind: 'big', ...T, text: big.toUpperCase(), font: 'display', x: 0.5, y: 0.3, size: 0.3, delay: 0});
          if (p.sfx) wordPop(a, b, 'click', 0.3);
          wordPop(a + 0.15, b, 'pop', 0.35);
          add('studio', 31, A, f(a + 0.8), {kind: 'pixels', ...T, points: [[0.1, 0.12], [0.88, 0.82]], life: 22});
        } else {
          // studio and pip: light line on top, heavy word behind the head (pip: above the card)
          const outlined = layout === 'studioB' && pi % 2 === 1;
          const bigY = layout === 'pip' ? 0.1 : 0.27, lineY = layout === 'pip' ? 0.035 : 0.17;
          if (line) add('studio', 30, A, B, {kind: 'line', ...T, text: line, x: 0.5, y: lineY, leader: theme === 'burgundy', italic: theme === 'studio-red'});
          add('studio', outlined ? 30 : 10, f(a + 0.12), B, {kind: 'big', ...T, text: big, x: 0.5, y: bigY, size: 0.26, style: outlined ? 'outline' : 'fill', italic: theme === 'studio-red'});
          if (outlined || (layout === 'studioB' && sec.phrases.length === 1)) add('studio', 31, f(a + 0.12), B, {kind: 'brackets', ...T, x: 0.5, y: bigY, w: 0.86, h: 0.12});
          if (layout === 'studioA' && pi === 0 && line) add('studio', 29, A, B, {kind: 'ring', ...T, x: 0.5, y: lineY, w: Math.min(0.45, 0.04 + line.length * 0.014), h: 0.03});
          if (theme === 'burgundy' && layout === 'studioA' && pi === 1) add('studio', 30, A, B, {kind: 'arc', ...T, text: line || big, x: 0.5, y: 0.56, size: 0.06, radius: 0.3});
          wordPop(a + 0.12, b);
        }
      });
    });

    // ---- outro
    const endWord = String(p.endWord || (phrases.length ? split(phrases[phrases.length - 1]).big : 'Watch'));
    const outroKind = theme === 'studio-red' ? 'halftone' : 'pixelcut';
    transition(outroKind, outroStart);
    add('studio', 0, f(outroStart), end, {kind: 'endcard', ...T, text: endWord, small: p.endSmall});
    // the riser climbs into the end card and peaks with the transition into it
    if (p.sfx) sfx('riser', outroStart + (PEAK[outroKind] ?? 0), 0.35, 'end card');
    return out;
  },
};
