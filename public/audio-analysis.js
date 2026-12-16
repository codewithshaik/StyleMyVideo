// Offline audio analysis: onset (transient) detection and snapping edits to onsets.

// Spectral-flux-like onset detector on a mono signal using band energies.
// Returns onset times in seconds, at least minGap apart.
export function detectOnsets(samples, sampleRate, {hop = 512, window = 1024, sensitivity = 1.4, minGap = .12, floor = .02} = {}) {
  if (!samples?.length || !sampleRate) return [];
  const frames = Math.max(0, Math.floor((samples.length - window) / hop));
  const flux = new Float32Array(frames);
  let previousLow = 0, previousHigh = 0;
  for (let f = 0; f < frames; f++) {
    let low = 0, high = 0, last = samples[f * hop];
    for (let i = f * hop; i < f * hop + window; i++) {
      const v = samples[i];
      low += v * v;
      const d = v - last; high += d * d; last = v;
    }
    low = Math.sqrt(low / window); high = Math.sqrt(high / window);
    flux[f] = Math.max(0, low - previousLow) + 1.5 * Math.max(0, high - previousHigh);
    previousLow = low; previousHigh = high;
  }
  const onsets = [];
  const span = Math.max(3, Math.round(.25 * sampleRate / hop));
  let lastTime = -Infinity;
  for (let f = 1; f < frames - 1; f++) {
    if (flux[f] < flux[f - 1] || flux[f] < flux[f + 1]) continue;
    let sum = 0, count = 0;
    for (let k = Math.max(0, f - span); k < Math.min(frames, f + span); k++) { sum += flux[k]; count++; }
    const threshold = Math.max(floor, (sum / Math.max(1, count)) * sensitivity);
    if (flux[f] <= threshold) continue;
    const time = (f * hop + window / 2) / sampleRate;
    if (time - lastTime < minGap) continue;
    onsets.push(Math.round(time * 1000) / 1000);
    lastTime = time;
  }
  return onsets;
}

// Estimates tempo (BPM) from onset intervals; null when there is no regular pulse.
export function estimateTempo(onsets, {min = 70, max = 180} = {}) {
  if (!onsets || onsets.length < 4) return null;
  const votes = new Map();
  for (let i = 1; i < onsets.length; i++) for (let j = i; j < Math.min(onsets.length, i + 4); j++) {
    let interval = onsets[j] - onsets[i - 1];
    if (interval <= 0) continue;
    let bpm = 60 / interval;
    while (bpm < min) bpm *= 2;
    while (bpm > max) bpm /= 2;
    const key = Math.round(bpm);
    votes.set(key, (votes.get(key) || 0) + 1);
  }
  let best = null, score = 0;
  for (const [bpm, count] of votes) {
    const near = count + (votes.get(bpm - 1) || 0) * .5 + (votes.get(bpm + 1) || 0) * .5;
    if (near > score) { score = near; best = bpm; }
  }
  return score >= 3 ? best : null;
}

// Maps onsets found in a clip's source to timeline time, keeping only those inside the clip.
export function clipOnsetsToTimeline(onsets, clip) {
  const offset = clip.offset || 0;
  return onsets.map(t => clip.start + t - offset).filter(t => t >= clip.start && t < clip.start + clip.length);
}

export function nearestOnset(time, onsets, tolerance = .15) {
  let best = null, distance = tolerance;
  for (const onset of onsets || []) {
    const d = Math.abs(onset - time);
    if (d <= distance) { distance = d; best = onset; }
  }
  return best;
}

// Snaps items' start times to the nearest onset within tolerance. Returns how many moved.
export function snapItems(items, onsets, tolerance = .15) {
  let moved = 0;
  for (const item of items) {
    const target = nearestOnset(item.start, onsets, tolerance);
    if (target !== null && Math.abs(target - item.start) > .001) { item.start = target; moved++; }
  }
  return moved;
}

// Mixes an AudioBuffer-like object to mono.
export function mixToMono(buffer) {
  const channels = buffer.numberOfChannels || 1;
  if (channels === 1) return buffer.getChannelData(0);
  const out = new Float32Array(buffer.length);
  for (let c = 0; c < channels; c++) { const data = buffer.getChannelData(c); for (let i = 0; i < out.length; i++) out[i] += data[i] / channels; }
  return out;
}

// Peak envelope for drawing a waveform: `buckets` max-abs values for samples in [from,to) seconds.
export function waveformPeaks(samples, sampleRate, buckets, from = 0, to = samples.length / sampleRate) {
  const out = new Float32Array(Math.max(1, buckets | 0));
  const a = Math.max(0, Math.floor(from * sampleRate)), b = Math.min(samples.length, Math.ceil(to * sampleRate));
  const per = Math.max(1, (b - a) / out.length);
  for (let k = 0; k < out.length; k++) {
    let peak = 0;
    const end = Math.min(b, Math.floor(a + (k + 1) * per));
    for (let i = Math.floor(a + k * per); i < end; i++) { const v = Math.abs(samples[i]); if (v > peak) peak = v; }
    out[k] = peak;
  }
  return out;
}
