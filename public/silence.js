// Silence detection and automatic jump cuts.
// Works on mono PCM (Float32Array). Times are in seconds of source media.

export function rmsWindows(samples, sampleRate, windowSeconds = .02) {
  const size = Math.max(1, Math.round(sampleRate * windowSeconds));
  const out = new Float32Array(Math.ceil(samples.length / size));
  for (let w = 0; w < out.length; w++) {
    let sum = 0, n = 0;
    for (let i = w * size; i < Math.min(samples.length, (w + 1) * size); i++) { sum += samples[i] * samples[i]; n++; }
    out[w] = n ? Math.sqrt(sum / n) : 0;
  }
  return {levels: out, step: size / sampleRate};
}

export const dbToAmp = db => Math.pow(10, db / 20);

// Returns [{start,end}] silent ranges at least minSilence long, shrunk by padding on both sides
// so a breath of room is kept around speech.
export function findSilences(samples, sampleRate, {threshold = -38, minSilence = .45, padding = .08, windowSeconds = .02} = {}) {
  const {levels, step} = rmsWindows(samples, sampleRate, windowSeconds);
  const limit = dbToAmp(threshold), ranges = [];
  let begin = -1;
  for (let w = 0; w <= levels.length; w++) {
    const quiet = w < levels.length && levels[w] < limit;
    if (quiet && begin < 0) begin = w;
    if (!quiet && begin >= 0) {
      const start = begin * step, end = Math.min(w * step, samples.length / sampleRate);
      if (end - start >= minSilence) {
        const s = start === 0 ? 0 : start + padding;
        const e = w >= levels.length ? end : end - padding;
        if (e - s > .05) ranges.push({start: round(s), end: round(e)});
      }
      begin = -1;
    }
  }
  return ranges;
}

const round = value => Math.round(value * 1000) / 1000;

// Keep ranges inside [from,to] after removing silences.
export function keepRanges(silences, from, to, minKeep = .12) {
  const keep = [];
  let cursor = from;
  for (const s of [...silences].sort((a, b) => a.start - b.start)) {
    if (s.end <= from || s.start >= to) continue;
    const a = Math.max(from, s.start), b = Math.min(to, s.end);
    if (a - cursor >= minKeep) keep.push({start: cursor, end: a});
    cursor = Math.max(cursor, b);
  }
  if (to - cursor >= minKeep) keep.push({start: cursor, end: to});
  return keep;
}

// Rebuild a magnetic clip list without the silent parts.
// silencesByAsset: Map(assetId -> [{start,end}] in source seconds).
// Returns {clips, map(time)->time, removed} where map moves timeline items with the cut.
export function cutSilences(clips, silencesByAsset, {makeId = () => Math.random().toString(36).slice(2), minKeep = .12} = {}) {
  const ordered = [...clips].sort((a, b) => a.start - b.start);
  const out = [], segments = [];
  let cursor = 0, removed = 0;
  for (const clip of ordered) {
    const speed = clip.freeze ? 1 : (Number(clip.speed) || 1);
    const silences = clip.freeze ? null : silencesByAsset.get(clip.asset);
    const from = clip.offset || 0, to = from + clip.length * speed;
    const parts = silences?.length ? keepRanges(silences, from, to, minKeep) : [{start: from, end: to}];
    if (!parts.length) { segments.push({oldStart: clip.start, oldEnd: clip.start + clip.length, newStart: cursor, gone: true}); removed += clip.length; continue; }
    parts.forEach((part, index) => {
      const length = (part.end - part.start) / speed;
      const piece = {...clip, id: index ? makeId() : clip.id, start: round(cursor), offset: round(part.start), length: round(length)};
      if (index) delete piece.transition;
      out.push(piece);
      segments.push({oldStart: clip.start + (part.start - from) / speed, oldEnd: clip.start + (part.end - from) / speed, newStart: cursor});
      cursor += length;
    });
    removed += clip.length - parts.reduce((sum, p) => sum + (p.end - p.start) / speed, 0);
  }
  const map = time => {
    let last = null;
    for (const seg of segments) {
      if (time < seg.oldStart) return round(last ? last.newStart + (last.gone ? 0 : last.oldEnd - last.oldStart) : seg.newStart);
      if (time <= seg.oldEnd) return round(seg.gone ? seg.newStart : seg.newStart + time - seg.oldStart);
      last = seg;
    }
    return round(last ? last.newStart + (last.gone ? 0 : last.oldEnd - last.oldStart) + (time - last.oldEnd) : time);
  };
  return {clips: out, map, removed: round(removed)};
}

// Shift timed items ({start,length}) through a time map, dropping ones that collapse to nothing.
export function remapItems(items, map) {
  return items.flatMap(item => {
    const start = map(item.start), end = map(item.start + item.length);
    if (end - start < .05) return [];
    return [{...item, start, length: round(end - start)}];
  });
}
